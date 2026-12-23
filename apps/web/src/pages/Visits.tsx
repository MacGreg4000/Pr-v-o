import { defaultVisitChecklist, type Visit, VISIT_KINDS } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, Notice, PageHead, Panel, SelectField, Tile } from '@preveo/ui';
import { type FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { fileData, useEngine, useRows, useWrite } from '../data/store.tsx';
import { isEditor, usePeople, useSites } from '../lib/access.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { RowPdf } from '../lib/RowPdf.tsx';
import { shortDate } from '../lib/format.ts';
import { useReady } from '../lib/session.tsx';
import { BookFilter, Books, Segmented } from '../lib/widgets.tsx';
import type { CodeBook } from '@preveo/shared';

export default function Visits() {
  const { t } = useTranslation();
  const { me } = useReady();
  const [params] = useSearchParams();
  const visits = useRows('visits');
  const findings = useRows('findings');
  const reports = useRows('visitReports');
  const engine = useEngine();
  /** Dernière version émise. */
  const report = (id: string) => (reports ?? []).filter((r) => r.visitId === id).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))[0];
  const { name } = usePeople();
  const site = useSites();
  const [filter, setFilter] = useState<'all' | 'draft' | 'completed'>(params.has('brouillons') ? 'draft' : 'all');
  const [book, setBook] = useState<CodeBook | ''>('');
  const [creating, setCreating] = useState(params.has('nouveau'));
  const count = (id: string) => (findings ?? []).filter((f) => f.visitId === id).length;
  const list = useMemo(() => [...(visits ?? [])].filter((v) => (filter === 'all' || (filter === 'draft') === (v.status === 'draft')) && (!book || v.codeBooks.includes(book) || (findings ?? []).some((f) => f.visitId === v.id && f.codeBooks.includes(book))))
    .sort((a, b) => (a.status === 'draft' ? 0 : 1) - (b.status === 'draft' ? 0 : 1) || b.visitedAt.localeCompare(a.visitedAt)), [visits, findings, filter, book]);
  const canCreate = isEditor(me.role) && site.sites.some((s) => s.canWrite);
  const author = (v: Visit) => name(v.inspectorUserId) ?? v.importedAuthorName ?? '';
  if (!visits) return <p className="muted">{t('common.loading')}</p>;
  return (
    <>
      <PageHead title={t('visits.title')} sub={t('visits.sub')}>
        {visits.length > 0 && <ExportButton list="visits" title={t('visits.title')} columns={[{ label: t('visits.date'), width: 11, type: 'date' }, { label: t('visits.site'), width: 20 }, { label: t('visits.kind'), width: 22 }, { label: t('visits.inspector'), width: 18 }, { label: t('visits.findings'), width: 10, type: 'number' }, { label: t('books.label'), width: 12 }, { label: t('common.status'), width: 12 }]}
          all={[...visits].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))} row={(v) => [v.visitedAt.slice(0, 10), site.name(v.siteId) ?? '', t(`visits.kinds.${v.visitKind}`), author(v), count(v.id), v.codeBooks.join(', '), { text: t(`visits.status.${v.status}`), tone: v.status === 'draft' ? 'medium' : v.status === 'completed' ? 'good' : 'neutral' }]}
          filters={[
            { label: t('common.status'), current: filter === 'all' ? '' : filter, of: (v) => [v.status === 'draft' ? 'draft' : 'completed'], name: (v) => t(v === 'draft' ? 'visits.drafts' : 'visits.reports') },
            { label: t('visits.site'), of: (v) => [v.siteId], name: (v) => site.name(v) ?? '–' },
            { label: t('visits.kind'), of: (v) => [v.visitKind], name: (v) => t(`visits.kinds.${v as Visit['visitKind']}`) },
            { label: t('visits.inspector'), of: (v) => [author(v)], name: (v) => v },
            { label: t('exports.year'), of: (v) => [v.visitedAt.slice(0, 4)], name: (v) => v },
            { label: t('books.label'), current: book, of: (v) => [...v.codeBooks, ...(findings ?? []).filter((f) => f.visitId === v.id).flatMap((f) => f.codeBooks)], name: (v) => `${v} · ${t(`books.${v as CodeBook}`)}` },
          ]} />}
        {canCreate && <Button variant="primary" icon="add" onClick={() => setCreating(true)}>{t('visits.new')}</Button>}
      </PageHead>
      <div className="toolbar">
        <Segmented label={t('common.status')} value={filter} onChange={setFilter} options={[['all', t('visits.all')], ['draft', t('visits.drafts')], ['completed', t('visits.reports')]]} />
        <BookFilter value={book} onChange={setBook} />
      </div>
      <Panel>
        {list.length ? <ul className="rows">{list.map((v) => {
          const s = site.byId(v.siteId), last = report(v.id);
          return (
            <li key={v.id} className={last && 'with-pdf'}><Link to={`/visites/${v.id}`} className="line">
              <Tile icon={s?.siteType ?? 'autre'} />
              <span className="grow"><strong>{s?.name ?? '–'}</strong><small>{[shortDate(v.visitedAt), t(`visits.kinds.${v.visitKind}`), author(v), t('visits.findings', { count: count(v.id) })].filter(Boolean).join(' · ')}</small></span>
              <Books value={v.codeBooks} />
              <Badge tone={v.status === 'draft' ? 'warning' : 'success'}>{t(`visits.status.${v.status}`)}</Badge>
            </Link>{last && <RowPdf title={`${s?.name ?? ''} ${shortDate(v.visitedAt)}`} make={() => fileData(engine, last.pdfMediaId, me.organizationId)} />}</li>
          );
        })}</ul> : <Empty action={canCreate && <Button variant="primary" icon="add" onClick={() => setCreating(true)}>{t('visits.new')}</Button>}>{t('visits.empty')}</Empty>}
      </Panel>
      {creating && <NewVisit onClose={() => setCreating(false)} />}
    </>
  );
}

