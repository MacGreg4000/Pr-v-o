import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../src/db/migrate.ts';

declare module 'vitest' { export interface ProvidedContext { container: string; adminUrl: string; appUrl: string } }
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** Un PostgreSQL jetable, en mémoire, propre à cette exécution. */
export default async function setup(project: TestProject) {
  const container = `preveo_test_${randomBytes(4).toString('hex')}`;
  docker('run', '-d', '--rm', '--name', container, '--tmpfs', '/var/lib/postgresql/data', '-e', 'POSTGRES_PASSWORD=test', '-p', '127.0.0.1::5432', 'postgres:16-alpine', '-c', 'fsync=off');
  const stop = () => { docker('stop', '-t', '1', container); };
  try {
    const host = docker('port', container, '5432').split('\n')[0]!;
    for (let i = 0; ; i++) {
      try { docker('exec', container, 'psql', '-h', 'localhost', '-U', 'postgres', '-c', 'select 1'); break; }
      catch (e) { if (i > 60) throw e; await sleep(250); }
    }
    const adminUrl = `postgres://postgres:test@${host}/postgres`;
    docker('exec', container, 'psql', '-U', 'postgres', '-qc', 'CREATE DATABASE controls');
    await runMigrations(adminUrl, 'app-test');
    await runMigrations(adminUrl, 'app-test'); // second passage : sans effet
    await runMigrations(`postgres://postgres:test@${host}/controls`, 'app-test');
    project.provide('container', container);
    project.provide('adminUrl', adminUrl);
    project.provide('appUrl', `postgres://preveo_app:app-test@${host}/postgres`);
  } catch (e) { stop(); throw e; }
  return stop;
}
