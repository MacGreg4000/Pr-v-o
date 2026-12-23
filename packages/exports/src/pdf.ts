import { SIDE } from './look.ts';
import { type ReportSection, type Tone, toReportPdf } from './report.ts';
import { display, type Sheet } from './sheet.ts';

/** Ce qu'une liste ajoute à son tableau dans le PDF : fiches détaillées avec photos. « table: false » quand les fiches disent déjà tout. */
export type PdfDetails = { table?: boolean; sections: ReportSection[] };
const SEVERITY: Tone[] = ['critical', 'high', 'medium', 'neutral', 'low', 'good'];

/** Liste en PDF : même mise en page que les rapports. La répartition vient de la colonne d'état. */
export function toPdf(sheet: Sheet, details?: PdfDetails): Promise<Blob> {
  const total = sheet.columns.reduce((n, c) => n + c.width, 0), landscape = total > 110;
  const usable = (landscape ? 842 : 595) - 2 * SIDE - (sheet.columns.length - 1) * 10;
  // La dernière colonne colorée est l'état ; une priorité colorée ne se compte pas avec lui.
  const state = sheet.columns.findLastIndex((_, i) => sheet.rows.some((r) => { const c = r[i]; return c && typeof c === 'object' && 'tone' in c; }));
  const counts = new Map<string, { label: string; count: number; tone: Tone }>();
  for (const c of sheet.rows.map((r) => r[state])) if (c && typeof c === 'object' && 'tone' in c) { const s = counts.get(c.text) ?? { label: c.text, count: 0, tone: c.tone }; s.count += 1; counts.set(c.text, s); }
  const stats = [...counts.values()].sort((a, b) => SEVERITY.indexOf(a.tone) - SEVERITY.indexOf(b.tone));
  return toReportPdf({
    identity: sheet.identity, title: sheet.title, subtitle: sheet.subtitle, landscape, facts: [],
    sections: [
      ...(details?.table === false ? [] : [{
        title: sheet.listTitle ?? sheet.title, count: sheet.rows.length, ...(stats.length ? { stats } : {}),
        table: { columns: sheet.columns.map((c) => c.label), widths: sheet.columns.map((c) => (c.width / total) * usable), rows: sheet.rows.map((r) => sheet.columns.map((_, i) => { const c = r[i]; return c && typeof c === 'object' ? c : display(sheet, r, i); })) },
      }]),
      ...(details?.sections ?? []),
    ],
  });
}
