/// <reference path="./pdfmake.d.ts" />
import regular from '@fontsource/inter/files/inter-latin-400-normal.woff?inline';
import semibold from '@fontsource/inter/files/inter-latin-600-normal.woff?inline';
import bold from '@fontsource/inter/files/inter-latin-700-normal.woff?inline';
import { brand, type PrintPalette, type PrintTone, printPalette, secondOf } from '@preveo/ui-tokens';
import pdfMake from 'pdfmake/build/pdfmake.js';
import type { Identity } from './sheet.ts';

/*
 * Mise en page de tous les PDF (D58), dans l'esprit de BTP-Report : bloc de titre à la couleur de l'entreprise,
 * répartition en chiffres, sections numérotées, cartes et grandes photos aux angles ronds.
 */
const raw = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
pdfMake.addVirtualFileSystem({ 'Inter-400.woff': raw(regular), 'Inter-600.woff': raw(semibold), 'Inter-700.woff': raw(bold) });
pdfMake.addFonts({ Inter: { normal: 'Inter-400.woff', bold: 'Inter-700.woff', italics: 'Inter-400.woff', bolditalics: 'Inter-700.woff' }, InterSemi: { normal: 'Inter-600.woff', bold: 'Inter-700.woff', italics: 'Inter-600.woff', bolditalics: 'Inter-700.woff' } });
export { pdfMake };

export type Tone = PrintTone;
export type Photo = { src: string; w: number; h: number; caption?: string };
export type Look = PrintPalette & { inner: number; width: number; second: string };
type Node = Record<string, unknown>;

export const SIDE = 40, TOP = 76, BOTTOM = 52;
const HEX = /^#[0-9a-f]{6}$/i;
export const lookOf = (id: Identity, width = 595): Look => {
  const color = HEX.test(id.color) ? id.color : brand.color;
  return { ...printPalette(color), width, inner: width - 2 * SIDE, second: id.second && HEX.test(id.second) ? id.second : secondOf(color) };
};
export const base = (k: Look) => ({ font: 'Inter', fontSize: 9.5, color: k.text, lineHeight: 1.3 });

