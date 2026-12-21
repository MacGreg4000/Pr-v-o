import type { Cell, Sheet, SheetColumn } from '@preveo/exports';
import type { ExportList } from '@preveo/shared';
import { brand } from '@preveo/ui-tokens';
import { Button, Dialog, Notice } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from './api.ts';
import { useAction } from './hooks.ts';
import { logoUrl, useReady } from './session.tsx';

type Props = { list: ExportList; title: string; columns: SheetColumn[]; rows: () => Cell[][] };
type Format = 'pdf' | 'xlsx' | 'csv';
const dataUrl = (b: Blob) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = ko; r.readAsDataURL(b); });

export function ExportButton({ list, title, columns, rows }: Props) {
  const { t } = useTranslation();
  const { me, company } = useReady();
  const [open, setOpen] = useState(false);
  const { busy, error, run } = useAction();

  const make = (format: Format) => run(async () => {
    const today = new Date().toLocaleDateString('fr-BE');
    const data = rows();
    const c = company!;
    const address = [c.street, [c.postalCode, c.city].filter(Boolean).join(' ')].filter(Boolean) as string[];
    const url = logoUrl(c);
    const sheet: Sheet = {
      title, columns, rows: data, subtitle: `${today}, ${t('exports.by').toLowerCase()} ${me.user.fullName}, ${t('exports.rows', { count: data.length })}`,
      identity: {
        name: [c.name, c.legalForm].filter(Boolean).join(' '), color: c.brandColor ?? brand.color, footer: c.documentFooter,
        lines: [...address, c.bceNumber ? `BCE ${c.bceNumber}` : '', [c.phone, c.email].filter(Boolean).join(' · '), c.website ?? ''].filter(Boolean),
        logo: format === 'pdf' && url ? await dataUrl(await (await fetch(url)).blob()) : null,
      },
      info: [[t('nav.company'), c.name], [t('company.bce'), c.bceNumber ?? ''], [t('sites.address'), address.join(', ')], [t('company.phone'), c.phone ?? ''], [t('common.email'), c.email ?? ''], [t('company.website'), c.website ?? ''], [t('exports.document'), title], [t('exports.by'), me.user.fullName], [t('exports.date'), today]],
    };
    await api('POST', '/exports', { list, format });
    const lib = await import('@preveo/exports');
    const blob = format === 'pdf' ? await (await import('@preveo/exports/pdf')).toPdf(sheet)
      : format === 'xlsx' ? new Blob([lib.toXlsx(sheet)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      : new Blob([lib.toCsv(sheet)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = lib.fileName(title, format);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setOpen(false);
  });

  return (
    <>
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
            {error && <Notice tone="danger">{error}</Notice>}
          </div>
        </Dialog>
      )}
    </>
  );
}
