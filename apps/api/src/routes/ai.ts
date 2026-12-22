import { randomBytes } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CODE_BOOKS, controlRows, deadlines, PRIORITIES, resolveLegalRef, SEVERITIES, type Tables } from '@preveo/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { companies, sites, users } from '../db/schema.ts';
import { audit, codeMandatoryFor, contextFor, inOrg, membershipsOf, type OrgContext, requireOrg, type Services } from '../lib/context.ts';
import { sha256 } from '../lib/crypto.ts';
import { AppError, forbidden, notFound } from '../lib/errors.ts';
import { insertRow, selectRows } from '../lib/rows.ts';
import { applyMutation, managedUsers, visibility } from '../lib/sync.ts';

const MINUTE = 60_000;
const ACCESS_MS = 60 * MINUTE, CODE_MS = 10 * MINUTE;
const token = () => randomBytes(32).toString('base64url');
const isEditor = (c: OrgContext) => c.role === 'admin' || c.role === 'editor';
const idParam = z.object({ id: z.uuid() });
/** Seules ces adresses de retour sont acceptées : HTTPS, ou la machine locale pour une IA installée sur l'ordinateur. */
const redirectSchema = z.string().max(500).refine((u) => { try { const x = new URL(u); return x.protocol === 'https:' || (x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname)); } catch { return false; } });

type Connection = { id: string; organization_id: string; user_id: string; client_id: string; can_propose: boolean; redirect_uri: string; code_challenge: string | null; code_expires_at: Date | null };

