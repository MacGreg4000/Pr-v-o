/// <reference path="./pdfmake.d.ts" />
import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import { display, type Sheet } from './sheet.ts';

pdfMake.addVirtualFileSystem(fonts);
const INK = '#15181e', MUTED = '#5f6676', LINE = '#d5dce6', LINK = '#0a5db8';

export function toPdf(sheet: Sheet): Promise<Blob> {
  const wide = sheet.columns.length > 5;
  const inner = (wide ? 842 : 595) - 72;
  const total = sheet.columns.reduce((n, c) => n + c.width, 0);
  const usable = inner - sheet.columns.length * 10;
  const { identity: id } = sheet;
  return pdfMake.createPdf({
    pageSize: 'A4', pageOrientation: wide ? 'landscape' : 'portrait', pageMargins: [36, 36, 36, 48],
    info: { title: sheet.title, author: id.name }, defaultStyle: { fontSize: 9, color: INK },
    footer: (page: number, pages: number) => ({ columns: [{ text: id.footer ?? '' }, { text: `${page} / ${pages}`, alignment: 'right' }], margin: [36, 14, 36, 0], fontSize: 8, color: MUTED }),
    content: [
      { columns: [
        id.logo ? { image: id.logo, fit: [130, 54], width: 150 } : { text: id.name, bold: true, fontSize: 15, color: id.color, width: '*' },
        { stack: [...(id.logo ? [{ text: id.name, bold: true }] : []), ...id.lines], alignment: 'right', color: MUTED, fontSize: 8.5, width: '*' },
      ] },
      { canvas: [{ type: 'rect', x: 0, y: 0, w: inner, h: 4, r: 2, color: id.color }], margin: [0, 12, 0, 14] },
      { text: sheet.title, fontSize: 19, bold: true },
      { text: sheet.subtitle, color: MUTED, margin: [0, 4, 0, 14] },
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: sheet.columns.map((c) => (c.width / total) * usable),
          body: [
            sheet.columns.map((c) => ({ text: c.label, bold: true, color: '#fff', fillColor: id.color })),
            ...sheet.rows.map((r) => sheet.columns.map((_, i) => {
              const c = r[i];
              return c && typeof c === 'object' ? { text: c.text, link: c.link, color: LINK, decoration: 'underline' } : { text: display(sheet, r, i) };
            })),
          ],
        },
        layout: { hLineWidth: () => 0.5, vLineWidth: () => 0, hLineColor: () => LINE, paddingLeft: () => 5, paddingRight: () => 5, paddingTop: () => 5, paddingBottom: () => 5 },
      },
    ],
  }).getBlob();
}
