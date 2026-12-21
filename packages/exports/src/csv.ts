import { display, type Sheet } from './sheet.ts';

/** Point-virgule et BOM : s'ouvre directement dans Excel en français. */
export function toCsv(sheet: Sheet): string {
  const cell = (value: string) => {
    // Une cellule ne doit jamais devenir une formule à l'ouverture.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[;"\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const lines = [sheet.columns.map((c) => c.label), ...sheet.rows.map((r) => sheet.columns.map((_, i) => display(sheet, r, i)))];
  return `\ufeff${lines.map((l) => l.map(cell).join(';')).join('\r\n')}`;
}
