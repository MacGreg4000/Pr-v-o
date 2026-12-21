import { randomUUID } from 'node:crypto';
import { type Db, withContext } from './client.ts';
import { companies, organizationMembers, organizations, orgUnits, syncCounters } from './schema.ts';

/** Crée l'entreprise abonnée, son entité et sa hiérarchie de départ : Direction, puis SIPP juste en dessous (art. II.1-15). */
export async function createOrganization(db: Db, input: { name: string; adminUserId: string }) {
  const organizationId = randomUUID();
  return withContext(db, { userId: input.adminUserId, organizationId }, async (tx) => {
    await tx.insert(organizations).values({ id: organizationId, name: input.name });
    await tx.insert(syncCounters).values({ organizationId });
    await tx.insert(organizationMembers).values({ organizationId, userId: input.adminUserId, role: 'admin', scope: 'all' });
    const [company] = await tx.insert(companies).values({ organizationId, name: input.name, escalateAfterDays: 7 }).returning({ id: companies.id });
    const base = { organizationId, companyId: company!.id };
    const [root] = await tx.insert(orgUnits).values({ ...base, name: 'Direction', kind: 'management' }).returning({ id: orgUnits.id });
    const [sipp] = await tx.insert(orgUnits).values({ ...base, name: 'SIPP', kind: 'sipp', parentId: root!.id }).returning({ id: orgUnits.id });
    return { ...base, rootId: root!.id, sippId: sipp!.id };
  });
}
