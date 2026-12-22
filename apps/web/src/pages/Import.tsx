import prompt from '@preveo/shared/kit/prompt.md?raw';
import model from '@preveo/shared/kit/modele.md?raw';
import next from '@preveo/shared/kit/suite.md?raw';
import fix from '@preveo/shared/kit/correction.md?raw';
import { Badge, Button, Empty, Icon, Notice, PageHead, Panel } from '@preveo/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { saveBlob, shortDate } from '../lib/format.ts';
import { useAction, useResource } from '../lib/hooks.ts';

type Row = { section: string; ref: string; line: number; status: 'ready' | 'to_sort' | 'invalid' | 'skipped'; messages: string[]; label: string };
type Result = { errors: string[]; counts: { ready: number; toSort: number; invalid: number; unread: number; skipped: number; blocked: boolean }; rows: Row[] };
type Saved = { toSort: { id: string; entityType: string; ref: string; payload: Record<string, string>; messages: string[]; source: string | null; fileName: string }[]; batches: { id: string; fileName: string; appliedAt: string; applied: number; toSort: number }[] };
const TONE = { ready: 'success', to_sort: 'warning', invalid: 'danger', skipped: 'neutral' } as const;

/** Import d'un fichier préparé avec le kit : aperçu sans rien écrire, puis tout ou rien. */
export default function Import() {
  const { t } = useTranslation();
  const saved = useResource<Saved>('/import');
  const [file, setFile] = useState<{ fileName: string; text: string } | null>(null);
  const [preview, setPreview] = useState<Result | null>(null);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const { busy, error, run, setError } = useAction();

  const choose = (f: File | undefined) => {
    if (!f) return;
    setMessage(''); setError(null);
    void run(async () => {
      const value = { fileName: f.name, text: await f.text() };
      setFile(value);
      setPreview(await api<Result>('POST', '/import/preview', value));
    });
  };
  const apply = () => run(async () => {
    const r = await api<Result>('POST', '/import', file);
    setMessage(t('importer.applied', { count: r.counts.ready }));
    setFile(null); setPreview(null);
    await saved.reload();
  });
  const c = preview?.counts;
  const shown = preview?.rows.filter((r) => r.status !== 'ready' || r.messages.length) ?? [];
  /** Messages recopiés dans la demande de correction : l'IA sait quelles lignes reprendre. */
  const refusals = [...(preview?.errors ?? []), ...(preview?.rows ?? []).filter((r) => r.status === 'invalid').map((r) => `${r.section} ${r.ref} (${t('importer.line', { n: r.line })}) : ${r.messages.join(' ; ')}`)];
  return (
    <>
      <PageHead title={t('importer.title')} sub={t('importer.sub')}>
        <input ref={input} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
        <Button variant="primary" icon="upload" busy={busy && !preview} onClick={() => input.current?.click()}>{t('importer.choose')}</Button>
      </PageHead>
      {error && <Notice tone="danger">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}

      {preview && c && <Panel title={`${t('importer.preview')} · ${file?.fileName ?? ''}`} action={<Button onClick={() => { setPreview(null); setFile(null); }}>{t('importer.cancel')}</Button>}>
        <div className="figures four">
          <Figure value={c.ready} label={t('importer.ready')} />
          <Figure value={c.toSort} label={t('importer.toSort')} />
          <Figure value={c.invalid} label={t('importer.invalid')} />
          <Figure value={c.skipped} label={t('importer.skipped')} />
        </div>
        {preview.errors.map((e) => <Notice key={e} tone="danger">{e}</Notice>)}
        {c.blocked && <Notice tone="danger">{t('importer.blocked')}</Notice>}
        {shown.length > 0 && <ul className="list">{shown.map((r) => (
          <li key={`${r.section}-${r.ref}-${r.line}`} className="row">
            <Badge tone={TONE[r.status]}>{r.status === 'skipped' ? t('importer.again') : t(`importer.${r.status === 'ready' ? 'ready' : r.status === 'to_sort' ? 'toSort' : 'invalid'}`)}</Badge>
            <div className="grow"><strong>{r.ref} · {r.label}</strong><small className="muted">{[t('importer.line', { n: r.line }), ...r.messages].join(' · ')}</small></div>
          </li>))}</ul>}
        <div className="toolbar">
          <Button variant="primary" icon="upload" busy={busy} disabled={c.blocked || (c.ready === 0 && c.toSort === 0)} onClick={() => void apply()}>{t('importer.apply')}</Button>
          <small className="muted">{c.ready === 0 ? t('importer.nothing') : t('importer.applyHint')}</small>
        </div>
      </Panel>}

      <Prompts refusals={refusals} />

      <Panel title={t('importer.toSort')} sub={t('importer.toSortSub')}>
        {saved.data?.toSort.length ? <ul className="list">{saved.data.toSort.map((r) => (
          <li key={r.id} className="row">
            <Badge tone="warning">{t(`importer.kinds.${r.entityType}` as 'importer.kinds.site')}</Badge>
            <div className="grow">
              <strong>{r.ref} · {r.payload.titre || r.payload.libelle || r.payload.nom || r.payload.question || r.payload.fichier || r.payload.controle}</strong>
              <small className="muted">{[...r.messages, r.source, r.fileName].filter(Boolean).join(' · ')}</small>
            </div>
            <Button busy={busy} onClick={() => void run(async () => { await api('POST', `/import/rows/${r.id}/discard`); await saved.reload(); })}>{t('importer.resolve')}</Button>
          </li>))}</ul> : <Empty>{t('importer.noneToSort')}</Empty>}
      </Panel>

      {saved.data && saved.data.batches.length > 0 && <Panel title={t('importer.history')}>
        <ul className="list">{saved.data.batches.map((b) => (
          <li key={b.id} className="row"><Icon name="file" /><div className="grow"><strong>{b.fileName}</strong><small className="muted">{[shortDate(b.appliedAt), t('importer.applied', { count: b.applied }), `${b.toSort} ${t('importer.toSort').toLowerCase()}`].join(' · ')}</small></div></li>
        ))}</ul>
      </Panel>}
    </>
  );
}

