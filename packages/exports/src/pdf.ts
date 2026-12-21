import { base, footer, header, headerCell, lookOf, MARGIN, pdfMake, tableLayout } from './look.ts';
import { display, type Sheet } from './sheet.ts';

/** Liste en PDF : même en-tête que les rapports, tableau aux couleurs de l'entreprise. */
export function toPdf(sheet: Sheet): Promise<Blob> {
  const wide = sheet.columns.length > 5;
  const k = lookOf(sheet.identity, wide ? 842 : 595);
  const total = sheet.columns.reduce((n, c) => n + c.width, 0);
  const usable = k.inner - sheet.columns.length * 14;
  return pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: wide ? 'landscape' : 'portrait', pageMargins: [MARGIN, MARGIN, MARGIN, 50],
    info: { title: sheet.title, author: sheet.identity.name }, defaultStyle: { ...base(k), fontSize: 8.5 },
    footer: footer(k, sheet.identity.footer ?? sheet.identity.name),
    content: [
      ...header(sheet.identity, k, sheet.title, sheet.subtitle, `${sheet.rows.length} ligne${sheet.rows.length > 1 ? 's' : ''}`),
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
