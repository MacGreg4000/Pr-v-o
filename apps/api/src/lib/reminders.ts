import { type Action, addDays, controlRows, daysBetween, type Deadline, deadlines, type EntityName, isoDay } from '@preveo/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { type Tx, withContext } from '../db/client.ts';
import { companies, organizationMembers, organizations, orgUnitMembers, orgUnits, sites, users } from '../db/schema.ts';
import { contextFor, inOrg, type OrgContext, type Services, type Session } from './context.ts';
import type { Mail } from './mailer.ts';
import { deliver, forgetOld, frenchDay as day, type Notice, store } from './notifications.ts';
import { selectRows } from './rows.ts';
import { managedUsers, visibility, writesSite } from './sync.ts';

/** Une action est rappelée 7 jours avant sa date, dès qu'elle est en retard, puis chaque lundi tant qu'elle le reste. */
const SOON_DAYS = 7;
const MAX_LINES = 10;
const DEADLINE_LABELS: Record<Deadline['type'], string> = {
  ANNUAL_WORKPLACE_SURVEY: 'Enquête annuelle approfondie', SITE_VISIT: 'Visite des lieux de travail', SEPP_FIRST_VISIT: 'Première visite du SEPP', SEPP_PERIODIC_VISIT: 'Visite périodique du SEPP',
  SIPP_PERIODIC_REPORT: 'Rapport périodique du SIPP', SIPP_ANNUAL_REPORT: 'Rapport annuel du SIPP', PAA_SUBMISSION: "Plan d'action annuel à soumettre", PGP_RENEWAL: 'Plan global de prévention à renouveler', EVACUATION_DRILL: "Exercice d'évacuation", OTHER: 'Autre échéance',
};
const CONTROL_STATE: Record<string, string> = { overdue: 'en retard', failed: 'refusé', never_done: 'jamais contrôlé', due_soon: 'bientôt' };

/** « key » : la raison d'écrire. Déjà envoyée, elle n'est plus une nouveauté ; la ligne reste dans le résumé suivant. */
type Line = { key: string; text: string; detail: string; late: boolean };
export type Digest = { recipient: string; to: string; name: string; member: boolean; sections: { title: string; path: string; lines: Line[] }[] };
type Person = { userId: string; email: string; fullName: string; role: OrgContext['role']; scope: OrgContext['scope']; reminders: boolean };

const monday = (today: string) => addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
const moment = (late: boolean, today: string) => (late ? `retard-${monday(today)}` : 'bientot');

/** Responsables au-dessus d'une personne, du plus proche au plus haut. */
export function chainOf(userId: string, units: { id: string; parentId: string | null; managerUserId: string | null }[], members: { unitId: string; userId: string }[]) {
  const byId = new Map(units.map((u) => [u.id, u]));
  const start = members.find((m) => m.userId === userId)?.unitId ?? units.find((u) => u.managerUserId === userId)?.id;
  const chain: string[] = [];
  const seen = new Set<string>();
  for (let u = start ? byId.get(start) : undefined; u && !seen.has(u.id); u = u.parentId ? byId.get(u.parentId) : undefined) {
    seen.add(u.id);
    if (u.managerUserId && u.managerUserId !== userId && !chain.includes(u.managerUserId)) chain.push(u.managerUserId);
  }
  return chain;
}

