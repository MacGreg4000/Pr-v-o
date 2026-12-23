import type { Cell, Sheet, SheetColumn } from '@preveo/exports';
import type { PdfDetails } from '@preveo/exports/pdf';
import type { ExportList } from '@preveo/shared';
import { Button, Dialog, Notice } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api.ts';
import { identity, logoData, longDate, saveBlob, shortDate, today } from './format.ts';
import { useAction } from './hooks.ts';
import { useReady } from './session.tsx';

type Props = { list: ExportList; title: string; columns: SheetColumn[]; rows: () => Cell[][];
  /** Fiches avec photos, ajoutées au PDF seulement. */
  details?: () => Promise<PdfDetails> };
type Format = 'pdf' | 'xlsx' | 'csv';

export function ExportButton({ list, title, columns, rows, details }: Props) {
  const { t } = useTranslation();
  const { me, company } = useReady();
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();

  const make = (format: Format) => run(async () => {
    const c = company!, data = rows();
    const id = identity(c, format === 'pdf' ? await logoData(c, me) : null);
    const address = [c.street, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const sheet: Sheet = {
      title, columns, rows: data, identity: id, listTitle: t('exports.overview'), subtitle: `${longDate(today())} · ${t('exports.by')} ${me.user.fullName}`,
      info: [[t('nav.company'), c.name], [t('company.bce'), c.bceNumber ?? ''], [t('sites.address'), address], [t('company.phone'), c.phone ?? ''], [t('common.email'), c.email ?? ''], [t('company.website'), c.website ?? ''], [t('exports.document'), title], [t('exports.by'), me.user.fullName], [t('exports.date'), shortDate(today())]],
    };
    await api('POST', '/exports', { list, format });
    const lib = await import('@preveo/exports');
    const blob = format === 'pdf' ? await (await import('@preveo/exports/pdf')).toPdf(sheet, await details?.())
      : format === 'xlsx' ? new Blob([lib.toXlsx(sheet)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      : new Blob([lib.toCsv(sheet)], { type: 'text/csv;charset=utf-8' });
    saveBlob(blob, lib.fileName(title, format));
    setOpen(false);
  });

  // Un échec s'explique dans la fenêtre d'export, où l'on peut réessayer.
  const direct = async () => { if (!(await make('pdf'))) setOpen(true); };

  return (
    <>
      <Button icon="file" busy={busy && !open} aria-label={t('exports.direct', { title })} onClick={() => void direct()}>{t('exports.pdf')}</Button>
      <Button icon="export" onClick={() => setOpen(true)}>{t('common.export')}</Button>
      {open && (
        <Dialog title={t('exports.title')} closeLabel={t('common.close')} onClose={() => setOpen(false)}>
          <div className="stack">
            <p className="muted">{title}, {t('exports.rows', { count: rows().length })}</p>
            {(['pdf', 'xlsx', 'csv'] as const).map((f) => (
              <button key={f} type="button" className="choice" disabled={busy} onClick={() => make(f)}>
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
