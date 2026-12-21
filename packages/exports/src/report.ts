import { base, facts, footer, header, headerCell, type Look, lookOf, MARGIN, pdfMake, sectionTitle, tableLayout } from './look.ts';
import type { Identity } from './sheet.ts';

export type Tone = 'neutral' | 'low' | 'medium' | 'high' | 'critical' | 'good';
const color = (k: Look, t: Tone) => ({ neutral: k.muted, low: k.success, good: k.success, medium: k.warning, high: k.danger, critical: k.danger })[t];

/** Un document court et lisible : en-tête de l'entreprise, faits, sections, signature. Images en data URL. */
export type ReportDoc = {
  identity: Identity; title: string; subtitle: string; facts: [string, string][]; note?: string; kicker?: string;
  sections: { title: string; intro?: string; items?: ReportItem[]; table?: { columns: string[]; widths?: (number | '*')[]; rows: string[][] } }[];
  signature?: { label: string; name: string; role: string | null; date: string; image: string | null } | null;
  footer?: string;
};
export type ReportItem = { title: string; tag?: { text: string; tone: Tone }; lines?: string[]; text?: string | null; photos?: string[] };

export function toReportPdf(doc: ReportDoc): Promise<Blob> {
  const { identity: id } = doc, k = lookOf(id);
  // Carte de constat : fond clair, liseré à gauche dans la couleur de la gravité.
  const item = (it: ReportItem) => {
    const tone = it.tag ? color(k, it.tag.tone) : k.brand;
    return {
      unbreakable: (it.photos?.length ?? 0) < 3, margin: [0, 0, 0, 8],
      table: { widths: ['*'], body: [[{ margin: [10, 8, 10, 9], stack: [
        { columns: [
          { text: it.title, font: 'InterSemi', fontSize: 10.5, width: '*' },
          ...(it.tag ? [
            { width: 6, canvas: [{ type: 'ellipse', x: 3, y: 7, r1: 3, r2: 3, color: tone }], margin: [8, 0, 0, 0] },
            { width: 'auto', text: it.tag.text, color: tone, bold: true, fontSize: 8, margin: [12, 2, 0, 0] },
          ] : []),
        ] },
        ...(it.lines?.length ? [{ text: it.lines.join('  ·  '), color: k.muted, fontSize: 8, margin: [0, 3, 0, 0] }] : []),
        ...(it.text ? [{ text: it.text, margin: [0, 6, 0, 0] }] : []),
        ...(it.photos?.length ? [{ columns: it.photos.map((p) => ({ image: p, fit: [150, 112], width: 'auto' })), columnGap: 8, margin: [0, 8, 0, 0] }] : []),
      ] }]] },
      layout: { hLineWidth: () => 0, vLineWidth: (i: number) => (i === 0 ? 3 : 0), vLineColor: () => tone, fillColor: () => k.card, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
    };
  };
  return pdfMake.createPdf({
    pageSize: 'A4', pageMargins: [MARGIN, MARGIN, MARGIN, 50], info: { title: doc.title, author: id.name }, defaultStyle: base(k),
    footer: footer(k, doc.footer ?? id.footer ?? id.name),
    content: [
      ...header(id, k, doc.title, doc.subtitle, doc.kicker),
      ...facts(k, doc.facts),
      ...(doc.note ? [{ text: doc.note, color: k.muted, italics: true, fontSize: 8.5, margin: [0, 4, 0, 4] }] : []),
      ...doc.sections.flatMap((s) => [
        sectionTitle(k, s.title, s.items?.length ?? s.table?.rows.length),
        ...(s.intro ? [{ text: s.intro, margin: [0, 0, 0, 8] }] : []),
        ...(s.items ?? []).map(item),
        ...(s.table ? [{ table: { headerRows: 1, dontBreakRows: true, widths: s.table.widths ?? s.table.columns.map(() => '*'), body: [s.table.columns.map((c) => headerCell(k, c)), ...s.table.rows] }, layout: tableLayout(k) }] : []),
      ]),
      ...(doc.signature ? [{ unbreakable: true, margin: [0, 16, 0, 0], table: { widths: [240], body: [[{ margin: [12, 10, 12, 10], stack: [
        { text: doc.signature.label.toUpperCase(), color: k.muted, fontSize: 7, bold: true, characterSpacing: 0.6 },
        ...(doc.signature.image ? [{ image: doc.signature.image, fit: [200, 70], margin: [0, 6, 0, 4] }] : []),
        { text: [doc.signature.name, doc.signature.role].filter(Boolean).join(', '), font: 'InterSemi', margin: [0, 2, 0, 0] },
        { text: doc.signature.date, color: k.muted, fontSize: 8.5 },
      ] }]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => k.tint } }] : []),
    ],
  }).getBlob();
}
