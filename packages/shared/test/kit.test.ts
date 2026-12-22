import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkImport, IMPORT_VALUES, INVENTORY_CATALOG } from '../src/index.ts';

const read = (name: string) => readFileSync(new URL(`../kit/${name}.md`, import.meta.url), 'utf8');

test("le modèle proposé dans l'app est accepté par l'import, avec tous les codes d'inventaire", () => {
  const model = read('modele');
  expect(checkImport(model)).toMatchObject({ errors: [], rows: [] });
  for (const d of INVENTORY_CATALOG) if (d.code !== 'CHEMICALS') expect(model, d.code).toContain(`\`${d.code}\``);
});
test("le prompt n'annonce que des statuts acceptés", () => {
  for (const s of ['fait', 'en cours', 'à faire']) { expect(read('prompt')).toContain(`« ${s} »`); expect(Object.keys(IMPORT_VALUES.actionStatus)).toContain(s); }
});