export function aiRoutes(app: FastifyInstance, s: Services) {
  const origin = s.config.origin;
  const resource = `${origin}/mcp`;
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(body as string))));
  const limited = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

  /* ---- Découverte OAuth (RFC 9728 et RFC 8414) ---- */
  app.get('/.well-known/oauth-protected-resource', async () => ({ resource, authorization_servers: [origin], bearer_methods_supported: ['header'], resource_name: 'Prévéo' }));
  app.get('/.well-known/oauth-protected-resource/mcp', async () => ({ resource, authorization_servers: [origin], bearer_methods_supported: ['header'], resource_name: 'Prévéo' }));
  app.get('/.well-known/oauth-authorization-server', async () => ({
    issuer: origin, authorization_endpoint: `${origin}/ia/autoriser`, token_endpoint: `${origin}/api/oauth/token`, registration_endpoint: `${origin}/api/oauth/register`, revocation_endpoint: `${origin}/api/oauth/revoke`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['read', 'propose'],
  }));

  /* ---- Enregistrement d'un client (RFC 7591) : aucun secret, PKCE obligatoire ---- */
  app.post('/api/oauth/register', limited, async (req, reply) => {
    const b = z.object({ client_name: z.string().trim().min(1).max(120).optional(), redirect_uris: z.array(redirectSchema).min(1).max(10) }).parse(req.body);
    const [row] = await s.db.execute<{ id: string }>(sql`insert into ai_clients (name, redirect_uris) values (${b.client_name ?? 'Assistant IA'}, ${sql`array[${sql.join(b.redirect_uris.map((u) => sql`${u}`), sql`, `)}]::text[]`}) returning id`);
    return reply.status(201).send({ client_id: row!.id, client_name: b.client_name ?? 'Assistant IA', redirect_uris: b.redirect_uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] });
  });

  const clientOf = async (id: string) => (await s.db.execute<{ id: string; name: string; redirect_uris: string[] }>(sql`select id, name, redirect_uris from ai_clients where id = ${id}::uuid`))[0];
  const authorizeQuery = z.object({ client_id: z.uuid(), redirect_uri: z.string().max(500), code_challenge: z.string().min(43).max(128), code_challenge_method: z.literal('S256'), state: z.string().max(500).optional(), resource: z.string().max(500).optional(), scope: z.string().max(200).optional() });

  /** L'écran d'accord lit ceci avant d'afficher la demande. */
  app.get('/api/oauth/request', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const q = authorizeQuery.parse(req.query);
    const client = await clientOf(q.client_id);
    if (!client || !client.redirect_uris.includes(q.redirect_uri)) throw new AppError(400, 'invalid_client');
    const [company] = await inOrg(s, c, (tx) => tx.select({ aiEnabled: companies.aiEnabled }).from(companies).where(eq(companies.id, c.companyId)));
    return { clientName: client.name, returnsTo: new URL(q.redirect_uri).host, organizationName: c.organizationName, enabled: company!.aiEnabled, canPropose: isEditor(c) };
  });

  app.post('/api/oauth/authorize', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const b = authorizeQuery.extend({ allow: z.boolean(), propose: z.boolean().default(false) }).parse(req.body);
    const client = await clientOf(b.client_id);
    if (!client || !client.redirect_uris.includes(b.redirect_uri)) throw new AppError(400, 'invalid_client');
    const back = new URL(b.redirect_uri);
    if (b.state) back.searchParams.set('state', b.state);
    back.searchParams.set('iss', origin);
    if (!b.allow) { back.searchParams.set('error', 'access_denied'); return { redirect: back.toString() }; }
    const code = token();
    await inOrg(s, c, async (tx) => {
      const [company] = await tx.select({ aiEnabled: companies.aiEnabled }).from(companies).where(eq(companies.id, c.companyId));
      if (!company?.aiEnabled) throw new AppError(403, 'ai_disabled');
      const id = await insertConnection(tx, { organizationId: c.organizationId, userId: c.userId, clientId: client.id, canPropose: b.propose && isEditor(c), redirectUri: b.redirect_uri, resource: b.resource ?? null, codeHash: sha256(code), codeChallenge: b.code_challenge });
      await audit(tx, c, 'share', 'ai_connection', id);
    });
    back.searchParams.set('code', code);
    return { redirect: back.toString() };
  });
  const insertConnection = (tx: Parameters<Parameters<typeof inOrg>[2]>[0], v: { organizationId: string; userId: string; clientId: string; canPropose: boolean; redirectUri: string; resource: string | null; codeHash: string; codeChallenge: string }) =>
    tx.execute<{ id: string }>(sql`insert into ai_connections (organization_id, user_id, client_id, can_propose, redirect_uri, resource, code_hash, code_challenge, code_expires_at)
      values (${v.organizationId}, ${v.userId}, ${v.clientId}::uuid, ${v.canPropose}, ${v.redirectUri}, ${v.resource}, ${v.codeHash}, ${v.codeChallenge}, ${new Date(Date.now() + CODE_MS).toISOString()}::timestamptz) returning id`).then((r) => r[0]!.id);

  /* ---- Jetons : courts, hachés, renouvelés à chaque usage du jeton de renouvellement ---- */
  app.post('/api/oauth/token', limited, async (req, reply) => {
    const fail = (error: string) => reply.status(400).send({ error });
    const b = z.object({ grant_type: z.string(), code: z.string().max(200).optional(), code_verifier: z.string().min(43).max(128).optional(), redirect_uri: z.string().max(500).optional(), client_id: z.string().max(60).optional(), refresh_token: z.string().max(200).optional() }).safeParse(req.body);
    if (!b.success) return fail('invalid_request');
    const access = token(), refresh = token();
    const issue = async (id: string) => {
      await s.db.execute(sql`update ai_connections set code_hash = null, code_challenge = null, code_expires_at = null, access_hash = ${sha256(access)}, access_expires_at = ${new Date(Date.now() + ACCESS_MS).toISOString()}::timestamptz, refresh_hash = ${sha256(refresh)}, last_used_at = now() where id = ${id}::uuid`);
      return reply.header('cache-control', 'no-store').send({ access_token: access, token_type: 'Bearer', expires_in: ACCESS_MS / 1000, refresh_token: refresh });
    };
    if (b.data.grant_type === 'authorization_code') {
      const { code, code_verifier: verifier, redirect_uri: redirect, client_id: clientId } = b.data;
      if (!code || !verifier) return fail('invalid_request');
      // Lu et effacé en une seule fois : un code ne sert qu'une fois.
      const [row] = await s.db.execute<Connection>(sql`update ai_connections set code_hash = null where code_hash = ${sha256(code)} and revoked_at is null returning *`);
      if (!row || !row.code_expires_at || new Date(row.code_expires_at).getTime() < Date.now() || (redirect && redirect !== row.redirect_uri) || (clientId && clientId !== row.client_id)) return fail('invalid_grant');
      if (sha256b64(verifier) !== row.code_challenge) return fail('invalid_grant');
      return issue(row.id);
    }
    if (b.data.grant_type === 'refresh_token' && b.data.refresh_token) {
      const [row] = await s.db.execute<{ id: string }>(sql`select id from ai_connections where refresh_hash = ${sha256(b.data.refresh_token)} and revoked_at is null and expires_at > now()`);
      return row ? issue(row.id) : fail('invalid_grant');
    }
    return fail('unsupported_grant_type');
  });
  app.post('/api/oauth/revoke', limited, async (req) => {
    const b = z.object({ token: z.string().max(200) }).safeParse(req.body);
    if (b.success) await s.db.execute(sql`update ai_connections set revoked_at = now() where (access_hash = ${sha256(b.data.token)} or refresh_hash = ${sha256(b.data.token)}) and revoked_at is null`);
    return {};
  });

  /** Jeton → la personne, avec ses droits du moment. Rien de plus qu'à l'écran. */
  async function bearer(req: FastifyRequest, reply: FastifyReply) {
    const deny = () => { reply.header('www-authenticate', `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`); return new AppError(401, 'unauthenticated'); };
    const value = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!value) throw deny();
    const [row] = await s.db.execute<{ id: string; organization_id: string; user_id: string; can_propose: boolean }>(sql`update ai_connections set last_used_at = now() where access_hash = ${sha256(value)} and revoked_at is null and access_expires_at > now() and expires_at > now() returning id, organization_id, user_id, can_propose`);
    if (!row) throw deny();
    const [user] = await s.db.select().from(users).where(and(eq(users.id, row.user_id), eq(users.isActive, true), isNull(users.deletedAt)));
    const member = (await membershipsOf(s.db, row.user_id)).find((m) => m.id === row.organization_id);
    // Même règle qu'à l'écran : sans le code exigé par son rôle, la personne n'a pas accès, son IA non plus.
    if (!user || !member || (codeMandatoryFor(s, member) && !user.totpEnabledAt)) throw deny();
    const c = await contextFor(s, { id: row.id, mfaAt: null, shared: false, user }, member);
    const [company] = await inOrg(s, c, (tx) => tx.select({ aiEnabled: companies.aiEnabled, names: companies.aiShareNames }).from(companies).where(eq(companies.id, c.companyId)));
    if (!company?.aiEnabled) throw new AppError(403, 'ai_disabled');
    return { c, connectionId: row.id, canPropose: row.can_propose && isEditor(c), shareNames: company.names };
  }

  /* ---- Point d'accès MCP, sans état : une requête = un serveur ---- */
  const mcp = async (req: FastifyRequest, reply: FastifyReply) => {
    const who = await bearer(req, reply);
    const server = buildServer(s, who);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    reply.hijack();
    reply.raw.on('close', () => { void transport.close(); void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req.raw, reply.raw, req.body);
  };
  app.post('/mcp', { ...limited, bodyLimit: 512 * 1024 }, mcp);
  app.get('/mcp', async (_req, reply) => reply.status(405).header('allow', 'POST').send());

  /* ---- Réglages et connexions, dans l'app ---- */
  app.get('/api/ai', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    return inOrg(s, c, async (tx) => {
      const [company] = await tx.select({ enabled: companies.aiEnabled, shareNames: companies.aiShareNames }).from(companies).where(eq(companies.id, c.companyId));
      const all = c.role === 'admin';
      const connections = await tx.execute<{ id: string; client: string; user: string; can_propose: boolean; created_at: string; last_used_at: string | null }>(sql`select k.id, a.name as client, u.full_name as user, k.can_propose, k.created_at, k.last_used_at from ai_connections k join ai_clients a on a.id = k.client_id join users u on u.id = k.user_id
        where k.organization_id = ${c.organizationId} and k.revoked_at is null and k.access_hash is not null and k.expires_at > now() ${all ? sql`` : sql`and k.user_id = ${c.userId}`} order by k.created_at desc`);
      return { ...company!, url: resource, connections: connections.map((k) => ({ id: k.id, client: k.client, user: k.user, canPropose: k.can_propose, createdAt: k.created_at, lastUsedAt: k.last_used_at })) };
    });
  });
  app.put('/api/ai', async (req, reply) => {
    const c = await requireOrg(s, req, reply, (r) => r === 'admin');
    const b = z.object({ enabled: z.boolean(), shareNames: z.boolean() }).parse(req.body);
    await inOrg(s, c, async (tx) => {
      await tx.update(companies).set({ aiEnabled: b.enabled, aiShareNames: b.shareNames }).where(eq(companies.id, c.companyId));
      // Couper l'accès coupe aussi les connexions existantes.
      if (!b.enabled) await tx.execute(sql`update ai_connections set revoked_at = now() where organization_id = ${c.organizationId} and revoked_at is null`);
      await audit(tx, c, 'update', 'ai_settings');
    });
    return { ok: true };
  });
  app.post('/api/ai/connections/:id/revoke', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = idParam.parse(req.params);
    const done = await inOrg(s, c, (tx) => tx.execute(sql`update ai_connections set revoked_at = now() where id = ${id}::uuid and organization_id = ${c.organizationId} and revoked_at is null ${c.role === 'admin' ? sql`` : sql`and user_id = ${c.userId}`} returning id`));
    if (!done.length) throw notFound();
    return { ok: true };
  });

  /** Une personne limitée à des sites ne voit et ne décide que pour ceux où elle peut écrire, plus ses propres propositions. */
  const mine = (c: OrgContext) => {
    if (c.scope === 'all') return sql`true`;
    const ids = [...c.grants].filter(([, p]) => p === 'write').map(([id]) => sql`${id}::uuid`);
    return sql`(p.site_id in (${ids.length ? sql.join(ids, sql`, `) : sql`null`}) or (p.site_id is null and p.user_id = ${c.userId}))`;
  };
  /* ---- Propositions : rien n'est créé sans la décision d'une personne ---- */
  app.get('/api/proposals', async (req, reply) => {
    const c = await requireOrg(s, req, reply, (r) => r === 'admin' || r === 'editor');
    const rows = await inOrg(s, c, (tx) => tx.execute<{ id: string; kind: string; payload: Record<string, unknown>; source: string | null; created_at: string; user: string }>(sql`select p.id, p.kind, p.payload, p.source, p.created_at, u.full_name as user from proposals p join users u on u.id = p.user_id where p.company_id = ${c.companyId} and p.status = 'to_sort' and ${mine(c)} order by p.created_at desc limit 200`));
    return rows.map((r) => ({ id: r.id, kind: r.kind, payload: r.payload, source: r.source, createdAt: r.created_at, user: r.user }));
  });
  app.post('/api/proposals/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply, (r) => r === 'admin' || r === 'editor');
    const { id } = idParam.parse(req.params);
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    await inOrg(s, c, async (tx) => {
      const [p] = await tx.execute<{ kind: string; payload: Record<string, unknown> }>(sql`select p.kind, p.payload from proposals p where p.id = ${id}::uuid and p.company_id = ${c.companyId} and p.status = 'to_sort' and ${mine(c)} for update`);
      if (!p) throw notFound();
      if (accept) {
        const note = `Proposé par une IA, validé par ${c.session.user.fullName}.`;
        const payload = p.payload;
        // Même chemin et mêmes contrôles qu'une saisie dans l'app.
        if (p.kind === 'visit_summary') await applyMutation(tx, c, null, { entity: 'visits', rowId: String(payload.visitId), base: null, op: 'write', changes: { summary: `${String(payload.summary)}\n\n(${note})` } });
        else if (p.kind === 'finding') await applyMutation(tx, c, null, { entity: 'findings', rowId: crypto.randomUUID(), base: null, op: 'write', changes: { visitId: payload.visitId, title: payload.title, description: [payload.description, `(${note})`].filter(Boolean).join('\n\n'), severity: payload.severity, codeBooks: payload.codeBooks ?? [], legalRefCode: payload.legalRefCode ?? null, status: 'open' } });
        else if (p.kind === 'action') await applyMutation(tx, c, null, { entity: 'actions', rowId: crypto.randomUUID(), base: null, op: 'write', changes: { siteId: payload.siteId ?? null, findingId: payload.findingId ?? null, title: payload.title, description: [payload.description, `(${note})`].filter(Boolean).join('\n\n'), dueDate: payload.dueDate ?? null, priority: payload.priority ?? 'medium', codeBooks: payload.codeBooks ?? [], status: 'open' } });
        else throw new AppError(400, 'invalid_input');
      }
      await tx.execute(sql`update proposals set status = ${accept ? 'accepted' : 'rejected'}, resolved_by = ${c.userId}, resolved_at = now() where id = ${id}::uuid`);
    });
    return { ok: true };
  });
}

