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

test('rapport PDF avec photo et signature', async () => {
  const { toReportPdf } = await import('../src/report.ts');
  const dot = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const blob = await toReportPdf({
    identity: { name: 'Entreprise Exemple SRL', lines: ['BCE 0000.000.000'], footer: null, color: '#1f6bff', logo: null }, title: 'Rapport de visite', subtitle: 'Atelier Nord', facts: [['Date', '22/12/2026']],
    sections: [{ title: 'Constats', items: [{ title: 'Protecteur absent', tag: { text: 'Élevée', tone: 'high' }, facts: [['Livre', 'IV'], ['Priorité', { text: 'Urgente', tone: 'critical' }]], text: 'Scie à ruban', photos: [{ src: dot, w: 4, h: 3 }, { src: dot, w: 3, h: 4, caption: 'Preuve' }] }] }, { title: 'Actions', table: { columns: ['Action', 'Échéance'], rows: [['Remettre le protecteur', '15/01/2027']] } }],
    signature: { label: 'Signé pour réception', name: 'Marc L.', role: 'Chef', date: '22/12/2026', image: dot },
  });
  expect(blob.size).toBeGreaterThan(2000);
  const head = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  expect(head).toContain('Inter'); // la police de l'app est incluse
  if (process.env.PDF_OUT) writeFileSync(join(process.env.PDF_OUT, 'rapport.pdf'), Buffer.from(await blob.arrayBuffer()));
});

test('liste PDF aux couleurs de l\'entreprise', async () => {
  const { toPdf } = await import('../src/pdf.ts');
  const blob = await toPdf({ ...sheet, identity: { ...sheet.identity, name: 'Entreprise Exemple SRL', lines: ['Rue de l\'Exemple 1, 1000 Bruxelles', 'BCE 0000.000.000'], color: '#0b7a75' }, title: 'Actions', subtitle: 'Toutes les actions ouvertes' });
  expect(blob.size).toBeGreaterThan(2000);
  if (process.env.PDF_OUT) writeFileSync(join(process.env.PDF_OUT, 'liste.pdf'), Buffer.from(await blob.arrayBuffer()));
});

test('liste PDF : les photos des fiches y sont, un état coloré reste du texte dans le tableur', async () => {
  const { toPdf } = await import('../src/pdf.ts');
  // Plus petit JPEG lisible par pdfmake.
  const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  const list: Sheet = { ...sheet, columns: [{ label: 'Nom', width: 20 }, { label: 'État', width: 12 }], rows: [['Fuite', { text: 'À faire', tone: 'neutral' }]] };
  const images = async (b: Blob) => Buffer.from(await b.arrayBuffer()).toString('latin1').split('/DCTDecode').length - 1;
  expect(await images(await toPdf(list))).toBe(0);
  expect(await images(await toPdf(list, { table: false, sections: [{ title: 'Détail', items: [{ title: 'Fuite', photos: [{ src: jpg, w: 4, h: 3 }] }] }] }))).toBe(1);
  // En paysage, une photo ne laisse pas de page blanche derrière elle.
  const wide = await toPdf({ ...list, columns: [{ label: 'Nom', width: 100 }, { label: 'État', width: 20 }] }, { table: false, sections: [{ title: 'Détail', items: [{ title: 'Fuite', photos: [{ src: jpg, w: 1, h: 1 }, { src: jpg, w: 1, h: 1 }] }] }] });
  expect(Buffer.from(await wide.arrayBuffer()).toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  expect(toCsv(list)).toContain('Fuite;À faire');
  const file = join(mkdtempSync(join(tmpdir(), 'xlsx-')), 'a.xlsx');
  writeFileSync(file, toXlsx(list));
  expect(execFileSync('unzip', ['-p', file, 'xl/worksheets/sheet1.xml'], { encoding: 'utf8' })).not.toContain('hyperlink');
});

test('met la carte sur une seule page en paysage, même haute', async () => {
  const { toMapPdf } = await import('../src/map.ts');
  const box = (title: string) => ({ title, sub: 'Atelier & <Nord>', tone: 'critical' as const });
  const branches = Array.from({ length: 8 }, (_, i) => ({ ...box(`Branche ${i} au titre beaucoup trop long pour tenir dans sa case`), leaves: [box('Un'), box('Deux')], more: '+ 4 autres' }));
  const pdf = Buffer.from(await (await toMapPdf({ identity: { name: 'Entreprise Exemple SRL', lines: ['Bruxelles'], footer: null, color: '#0b827a', logo: null }, title: 'Carte', subtitle: 'Exemple', center: box('Entreprise Exemple SRL'), branches, legend: [{ label: 'En retard', tone: 'critical' }], note: 'Note', empty: 'Rien' })).arrayBuffer()).toString('latin1');
  expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(1);
  expect(pdf).toContain('841.89 595.28');
});
