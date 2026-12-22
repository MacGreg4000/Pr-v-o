import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { assertRestrictedRole, connect } from './db/client.ts';
import { createMailer } from './lib/mailer.ts';
import { createPusher } from './lib/push.ts';
import { startReminders } from './lib/reminders.ts';
import { diskStorage } from './lib/storage.ts';

const config = loadConfig();
const { db, close } = connect(config.databaseUrl);
await assertRestrictedRole(db);
const mailer = createMailer(config, (message) => console.log(message));
const services = { config, db, mailer, storage: diskStorage(config.mediaDir), push: createPusher(config) };
const app = await buildApp(services, { logger: true });
const stopReminders = startReminders(services, (e, message) => app.log.error(e, message));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => { stopReminders(); await app.close(); await close(); process.exit(0); });
await app.listen({ port: config.port, host: '0.0.0.0' });