/** Ce que chacun doit savoir aujourd'hui, sans rien envoyer ni noter. */
export async function digests(s: Services, organizationId: string, today: string, { only, everyone }: { only?: string; everyone?: boolean } = {}): Promise<Digest[]> {
  const base = await withContext(s.db, { organizationId }, async (tx) => {
    const [company] = await tx.select().from(companies).where(isNull(companies.deletedAt)).limit(1);
    const [organization] = await tx.select().from(organizations).where(eq(organizations.id, organizationId));
    const people: Person[] = await tx.select({ userId: users.id, email: users.email, fullName: users.fullName, role: organizationMembers.role, scope: organizationMembers.scope, reminders: organizationMembers.reminders })
      .from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), isNull(organizationMembers.revokedAt), eq(users.isActive, true), isNull(users.deletedAt)));
    return {
      company, organization, people,
      actions: company ? await selectRows(tx, 'actions', sql`t.company_id = ${company.id} and t.deleted_at is null and t.status in ('open', 'in_progress') and t.due_date is not null`) : [],
      sites: await tx.select({ id: sites.id, name: sites.name }).from(sites).where(isNull(sites.deletedAt)),
      units: await tx.select({ id: orgUnits.id, parentId: orgUnits.parentId, managerUserId: orgUnits.managerUserId }).from(orgUnits).where(isNull(orgUnits.deletedAt)),
      unitMembers: await tx.select({ unitId: orgUnitMembers.unitId, userId: orgUnitMembers.userId }).from(orgUnitMembers).where(isNull(orgUnitMembers.deletedAt)),
    };
  });
  const { company, organization, people } = base;
  if (!company || !organization) return [];
  const siteName = new Map(base.sites.map((x) => [x.id, x.name]));
  const active = new Map(people.map((p) => [p.userId, p]));
  const due = base.actions.filter((a) => a.dueDate! <= addDays(today, SOON_DAYS)).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const line = (a: Action, prefix = '', who = false): Line => ({
    key: `${prefix}action/${a.id}/${a.dueDate}/${moment(a.dueDate! < today, today)}`, late: a.dueDate! < today, text: a.title,
    detail: [a.siteId && siteName.get(a.siteId), who && (active.get(a.assigneeUserId ?? '')?.fullName ?? a.assigneeName ?? 'sans responsable'), `${a.dueDate! < today ? 'prévue pour le' : 'pour le'} ${day(a.dueDate!)}`].filter(Boolean).join(' · '),
  });

  // Une action trop en retard remonte d'un responsable à chaque délai écoulé, une seule fois par niveau.
  const raised = new Map<string, Line[]>();
  const step = company.escalateAfterDays;
  if (step) for (const a of due) {
    if (!a.assigneeUserId) continue;
    const chain = chainOf(a.assigneeUserId, base.units, base.unitMembers);
    const levels = Math.floor(daysBetween(a.dueDate!, today) / step);
    for (const boss of chain.slice(0, Math.max(0, levels))) raised.set(boss, [...(raised.get(boss) ?? []), { ...line(a, '', true), key: `remontee/${a.id}/${a.dueDate}` }]);
  }

  const out: Digest[] = [];
  for (const p of people) {
    if (only ? p.userId !== only : !everyone && !p.reminders) continue;
    const sections: Digest['sections'] = [{ title: 'Vos actions', path: '/actions?miennes', lines: due.filter((a) => a.assigneeUserId === p.userId).map((a) => line(a)) }];
    sections.push({ title: 'En retard dans vos équipes', path: '/actions', lines: raised.get(p.userId) ?? [] });
    if (p.role === 'admin' || p.role === 'editor') {
      const c = await contextFor(s, { user: { id: p.userId } } as Session, { id: organizationId, name: organization.name, role: p.role, scope: p.scope });
      // Personne d'autre ne sera prévenu pour ces actions : le SIPP doit les voir.
      const orphans = due.filter((a) => !active.has(a.assigneeUserId ?? '') && writesSite(c, a.siteId));
      sections.push({ title: 'Actions confiées à une personne sans compte, ou à personne', path: '/actions', lines: orphans.map((a) => line(a, 'sipp-', true)) });
      sections.push(...await inOrg(s, c, (tx) => sippSections(tx, c, company, siteName, today)));
    }
    out.push({ recipient: p.userId, to: p.email, name: p.fullName, member: true, sections: sections.filter((x) => x.lines.length) });
  }
  if (company.remindersExternal && !only) {
    const known = new Set(people.map((p) => p.email.toLowerCase()));
    const byEmail = Map.groupBy(due.filter((a) => !a.assigneeUserId && a.assigneeEmail && !known.has(a.assigneeEmail.toLowerCase())), (a) => a.assigneeEmail!.toLowerCase());
    for (const [to, list] of byEmail) out.push({ recipient: to, to, name: list[0]!.assigneeName ?? '', member: false, sections: [{ title: 'Vos actions', path: '', lines: list.map((a) => line(a)) }] });
  }
  return out.filter((d) => d.sections.length);
}

