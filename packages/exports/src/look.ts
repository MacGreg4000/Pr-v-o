/// <reference path="./pdfmake.d.ts" />
import regular from '@fontsource/inter/files/inter-latin-400-normal.woff?inline';
import semibold from '@fontsource/inter/files/inter-latin-600-normal.woff?inline';
import bold from '@fontsource/inter/files/inter-latin-700-normal.woff?inline';
import { brand, type PrintPalette, printPalette } from '@preveo/ui-tokens';
import pdfMake from 'pdfmake/build/pdfmake.js';
import type { Identity } from './sheet.ts';

/* Même police et mêmes couleurs que l'app : Inter, la couleur dominante de l'entreprise et son dégradé. */
const raw = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
pdfMake.addVirtualFileSystem({ 'Inter-400.woff': raw(regular), 'Inter-600.woff': raw(semibold), 'Inter-700.woff': raw(bold) });
pdfMake.addFonts({ Inter: { normal: 'Inter-400.woff', bold: 'Inter-700.woff', italics: 'Inter-400.woff', bolditalics: 'Inter-700.woff' }, InterSemi: { normal: 'Inter-600.woff', bold: 'Inter-700.woff', italics: 'Inter-600.woff', bolditalics: 'Inter-700.woff' } });
export { pdfMake };

export const MARGIN = 36;
export type Look = PrintPalette & { inner: number };
export const lookOf = (id: Identity, width = 595): Look => ({ ...printPalette(/^#[0-9a-f]{6}$/i.test(id.color) ? id.color : brand.color), inner: width - 2 * MARGIN });

/** Hauteur d'un texte, estimée : pdfmake ne mesure pas avant de dessiner, et les fonds arrondis en ont besoin. */
const lines = (text: string, size: number, width: number) => Math.max(1, text.split('\n').reduce((n, l) => n + Math.ceil((l.length * size * 0.54) / width || 1), 0));

/** Un fond arrondi derrière un contenu de hauteur connue. */
const card = (w: number, h: number, color: string | [string, string], r: number, content: object[]) => ({
  stack: [
    { canvas: [{ type: 'rect', x: 0, y: 0, w, h, r, ...(typeof color === 'string' ? { color } : { linearGradient: color }) }] },
    { stack: content, margin: [0, -h, 0, 0] },
  ],
});

/** En-tête : logo et coordonnées, puis bandeau en dégradé avec le titre. */
export function header(id: Identity, k: Look, title: string, subtitle: string, kicker?: string) {
  const pad = 18, titleSize = 20;
  const h = pad * 2 + (kicker ? 14 : 0) + lines(title, titleSize, k.inner - 2 * pad) * titleSize * 1.15 + (subtitle ? 6 + lines(subtitle, 10, k.inner - 2 * pad) * 13 : 0);
  return [
    { columns: [
      id.logo ? { image: id.logo, fit: [140, 50], width: 160 }
        : { width: '*', columns: [
            { width: 30, ...card(30, 30, k.gradient, 9, [{ text: id.name.trim().charAt(0).toUpperCase(), color: k.onBrand, bold: true, fontSize: 15, alignment: 'center', margin: [0, 6, 0, 0] }]) },
            { text: id.name, bold: true, fontSize: 13, margin: [10, 6, 0, 0], width: '*' },
          ], columnGap: 0 },
      { stack: [...(id.logo ? [{ text: id.name, bold: true, color: k.ink }] : []), ...id.lines], alignment: 'right', color: k.muted, fontSize: 8, lineHeight: 1.25, width: '*' },
    ], margin: [0, 0, 0, 16] },
    card(k.inner, h, k.gradient, k.radius + 4, [{ margin: [pad, pad, pad, 0], stack: [
      ...(kicker ? [{ text: kicker.toUpperCase(), color: k.onBrand, opacity: 0.8, fontSize: 7.5, bold: true, characterSpacing: 1, margin: [0, 0, 0, 5] }] : []),
      { text: title, color: k.onBrand, bold: true, fontSize: titleSize, lineHeight: 1.05 },
      ...(subtitle ? [{ text: subtitle, color: k.onBrand, opacity: 0.88, fontSize: 10, margin: [0, 6, 0, 0] }] : []),
    ] }]),
    { text: '', margin: [0, 0, 0, 14] },
  ];
}

/** Faits clés en pastilles arrondies, trois par ligne. */
export function facts(k: Look, list: [string, string][]) {
  const per = 3, gap = 8, w = (k.inner - gap * (per - 1)) / per;
  const rows: [string, string][][] = [];
  for (let i = 0; i < list.length; i += per) rows.push(list.slice(i, i + per));
  return rows.map((row) => {
    const h = 26 + Math.max(...row.map(([, v]) => lines(v || '–', 9.5, w - 20))) * 12;
    return { columns: row.map(([label, value]) => ({ width: w, ...card(w, h, k.tint, k.radius, [{ margin: [10, 8, 10, 0], stack: [
      { text: label.toUpperCase(), color: k.muted, fontSize: 6.8, bold: true, characterSpacing: 0.6 },
      { text: value || '–', color: k.ink, fontSize: 9.5, font: 'InterSemi', margin: [0, 3, 0, 0] },
    ] }]) })), columnGap: gap, margin: [0, 0, 0, gap] };
  });
}

/** Titre de section : petite barre en dégradé, comme les titres de panneaux de l'app. */
export const sectionTitle = (k: Look, title: string, count?: number) => ({
  columns: [
    { width: 4, canvas: [{ type: 'rect', x: 0, y: 2, w: 4, h: 14, r: 2, linearGradient: k.gradient }] },
    { width: 'auto', text: title, bold: true, fontSize: 13, color: k.ink, margin: [8, 0, 0, 0] },
    ...(count === undefined ? [] : [{ width: 'auto', text: String(count), color: k.muted, fontSize: 10, margin: [6, 2, 0, 0] }]),
  ], margin: [0, 14, 0, 8],
});

/** Tableau : en-tête dans la couleur de l'entreprise, lignes alternées teintées, pas de traits verticaux. */
export const tableLayout = (k: Look) => ({
  hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === 1 || i === node.table.body.length ? 0 : 0.5),
  vLineWidth: () => 0, hLineColor: () => k.line,
  fillColor: (row: number) => (row === 0 ? k.brand : row % 2 === 0 ? k.tint : null),
  paddingLeft: () => 7, paddingRight: () => 7, paddingTop: () => 6, paddingBottom: () => 6,
});
export const headerCell = (k: Look, text: string) => ({ text, bold: true, color: k.onBrand, fontSize: 8.5 });

export const footer = (k: Look, text: string, margin = MARGIN) => (page: number, pages: number) => ({
  margin: [margin, 10, margin, 0], stack: [
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: k.inner, y2: 0, lineWidth: 0.5, lineColor: k.line }] },
    { columns: [{ text, width: '*' }, { text: `${page} / ${pages}`, alignment: 'right', width: 60 }], margin: [0, 6, 0, 0], fontSize: 7.5, color: k.muted },
  ],
});
export const base = (k: Look) => ({ font: 'Inter', fontSize: 9.5, color: k.ink, lineHeight: 1.2 });
