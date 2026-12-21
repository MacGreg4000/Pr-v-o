import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, inject, test } from 'vitest';

/** Contrôles de docs/SCHEMA.md §8. Le résultat attendu, relu à la main, est dans controls.expected.txt. */
test('contrôles de la base', async () => {
  const out = execFileSync('docker', ['exec', '-i', inject('container'), 'psql', '-U', 'postgres', '-d', 'controls', '-tAq'],
    { input: readFileSync(new URL('controls.sql', import.meta.url)), encoding: 'utf8' });
  expect(out).not.toMatch(/ECHEC/);
  const useful = out.split('\n').filter((l) => /^ok|attendu|^tables|^vues/.test(l)).join('\n');
  await expect(`${useful}\n`).toMatchFileSnapshot('controls.expected.txt');
});
