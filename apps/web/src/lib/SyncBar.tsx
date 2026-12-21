import { Button, Dialog, Icon, Notice } from '@preveo/ui';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEngine, useSyncState } from '../data/store.tsx';
import { shortDate } from './format.ts';
import { useErrorText } from './hooks.ts';
import { RequestError } from './api.ts';

/** Bandeau discret : hors ligne, en attente, refusé ou en conflit. Ouvre le détail. */
export function SyncBar() {
  const { t } = useTranslation();
  const s = useSyncState();
  const [open, setOpen] = useState(false);
  const problems = s.refused + s.conflicts;
  const tone = problems ? 'danger' : !s.online || s.failed ? 'warning' : 'neutral';
  const text = problems ? `${t('sync.refusedTitle')} · ${problems}` : !s.online ? `${t('sync.offline')} · ${t('sync.pending', { count: s.pending })}` : s.pending ? (s.busy ? t('sync.syncing') : t('sync.pending', { count: s.pending })) : t('sync.synced');
  return (
    <>
      <button type="button" className={`sync-pill ${tone}`} onClick={() => setOpen(true)} aria-label={`${t('sync.title')} : ${text}`}><Icon name="cloud" size={16} /><span>{text}</span></button>
      {s.durable === false && !s.installed && !s.online && <Notice tone="warning">{t('sync.notDurable')}</Notice>}
      {open && <SyncDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function SyncDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const engine = useEngine();
  const s = useSyncState();
  const errorText = useErrorText();
  const refused = useLiveQuery(() => engine.db.outbox.filter((p) => Boolean(p.refused)).toArray(), [engine]) ?? [];
  const files = useLiveQuery(() => engine.db.files.filter((f) => Boolean(f.refused)).toArray(), [engine]) ?? [];
  const conflicts = useLiveQuery(() => engine.db.syncConflicts.filter((c) => !c.resolvedAt && !c.deletedAt).toArray(), [engine]) ?? [];
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  return (
    <Dialog title={t('sync.title')} closeLabel={t('common.close')} onClose={onClose}>
      <div className="stack">
        <p className="muted">{s.lastSync ? t('sync.last', { date: `${shortDate(s.lastSync)} ${new Date(s.lastSync).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}` }) : t('sync.never')} · {t('sync.pending', { count: s.pending })}</p>
        {s.failed && <Notice tone="warning">{t('sync.failed')}</Notice>}
        {s.durable === false && !s.installed && <Notice tone="warning">{t('sync.notDurable')}</Notice>}
        {(refused.length > 0 || files.length > 0) && <section className="stack"><h3>{t('sync.refusedTitle')}</h3><p className="muted">{t('sync.refusedHelp')}</p>
          <ul className="rows">
            {refused.map((p) => <li key={p.seq} className="line"><span className="grow"><strong>{t(`sync.entities.${p.entity}`)}</strong><small>{errorText(new RequestError(p.refused!))}</small></span><Button variant="danger" disabled={busy} onClick={() => confirm(t('sync.confirmDiscard')) && act(() => engine.discard(p.seq!))}>{t('sync.discard')}</Button></li>)}
            {files.map((f) => <li key={f.id} className="line"><span className="grow"><strong>{t('sync.fileWaiting')}</strong><small>{errorText(new RequestError(f.refused!))}</small></span><Button variant="danger" disabled={busy} onClick={() => confirm(t('sync.confirmDiscard')) && act(() => engine.discardFile(f.id))}>{t('sync.discard')}</Button></li>)}
          </ul></section>}
        {conflicts.length > 0 && <section className="stack"><h3>{t('sync.conflictsTitle')}</h3><p className="muted">{t('sync.conflictsHelp')}</p>
          <ul className="rows">{conflicts.map((c) => (
            <li key={c.id} className="line wrap"><span className="grow"><strong>{t(`sync.entities.${c.tableName as 'visits'}`)}</strong><small>{t('sync.mine')} : {Object.entries(c.rejectedValues).map(([k, v]) => `${k} = ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · ')}</small></span>
              <span className="row"><Button disabled={busy} onClick={() => act(() => engine.resolve(c.id, false))}>{t('sync.keepServer')}</Button><Button variant="primary" disabled={busy} onClick={() => act(() => engine.resolve(c.id, true))}>{t('sync.applyMine')}</Button></span></li>
          ))}</ul></section>}
        <Button variant="primary" icon="cloud" busy={s.busy || busy} onClick={() => void engine.run()}>{t('sync.now')}</Button>
      </div>
    </Dialog>
  );
}
