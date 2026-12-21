import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { assertRestrictedRole, connect } from './db/client.ts';
import { createMailer } from './lib/mailer.ts';
import { diskStorage } from './lib/storage.ts';

const config = loadConfig();
const { db, close } = connect(config.databaseUrl);
await assertRestrictedRole(db);
const mailer = createMailer(config, (message) => console.log(message));
const app = await buildApp({ config, db, mailer, storage: diskStorage(config.mediaDir) }, { logger: true });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => { await app.close(); await close(); process.exit(0); });
await app.listen({ port: config.port, host: '0.0.0.0' });
