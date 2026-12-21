// Refuse toute couleur, police ou rayon écrit en dur : tout vient de packages/ui-tokens.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(css|tsx?)$/.test(e.name) ? [join(dir, e.name)] : []));
const rules = [
  [/#[0-9a-f]{3,8}\b(?![\w-])/i, 'couleur'],
  [/\b(?:rgba?|hsla?|oklch|oklab)\(/i, 'couleur'],
  [/font-family:(?!\s*var\()|(?<![-\w])font:(?!\s*inherit)(?!.*var\(--(?:title-)?font\))/, 'police'],
  [/border-radius:(?!\s*(?:0\b|50%|inherit|var\())/, 'rayon'],
];
const errors = ['apps/web/src', 'packages/ui/src'].flatMap(files).flatMap((f) =>
  readFileSync(f, 'utf8').split('\n').flatMap((line, i) => rules.filter(([r]) => r.test(line)).map(([, what]) => `${f}:${i + 1} ${what} en dur : ${line.trim().slice(0, 90)}`)));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('Design : aucun style en dur.');
