import type { Cell } from '@preveo/exports';
import { addDays, type CodeBook, controlRows, type Deadline, deadlines, resolveLegalRef, urgency } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, PageHead, Panel, TextField } from '@preveo/ui';
import { type FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useCached, useRows, useWrite } from '../data/store.tsx';
import { isEditor, useSites } from '../lib/access.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { PRINT_TONE } from '../lib/reports.ts';
import { shortDate, today } from '../lib/format.ts';
import { useReady } from '../lib/session.tsx';
import { bookOf } from '@preveo/shared';
import { BookFilter, Segmented } from '../lib/widgets.tsx';

const TONES = { late: 'danger', soon: 'warning', later: 'neutral', missing: 'warning' } as const;
/** Données communes à l'accueil et à la page des échéances. */
export function useDeadlines() {
  const company = useCached('company');
  const { sites } = useSites();
  const visits = useRows('visits'), deadlineSettings = useRows('deadlineSettings'), legalDeadlines = useRows('legalDeadlines');
  const inventoryItems = useRows('inventoryItems'), inventoryTypes = useRows('inventoryTypes'), controlSchedules = useRows('controlSchedules'), inspections = useRows('inspections'), inspectionLines = useRows('inspectionLines'), chemicalDetails = useRows('chemicalDetails');
  return useMemo(() => {
    if (!company || !visits || !deadlineSettings || !legalDeadlines || !inventoryItems || !inventoryTypes || !controlSchedules || !inspections || !inspectionLines) return null;
    const day = today();
    return { day, list: deadlines({ company, sites, visits, deadlineSettings, legalDeadlines }, day), controls: controlRows({ inventoryItems, inventoryTypes, controlSchedules, inspections, inspectionLines, chemicalDetails }, day) };
  }, [company, sites, visits, deadlineSettings, legalDeadlines, inventoryItems, inventoryTypes, controlSchedules, inspections, inspectionLines, chemicalDetails]);
}

export default function Deadlines() {
  const { t } = useTranslation();
  const { me } = useReady();
  const data = useDeadlines();
  const site = useSites();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<'company' | 'controls'>(params.has('controles') ? 'controls' : 'company');
  const [book, setBook] = useState<CodeBook | ''>('');
  const [acting, setActing] = useState<Deadline | 'new' | null>(null);
  if (!data) return <p className="muted">{t('common.loading')}</p>;
  const toDo = (c: (typeof data.controls)[number]) => c.state !== 'up_to_date' && c.state !== 'no_control';
  const label = (d: Deadline) => d.label ?? t(`deadlines.types.${d.type}`);
  const list = data.list.filter((d) => !book || bookOf(d.ref) === book);
  const controls = data.controls.filter((c) => toDo(c) && (!book || c.codeBooks.includes(book)));
  const editor = isEditor(me.role);
  return (
    <>
      <PageHead title={t('deadlines.title')} sub={t('deadlines.sub')}>
        <ExportButton list="deadlines" title={t('deadlines.title')} columns={[{ label: t('deadlines.label'), width: 34 }, { label: t('inventory.site'), width: 18 }, { label: t('deadlines.dueOn'), width: 12, type: 'date' }, { label: t('common.status'), width: 22 }, { label: t('deadlines.why'), width: 14 }]}
          all={[...data.list.map((d) => ({ part: 'company', site: d.siteId, books: [bookOf(d.ref)], tone: TONES[urgency(d.dueDate, data.day, d.reminderDays)], cells: [label(d), site.name(d.siteId) ?? t('deadlines.company'), d.dueDate, { text: d.missing ? t(`deadlines.missing.${d.missing}`) : t(`actions.${urgency(d.dueDate, data.day, d.reminderDays)}` as 'actions.late'), tone: PRINT_TONE[TONES[urgency(d.dueDate, data.day, d.reminderDays)]] }, d.ref] as Cell[] })),
            ...data.controls.filter(toDo).map((c) => ({ part: 'controls', site: c.item.siteId, books: c.codeBooks, tone: c.state === 'overdue' || c.state === 'failed' ? 'danger' : 'warning', cells: [`${c.type.label} · ${c.item.internalNumber ?? ''} ${c.item.label} · ${c.schedule?.label ?? ''}`, site.name(c.item.siteId) ?? '', c.nextDueOn, { text: t(`inventory.states.${c.state}`), tone: c.state === 'overdue' || c.state === 'failed' ? 'critical' : 'medium' }, c.schedule?.legalRefCode ?? ''] as Cell[] }))]}
          row={(r) => r.cells}
          filters={[
            { label: t('exports.part'), of: (r) => [r.part], name: (v) => t(v === 'company' ? 'deadlines.company' : 'deadlines.controls') },
            { label: t('common.status'), of: (r) => [r.tone], name: (v) => t(v === 'danger' ? 'actions.late' : v === 'warning' ? 'exports.soon' : 'actions.later') },
            { label: t('inventory.site'), of: (r) => [r.site], name: (v) => site.name(v) ?? '–' },
            { label: t('books.label'), current: book, of: (r) => r.books, name: (v) => `${v} · ${t(`books.${v as CodeBook}`)}` },
          ]} />
        {editor && <Button variant="primary" icon="add" onClick={() => setActing('new')}>{t('deadlines.add')}</Button>}
      </PageHead>
      <div className="toolbar">
        <Segmented label={t('deadlines.title')} value={tab} onChange={setTab} options={[['company', `${t('deadlines.company')} · ${list.length}`], ['controls', `${t('deadlines.controls')} · ${controls.length}`]]} />
        <BookFilter value={book} onChange={setBook} />
      </div>
      <Panel>
        {tab === 'company' ? (list.length ? <ul className="rows">{list.map((d) => {
          const u = urgency(d.dueDate, data.day, d.reminderDays), source = d.ref ? resolveLegalRef(d.ref) : null;
          return (
            <li key={d.key} className="line wrap">
              <span className={`dot ${TONES[u]}`} aria-hidden="true" />
              <span className="grow"><strong>{label(d)}</strong><small>{[site.name(d.siteId) ?? t('deadlines.company'), d.dueDate ? `${t('deadlines.dueOn')} ${shortDate(d.dueDate)}` : t(`deadlines.missing.${d.missing!}`), d.exceedsLegal && t('deadlines.exceeds')].filter(Boolean).join(' · ')}</small>
                {source && <small><a href={source.url} target="_blank" rel="noreferrer">{t('deadlines.why')} {d.ref}</a></small>}</span>
              <Badge tone={TONES[u]}>{d.missing ? t('deadlines.complete') : t(`actions.${u}` as 'actions.late')}</Badge>
              {editor && <Button onClick={() => setActing(d)}>{d.missing && d.missing !== 'last_date' && d.missing !== 'date' ? t('deadlines.complete') : t('deadlines.markDone')}</Button>}
            </li>
          );
        })}</ul> : <Empty>{t('deadlines.empty')}</Empty>)
          : controls.length ? <ul className="rows">{controls.map((c) => (
            <li key={c.key}><Link to={`/inventaires/${c.type.id}`} className="line">
              <span className={`dot ${c.state === 'overdue' || c.state === 'failed' ? 'danger' : 'warning'}`} aria-hidden="true" />
              <span className="grow"><strong>{[c.item.internalNumber, c.item.label].filter(Boolean).join(' · ')}</strong><small>{[c.type.label, c.schedule?.label, site.name(c.item.siteId), c.nextDueOn && `${t('deadlines.dueOn')} ${shortDate(c.nextDueOn)}`].filter(Boolean).join(' · ')}</small></span>
              <Badge tone={c.state === 'overdue' || c.state === 'failed' ? 'danger' : 'warning'}>{t(`inventory.states.${c.state}`)}</Badge>
            </Link></li>
          ))}</ul> : <Empty>{t('deadlines.empty')}</Empty>}
      </Panel>
      {acting && <DeadlineDialog deadline={acting === 'new' ? null : acting} onClose={() => setActing(null)} />}
    </>
  );
}

