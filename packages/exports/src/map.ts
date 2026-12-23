import { base, BOTTOM, cover, lookOf, pageFooter, pageHeader, pdfMake, SIDE, svg, textWidth, type Tone, TOP, xml } from './look.ts';
import type { Identity } from './sheet.ts';

type Box = { title: string; sub: string; tone: Tone };
export type MapDoc = { identity: Identity; title: string; subtitle: string; center: Box; branches: (Box & { leaves: Box[]; more: string | null })[]; legend: { label: string; tone: Tone }[]; note: string | null; empty: string };

const fit = (text: string, size: number, width: number) => {
  if (textWidth(text, size) <= width) return text;
  const letters = [...text];
  while (letters.length && textWidth(`${letters.join('')}…`, size) > width) letters.pop();
  return `${letters.join('').trimEnd()}…`;
};

/** Carte de l'entreprise sur une page A4 en paysage : la vue de l'écran, réduite si elle est haute. */
export function toMapPdf(doc: MapDoc): Promise<Blob> {
  const { identity: id } = doc, k = lookOf(id, 842), W = k.inner, ROW = 34, GAP = 8, H = 28, wide = 146;
  const rows = (b: MapDoc['branches'][number]) => Math.max(1, b.leaves.length + (b.more ? 1 : 0));
  const size = (l: MapDoc['branches']) => l.reduce((n, b) => n + rows(b) * ROW + GAP, 0);
  const total = size(doc.branches);
  let half = 0;
  while (half < doc.branches.length && size(doc.branches.slice(0, half + 1)) <= total / 2 + ROW) half++;
  const sides = [doc.branches.slice(0, half), doc.branches.slice(half)], height = Math.max(90, ...sides.map(size));
  const lines: string[] = [], boxes: string[] = [];
  const label = (x: number, y: number, text: string, px: number, color: string, font = 'Inter', anchor = 'start') => `<text x="${x}" y="${y}" font-family="${font}" font-size="${px}" fill="${color}" text-anchor="${anchor}">${xml(text)}</text>`;
  const box = (x: number, y: number, b: Box, main: boolean) => {
    const [ink, fill] = k.tones[b.tone], calm = b.tone === 'neutral';
    boxes.push(`<rect x="${x}" y="${y - H / 2}" width="${wide}" height="${H}" rx="8" fill="${calm && !main ? k.onBrand : fill}" stroke="${calm ? k.rule : ink}" stroke-width="${main ? 1 : 0.6}"/>`,
      label(x + 9, b.sub ? y - 2 : y + 3, fit(b.title, main ? 8.5 : 7.5, wide - 18), main ? 8.5 : 7.5, calm ? k.text : ink, 'InterSemi'), ...(b.sub ? [label(x + 9, y + 8, fit(b.sub, 6.5, wide - 18), 6.5, k.soft)] : []));
  };
  const curve = (x1: number, y1: number, x2: number, y2: number) => lines.push(`<path d="M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}" fill="none" stroke="${k.brand}" stroke-opacity="0.45" stroke-width="1"/>`);
  const cw = 112, cx = W / 2, cy = height / 2, step = (cx - cw / 2 - 2 * wide) / 2;
  sides.forEach((list, side) => {
    const dir = side ? 1 : -1, at = (from: number) => (side ? from : W - from - wide);
    const branch = at(cx + cw / 2 + step), leaf = at(W - wide);
    let y = (height - size(list)) / 2 + GAP / 2;
    for (const b of list) {
      const n = rows(b), mid = y + (n * ROW) / 2;
      curve(cx + (dir * cw) / 2, cy, side ? branch : branch + wide, mid);
      box(branch, mid, b, true);
      [...b.leaves, ...(b.more ? [{ title: b.more, sub: '', tone: 'neutral' as const }] : [])].forEach((l, i) => { const ly = y + (i + 0.5) * ROW; curve(side ? branch + wide : branch, mid, side ? leaf : leaf + wide, ly); box(leaf, ly, l, false); });
      y += n * ROW + GAP;
    }
  });
  boxes.push(`<rect x="${cx - cw / 2}" y="${cy - 24}" width="${cw}" height="48" rx="12" fill="${k.brand}"/>`, label(cx, doc.center.sub ? cy : cy + 3, fit(doc.center.title, 9.5, cw - 14), 9.5, k.onBrand, 'InterSemi', 'middle'), ...(doc.center.sub ? [label(cx, cy + 12, fit(doc.center.sub, 6.5, cw - 12), 6.5, k.onBrand, 'Inter', 'middle')] : []));
  let lx = 0;
  const legend = doc.legend.map((l) => { const x = lx; lx += textWidth(l.label, 7.5) + 30; return `<circle cx="${x + 4}" cy="6" r="3.2" fill="${k.tones[l.tone][0]}"/>${label(x + 12, 8.6, l.label, 7.5, k.soft)}`; }).join('');
  // Place restante sous le bloc de titre, légende comprise.
  const free = 595 - TOP - BOTTOM - 172, scale = Math.min(1, free / height);
  const drawing = { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}">${lines.join('')}${boxes.join('')}</svg>`, width: W * scale, height: height * scale, alignment: 'center' };
  return pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: 'landscape', pageMargins: [SIDE, TOP, SIDE, BOTTOM], info: { title: doc.title, author: id.name },
    defaultStyle: base(k), header: pageHeader(id, k, doc.title, doc.subtitle), footer: pageFooter(id, k, id.footer),
    content: [cover(k, doc.title, doc.subtitle), drawing, ...(doc.branches.length ? [] : [{ text: doc.empty, color: k.soft, alignment: 'center' }]), svg(W, 12, legend, { margin: [0, 8, 0, 0] }), ...(doc.note ? [{ text: doc.note, fontSize: 7.5, color: k.soft, margin: [0, 3, 0, 0] }] : [])],
  }).getBlob();
}
