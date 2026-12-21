import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { fileName, type Sheet, toCsv, toXlsx } from '../src/index.ts';

const sheet: Sheet = {
  title: 'Équipes & sites', subtitle: '', info: [['Entreprise', 'Exemple']],
  columns: [{ label: 'Nom', width: 20 }, { label: 'Date', width: 12, type: 'date' }, { label: 'Nombre', width: 8, type: 'number' }, { label: 'Lien', width: 10 }],
  rows: [['=1+1', '2027-01-12', 3, { text: 'Art. I.2-6', link: 'https://emploi.belgique.be/?a=1&b=2' }], ['Été; "x" <b>', null, null, null]],
  identity: { name: 'Exemple', lines: [], footer: null, color: '#0a5db8', logo: null },
};

test('CSV : accents, séparateur, jamais de formule', () => {
  expect(toCsv(sheet)).toBe('\ufeffNom;Date;Nombre;Lien\r\n\'=1+1;12/01/2027;3;Art. I.2-6\r\n"Été; ""x"" <b>";;;');
});
test('Excel : archive valide, vraie date, texte jamais transformé en formule', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'xlsx-')), 'a.xlsx');
  writeFileSync(file, toXlsx(sheet));
  execFileSync('unzip', ['-t', file]); // contrôle aussi les sommes CRC
  const xml = execFileSync('unzip', ['-p', file, 'xl/worksheets/sheet1.xml'], { encoding: 'utf8' });
  expect(xml).toContain('<v>46399</v>');
  expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=1+1</t>');
  expect(xml).not.toContain('<f>');
  expect(execFileSync('unzip', ['-p', file, 'xl/worksheets/_rels/sheet1.xml.rels'], { encoding: 'utf8' })).toContain('a=1&amp;b=2');
});
test('nom de fichier sans accent', () => expect(fileName('Équipes & sites', 'pdf', new Date(2027, 0, 5))).toBe('equipes-sites-2027-01-05.pdf'));
