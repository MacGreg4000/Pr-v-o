import { base, factsGrid, headerCell, type Look, lookOf, pageFooter, pageHeader, pdfMake, SIDE, sectionTitle, tableLayout, titleBlock, TOP, BOTTOM } from './look.ts';
import type { Identity } from './sheet.ts';

export type Tone = 'neutral' | 'low' | 'medium' | 'high' | 'critical' | 'good';
const color = (k: Look, t: Tone) => ({ neutral: k.soft, low: k.success, good: k.success, medium: k.warning, high: k.danger, critical: k.danger })[t];

/** Un rapport : en-tête de l'entreprise, informations clés, sections numérotées, signature. Images en data URL. */
export type ReportDoc = {
  identity: Identity; title: string; subtitle: string; facts: [string, string][]; note?: string; kicker?: string;
  sections: { title: string; intro?: string; items?: ReportItem[]; table?: { columns: string[]; widths?: (number | '*')[]; rows: string[][] } }[];
  signature?: { label: string; name: string; role: string | null; date: string; image: string | null } | null;
  footer?: string;
};
export type ReportItem = { title: string; tag?: { text: string; tone: Tone }; lines?: string[]; text?: string | null; photos?: string[] };

export function toReportPdf(doc: ReportDoc): Promise<Blob> {
  const { identity: id } = doc, k = lookOf(id);
  // Constats : tableau numéroté. Numéro | constat et détails | gravité. Photos légendées sous le texte.
  const items = (n: number, list: ReportItem[]) => {
    const photoW = (k.inner - 28 - 90 - 24) / 3 - 6;
    return {
      table: {
        headerRows: 1, dontBreakRows: true, widths: [22, '*', 78],
        body: [
          [headerCell(k, 'N°'), headerCell(k, 'Constat'), headerCell(k, 'Gravité')],
          ...list.map((it, i) => [
            { text: `${n}.${i + 1}`, font: 'InterSemi', color: k.soft },
            { stack: [
              { text: it.title, font: 'InterSemi', fontSize: 9.5 },
              ...(it.text ? [{ text: it.text, margin: [0, 3, 0, 0] }] : []),
              ...(it.lines?.length ? [{ text: it.lines.join('  ·  '), color: k.soft, fontSize: 7.5, margin: [0, 4, 0, 0] }] : []),
              ...(it.photos?.length ? [{ margin: [0, 7, 0, 2], columns: it.photos.slice(0, 6).map((p, j) => ({ width: photoW, stack: [{ image: p, fit: [photoW, photoW * 0.75] }, { text: `Photo ${n}.${i + 1}.${j + 1}`, fontSize: 6.5, color: k.soft, margin: [0, 2, 0, 0] }] })), columnGap: 6 }] : []),
            ] },
            it.tag ? { columns: [{ width: 8, canvas: [{ type: 'ellipse', x: 3, y: 5.5, r1: 3, r2: 3, color: color(k, it.tag.tone) }] }, { width: '*', text: it.tag.text, fontSize: 8.5, font: 'InterSemi' }] } : { text: '' },
          ]),
        ],
      },
      layout: tableLayout(k),
    };
  };
  let n = 0;
  return pdfMake.createPdf({
    pageSize: 'A4', pageMargins: [SIDE, TOP, SIDE, BOTTOM], info: { title: doc.title, author: id.name },
    defaultStyle: base(k),
    header: pageHeader(id, k, doc.title, doc.subtitle),
    footer: pageFooter(id, k, doc.footer ?? id.footer),
    content: [
      ...titleBlock(k, doc.title, doc.subtitle, doc.kicker),
      factsGrid(k, doc.facts),
      ...(doc.note ? [{ text: doc.note, color: k.soft, italics: true, fontSize: 8, margin: [0, 4, 0, 0] }] : []),
      ...doc.sections.flatMap((s) => {
        n += 1;
        return [
          sectionTitle(k, n, s.title),
          ...(s.intro ? [{ text: s.intro, margin: [0, 0, 0, 6] }] : []),
          ...(s.items?.length ? [items(n, s.items)] : []),
          ...(s.table ? [{ table: { headerRows: 1, dontBreakRows: true, widths: s.table.widths ?? s.table.columns.map(() => '*'), body: [s.table.columns.map((c) => headerCell(k, c)), ...s.table.rows] }, layout: tableLayout(k) }] : []),
        ];
      }),
      ...(doc.signature ? [{ unbreakable: true, margin: [0, 26, 0, 0], columns: [
        { width: '*', text: '' },
        { width: 230, table: { widths: ['*'], body: [[{ margin: [10, 8, 10, 10], stack: [
          { text: doc.signature.label, font: 'InterSemi', fontSize: 8.5 },
          doc.signature.image ? { image: doc.signature.image, fit: [190, 60], margin: [0, 6, 0, 4] } : { text: '', margin: [0, 40, 0, 0] },
          { text: [doc.signature.name, doc.signature.role].filter(Boolean).join(', ') },
          { text: `Le ${doc.signature.date}`, color: k.soft, fontSize: 8 },
        ] }]] }, layout: { hLineWidth: () => 0.6, vLineWidth: () => 0.6, hLineColor: () => k.rule, vLineColor: () => k.rule } },
      ] }] : []),
    ],
  }).getBlob();
}
