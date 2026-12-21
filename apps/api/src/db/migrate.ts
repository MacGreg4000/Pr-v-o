import { fileURLToPath } from 'node:url';
import { emailSchema, PASSWORD_MIN, passwordSchema } from '@preveo/shared';
import { count, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { z } from 'zod';
import { hashPassword } from '../lib/crypto.ts';
import { connect, type Db, withContext } from './client.ts';
import { createOrganization } from './create-organization.ts';
import { companies, organizationMembers, orgUnitMembers, orgUnits, sites, users } from './schema.ts';

export async function runMigrations(adminUrl: string, appPassword: string) {
  const { db, close } = connect(adminUrl, 1);
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
    const [row] = await db.execute<{ q: string }>(sql`select format('ALTER ROLE preveo_app LOGIN PASSWORD %L', ${appPassword}::text) as q`);
    await db.execute(sql.raw(row!.q));
  } finally { await close(); }
}

/** Première entreprise et son administrateur, une seule fois. */
export async function seedFirstOrganization(db: Db, env: NodeJS.ProcessEnv) {
  const [n] = await db.select({ n: count() }).from(users);
  if (n!.n > 0) return false;
  const parsed = z.object({ email: emailSchema, password: passwordSchema }).safeParse({ email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD });
  if (!parsed.success) {
    const wrong = parsed.error.issues.map((i) => (i.path[0] === 'email' ? "ADMIN_EMAIL n'est pas une adresse valable" : `ADMIN_PASSWORD doit compter de ${PASSWORD_MIN} à 200 caractères`));
    throw new Error(`À corriger dans .env : ${wrong.join(' ; ')}.`);
  }
  const { email, password } = parsed.data;
  const demo = env.APP_ENV === 'development' && env.SEED_DEMO === 'true';
  const passwordHash = await hashPassword(password);
  const [admin] = await db.insert(users).values({ email, passwordHash, fullName: env.ADMIN_NAME || 'Administrateur' }).returning({ id: users.id });
  const org = await createOrganization(db, { name: env.ORGANIZATION_NAME || 'Entreprise Exemple SRL', adminUserId: admin!.id });
  if (demo) await seedDemo(db, org, admin!.id, passwordHash);
  return true;
}

/** Personnes et sites fictifs, pour essayer la hiérarchie. Développement seulement. */
async function seedDemo(db: Db, org: Awaited<ReturnType<typeof createOrganization>>, adminId: string, passwordHash: string) {
  const { organizationId, companyId, rootId, sippId } = org;
  const base = { organizationId, companyId };
  const people = [
    ['sophie.v', 'Sophie V.', 'reader'], ['karim.b', 'Karim B.', 'editor'], ['marc.l', 'Marc L.', 'contributor'],
    ['nadia.k', 'Nadia K.', 'contributor'], ['tom.v', 'Tom V.', 'contributor'],
  ] as const;
  const rows = await db.insert(users).values(people.map((p) => ({ email: `${p[0]}@exemple.test`, fullName: p[1], passwordHash }))).returning({ id: users.id });
  const [sophie, karim, marc, nadia, tom] = rows.map((r) => r.id) as [string, string, string, string, string];
  await withContext(db, { userId: adminId, organizationId }, async (tx) => {
    await tx.insert(organizationMembers).values(people.map((p, i) => ({ organizationId, userId: rows[i]!.id, role: p[2], scope: 'all' as const })));
    await tx.update(companies).set({ bceNumber: '0000.000.000', street: "Rue de l'Exemple 1", postalCode: '1000', city: 'Bruxelles', email: 'info@exemple.test' });
    await tx.insert(sites).values([
      { ...base, name: 'Atelier Nord', siteType: 'atelier', postalCode: '1000', city: 'Bruxelles' },
      { ...base, name: 'Entrepôt Est', siteType: 'entrepot', postalCode: '4000', city: 'Liège' },
    ]);
    await tx.update(orgUnits).set({ managerUserId: sophie }).where(sql`id = ${rootId}`);
    await tx.update(orgUnits).set({ managerUserId: adminId }).where(sql`id = ${sippId}`);
    const [production] = await tx.insert(orgUnits).values({ ...base, name: 'Production', kind: 'department', parentId: rootId, managerUserId: marc }).returning({ id: orgUnits.id });
    const [cutting] = await tx.insert(orgUnits).values({ ...base, name: 'Équipe découpe', kind: 'team', parentId: production!.id }).returning({ id: orgUnits.id });
    await tx.insert(orgUnits).values({ ...base, name: 'Logistique', kind: 'department', parentId: rootId, managerUserId: tom });
    await tx.insert(orgUnitMembers).values([
      { ...base, unitId: sippId, userId: karim, jobTitle: 'Conseiller en prévention' },
      { ...base, unitId: cutting!.id, userId: nadia, jobTitle: 'Opératrice' },
    ]);
  });
}

if (import.meta.main ?? process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = process.env;
  if (!env.MIGRATION_DATABASE_URL || !env.APP_DB_PASSWORD || !env.DATABASE_URL) throw new Error('MIGRATION_DATABASE_URL, APP_DB_PASSWORD et DATABASE_URL sont obligatoires.');
  await runMigrations(env.MIGRATION_DATABASE_URL, env.APP_DB_PASSWORD);
  const { db, close } = connect(env.DATABASE_URL, 1);
  const created = await seedFirstOrganization(db, env);
  await close();
  console.log(created ? 'Base prête, première entreprise créée.' : 'Base à jour.');
}
