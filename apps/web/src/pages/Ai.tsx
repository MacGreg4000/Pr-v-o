import { Badge, Button, Checkbox, Empty, Notice, PageHead, Panel } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { shortDate } from '../lib/format.ts';
import { useAction, useResource } from '../lib/hooks.ts';
import { useReady } from '../lib/session.tsx';

type Settings = { enabled: boolean; shareNames: boolean; url: string; connections: { id: string; client: string; user: string; canPropose: boolean; createdAt: string; lastUsedAt: string | null }[] };
type Proposal = { id: string; kind: 'finding' | 'action' | 'deadline' | 'visit_summary'; payload: Record<string, unknown>; source: string | null; createdAt: string; user: string };

/** Connexion d'une IA externe : réglage par l'administrateur, connexions, propositions à valider. */
export default function Ai() {
  const { t } = useTranslation();
  const { me } = useReady();
  const settings = useResource<Settings>('/ai');
  const editor = me.role === 'admin' || me.role === 'editor';
  const { busy, error, run } = useAction();
  const [copied, setCopied] = useState(false);
  const s = settings.data;
  const save = (v: Partial<Settings>) => run(async () => { await api('PUT', '/ai', { enabled: v.enabled ?? s!.enabled, shareNames: v.shareNames ?? s!.shareNames }); await settings.reload(); });
  return (
    <>
      <PageHead title={t('ai.title')} sub={t('ai.sub')} />
      {error && <Notice tone="danger">{error}</Notice>}
      {s && <Panel title={t('ai.title')}>
        {me.role === 'admin'
          ? <div className="stack">
              <Checkbox label={t('ai.enable')} checked={s.enabled} onChange={(enabled) => void save({ enabled })} />
              <Checkbox label={t('ai.names')} checked={s.shareNames} onChange={(shareNames) => void save({ shareNames })} />
              <small className="muted">{t('ai.namesHint')}</small>
            </div>
          : !s.enabled && <p className="muted">{t('ai.off')}</p>}
        {s.enabled && <div className="stack">
          <strong>{t('ai.url')}</strong>
          <div className="toolbar"><code className="grow">{s.url}</code><Button busy={busy} onClick={() => { void navigator.clipboard.writeText(s.url).then(() => setCopied(true)); }}>{copied ? t('common.copied') : t('common.copy')}</Button></div>
          <small className="muted">{t('ai.how')}</small>
          <Notice tone="warning">{t('ai.consentNever')}</Notice>
        </div>}
      </Panel>}
      {s && s.enabled && <Panel title={t('ai.connections')}>
        {s.connections.length ? <ul className="list">{s.connections.map((k) => (
          <li key={k.id} className="row">
            <div className="grow"><strong>{k.client}</strong><small className="muted">{[me.role === 'admin' && k.user, k.lastUsedAt && t('ai.lastUsed', { date: shortDate(k.lastUsedAt) })].filter(Boolean).join(' · ')}</small></div>
            <Badge tone={k.canPropose ? 'warning' : 'neutral'}>{k.canPropose ? t('ai.canPropose') : t('ai.readOnly')}</Badge>
            <Button busy={busy} onClick={() => void run(async () => { await api('POST', `/ai/connections/${k.id}/revoke`); await settings.reload(); })}>{t('ai.revoke')}</Button>
          </li>))}</ul> : <Empty>{t('ai.none')}</Empty>}
      </Panel>}
      {editor && <Proposals />}
    </>
  );
}

function Proposals() {
  const { t } = useTranslation();
  const list = useResource<Proposal[]>('/proposals');
  const { busy, error, run } = useAction();
  const decide = (id: string, accept: boolean) => run(async () => { await api('POST', `/proposals/${id}`, { accept }); await list.reload(); });
  const text = (p: Proposal) => String(p.payload.title ?? p.payload.summary ?? '');
  return (
    <Panel title={t('ai.proposals')} sub={t('ai.proposalsSub')}>
      {error && <Notice tone="danger">{error}</Notice>}
      {list.data?.length ? <ul className="list">{list.data.map((p) => (
        <li key={p.id} className="stack">
          <div className="row"><Badge>{t(`ai.kinds.${p.kind}`)}</Badge><small className="muted">{[p.user, shortDate(p.createdAt)].join(' · ')}</small></div>
          <strong className="pre">{text(p)}</strong>
          {typeof p.payload.description === 'string' && <p className="pre">{p.payload.description}</p>}
          {p.source && <small className="muted">{p.source}</small>}
          <div className="toolbar"><Button variant="primary" busy={busy} onClick={() => void decide(p.id, true)}>{t('ai.accept')}</Button><Button busy={busy} onClick={() => void decide(p.id, false)}>{t('ai.reject')}</Button></div>
        </li>))}</ul> : <Empty>{t('ai.noProposal')}</Empty>}
    </Panel>
  );
}

/** Écran d'accord : l'assistant y envoie la personne, qui se connecte puis accepte ou refuse. */
export function AiConsent() {
  const { t } = useTranslation();
  const params = Object.fromEntries(new URLSearchParams(location.search));
  const query = new URLSearchParams(params).toString();
  const request = useResource<{ clientName: string; returnsTo: string; organizationName: string; enabled: boolean; canPropose: boolean }>(`/oauth/request?${query}`);
  const [propose, setPropose] = useState(false);
  const { busy, error, run } = useAction();
  const answer = (allow: boolean) => run(async () => {
    const r = await api<{ redirect: string }>('POST', '/oauth/authorize', { ...params, allow, propose });
    location.assign(r.redirect);
  });
  const r = request.data;
  return (
    <>
      <PageHead title={t('ai.consentTitle')} />
      {(request.error || error) && <Notice tone="danger">{error ?? t('errors.invalid_client')}</Notice>}
      {r && <Panel>
        {!r.enabled ? <p>{t('ai.off')}</p> : <div className="stack">
          <p>{t('ai.consent', { name: r.clientName, org: r.organizationName })}</p>
          <p><strong>{t('ai.returnsTo', { host: r.returnsTo })}</strong></p>
          {r.canPropose && <Checkbox label={t('ai.consentPropose')} checked={propose} onChange={setPropose} />}
          <Notice tone="warning">{t('ai.consentNever')}</Notice>
          <div className="toolbar"><Button variant="primary" busy={busy} onClick={() => void answer(true)}>{t('ai.allow')}</Button><Button busy={busy} onClick={() => void answer(false)}>{t('ai.deny')}</Button></div>
        </div>}
      </Panel>}
    </>
  );
}