/** Textes à copier dans une IA externe. Le modèle suit le prompt : un seul copier-coller, rien à joindre d'autre que les documents. */
function Prompts({ refusals }: { refusals: string[] }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState('');
  const { error, run } = useAction();
  const texts = [
    { key: 'first', text: `${prompt}\n${t('importer.modelBelow')}\n\n${model}` },
    { key: 'next', text: next },
    { key: 'fix', text: `${fix}\n${refusals.length ? refusals.map((r) => `- ${r}`).join('\n') : t('importer.pasteErrors')}\n` },
  ] as const;
  const copy = (key: string, text: string) => run(async () => { await navigator.clipboard.writeText(text); setCopied(key); });
  return (
    <Panel title={t('importer.prepare')} sub={t('importer.prepareSub')} action={<Button icon="export" onClick={() => saveBlob(new Blob([model], { type: 'text/markdown' }), 'modele-import-preveo.md')}>{t('importer.model')}</Button>}>
      {error && <Notice tone="danger">{error}</Notice>}
      <Notice tone="warning">{t('importer.never')}</Notice>
      <ol className="steps">{(['step1', 'step2', 'step3', 'step4'] as const).map((k) => <li key={k}>{t(`importer.${k}`)}</li>)}</ol>
      <ul className="rows">{texts.map(({ key, text }) => (
        <li key={key} className="line wrap">
          <div className="grow"><strong>{t(`importer.prompts.${key}`)}</strong><small>{key === 'fix' && refusals.length ? t('importer.fixReady', { count: refusals.length }) : t(`importer.prompts.${key}Sub`)}</small></div>
          <Button variant={key === 'first' ? 'primary' : 'secondary'} onClick={() => void copy(key, text)}>{copied === key ? t('common.copied') : t('common.copy')}</Button>
          <details className="prompt"><summary>{t('importer.read')}</summary><pre>{text}</pre></details>
        </li>))}</ul>
    </Panel>
  );
}

const Figure = ({ value, label }: { value: number; label: string }) => <div className="figure panel"><strong>{value}</strong><span>{label}</span></div>;
