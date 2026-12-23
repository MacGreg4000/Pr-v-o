import { cellText, type Sheet } from './sheet.ts';

/* Un .xlsx est un ZIP de fichiers XML. Écrit ici sans bibliothèque : nos listes n'ont besoin que de texte, dates, nombres et liens (D36). */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (data: Uint8Array) => { let c = 0xffffffff; for (const b of data) c = CRC[(c ^ b) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const record = (signature: number, fields: [number, 2 | 4][]) => {
    const view = new DataView(new ArrayBuffer(4 + fields.reduce((n, f) => n + f[1], 0)));
    view.setUint32(0, signature, true);
    let at = 4;
    for (const [value, size] of fields) { if (size === 4) view.setUint32(at, value, true); else view.setUint16(at, value, true); at += size; }
    return new Uint8Array(view.buffer);
  };
  const body: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const n = encoder.encode(name), d = encoder.encode(content);
    const common: [number, 2 | 4][] = [[20, 2], [2048, 2], [0, 2], [0, 2], [23692, 2], [crc32(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
    const local = record(0x04034b50, common);
    body.push(local, n, d);
    directory.push(record(0x02014b50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), n);
    offset += local.length + n.length + d.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0);
  const parts = [...body, ...directory, record(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]])];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// Les caractères de contrôle sont interdits en XML.
const xml = (s: string) => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ESCAPES[c]!);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items: string[]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.join('')}</Relationships>`;
const column = (i: number): string => (i >= 26 ? column(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
/** Texte écrit tel quel : « =1+1 » reste du texte. */
const textCell = (ref: string, value: string, style: number) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
const excelDate = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000 + 25_569;

export function toXlsx(sheet: Sheet): Uint8Array<ArrayBuffer> {
  const links: [string, string][] = [];
  const rows = sheet.rows.map((row, j) => `<row r="${j + 2}">${sheet.columns.map((c, i) => {
    const ref = `${column(i)}${j + 2}`, value = row[i], text = cellText(value);
    if (!text) return `<c r="${ref}" s="1"/>`;
    if (c.type === 'date') return `<c r="${ref}" s="3"><v>${excelDate(text)}</v></c>`;
    if (c.type === 'number' && Number.isFinite(Number(text))) return `<c r="${ref}" s="1"><v>${Number(text)}</v></c>`;
    if (typeof value === 'object' && value && 'link' in value) { links.push([ref, value.link]); return textCell(ref, text, 4); }
    return textCell(ref, text, 1);
  }).join('')}</row>`).join('');
  const end = `${column(sheet.columns.length - 1)}`, last = sheet.rows.length + 1;
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`],
    ['_rels/.rels', rels([`<Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/>`])],
    ['xl/workbook.xml', `${HEAD}<workbook ${MAIN}><sheets><sheet name="Liste" sheetId="1" r:id="rId1"/><sheet name="Informations" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Liste!$A$1:$${end}$${last}</definedName></definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([['worksheet', 'worksheets/sheet1.xml'], ['worksheet', 'worksheets/sheet2.xml'], ['styles', 'styles.xml']].map(([t, f], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${f}"/>`))],
    ['xl/styles.xml', `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0A5DB8"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${sheet.identity.color.slice(1).toUpperCase()}"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${HEAD}<worksheet ${MAIN}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${sheet.columns.map((c, i) => textCell(`${column(i)}1`, c.label, 2)).join('')}</row>${rows}</sheetData><autoFilter ref="A1:${end}${last}"/>${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l[0]}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`],
    ...(links.length ? [['xl/worksheets/_rels/sheet1.xml.rels', rels(links.map((l, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/hyperlink" Target="${xml(l[1])}" TargetMode="External"/>`))] as [string, string]] : []),
    ['xl/worksheets/sheet2.xml', `${HEAD}<worksheet ${MAIN}><cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="60" customWidth="1"/></cols><sheetData>${sheet.info.map((r, j) => `<row r="${j + 1}">${textCell(`A${j + 1}`, r[0], 1)}${textCell(`B${j + 1}`, r[1], 1)}</row>`).join('')}</sheetData></worksheet>`],
  ]);
}
