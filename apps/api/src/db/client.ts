import { type AnyColumn, sql } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export function connect(url: string, max = 10) {
  const client = postgres(url, { max, onnotice: () => {} });
  return { db: drizzle(client, { schema }), close: () => client.end({ timeout: 5 }) };
}

/** Transaction limitée à un utilisateur et à une organisation : le RLS filtre d'après ce contexte. */
export function withContext<T>(db: Db, ctx: { userId?: string; organizationId?: string }, run: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${ctx.userId ?? ''}, true), set_config('app.organization_id', ${ctx.organizationId ?? ''}, true)`);
    return run(tx);
  });
}

/** Refuse de démarrer avec un compte qui contourne l'isolation entre entreprises. */
export async function assertRestrictedRole(db: Db) {
  const [row] = await db.execute<{ unsafe: boolean }>(
    sql`select (rolsuper or rolbypassrls) as unsafe from pg_roles where rolname = current_user`);
  if (!row || row.unsafe) throw new Error("DATABASE_URL utilise un compte qui contourne l'isolation (RLS). Utiliser preveo_app.");
}

/** Code d'erreur PostgreSQL, que Drizzle range dans « cause ». */
export function pgCode(e: unknown): string | undefined {
  for (let x = e as { code?: unknown; cause?: unknown } | undefined; x; x = x.cause as typeof x)
    if (typeof x.code === 'string') return x.code;
  return undefined;
}

/** Tri alphabétique français : « Écriture » avant « Lecture ». */
export const byName = (column: AnyColumn) => sql`${column} collate "fr-x-icu"`;
