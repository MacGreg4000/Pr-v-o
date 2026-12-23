import { base, BOTTOM, card, cover, type Fact, factsGrid, lookOf, pageFooter, pageHeader, pdfMake, type Photo, pill, SIDE, sectionTitle, signatureBox, small, statsBar, tableLayout, type Tone, TOP } from './look.ts';
import type { Identity } from './sheet.ts';

export type { Fact, Photo, Tone } from './look.ts';
export type ReportCell = string | { text: string; link: string } | { text: string; tone: Tone };
export type ReportItem = { title: string; tag?: { text: string; tone: Tone }; text?: string | null; facts?: Fact[]; photos?: Photo[]; note?: string };
export type ReportSection = {
  title: string; count?: number; intro?: string; stats?: { label: string; count: number; tone: Tone }[]; bullets?: { text: string; tone: Tone }[];
  table?: { columns: string[]; widths?: (number | '*')[]; rows: ReportCell[][] }; items?: ReportItem[];
};
/** Un document : bloc de titre, informations clés, sections numérotées, signature. Images en data URL. */
export type ReportDoc = {
  identity: Identity; title: string; subtitle: string; facts: [string, string][]; factColumns?: number; note?: string; kicker?: string; landscape?: boolean;
  sections: ReportSection[];
  signature?: { label: string; name: string; role: string | null; date: string; image: string | null } | null;
  footer?: string;
};

export function toReportPdf(doc: ReportDoc): Promise<Blob> {
  const { identity: id } = doc, k = lookOf(id, doc.landscape ? 842 : 595);
  const cell = (c: ReportCell, i: number, width: number | '*' | undefined) => {
    if (typeof c === 'string') return i === 0 ? { text: c, font: 'InterSemi', fontSize: 8.5 } : { text: c, fontSize: 8.5 };
    return 'link' in c ? { text: c.text, link: c.link, color: k.brand, decoration: 'underline', fontSize: 8.5 } : pill(k, c.text, c.tone, { margin: [0, -1, 0, 0] }, typeof width === 'number' ? width : Infinity);
  };
  const table = (t: NonNullable<ReportSection['table']>) => ({
    table: { headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: t.widths ?? t.columns.map(() => '*'), body: [t.columns.map((c) => small(k, c)), ...t.rows.map((r) => r.map((c, i) => cell(c, i, t.widths?.[i])))] },
    layout: tableLayout(k),
  });
  return pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: doc.landscape ? 'landscape' : 'portrait', pageMargins: [SIDE, TOP, SIDE, BOTTOM], info: { title: doc.title, author: id.name },
    defaultStyle: base(k), header: pageHeader(id, k, doc.title, doc.subtitle), footer: pageFooter(id, k, doc.footer ?? id.footer),
    // Un titre de section ne reste jamais seul en bas de page.
    pageBreakBefore: (node: { headlineLevel?: number; startPosition: { verticalRatio: number } }) => node.headlineLevel === 1 && node.startPosition.verticalRatio > 0.86,
    content: [
      cover(k, doc.title, doc.subtitle, doc.kicker),
      ...(doc.facts.length ? [factsGrid(k, doc.facts, doc.factColumns)] : []),
      ...(doc.note ? [{ text: doc.note, color: k.soft, fontSize: 8, margin: [0, 4, 0, 0] }] : []),
      ...doc.sections.flatMap((s, i) => {
        const title = sectionTitle(k, i + 1, s.title, s.count);
        const head = [
          ...(s.intro ? [{ text: s.intro, margin: [0, 0, 0, 8] }] : []),
          ...(s.stats ? statsBar(k, s.stats) : []),
          ...(s.bullets ?? []).map((b) => ({ columns: [{ width: 13, canvas: [{ type: 'ellipse', x: 3, y: 6.5, r1: 2.6, r2: 2.6, color: k.tones[b.tone][0] }] }, { width: '*', text: b.text }], margin: [0, 2, 0, 2] })),
          ...(s.table?.rows.length ? [table(s.table)] : []),
        ];
        const items = s.items ?? [];
        // Titre et première carte restent ensemble.
        return head.length || !items.length ? [title, ...head, ...(items.length && s.table ? [{ text: '', margin: [0, 0, 0, 16] }] : []), ...items.flatMap((it, j) => card(k, j + 1, it))]
          : items.flatMap((it, j) => card(k, j + 1, it, j ? [] : [title]));
      }),
      ...(doc.signature ? [signatureBox(k, doc.signature)] : []),
    ],
  }).getBlob();
}