export const svg = (w: number, h: number, body: string, more: Node = {}): Node => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`, width: w, height: h, ...more });
export const xml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const line = (w: number, color: string, width = 0.6): Node => ({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: w, y2: 0, lineWidth: width, lineColor: color }] });
export const small = (k: Look, text: string, more: Node = {}): Node => ({ text: text.toUpperCase(), font: 'InterSemi', fontSize: 6.5, color: k.soft, characterSpacing: 0.7, ...more });

/** Largeur approchée d'un texte en Inter demi-gras : pdfmake ne la donne pas, et le texte des pastilles est centré. */
export const textWidth = (text: string, size: number) => [...text].reduce((n, c) => n + (/[iljtfrI.,:;'’| ()]/.test(c) ? 0.33 : /[mwMW]/.test(c) ? 0.88 : /[A-ZÀ-Ý]/.test(c) ? 0.7 : 0.6), 0) * size;
export function pill(k: Look, text: string, tone: Tone, more: Node = {}, max = Infinity): Node {
  const [ink, fill] = k.tones[tone], w = Math.ceil(textWidth(text, 7.5) + 14);
  // Trop long pour une pastille : texte coloré, qui passe à la ligne.
  if (w > max) return { text, font: 'InterSemi', fontSize: 8, color: ink, ...more };
  return svg(w, 14, `<rect width="${w}" height="14" rx="7" fill="${fill}"/><text x="${w / 2}" y="9.8" text-anchor="middle" font-family="InterSemi" font-size="7.5" fill="${ink}">${xml(text)}</text>`, more);
}
const tile = (k: Look, n: number, tone: Tone) => svg(24, 24, `<rect width="24" height="24" rx="7" fill="${tone === 'neutral' ? k.brand : k.tones[tone][0]}"/><text x="12" y="${n > 99 ? 15 : 16}" text-anchor="middle" font-family="Inter" font-weight="bold" font-size="${n > 99 ? 8.5 : 11}" fill="${k.onBrand}">${n}</text>`);

/** Bloc de fond coloré aux angles ronds, de hauteur libre : deux capuchons arrondis autour d'une cellule pleine. */
function panel(w: number, fill: string, r: number, pad: [number, number], content: Node): Node {
  const cap = (top: boolean) => svg(w, r + 0.5, `<path d="${top ? `M0 ${r + 0.5}V${r}A${r} ${r} 0 0 1 ${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${r + 0.5}Z` : `M0 0V0.5A${r} ${r} 0 0 0 ${r} ${r + 0.5}H${w - r}A${r} ${r} 0 0 0 ${w} 0.5V0Z`}" fill="${fill}"/>`, { margin: top ? [0, 0, 0, -0.5] : [0, -0.5, 0, 0] });
  return { stack: [
    cap(true),
    { table: { widths: [w - 2 * pad[0]], body: [[content]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => fill, paddingLeft: () => pad[0], paddingRight: () => pad[0], paddingTop: () => Math.max(0, pad[1] - r), paddingBottom: () => Math.max(0, pad[1] - r) } },
    cap(false),
  ] };
}

/** Première page : logo et coordonnées. Pages suivantes : rappel discret du document. */
export const pageHeader = (id: Identity, k: Look, docTitle: string, docSub: string) => (page: number): Node => (page === 1 ? {
  margin: [SIDE, 24, SIDE, 0], columns: [
    id.logo ? { image: id.logo, fit: [150, 38], width: 160 } : { width: '*', text: id.name, bold: true, fontSize: 13, margin: [0, 10, 0, 0] },
    { width: id.logo ? '*' : 270, alignment: 'right', stack: [...(id.logo ? [{ text: id.name, bold: true, fontSize: 10 }] : []), ...id.lines.slice(0, id.logo ? 2 : 3).map((t) => ({ text: t, fontSize: 7.5, color: k.soft }))], margin: [0, id.logo ? 3 : 6, 0, 0] },
  ],
} : {
  margin: [SIDE, 28, SIDE, 0], stack: [
    { columns: [{ width: '*', text: [{ text: docTitle, font: 'InterSemi', color: k.text }, `   ${docSub}`], fontSize: 8, color: k.soft }, { width: 'auto', text: id.name, font: 'InterSemi', fontSize: 8, color: k.brand }] },
    { ...line(k.inner, k.rule), margin: [0, 7, 0, 0] },
  ],
});
export const pageFooter = (id: Identity, k: Look, text?: string | null) => (page: number, pages: number): Node => ({
  margin: [SIDE, 12, SIDE, 0], columns: [
    { width: '*', text: text || [id.name, ...id.lines].join('  ·  '), fontSize: 7, color: k.soft },
    { width: 60, text: [{ text: String(page), font: 'InterSemi', color: k.text }, ` / ${pages}`], alignment: 'right', fontSize: 8, color: k.soft },
  ],
});

/** Bloc de titre à la couleur de l'entreprise, souligné de la couleur secondaire. */
export const cover = (k: Look, title: string, subtitle: string, kicker?: string): Node => ({ ...panel(k.inner, k.brand, k.radius, [22, 20], { stack: [
  ...(kicker ? [{ text: kicker.toUpperCase(), font: 'InterSemi', fontSize: 7.5, color: k.onBrand, characterSpacing: 1.4, margin: [0, 0, 0, 5] }] : []),
  { text: title, bold: true, fontSize: 23, color: k.onBrand, lineHeight: 1.1 },
  svg(34, 3, `<rect width="34" height="3" rx="1.5" fill="${k.second}"/>`, { margin: [0, 6, 0, 0] }),
  ...(subtitle ? [{ text: subtitle, fontSize: 10.5, color: k.onBrand, margin: [0, 9, 0, 0] }] : []),
] }), margin: [0, 0, 0, 12] });

/** Informations clés : libellé discret, valeur bien lisible. */
export function factsGrid(k: Look, list: [string, string][], columns = 2): Node {
  const body: Node[][] = [];
  for (let i = 0; i < list.length; i += columns) body.push(Array.from({ length: columns }, (_, j) => { const f = list[i + j]; return f ? { stack: [small(k, f[0]), { text: f[1] || '–', font: 'InterSemi', margin: [0, 2, 0, 0] }] } : { text: '' }; }));
  return { table: { widths: Array(columns).fill('*'), body, dontBreakRows: true }, margin: [0, 0, 0, 4], layout: { hLineWidth: (i: number) => (i === 0 ? 0 : 0.6), vLineWidth: () => 0, hLineColor: () => k.rule, paddingLeft: () => 0, paddingRight: () => 12, paddingTop: () => 6, paddingBottom: () => 6 } };
}

/** Répartition : une barre proportionnelle, puis chaque chiffre avec son libellé. */
export function statsBar(k: Look, list: { label: string; count: number; tone: Tone }[]): Node[] {
  const shown = list.filter((s) => s.count > 0), total = shown.reduce((n, s) => n + s.count, 0);
  if (!total) return [];
  const gap = 2, free = k.inner - gap * (shown.length - 1) - 8 * shown.length;
  let x = 0;
  const bars = shown.map((s) => { const w = 8 + (s.count / total) * free, at = x; x += w + gap; return `<rect x="${at}" width="${w}" height="8" rx="3" fill="${k.tones[s.tone][0]}"/>`; }).join('');
  return [svg(k.inner, 8, bars, { margin: [0, 2, 0, 8] }), { columns: shown.map((s) => ({ width: shown.length > 3 ? '*' : 120, stack: [{ text: String(s.count), bold: true, fontSize: 18, lineHeight: 1.05, color: k.tones[s.tone][0] }, { text: s.label, fontSize: 8, color: k.soft }] })), columnGap: 8, margin: [0, 0, 0, 10] }];
}

export const sectionTitle = (k: Look, n: number, title: string, count?: number): Node => ({
  headlineLevel: 1, margin: [0, 16, 0, 10], columns: [
    { width: 26, stack: [{ text: String(n).padStart(2, '0'), bold: true, fontSize: 9, color: k.brand, margin: [0, 3, 0, 1] }, svg(13, 2, `<rect width="13" height="2" rx="1" fill="${k.second}"/>`)] },
    { width: '*', text: [{ text: title, bold: true, fontSize: 15 }, ...(count ? [{ text: `   ${count}`, font: 'InterSemi', fontSize: 11, color: k.soft }] : [])] },
  ],
});

export const tableLayout = (k: Look) => ({
  hLineWidth: (i: number) => (i === 0 ? 0 : i === 1 ? 1 : 0.6), vLineWidth: () => 0,
  hLineColor: (i: number) => (i === 1 ? k.text : k.rule),
  paddingLeft: (i: number) => (i === 0 ? 0 : 5), paddingRight: (i: number, n: { table: { widths: unknown[] } }) => (i === n.table.widths.length - 1 ? 0 : 5), paddingTop: () => 6, paddingBottom: () => 6,
});

/** Photos en rangées de même hauteur, sans recadrage : on ne coupe jamais une preuve. */
export function photoRows(k: Look, photos: Photo[], width: number): Node[] {
  const target = photos.length === 1 ? 220 : photos.length === 2 ? 200 : 160, gap = 8;
  const rows: Photo[][] = [[]];
  const natural = (row: Photo[], h: number) => row.reduce((n, p) => n + (p.w / p.h) * h, 0);
  for (const p of photos) { const row = rows.at(-1)!; if (row.length && natural([...row, p], target) > width && natural(row, target) > width * 0.6) rows.push([p]); else row.push(p); }
  return rows.map((row, r) => {
    const free = width - gap * (row.length - 1), fit = free / natural(row, 1);
    // Rangée pleine : elle occupe toute la largeur. Dernière rangée courte : hauteur normale.
    const h = Math.min(220, r < rows.length - 1 || fit < target ? fit : target);
    return { margin: [0, 8, 0, 0], columnGap: gap, columns: row.map((p) => {
      const w = (p.w / p.h) * h, c = 7, o = 0.8;
      // Coins couverts par du blanc, un peu au-delà du bord : sinon un liseré de la photo dépasse.
      const corner = (x: number, y: number, dx: number, dy: number) => `M${x - dx * o} ${y - dy * o}H${x + dx * c}V${y}A${c} ${c} 0 0 ${dx * dy > 0 ? 0 : 1} ${x} ${y + dy * c}H${x - dx * o}Z`;
      const corners = `<path transform="translate(${o} ${o})" fill="${k.onBrand}" d="${corner(0, 0, 1, 1)}${corner(w, 0, -1, 1)}${corner(w, h, -1, -1)}${corner(0, h, 1, -1)}"/>`;
      // La photo est posée hors du flux et c'est le masque qui occupe la place : l'inverse ajoutait une page blanche.
      return { width: w, stack: [{ image: p.src, width: w, height: h, relativePosition: { x: 0, y: 0 } }, svg(w + 2 * o, h + 2 * o, corners, { margin: [-o, -o, -o, -o] }), ...(p.caption ? [{ text: p.caption, fontSize: 7.5, color: k.soft, margin: [0, 3, 0, 0] }] : [])] };
    }) };
  });
}

export type Fact = [string, string | { text: string; tone: Tone }];
/** Carte numérotée : titre, état, détails, informations et photos. */
export function card(k: Look, n: number, it: { title: string; tag?: { text: string; tone: Tone }; text?: string | null; facts?: Fact[]; photos?: Photo[]; note?: string }, before: Node[] = []): Node[] {
  const w = k.inner - 36, [first, ...others] = photoRows(k, it.photos ?? [], w);
  const facts = (it.facts ?? []).filter(([, v]) => (typeof v === 'string' ? v : v.text)), per = facts.length > 5 ? 3 : Math.max(3, facts.length);
  const rows: Node[] = [];
  if (facts.length > 1) for (let i = 0; i < facts.length; i += per) rows.push({ columnGap: 8, margin: [0, i ? 7 : 0, 0, 0], columns: Array.from({ length: per }, (_, j) => { const f = facts[i + j]; return f ? { width: '*', stack: [small(k, f[0], { margin: [0, 0, 0, 2] }), typeof f[1] === 'string' ? { text: f[1], font: 'InterSemi', fontSize: 8.5 } : pill(k, f[1].text, f[1].tone, {}, w / per)] } : { width: '*', text: '' }; }) });
  const body: Node[] = [
    { columnGap: 10, columns: [{ width: '*', text: it.title, font: 'InterSemi', fontSize: 11.5, lineHeight: 1.2, margin: [0, 4, 0, 0] }, ...(it.tag ? [{ width: 'auto', ...pillBox(k, it.tag) }] : [])] },
    ...(it.text ? [{ text: it.text, margin: [0, 5, 0, 0] }] : []),
    ...(facts.length === 1 ? [{ text: [`${facts[0]![0]} : `, { text: typeof facts[0]![1] === 'string' ? facts[0]![1] : facts[0]![1].text, font: 'InterSemi' }], fontSize: 8.5, color: k.soft, margin: [0, 4, 0, 0] }] : []),
    ...(rows.length ? [{ ...panel(w, k.panel, 7, [11, 9], { stack: rows }), margin: [0, 8, 0, 0] }] : []),
    ...(first ? [first] : []),
  ];
  const last: Node[] = [...(it.note ? [{ text: it.note, fontSize: 8, color: k.soft, margin: [0, 6, 0, 0] }] : []), { ...line(w, k.rule), margin: [0, 13, 0, 13] }];
  const inset = (x: Node): Node => ({ stack: [x], margin: [36, 0, 0, 0], unbreakable: true });
  // Un très long texte doit pouvoir passer à la page suivante.
  const long = (it.text?.length ?? 0) > 1500;
  return [
    { unbreakable: !long, stack: [...before, { columns: [{ width: 36, stack: [tile(k, n, it.tag?.tone ?? 'neutral')] }, { width: w, stack: others.length ? body : [...body, ...last] }] }] },
    ...(others.length ? [...others.map(inset), inset({ stack: last })] : []),
  ];
}
const pillBox = (k: Look, tag: { text: string; tone: Tone }): Node => { const p = pill(k, tag.text, tag.tone) as { width: number }; return { width: p.width, stack: [{ ...p, margin: [0, 5, 0, 0] }] }; };

export const signatureBox = (k: Look, s: { label: string; name: string; role: string | null; date: string; image: string | null }): Node => ({ unbreakable: true, margin: [0, 22, 0, 0], columns: [
  { width: '*', text: '' },
  { width: 240, ...panel(240, k.panel, 9, [14, 13], { stack: [
    small(k, s.label),
    s.image ? { image: s.image, fit: [200, 62], margin: [0, 8, 0, 6] } : { text: '', margin: [0, 44, 0, 0] },
    { ...line(212, k.rule, 0.8), margin: [0, 0, 0, 6] },
    { text: s.name, font: 'InterSemi' },
    { text: [s.role, s.date].filter(Boolean).join('  ·  '), color: k.soft, fontSize: 8 },
  ] }) },
] });
