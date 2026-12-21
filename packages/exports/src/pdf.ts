import { base, headerCell, lookOf, pageFooter, pageHeader, pdfMake, SIDE, tableLayout, titleBlock, TOP, BOTTOM } from './look.ts';
import { display, type Sheet } from './sheet.ts';

/** Liste en PDF : même en-tête et même pied que les rapports, tableau sobre. */
export function toPdf(sheet: Sheet): Promise<Blob> {
  const wide = sheet.columns.length > 5;
  const k = lookOf(sheet.identity, wide ? 842 : 595);
  const total = sheet.columns.reduce((n, c) => n + c.width, 0);
  const usable = k.inner - sheet.columns.length * 12;
  const today = new Date().toLocaleDateString('fr-BE');
  return pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: wide ? 'landscape' : 'portrait', pageMargins: [SIDE, TOP, SIDE, BOTTOM],
    info: { title: sheet.title, author: sheet.identity.name }, defaultStyle: { ...base(k), fontSize: 8.5 },
    header: pageHeader(sheet.identity, k, sheet.title, `Extrait le ${today}`),
    footer: pageFooter(sheet.identity, k, sheet.identity.footer),
    content: [
      ...titleBlock(k, sheet.title, [sheet.subtitle, `${sheet.rows.length} ligne${sheet.rows.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')),
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: sheet.columns.map((c) => (c.width / total) * usable),
          body: [
            sheet.columns.map((c) => headerCell(k, c.label)),
            ...sheet.rows.map((r) => sheet.columns.map((_, i) => {
              const c = r[i];
              return c && typeof c === 'object' ? { text: c.text, link: c.link, color: k.brand, decoration: 'underline' } : { text: display(sheet, r, i) };
            })),
          ],
        },
        layout: tableLayout(k),
      },
    ],
  }).getBlob();
}
