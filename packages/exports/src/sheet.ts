import type { PrintTone } from '@preveo/ui-tokens';

/** Une seule définition de colonnes par liste, pour les trois formats. */
export type Cell = string | number | { text: string; link: string } | { text: string; tone: PrintTone } | null;
export type SheetColumn = { label: string; width: number; type?: 'text' | 'date' | 'number' };
export type Identity = { name: string; lines: string[]; footer: string | null; color: string; second?: string | null; logo: string | null };
export type Sheet = {
  title: string; subtitle: string; /** Titre du tableau dans le PDF. */ listTitle?: string; columns: SheetColumn[];
  /** Dates au format AAAA-MM-JJ. */
  rows: Cell[][];
  info: [string, string][]; identity: Identity;
};
export const cellText = (c: Cell | undefined) => (c === null || c === undefined ? '' : typeof c === 'object' ? c.text : String(c));
export const frenchDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const display = (sheet: Sheet, row: Cell[], i: number) => {
  const text = cellText(row[i]);
  return text && sheet.columns[i]?.type === 'date' ? frenchDate(text) : text;
};
export const fileName = (title: string, ext: string, today = new Date()) =>
  `${title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${today.toLocaleDateString('sv')}.${ext}`;