const sha256b64 = (v: string) => Buffer.from(sha256(v), 'hex').toString('base64url');

/** Outils offerts à l'IA. Lecture seule, plus trois propositions si la personne l'a permis. Jamais : valider, signer, envoyer, clôturer, supprimer. */
function buildServer(s: Services, who: { c: OrgContext; connectionId: string; canPropose: boolean; shareNames: boolean }) {
  const { c } = who;
  const server = new McpServer({ name: 'preveo', version: '1.0.0' }, { instructions: "Données de prévention d'une entreprise belge (Code du bien-être au travail). Vous pouvez lire et proposer ; une personne valide tout dans Prévéo. Ne citez que les articles et liens renvoyés par les outils." });
  const text = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 1) }] });
  /** Une seule lecture par outil, avec les droits de la personne et une trace dans le journal. */
  const read = async <T>(tool: string, run: (tx: Parameters<Parameters<typeof inOrg>[2]>[0], v: ReturnType<typeof visibility>, names: (id: string | null | undefined, free?: string | null) => string | null) => Promise<T>) => inOrg(s, c, async (tx) => {
    const v = visibility(c, await managedUsers(tx, c), -1);
    const people = new Map<string, string>();
    const known = new Map((await tx.execute<{ id: string; full_name: string }>(sql`select u.id, u.full_name from users u join organization_members m on m.user_id = u.id where m.organization_id = ${c.organizationId}`)).map((u) => [u.id, u.full_name]));
    // Sans accord de l'administrateur, l'IA ne voit que « Personne 1 », « Personne 2 »…
    const names = (id: string | null | undefined, free?: string | null) => {
      const key = id ?? (free ? `libre:${free}` : null);
      if (!key) return null;
      if (who.shareNames) return (id && known.get(id)) ?? free ?? null;
      if (!people.has(key)) people.set(key, `Personne ${people.size + 1}`);
      return people.get(key)!;
    };
    await audit(tx, c, 'read', `mcp:${tool}`, who.connectionId);
    return run(tx, v, names);
  });
  const live = sql`and t.deleted_at is null`;
  const siteNames = async (tx: Parameters<Parameters<typeof inOrg>[2]>[0]) => new Map((await tx.select({ id: sites.id, name: sites.name }).from(sites).where(isNull(sites.deletedAt))).filter((x) => c.scope === 'all' || c.grants.has(x.id)).map((x) => [x.id, x.name]));
  const ro = { readOnlyHint: true, openWorldHint: false };

  server.registerTool('company_profile', { title: "Profil de l'entreprise", description: "Groupe, effectif, organe de concertation, SEPP. Données saisies, jamais déduites.", annotations: ro }, async () => text(await read('company_profile', async (tx) => {
    const [x] = await tx.select({ name: companies.name, groupCode: companies.groupCode, employeeCount: companies.employeeCount, consultationBody: companies.consultationBody, sector: companies.sector, seppName: companies.seppName, seppTariffGroup: companies.seppTariffGroup }).from(companies).where(eq(companies.id, c.companyId));
    return { ...x, sites: [...(await siteNames(tx)).entries()].map(([id, name]) => ({ id, name })) };
  })));

  server.registerTool('list_visits', { title: 'Visites', description: 'Visites et rapports, du plus récent au plus ancien.', inputSchema: { siteId: z.uuid().optional(), limit: z.number().int().min(1).max(100).default(30) }, annotations: ro }, async ({ siteId, limit }) => text(await read('list_visits', async (tx, v, names) => {
    const s2 = await siteNames(tx);
    const rows = await selectRows(tx, 'visits', sql`${v.visits} ${live} ${siteId ? sql`and t.site_id = ${siteId}::uuid` : sql``}`, sql`order by t.visited_at desc limit ${limit}`);
    return rows.map((x) => ({ id: x.id, site: s2.get(x.siteId), kind: x.visitKind, date: x.visitedAt.slice(0, 10), status: x.status, author: names(x.inspectorUserId, x.importedAuthorName), codeBooks: x.codeBooks }));
  })));

  server.registerTool('get_visit', { title: 'Détail d’une visite', description: 'Checklist, constats et résumé. Les photos ne sont jamais transmises.', inputSchema: { visitId: z.uuid() }, annotations: ro }, async ({ visitId }) => text(await read('get_visit', async (tx, v, names) => {
    const [x] = await selectRows(tx, 'visits', sql`${v.visits} ${live} and t.id = ${visitId}::uuid`);
    if (!x) throw notFound();
    const findings = await selectRows(tx, 'findings', sql`${v.findings} ${live} and t.visit_id = ${visitId}::uuid`);
    return { id: x.id, site: (await siteNames(tx)).get(x.siteId), kind: x.visitKind, date: x.visitedAt.slice(0, 10), status: x.status, author: names(x.inspectorUserId, x.importedAuthorName), summary: x.summary,
      checklist: x.checklistSnapshot.map((i) => ({ point: i.label, answer: x.checklistAnswers[i.key] ?? null, codeBooks: i.codeBooks })),
      findings: findings.map((f) => ({ id: f.id, title: f.title, description: f.description, severity: f.severity, codeBooks: f.codeBooks, legalRef: f.legalRefCode, status: f.status })) };
  })));

  server.registerTool('list_actions', { title: 'Actions', description: 'Actions de prévention, avec échéance et état. « late » : seulement celles en retard.', inputSchema: { open: z.boolean().default(true), late: z.boolean().default(false), siteId: z.uuid().optional() }, annotations: ro }, async ({ open, late, siteId }) => text(await read('list_actions', async (tx, v, names) => {
    const s2 = await siteNames(tx), today = new Date().toISOString().slice(0, 10);
    const rows = await selectRows(tx, 'actions', sql`${v.actions} ${live} ${open ? sql`and t.status in ('open','in_progress')` : sql``} ${late ? sql`and t.due_date < ${today}` : sql``} ${siteId ? sql`and t.site_id = ${siteId}::uuid` : sql``}`, sql`order by t.due_date nulls last limit 200`);
    return rows.map((a) => ({ id: a.id, title: a.title, description: a.description, site: a.siteId ? s2.get(a.siteId) : null, assignee: names(a.assigneeUserId, a.assigneeName), dueDate: a.dueDate, priority: a.priority, status: a.status, codeBooks: a.codeBooks }));
  })));

  server.registerTool('list_deadlines', { title: 'Échéances', description: 'Échéances légales et contrôles des inventaires. Une date absente reste « à compléter » : ne pas en inventer.', annotations: ro }, async () => text(await read('list_deadlines', async (tx, v) => {
    const s2 = await siteNames(tx), today = new Date().toISOString().slice(0, 10);
    const all = <K extends keyof Tables>(k: K) => selectRows(tx, k, sql`${(v as Record<string, ReturnType<typeof sql>>)[k]} ${live}`);
    const [company] = await tx.select().from(companies).where(eq(companies.id, c.companyId));
    const list = deadlines({ company: company!, sites: [...s2.keys()].map((id) => ({ id })), visits: await all('visits'), deadlineSettings: await all('deadlineSettings'), legalDeadlines: await all('legalDeadlines') }, today);
    const controls = controlRows({ inventoryItems: await all('inventoryItems'), inventoryTypes: await all('inventoryTypes'), controlSchedules: await all('controlSchedules'), inspections: await all('inspections'), inspectionLines: await all('inspectionLines'), chemicalDetails: await all('chemicalDetails') }, today);
    return {
      deadlines: list.map((d) => ({ type: d.type, label: d.label, site: d.siteId ? s2.get(d.siteId) : null, dueDate: d.dueDate, missing: d.missing, legalRef: d.ref })),
      controls: controls.filter((x) => x.state !== 'up_to_date').map((x) => ({ inventory: x.type.label, item: [x.item.internalNumber, x.item.label].filter(Boolean).join(' '), control: x.schedule?.label ?? null, nextDueOn: x.nextDueOn, state: x.state })),
    };
  })));

  server.registerTool('legal_reference', { title: 'Source officielle', description: "Lien officiel vérifié vers le texte d'un article (ex. III.1-12, RGPT-281). Seule source de liens autorisée.", inputSchema: { code: z.string().max(40) }, annotations: ro }, async ({ code }) => text(await read('legal_reference', async () => resolveLegalRef(code))));

  if (who.canPropose) {
    const proposeOpts = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
    const propose = (kind: string, siteId: string | null, payload: Record<string, unknown>, source?: string) => inOrg(s, c, async (tx) => {
      const id = await insertRow(tx, c, 'proposals', { siteId, userId: c.userId, connectionId: who.connectionId, kind, payload, source: source ?? null, status: 'to_sort' });
      await audit(tx, c, 'create', `mcp:propose_${kind}`, id);
      return { proposalId: id, status: 'À valider dans Prévéo par une personne' };
    });
    const visible = async (visitId: string) => {
      const x = await inOrg(s, c, async (tx) => (await selectRows(tx, 'visits', sql`${visibility(c, await managedUsers(tx, c), -1).visits} ${live} and t.id = ${visitId}::uuid`))[0]);
      if (!x) throw notFound();
      if (x.status !== 'draft' || !(c.scope === 'all' || c.grants.get(x.siteId) === 'write')) throw forbidden();
      return x;
    };
    server.registerTool('propose_finding', { title: 'Proposer un constat', description: 'Propose un constat pour une visite en cours. Une personne le relit et le valide.', inputSchema: { visitId: z.uuid(), title: z.string().min(1).max(300), description: z.string().max(5000).optional(), severity: z.enum(SEVERITIES), codeBooks: z.array(z.enum(CODE_BOOKS)).max(10).default([]), legalRefCode: z.string().max(60).optional(), source: z.string().max(500).optional() }, annotations: proposeOpts },
      async (a) => { const x = await visible(a.visitId); return text(await propose('finding', x.siteId, { visitId: a.visitId, title: a.title, description: a.description ?? null, severity: a.severity, codeBooks: a.codeBooks, legalRefCode: a.legalRefCode ?? null }, a.source)); });
    server.registerTool('propose_action', { title: 'Proposer une action', description: 'Propose une action de prévention. Une personne la relit, la confie et la valide.', inputSchema: { title: z.string().min(1).max(300), description: z.string().max(5000).optional(), siteId: z.uuid().optional(), findingId: z.uuid().optional(), dueDate: z.iso.date().optional(), priority: z.enum(PRIORITIES).default('medium'), codeBooks: z.array(z.enum(CODE_BOOKS)).max(10).default([]), source: z.string().max(500).optional() }, annotations: proposeOpts },
      async (a) => { if (a.siteId && !(c.scope === 'all' || c.grants.get(a.siteId) === 'write')) throw forbidden(); return text(await propose('action', a.siteId ?? null, { title: a.title, description: a.description ?? null, siteId: a.siteId ?? null, findingId: a.findingId ?? null, dueDate: a.dueDate ?? null, priority: a.priority, codeBooks: a.codeBooks }, a.source)); });
    server.registerTool('propose_visit_summary', { title: 'Proposer un résumé de visite', description: "Propose le résumé d'une visite en cours, à valider par une personne.", inputSchema: { visitId: z.uuid(), summary: z.string().min(1).max(10_000) }, annotations: proposeOpts },
      async (a) => { const x = await visible(a.visitId); return text(await propose('visit_summary', x.siteId, { visitId: a.visitId, summary: a.summary })); });
  }
  return server;
}
