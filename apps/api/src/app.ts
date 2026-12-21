import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { sql } from 'drizzle-orm';
import Fastify from 'fastify';
import { ZodError } from 'zod';
import type { Services } from './lib/context.ts';
import { AppError } from './lib/errors.ts';
import { authRoutes } from './routes/auth.ts';
import { companyRoutes } from './routes/company.ts';
import { memberRoutes } from './routes/members.ts';

export async function buildApp(s: Services, options: { logger?: boolean } = {}) {
  const app = Fastify({
    logger: options.logger ?? false, bodyLimit: 256 * 1024,
    // Seul le relais Nginx du réseau Docker peut indiquer l'adresse du visiteur.
    trustProxy: 'loopback, uniquelocal',
  });
  app.addContentTypeParser(['image/png', 'image/jpeg', 'image/webp'], { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.setErrorHandler((error, req, reply) => {
    const send = (status: number, code: string, message = code) => reply.status(status).send({ error: { code, message } });
    if (error instanceof AppError) return send(error.status, error.code, error.message);
    if (error instanceof ZodError) return send(400, 'invalid_input', error.issues.map((i) => i.path.join('.')).join(', '));
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) return send(429, 'too_many_attempts');
    if (status === 413) return send(413, 'too_large');
    if (status < 500) return send(status, 'bad_request');
    req.log.error(error);
    return send(500, 'internal');
  });
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: { code: 'not_found', message: 'not_found' } }));

  await app.register(cookie);
  await app.register(rateLimit, { max: 600, timeWindow: '1 minute' });
  // Une écriture venue d'un autre site est refusée, même avec un cookie valide.
  app.addHook('onRequest', async (req, reply) => {
    reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== s.config.origin) throw new AppError(403, 'bad_origin');
  });

  app.get('/api/health', { logLevel: 'silent' }, async () => { await s.db.execute(sql`select 1`); return { ok: true }; });
  authRoutes(app, s);
  companyRoutes(app, s);
  memberRoutes(app, s);
  return app;
}
