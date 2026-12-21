/// <reference path="./pdfmake.d.ts" />
import regular from '@fontsource/inter/files/inter-latin-400-normal.woff?inline';
import semibold from '@fontsource/inter/files/inter-latin-600-normal.woff?inline';
import bold from '@fontsource/inter/files/inter-latin-700-normal.woff?inline';
import { brand, type PrintPalette, printPalette } from '@preveo/ui-tokens';
import pdfMake from 'pdfmake/build/pdfmake.js';
import type { Identity } from './sheet.ts';

/*
 * Mise en page « document » : fond blanc, texte noir, une seule couleur d'accent (celle de l'entreprise) en filets et titres.
 * En-tête et pied répétés sur chaque page, comme un rapport imprimé.
 */
const raw = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
pdfMake.addVirtualFileSystem({ 'Inter-400.woff': raw(regular), 'Inter-600.woff': raw(semibold), 'Inter-700.woff': raw(bold) });
pdfMake.addFonts({ Inter: { normal: 'Inter-400.woff', bold: 'Inter-700.woff', italics: 'Inter-400.woff', bolditalics: 'Inter-700.woff' }, InterSemi: { normal: 'Inter-600.woff', bold: 'Inter-700.woff', italics: 'Inter-600.woff', bolditalics: 'Inter-700.woff' } });
export { pdfMake };

export const SIDE = 50, TOP = 78, BOTTOM = 54;
export type Look = PrintPalette & { inner: number; width: number; text: string; soft: string; rule: string };
export const lookOf = (id: Identity, width = 595): Look => {
  const p = printPalette(/^#[0-9a-f]{6}$/i.test(id.color) ? id.color : brand.color);
  // Un document se lit en noir et gris neutres ; la couleur sert d'accent, jamais de fond.
  return { ...p, width, inner: width - 2 * SIDE, text: '#1d2129', soft: '#6b7280', rule: '#d9dce1' };
};
const line = (k: Look, w: number, color: string, width = 0.6) => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: w, y2: 0, lineWidth: width, lineColor: color }] });

/** En-tête répété : logo ou nom à gauche, titre du document à droite, filet fin. */
export const pageHeader = (id: Identity, k: Look, docTitle: string, docSub: string) => () => ({
  margin: [SIDE, 26, SIDE, 0], stack: [
    { columns: [
      id.logo ? { image: id.logo, fit: [110, 30], width: 130 } : { text: id.name, font: 'InterSemi', fontSize: 10, color: k.text, width: '*', margin: [0, 8, 0, 0] },
      { width: '*', alignment: 'right', stack: [{ text: docTitle, font: 'InterSemi', fontSize: 8.5, color: k.text }, { text: docSub, fontSize: 7.5, color: k.soft, margin: [0, 1, 0, 0] }], margin: [0, 6, 0, 0] },
    ] },
    { ...line(k, k.inner, k.brand, 1.2), margin: [0, 8, 0, 0] },
  ],
});

/** Pied répété : coordonnées de l'entreprise et pagination. */
export const pageFooter = (id: Identity, k: Look, text?: string | null) => (page: number, pages: number) => ({
  margin: [SIDE, 14, SIDE, 0], stack: [
    line(k, k.inner, k.rule),
    { columns: [
      { width: '*', text: text || [id.name, ...id.lines].join('  ·  '), fontSize: 7, color: k.soft },
      { width: 70, text: `Page ${page} / ${pages}`, alignment: 'right', fontSize: 7, color: k.soft },
    ], margin: [0, 6, 0, 0] },
  ],
});

/** Bloc de titre de la première page. */
export const titleBlock = (k: Look, title: string, subtitle: string, kicker?: string) => [
  ...(kicker ? [{ text: kicker.toUpperCase(), fontSize: 7.5, bold: true, color: k.brand, characterSpacing: 1.2, margin: [0, 4, 0, 6] }] : [{ text: '', margin: [0, 4, 0, 0] }]),
  { text: title, fontSize: 20, bold: true, color: k.text, lineHeight: 1.05 },
  ...(subtitle ? [{ text: subtitle, fontSize: 10.5, color: k.soft, margin: [0, 5, 0, 0] }] : []),
  { text: '', margin: [0, 0, 0, 16] },
];

/** Informations clés : grille à deux colonnes, libellé gris au-dessus de la valeur, encadrée d'un filet. */
export function factsGrid(k: Look, list: [string, string][]) {
  const cell = (pair?: [string, string]) => (!pair ? { text: '' } : ((([label, value]) => ({ stack: [{ text: label.toUpperCase(), fontSize: 6.5, bold: true, color: k.soft, characterSpacing: 0.6 }, { text: value || '–', fontSize: 9.5, color: k.text, margin: [0, 2, 0, 0] }], margin: [0, 2, 0, 2] }))(pair)));
  const body = [];
  for (let i = 0; i < list.length; i += 2) body.push([cell(list[i]), cell(list[i + 1])]);
  return {
    table: { widths: ['*', '*'], body },
    layout: { hLineWidth: (i: number, n: { table: { body: unknown[] } }) => (i === 0 || i === n.table.body.length ? 0.8 : 0.4), vLineWidth: (i: number) => (i === 1 ? 0.4 : 0), hLineColor: (i: number, n: { table: { body: unknown[] } }) => (i === 0 || i === n.table.body.length ? k.text : k.rule), vLineColor: () => k.rule, paddingLeft: (i: number) => (i === 0 ? 0 : 10), paddingRight: () => 8, paddingTop: () => 5, paddingBottom: () => 5 },
    margin: [0, 0, 0, 6],
  };
}

/** Titre de section numéroté, suivi d'un filet. */
export const sectionTitle = (k: Look, n: number, title: string) => ({
  stack: [
    { columns: [{ width: 22, text: String(n), bold: true, fontSize: 12, color: k.brand }, { width: '*', text: title, bold: true, fontSize: 12, color: k.text }] },
    { ...line(k, k.inner, k.rule), margin: [0, 5, 0, 0] },
  ], margin: [0, 18, 0, 10],
});

/** Tableau de données : en-tête gras sur fond gris très clair, filets horizontaux fins. */
export const tableLayout = (k: Look) => ({
  hLineWidth: (i: number, n: { table: { body: unknown[] } }) => (i === 0 || i === n.table.body.length ? 0.8 : 0.4),
  vLineWidth: () => 0,
  hLineColor: (i: number, n: { table: { body: unknown[] } }) => (i === 0 || i === n.table.body.length ? k.text : k.rule),
  fillColor: (row: number) => (row === 0 ? '#f3f4f6' : null),
  paddingLeft: () => 6, paddingRight: () => 6, paddingTop: () => 5, paddingBottom: () => 5,
});
export const headerCell = (k: Look, text: string) => ({ text, bold: true, fontSize: 7.5, color: k.text });
export const base = (k: Look) => ({ font: 'Inter', fontSize: 9, color: k.text, lineHeight: 1.25 });
