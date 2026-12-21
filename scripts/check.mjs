// Types, style et tests, en parallèle. Fonctionne avec « pnpm » comme avec « corepack pnpm ».
import { spawn } from 'node:child_process';

const pnpm = process.env.npm_execpath;
if (!pnpm) { console.error('À lancer avec « corepack pnpm check ».'); process.exit(1); }
const viaPnpm = (...args) => (/\.[cm]?js$/.test(pnpm) ? [process.execPath, pnpm, ...args] : [pnpm, ...args]);
const jobs = {
  types: viaPnpm('-r', '--no-bail', 'typecheck'), tests: viaPnpm('-r', '--no-bail', 'test'),
  style: ['node_modules/.bin/eslint', '.'], design: [process.execPath, 'scripts/check-design.mjs'],
};
const results = await Promise.all(Object.entries(jobs).map(([name, [cmd, ...args]]) => new Promise((done) => {
  let out = '';
  const p = spawn(cmd, args);
  p.stdout.on('data', (d) => { out += d; });
  p.stderr.on('data', (d) => { out += d; });
  p.on('error', (e) => { out += e.message; done(false); });
  p.on('close', (code) => { console.log(`\n=== ${name} : ${code === 0 ? 'réussi' : 'ÉCHEC'}\n${out.trim()}`); done(code === 0); });
})));
process.exit(results.every(Boolean) ? 0 : 1);