/** Une visite démarre en un tap : site, type, et c'est parti. */
export function NewVisit({ onClose, siteId }: { onClose: () => void; siteId?: string }) {
  const { t } = useTranslation();
  const { sites } = useSites();
  const { me } = useReady();
  const visits = useRows('visits');
  const templates = useRows('checklistTemplates');
  const write = useWrite();
  const navigate = useNavigate();
  const open = sites.filter((s) => s.canWrite);
  const [picked, setSite] = useState(siteId ?? '');
  // La liste des sites peut arriver après l'ouverture : le premier affiché est celui retenu.
  const site = picked || open[0]?.id || '';
  const [kind, setKind] = useState<Visit['visitKind']>('routine');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const s = open.find((x) => x.id === site);
    if (!s) return;
    const previous = (visits ?? []).filter((v) => v.siteId === site && v.status !== 'draft').sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))[0];
    const checklist = templates?.find((x) => x.usage === 'visit' && x.siteType === s.siteType)?.items ?? defaultVisitChecklist(s.siteType);
    const id = await write.create('visits', { siteId: site, visitKind: kind, previousVisitId: previous?.id ?? null, visitedAt: new Date().toISOString(), status: 'draft', checklistSnapshot: checklist, checklistAnswers: {}, codeBooks: [], summary: null }, { inspectorUserId: me.user.id });
    navigate(`/visites/${id}`);
  };
  return (
    <Dialog title={t('visits.new')} closeLabel={t('common.close')} onClose={onClose}>
      {open.length ? <form className="stack" onSubmit={submit}>
        <SelectField label={t('visits.site')} value={site} onChange={setSite} options={open.map((s) => [s.id, s.name] as const)} />
        <SelectField label={t('visits.kind')} value={kind} onChange={(x) => setKind(x as Visit['visitKind'])} options={VISIT_KINDS.map((k) => [k, t(`visits.kinds.${k}`)] as const)} />
        <div className="row"><Button variant="primary" type="submit" icon="arrow">{t('visits.start')}</Button></div>
      </form> : <Notice tone="warning">{t('visits.noSite')}</Notice>}
    </Dialog>
  );
}
