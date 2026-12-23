import type { Cell, Sheet, SheetColumn } from '@preveo/exports';
import type { PdfDetails } from '@preveo/exports/pdf';
import type { ExportList } from '@preveo/shared';
import { Button, Dialog, Icon, Notice, SelectField } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api.ts';
import { byText, identity, logoData, longDate, saveBlob, shortDate, today } from './format.ts';
import { useAction } from './hooks.ts';
import { useReady } from './session.tsx';

/** Un choix de la fenêtre d'export. Seules les valeurs présentes dans la liste sont proposées. */
export type ExportFilter<T> = { label: string;
  /** Valeurs d'une ligne : elle est gardée si l'une d'elles est choisie. */
  of: (row: T) => (string | null | undefined)[]; name: (value: string) => string;
  /** Filtre déjà posé sur la page, repris à l'ouverture. */
  current?: string };
type Props<T> = { list: ExportList; title: string; columns: SheetColumn[];
  /** Toute la liste, sans les filtres de la page. */
  all: T[]; row: (row: T) => Cell[]; filters?: ExportFilter<T>[];
  /** Fiches avec photos, ajoutées au PDF seulement. */
  details?: (rows: T[]) => Promise<PdfDetails> };
type Format = 'pdf' | 'xlsx' | 'csv';

/** Un clic : le PDF de toute la liste. La flèche : choisir le contenu, ou un tableur. */
export function ExportButton<T>({ list, title, columns, all, row, filters = [], details }: Props<T>) {
  const { t } = useTranslation();
  const { me, company } = useReady();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const { busy, error, run } = useAction();
  const kept = (choice: string[]) => all.filter((r) => filters.every((f, i) => !choice[i] || f.of(r).includes(choice[i])));
  const rows = kept(picked);

  const make = (format: Format, choice: string[]) => run(async () => {
    const c = company!, data = kept(choice);
    const names = filters.flatMap((f, i) => (choice[i] ? [f.name(choice[i])] : []));
    const selection = filters.flatMap((f, i) => (choice[i] ? [`${f.label} : ${f.name(choice[i])}`] : [])).join(' · ');
    const id = identity(c, format === 'pdf' ? await logoData(c, me) : null);
    const address = [c.street, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const sheet: Sheet = {
      // Un extrait se présente toujours comme tel, sur le papier comme dans le tableur.
      title, columns, rows: data.map(row), identity: id, listTitle: t('exports.overview'), subtitle: [selection, longDate(today()), `${t('exports.by')} ${me.user.fullName}`].filter(Boolean).join(' · '),
      info: [[t('nav.company'), c.name], [t('company.bce'), c.bceNumber ?? ''], [t('sites.address'), address], [t('company.phone'), c.phone ?? ''], [t('common.email'), c.email ?? ''], [t('company.website'), c.website ?? ''], [t('exports.document'), title], [t('exports.selection'), selection || t('exports.whole')], [t('exports.by'), me.user.fullName], [t('exports.date'), shortDate(today())]],
    };
    await api('POST', '/exports', { list, format });
    const lib = await import('@preveo/exports');
    const blob = format === 'pdf' ? await (await import('@preveo/exports/pdf')).toPdf(sheet, await details?.(data))
      : format === 'xlsx' ? new Blob([lib.toXlsx(sheet)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      : new Blob([lib.toCsv(sheet)], { type: 'text/csv;charset=utf-8' });
    saveBlob(blob, lib.fileName([title, ...names].join(' '), format));
    setOpen(false);
  });
  // Un échec s'explique dans la fenêtre, où l'on peut réessayer.
  const direct = async () => { if (!(await make('pdf', []))) { setPicked([]); setOpen(true); } };
  const options = (f: ExportFilter<T>, i: number) => [...new Set([...all.flatMap(f.of), picked[i]])].filter((v): v is string => Boolean(v)).map((v) => [v, f.name(v)] as const).sort(byText((o) => o[1]));

  return (
    <>
      <span className="split">
        <Button icon="file" busy={busy && !open} aria-label={t('exports.direct', { title })} title={t('exports.directHint')} onClick={() => void direct()}>{t('exports.pdf')}</Button>
        <Button aria-label={t('exports.choose', { title })} title={t('exports.chooseHint')} aria-haspopup="dialog" disabled={busy} onClick={() => { setPicked(filters.map((f) => f.current ?? '')); setOpen(true); }}><Icon name="down" size={18} /></Button>
      </span>
      {open && (
        <Dialog title={t('exports.title')} closeLabel={t('common.close')} onClose={() => setOpen(false)}>
          <div className="stack">
            {filters.some((f, i) => options(f, i).length > 1 || picked[i]) && <div className="grid">
              {filters.map((f, i) => { const o = options(f, i); return (o.length > 1 || picked[i]) && <SelectField key={f.label} label={f.label} value={picked[i] ?? ''} onChange={(v) => setPicked(filters.map((_, n) => (n === i ? v : picked[n] ?? '')))} options={[['', t('exports.any')], ...o]} />; })}
            </div>}
            <div className="row"><p className="muted grow" role="status">{title}, {t('exports.rows', { count: rows.length })}</p>
              {picked.some(Boolean) && <Button onClick={() => setPicked([])}>{t('exports.reset')}</Button>}</div>
            {(['pdf', 'xlsx', 'csv'] as const).map((f) => (
              <button key={f} type="button" className="choice" disabled={busy || !rows.length} onClick={() => void make(f, picked)}>
                <span className="format">{f.toUpperCase()}</span><span><strong>{t(`exports.${f}`)}</strong><span className="muted">{t(`exports.${f}Sub`)}</span></span>
              </button>
            ))}
            {busy && <p className="muted" role="status">{t('exports.making')}</p>}
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </Dialog>
      )}
    </>
  );
}
