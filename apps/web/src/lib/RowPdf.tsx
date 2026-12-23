import type { ExportList } from '@preveo/shared';
import { Button } from '@preveo/ui';
import { useTranslation } from 'react-i18next';
import { api } from './api.ts';
import { saveBlob } from './format.ts';
import { useAction, useErrorText } from './hooks.ts';
import { useSession } from './session.tsx';

/** PDF d'une ligne de liste, sans ouvrir la fiche. « list » : document créé à la demande, donc noté au journal. « make » rend null si le document n'est ni sur l'appareil ni joignable. */
export function RowPdf({ list, title, make }: { list?: ExportList; title: string; make: () => Promise<Blob | null> }) {
  const { t } = useTranslation();
  const { notify } = useSession();
  const text = useErrorText();
  const { busy, run } = useAction();
  const click = () => void run(async () => {
    try {
      if (list) await api('POST', '/exports', { list, format: 'pdf' });
      const blob = await make();
      if (blob) saveBlob(blob, (await import('@preveo/exports')).fileName(title, 'pdf')); else notify(t('exports.gone'));
    } catch (e) { notify(text(e)); }
  });
  return <Button busy={busy} aria-label={t('exports.one', { title })} onClick={click}>{t('exports.pdf')}</Button>;
}
