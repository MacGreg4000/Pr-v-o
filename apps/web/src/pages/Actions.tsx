import { type Action, ACTION_STATUSES, type CodeBook, MEASURE_TYPES, needsProof, PRIORITIES, urgency } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useEngine, useRows, useWrite } from '../data/store.tsx';
import { isEditor, usePeople, useSites } from '../lib/access.ts';
import { actionItems, actionPdf, actionState, PRIORITY_TONE } from '../lib/reports.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { RowPdf } from '../lib/RowPdf.tsx';
import { shortDate, today } from '../lib/format.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { BookFilter, BookPicker, Books, DraftThumb, PhotoField, PhotoInput, Segmented, Thumb, useAddPhoto } from '../lib/widgets.tsx';

const ORDER = { late: 0, soon: 1, later: 2, missing: 3 } as const;
const RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;
export const isOpen = (a: Action) => a.status === 'open' || a.status === 'in_progress';
/** En retard d'abord, puis échéance proche, puis priorité. */
export const sortActions = (list: Action[], day = today()) => [...list].sort((a, b) => (isOpen(b) ? 1 : 0) - (isOpen(a) ? 1 : 0) || ORDER[urgency(a.dueDate, day)] - ORDER[urgency(b.dueDate, day)] || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9') || RANK[a.priority] - RANK[b.priority]);
export const tone = (a: Action) => (!isOpen(a) ? 'success' : ({ late: 'danger', soon: 'warning', later: 'neutral', missing: 'neutral' } as const)[urgency(a.dueDate, today())]);

export default function Actions() {
  const { t } = useTranslation();
  const engine = useEngine();
  const { me, company } = useReady();
  const [params, setParams] = useSearchParams();
  const rows = useRows('actions');
  const { teams } = usePeople();
  const site = useSites();
  const editor = isEditor(me.role);
  const [scope, setScope] = useState<'mine' | 'all'>(editor && !params.has('miennes') ? 'all' : 'mine');
  const [state, setState] = useState<'open' | 'closed' | 'all'>(params.has('retard') ? 'open' : 'open');
  const [book, setBook] = useState<CodeBook | ''>('');
  const [siteId, setSiteId] = useState(params.get('site') ?? '');
  const [edited, setEdited] = useState<Action | 'new' | null>(params.has('nouveau') && editor ? 'new' : null);
  // Ouverte depuis une notification. Une action toute neuve arrive avec la synchro : l'adresse attend jusque-là.
  const wanted = params.get('fiche');
  useEffect(() => {
    const row = wanted && rows?.find((a) => a.id === wanted);
    if (row) { setEdited(row); setParams((p) => { p.delete('fiche'); return p; }, { replace: true }); }
  }, [wanted, rows, setParams]);
  const lateOnly = params.has('retard');
  const team = useMemo(() => new Set([me.user.id, ...(teams?.people ?? []).map((p) => p.userId)]), [me.user.id, teams]);
  const list = useMemo(() => sortActions((rows ?? []).filter((a) =>
    (scope === 'all' || a.assigneeUserId === me.user.id || (me.role === 'contributor' && team.has(a.assigneeUserId ?? '')))
    && (state === 'all' || (state === 'open') === isOpen(a)) && (!book || a.codeBooks.includes(book)) && (!siteId || a.siteId === siteId)
    && (!lateOnly || (isOpen(a) && urgency(a.dueDate, today()) === 'late')))), [rows, scope, state, book, siteId, lateOnly, me, team]);
  const { name } = usePeople();
  const who = (a: Action) => name(a.assigneeUserId) ?? a.assigneeName ?? '–';
  if (!rows) return <p className="muted">{t('common.loading')}</p>;
  return (
    <>
      <PageHead title={t('actions.title')} sub={t('actions.sub')}>
        {rows.length > 0 && <ExportButton list="actions" title={t('actions.title')} columns={[{ label: t('actions.name'), width: 34 }, { label: t('actions.site'), width: 16 }, { label: t('actions.assignee'), width: 16 }, { label: t('actions.due'), width: 12, type: 'date' }, { label: t('actions.priority'), width: 11 }, { label: t('books.label'), width: 8 }, { label: t('common.status'), width: 12 }]}
          all={sortActions(rows)} row={(a) => [a.title, site.name(a.siteId) ?? '', who(a), a.dueDate, { text: t(`priority.${a.priority}`), tone: PRIORITY_TONE[a.priority] }, a.codeBooks.join(', '), actionState(t, a)]}
          filters={[
            { label: t('common.status'), current: lateOnly ? 'late' : state === 'all' ? '' : state, of: (a) => [isOpen(a) ? 'open' : 'closed', isOpen(a) && urgency(a.dueDate, today()) === 'late' && 'late'].map((x) => x || null), name: (v) => t(`actions.${v as 'open' | 'closed' | 'late'}`) },
            { label: t('actions.assignee'), current: scope === 'all' ? '' : me.role === 'contributor' ? 'team' : me.user.id, of: (a) => [a.assigneeUserId ?? a.assigneeName, me.role === 'contributor' && team.has(a.assigneeUserId ?? '') ? 'team' : null], name: (v) => (v === 'team' ? t('actions.team') : v === me.user.id ? me.user.fullName : name(v) ?? v) },
            { label: t('actions.site'), current: siteId, of: (a) => [a.siteId], name: (v) => site.name(v) ?? '–' },
            { label: t('actions.priority'), of: (a) => [a.priority], name: (v) => t(`priority.${v as Action['priority']}`) },
            { label: t('books.label'), current: book, of: (a) => a.codeBooks, name: (v) => `${v} · ${t(`books.${v as CodeBook}`)}` },
          ]}
          details={async (list) => {
            const all = await actionItems({ t, engine, me }, list, who, site.name);
            // Peu d'actions : les fiches suffisent. Sinon, le tableau d'abord, puis les seules fiches qui en disent plus.
            if (list.length <= 3) return { table: false, sections: [{ title: t('exports.details'), count: list.length, items: all }] };
            const rich = all.filter((i) => i.text || i.photos?.length || i.note);
            return { sections: rich.length ? [{ title: t('exports.details'), count: rich.length, items: rich }] : [] };
          }} />}
        {editor && <Button variant="primary" icon="add" onClick={() => setEdited('new')}>{t('actions.new')}</Button>}
      </PageHead>
      <div className="toolbar">
        <Segmented label={t('actions.title')} value={state} onChange={setState} options={[['open', t('actions.open')], ['closed', t('actions.closed')], ['all', t('actions.all')]]} />
        <Segmented label={t('actions.assignee')} value={scope} onChange={setScope} options={[['mine', me.role === 'contributor' ? t('actions.team') : t('actions.mine')], ['all', t('actions.all')]]} />
        <select className={`input compact ${siteId ? 'chosen' : ''}`} aria-label={t('actions.site')} value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">{t('inventory.noSite')}</option>{site.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <BookFilter value={book} onChange={setBook} />
      </div>
      {lateOnly && <Notice tone="warning">{t('actions.late')}</Notice>}
      <Panel>
        {list.length ? <ul className="rows">{list.map((a) => (
          <li key={a.id} className="with-pdf"><button type="button" className="line" onClick={() => setEdited(a)}>
            <span className={`dot ${tone(a)}`} aria-hidden="true" />
            <span className="grow"><strong>{a.title}</strong><small>{[site.name(a.siteId), who(a), a.dueDate && `${t('actions.due')} ${shortDate(a.dueDate)}`].filter(Boolean).join(' · ')}</small></span>
            <Books value={a.codeBooks} />
            <Badge tone={tone(a)}>{isOpen(a) && urgency(a.dueDate, today()) === 'late' ? t('actions.late') : t(`actions.status.${a.status}`)}</Badge>
          </button><RowPdf list="actions" title={a.title} make={() => actionPdf({ t, engine, me, company: company! }, a, who, site.name)} /></li>
        ))}</ul> : <Empty>{t('actions.empty')}</Empty>}
      </Panel>
      {edited && <ActionDialog action={edited === 'new' ? null : edited} onClose={() => setEdited(null)} />}
    </>
  );
}

type Draft = Partial<Action> & Pick<Action, 'title' | 'priority' | 'status' | 'codeBooks'>;
/** Création, modification et clôture d'une action. Un responsable ne touche que l'état et la clôture. */
export function ActionDialog({ action, preset, onClose }: { action: Action | null; preset?: Partial<Action>; onClose: (id?: string) => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const { notify } = useSession();
  const write = useWrite();
  const { sites } = useSites();
  const { people } = usePeople();
  const editor = isEditor(me.role) && (!action?.siteId || sites.find((s) => s.id === action.siteId)?.canWrite !== false);
  const [v, setV] = useState<Draft>(action ?? { title: '', priority: 'medium', status: 'open', codeBooks: [], siteId: sites.length === 1 ? sites[0]!.id : null, ...preset });
  const [error, setError] = useState('');
  const addPhoto = useAddPhoto();
  // Une nouvelle action n'existe pas encore : ses photos attendent ici, et rien ne traîne si la personne renonce.
  const [drafts, setDrafts] = useState<Blob[]>([]);
  const [draftProof, setDraftProof] = useState<Blob | null>(null);
  const set = (p: Partial<Action>) => setV({ ...v, ...p });
  const closing = v.status === 'done';
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (closing && needsProof(v) && !v.closureNote && !v.proofMediaId && !draftProof) { setError(t('actions.proofRequired')); return; }
    const fields = editor ? (['siteId', 'findingId', 'inventoryItemId', 'title', 'description', 'codeBooks', 'measureType', 'legalRefCode', 'assigneeUserId', 'assigneeName', 'assigneeEmail', 'dueDate', 'priority', 'status', 'closureNote', 'proofMediaId'] as const) : (['status', 'closureNote', 'proofMediaId'] as const);
    const changes = Object.fromEntries(fields.filter((k) => k in v && (!action || JSON.stringify(v[k] ?? null) !== JSON.stringify(action[k] ?? null))).map((k) => [k, v[k] ?? null]));
    let id = action?.id;
    if (action) await write.update('actions', action.id, changes);
    else {
      // La preuve ne peut citer qu'une action déjà créée : la clôture suit donc dans un second envoi.
      id = await write.create('actions', draftProof ? { ...changes, status: 'open' } : changes);
      for (const b of drafts) await addPhoto('action', id, b);
      if (draftProof) await write.update('actions', id, { proofMediaId: await addPhoto('action', id, draftProof), status: v.status });
    }
    notify(t('common.saved')); onClose(id);
  };
  const readOnly = !editor && !(me.role === 'contributor' && action);
  const proofId = v.proofMediaId;
  const photos = <PhotoField entityType="action" id={action?.id} drafts={drafts} setDrafts={setDrafts} canAdd={!readOnly} canRemove={editor} except={proofId} />;
  return (
    <Dialog title={t(action ? 'actions.edit' : 'actions.new')} closeLabel={t('common.close')} onClose={() => onClose()}>
      <form className="stack" onSubmit={submit}>
        {editor ? <>
          <TextField label={t('actions.name')} value={v.title} onChange={(x) => set({ title: x })} required autoFocus={!action} maxLength={300} />
          <div className="field"><label htmlFor="action-desc">{t('actions.description')}</label><textarea id="action-desc" className="input" rows={3} value={v.description ?? ''} onChange={(e) => set({ description: e.target.value })} /></div>
          {photos}
          <div className="grid">
            <SelectField label={t('actions.site')} value={v.siteId ?? ''} onChange={(x) => set({ siteId: x || null })} options={[['', t('actions.none')], ...sites.filter((s) => s.canWrite).map((s) => [s.id, s.name] as const)]} />
            <TextField label={t('actions.due')} type="date" value={v.dueDate ?? ''} onChange={(x) => set({ dueDate: x || null })} />
          </div>
          <Segmented label={t('actions.priority')} value={v.priority} onChange={(x) => set({ priority: x })} options={PRIORITIES.map((p) => [p, t(`priority.${p}`)] as const)} />
          <SelectField label={t('actions.assignee')} value={v.assigneeUserId ?? (v.assigneeName ? 'other' : '')} onChange={(x) => set(x === 'other' ? { assigneeUserId: null, assigneeName: v.assigneeName ?? '' } : { assigneeUserId: x || null, assigneeName: null, assigneeEmail: null })}
            options={[['', '–'], [me.user.id, me.user.fullName], ...people.filter((p) => p.userId !== me.user.id).map((p) => [p.userId, p.fullName] as const), ['other', t('actions.assigneeOther')]]} />
          {!v.assigneeUserId && v.assigneeName !== null && v.assigneeName !== undefined && <div className="grid"><TextField label={t('common.name')} value={v.assigneeName} onChange={(x) => set({ assigneeName: x })} /><TextField label={t('common.email')} type="email" value={v.assigneeEmail ?? ''} onChange={(x) => set({ assigneeEmail: x })} /></div>}
          <SelectField label={t('actions.measure')} value={v.measureType ?? ''} onChange={(x) => set({ measureType: (x || null) as Action['measureType'] })} options={[['', '–'], ...MEASURE_TYPES.map((m) => [m, t(`actions.measures.${m}`)] as const)]} />
          <BookPicker value={v.codeBooks} onChange={(x) => set({ codeBooks: x })} />
        </> : <div className="stack"><h3>{v.title}</h3>{v.description && <p>{v.description}</p>}<p className="muted">{[v.dueDate && `${t('actions.due')} ${shortDate(v.dueDate)}`, t(`priority.${v.priority}`)].filter(Boolean).join(' · ')}</p>{photos}</div>}
        {!readOnly && <Segmented label={t('common.status')} value={v.status} onChange={(x) => { setError(''); set({ status: x }); }} options={ACTION_STATUSES.filter((s) => editor || s !== 'cancelled').map((s) => [s, t(`actions.status.${s}`)] as const)} />}
        {(closing || v.closureNote || proofId || draftProof) && <div className="stack">
          <div className="field"><label htmlFor="action-note">{t('actions.note')}</label><textarea id="action-note" className="input" rows={2} value={v.closureNote ?? ''} onChange={(e) => set({ closureNote: e.target.value })} readOnly={readOnly} /></div>
          {proofId && <div className="thumbs"><Thumb id={proofId} onRemove={readOnly ? undefined : () => set({ proofMediaId: null })} /></div>}
          {draftProof && <div className="thumbs"><DraftThumb blob={draftProof} onRemove={() => setDraftProof(null)} /></div>}
          {!readOnly && <div className="field"><span className="label">{t('actions.proof')}</span><PhotoInput single name="proof" onPhoto={async (b) => { if (action) { const id = await addPhoto('action', action.id, b); setV((x) => ({ ...x, proofMediaId: id })); } else setDraftProof(b); }} /></div>}
          {needsProof(v) && closing && <p className="note">{t('actions.proofRequired')}</p>}
        </div>}
        {error && <Notice tone="danger">{error}</Notice>}
        {!readOnly && <div className="row"><Button variant="primary" type="submit">{t('common.save')}</Button></div>}
      </form>
    </Dialog>
  );
}