/** « Fait », date fixée à la main, ou donnée de l'entreprise à compléter. Aucune date n'est inventée. */
function DeadlineDialog({ deadline: d, onClose }: { deadline: Deadline | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const write = useWrite();
  const { sites } = useSites();
  const [date, setDate] = useState(today());
  const [label, setLabel] = useState('');
  const [siteId, setSiteId] = useState('');
  const toCompany = d?.missing && !['last_date', 'date'].includes(d.missing);
  const base = (x: Deadline) => ({ deadlineType: x.type, siteId: x.siteId, legalRefCode: x.ref, label: x.label, notes: null });
  const done = async (e: FormEvent) => {
    e.preventDefault();
    if (!d) await write.create('legalDeadlines', { deadlineType: 'OTHER', siteId: siteId || null, periodKey: `autre-${crypto.randomUUID().slice(0, 8)}`, label, legalRefCode: null, dueDate: date, status: 'pending', notes: null });
    else if (d.record) await write.update('legalDeadlines', d.record.id, { status: 'done' });
    else if (d.missing) await write.create('legalDeadlines', { ...base(d), periodKey: `fait-${date}`, dueDate: date, status: 'done' });
    else await write.create('legalDeadlines', { ...base(d), periodKey: d.periodKey, dueDate: d.dueDate!, status: 'done' });
    onClose();
  };
  const fix = async () => { if (d) await write.create('legalDeadlines', { ...base(d), periodKey: `manuel-${date}`, dueDate: date, status: 'pending' }); onClose(); };
  return (
    <Dialog title={d ? (d.label ?? t(`deadlines.types.${d.type}`)) : t('deadlines.add')} closeLabel={t('common.close')} onClose={onClose}>
      {toCompany ? <div className="stack"><p>{t(`deadlines.missing.${d!.missing!}`)}</p>{me.role === 'admin' && <Link className="button primary" to="/entreprise">{t('deadlines.toCompany')}</Link>}</div> : (
        <form className="stack" onSubmit={done}>
          {!d && <><TextField label={t('deadlines.label')} value={label} onChange={setLabel} required maxLength={300} />
            <select className="input" aria-label={t('inventory.site')} value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">{t('deadlines.company')}</option>{sites.filter((s) => s.canWrite).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></>}
          {(!d || d.missing) && <TextField label={d ? t('deadlines.lastDone') : t('deadlines.dueOn')} type="date" value={date} onChange={setDate} required max={d ? today() : undefined} />}
          {d && !d.missing && <p>{t('deadlines.dueOn')} {shortDate(d.dueDate)}</p>}
          <div className="row">
            <Button variant="primary" type="submit">{d ? t('deadlines.markDone') : t('common.save')}</Button>
            {d?.missing && <Button onClick={() => void fix()}>{t('deadlines.setDate')}</Button>}
          </div>
        </form>)}
    </Dialog>
  );
}
export const soonLimit = (day: string) => addDays(day, 30);