/** Échéances de l'entreprise et contrôles, limités à ce que la personne a le droit de voir. */
async function sippSections(tx: Tx, c: OrgContext, company: typeof companies.$inferSelect, siteName: Map<string, string>, today: string): Promise<Digest['sections']> {
  const v = visibility(c, await managedUsers(tx, c), -1);
  const all = <K extends EntityName>(k: K) => selectRows(tx, k, sql`${v[k]} and t.deleted_at is null`);
  const seen = [...siteName.keys()].filter((id) => c.scope === 'all' || c.grants.has(id));
  const list = deadlines({ company, sites: seen.map((id) => ({ id })), visits: await all('visits'), deadlineSettings: await all('deadlineSettings'), legalDeadlines: await all('legalDeadlines') }, today)
    .filter((d) => d.dueDate && d.dueDate <= addDays(today, d.reminderDays));
  const controls = controlRows({ inventoryItems: await all('inventoryItems'), inventoryTypes: await all('inventoryTypes'), controlSchedules: await all('controlSchedules'), inspections: await all('inspections'), inspectionLines: await all('inspectionLines'), chemicalDetails: await all('chemicalDetails') }, today)
    .filter((x) => x.state in CONTROL_STATE);
  return [
    { title: 'Échéances', path: '/echeances', lines: list.map((d) => ({ key: `echeance/${d.key}/${d.dueDate}/${moment(d.dueDate! < today, today)}`, late: d.dueDate! < today, text: d.label ?? DEADLINE_LABELS[d.type], detail: [d.siteId && siteName.get(d.siteId), `pour le ${day(d.dueDate!)}`].filter(Boolean).join(' · ') })) },
    { title: 'Contrôles', path: '/echeances?controles', lines: controls.map((x) => ({ key: `controle/${x.key}/${x.state}/${x.nextDueOn ?? ''}/${moment(x.state === 'overdue' || x.state === 'failed', today)}`, late: x.state === 'overdue' || x.state === 'failed', text: [x.item.internalNumber, x.item.label].filter(Boolean).join(' · '), detail: [x.schedule?.label, x.item.siteId && siteName.get(x.item.siteId), CONTROL_STATE[x.state], x.nextDueOn && `pour le ${day(x.nextDueOn)}`].filter(Boolean).join(' · ') })) },
  ];
}

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function reminderMail(d: Digest, company: { name: string; brandColor: string | null }, origin: string): Mail {
  const lines = d.sections.flatMap((x) => x.lines), late = lines.filter((l) => l.late).length;
  const count = `${lines.length} point${lines.length > 1 ? 's' : ''} à suivre`;
  const subject = `Prévention : ${count}${late ? `, dont ${late} en retard` : ''}`;
  const hello = d.name ? `Bonjour ${d.name},` : 'Bonjour,';
  const intro = `Voici ce qui vous attend chez ${company.name}.`;
  const foot = d.member ? `Pour ne plus recevoir ces rappels : ${origin}/compte` : `Ces actions vous ont été confiées par ${company.name}. Une erreur ? Répondez à la personne qui vous suit dans cette entreprise.`;
  const more = (n: number) => (n > MAX_LINES ? `et ${n - MAX_LINES} autre${n - MAX_LINES > 1 ? 's' : ''}` : '');
  const text = [hello, '', intro, ...d.sections.flatMap((x) => ['', x.title.toUpperCase(), ...x.lines.slice(0, MAX_LINES).map((l) => `- ${l.late ? '[EN RETARD] ' : ''}${l.text} (${l.detail})`), ...(more(x.lines.length) ? [more(x.lines.length)] : []), ...(x.path ? [`${origin}${x.path}`] : [])]), '', foot].join('\n');
  const color = company.brandColor ?? '#0b827a', td = 'padding:10px 0;border-bottom:1px solid #e5e7eb';
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f3f4f6;font-family:Arial,sans-serif;color:#111827;font-size:15px;line-height:1.5">
<table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-top:4px solid ${color}"><tr><td style="padding:24px">
<p style="margin:0 0 4px;font-size:18px;font-weight:bold">${escape(hello)}</p><p style="margin:0">${escape(intro)}</p>
${d.sections.map((x) => `<h2 style="margin:28px 0 4px;font-size:16px">${escape(x.title)}</h2><table role="presentation" width="100%" style="border-collapse:collapse">${x.lines.slice(0, MAX_LINES).map((l) => `<tr><td style="${td}"><strong>${escape(l.text)}</strong><br><span style="color:#4b5563;font-size:13px">${l.late ? '<strong style="color:#b91c1c">En retard</strong> · ' : ''}${escape(l.detail)}</span></td></tr>`).join('')}</table>${more(x.lines.length) ? `<p style="margin:8px 0 0;color:#4b5563">${more(x.lines.length)}</p>` : ''}${x.path ? `<p style="margin:12px 0 0"><a href="${escape(origin + x.path)}" style="color:${color};font-weight:bold">Ouvrir dans l'app</a></p>` : ''}`).join('\n')}
<p style="margin:32px 0 0;color:#6b7280;font-size:12px">${d.member ? `<a href="${escape(origin)}/compte" style="color:#6b7280">Ne plus recevoir ces rappels</a>` : escape(foot)}</p>
</td></tr></table></body></html>`;
  return { to: d.to, subject, text, html };
}

/** Adresse refusée par le serveur d'e-mail : réessayer ne changera rien. */
const permanent = (e: unknown) => ((e as { responseCode?: number }).responseCode ?? 0) >= 500 && (e as { command?: string }).command === 'RCPT TO';

/**
 * Passage du jour pour une entreprise. Les raisons sont notées avant l'envoi : deux serveurs ne peuvent pas écrire deux fois.
 * Si l'envoi échoue, elles sont effacées et le passage suivant réessaie.
 */
export async function remind(s: Services, organizationId: string, today: string, log: (e: unknown, m: string) => void) {
  const claim = (recipient: string, keys: string[]) => withContext(s.db, { organizationId }, (tx) => tx.execute<{ key: string }>(sql`insert into reminders_sent (organization_id, recipient, key)
    select ${organizationId}::uuid, ${recipient}, k from jsonb_array_elements_text(${JSON.stringify(keys)}::text::jsonb) k on conflict do nothing returning key`)).then((r) => r.map((x) => x.key));
  const release = (recipient: string, keys: string[]) => withContext(s.db, { organizationId }, (tx) => tx.execute(sql`delete from reminders_sent where organization_id = ${organizationId}::uuid and recipient = ${recipient} and key in (select jsonb_array_elements_text(${JSON.stringify(keys)}::text::jsonb))`));
  const run = `passage/${today}`;
  if (!(await claim('', [run])).length) return { sent: 0, failed: 0 };
  let sent = 0, failed = 0;
  try {
    const list = await digests(s, organizationId, today);
    const company = await withContext(s.db, { organizationId }, async (tx) => (await tx.select({ name: companies.name, brandColor: companies.brandColor }).from(companies).where(isNull(companies.deletedAt)).limit(1))[0]!);
    for (const d of list) {
      const fresh = await claim(d.recipient, [...new Set(d.sections.flatMap((x) => x.lines.map((l) => l.key)))]);
      // Rien de nouveau : pas d'e-mail. Un rappel quotidien identique finit ignoré.
      if (!fresh.length) continue;
      try { await s.mailer.send(reminderMail(d, company, s.config.origin)); sent++; }
      catch (e) { log(e, 'Rappel non envoyé'); if (!permanent(e)) { failed++; await release(d.recipient, fresh); } }
    }
  } catch (e) { failed++; log(e, 'Rappels interrompus'); }
  if (failed) await release('', [run]);
  return { sent, failed };
}

/** Même contenu dans la clochette, une ligne par rubrique qui a du nouveau. Ne dépend pas des e-mails. */
export async function notifyDay(s: Services, organizationId: string, today: string, log: (e: unknown, m: string) => void) {
  const [done] = await withContext(s.db, { organizationId }, (tx) => tx.execute(sql`select 1 from reminders_sent where recipient = 'app' and key = ${`passage/${today}`}`));
  if (done) return;
  const list = await digests(s, organizationId, today, { everyone: true });
  const stored = await withContext(s.db, { organizationId }, async (tx) => {
    const claim = async (recipient: string, keys: string[]) => new Set((await tx.execute<{ key: string }>(sql`insert into reminders_sent (organization_id, recipient, key)
      select ${organizationId}::uuid, ${recipient}, k from jsonb_array_elements_text(${JSON.stringify(keys)}::text::jsonb) k on conflict do nothing returning key`)).map((r) => r.key));
    if (!(await claim('app', [`passage/${today}`])).size) return [];
    await forgetOld(tx);
    const notices: Notice[] = [];
    for (const d of list.filter((x) => x.member)) for (const x of d.sections) {
      const keys = await claim(`app/${d.recipient}`, x.lines.map((l) => l.key));
      const fresh = x.lines.filter((l) => keys.has(l.key)), late = fresh.filter((l) => l.late).length;
      if (!fresh.length) continue;
      notices.push({ userId: d.recipient, title: x.title, path: x.path, detail: fresh.length === 1 ? `${late ? 'En retard : ' : ''}${fresh[0]!.text} · ${fresh[0]!.detail}` : `${fresh.length} points à suivre${late ? `, dont ${late} en retard` : ''}` });
    }
    return store(tx, organizationId, notices);
  });
  await deliver(s, organizationId, stored, log);
}

/** Essai demandé par un administrateur, envoyé à lui seul. Rien n'est noté : le vrai passage aura lieu normalement. */
export async function sendTest(s: Services, c: OrgContext) {
  const [d] = await digests(s, c.organizationId, isoDay(new Date()), { only: c.userId });
  const company = await inOrg(s, c, async (tx) => (await tx.select({ name: companies.name, brandColor: companies.brandColor }).from(companies).where(eq(companies.id, c.companyId)))[0]!);
  const { email, fullName } = c.session.user;
  await s.mailer.send(d ? reminderMail(d, company, s.config.origin) : { to: email, subject: 'Prévention : essai réussi', text: `Bonjour ${fullName},\n\nLes e-mails partent bien. Vous n'avez rien à suivre pour le moment.\n\n${s.config.origin}` });
}

/** Du lundi au vendredi, à partir de l'heure choisie. Après un échec, nouvel essai une heure plus tard. */
export async function remindDue(s: Services, now: Date, retry: Map<string, number>, log: (e: unknown, m: string) => void) {
  if (now.getHours() < (s.config.reminderHour ?? 7) || now.getDay() === 0 || now.getDay() === 6) return;
  const wait = (key: string) => (retry.get(key) ?? 0) > now.getTime();
  const later = (key: string) => retry.set(key, now.getTime() + 3_600_000);
  for (const { id } of await s.db.execute<{ id: string }>(sql`select id from active_organizations() as id`)) {
    const key = `app/${id}`;
    if (!wait(key)) await notifyDay(s, id, isoDay(now), log).catch((e) => { later(key); log(e, 'Notifications du jour interrompues'); });
  }
  if (!s.mailer.enabled) return;
  for (const { id } of await s.db.execute<{ id: string }>(sql`select id from organizations_to_remind() as id`)) {
    if (wait(id)) continue;
    const { failed } = await remind(s, id, isoDay(now), log);
    if (failed) later(id); else retry.delete(id);
  }
}
export function startReminders(s: Services, log: (e: unknown, m: string) => void) {
  const retry = new Map<string, number>();
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try { await remindDue(s, new Date(), retry, log); } catch (e) { log(e, 'Rappels interrompus'); } finally { busy = false; }
  };
  const timer = setInterval(() => void tick(), 10 * 60_000);
  const first = setTimeout(() => void tick(), 60_000);
  return () => { clearInterval(timer); clearTimeout(first); };
}
