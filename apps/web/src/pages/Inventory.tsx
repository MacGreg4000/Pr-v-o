import { type CodeBook, CONTROL_STATES, type ControlState } from '@preveo/shared';
import { Badge, Empty, PageHead, Panel, Tile } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useEngine, useRows } from '../data/store.tsx';
import { useSites } from '../lib/access.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { byText, shortDate } from '../lib/format.ts';
import { itemPhotos, PRINT_TONE } from '../lib/reports.ts';
import { useReady } from '../lib/session.tsx';
import { BookFilter, Segmented } from '../lib/widgets.tsx';
import { useDeadlines } from './Deadlines.tsx';

export const STATE_TONE: Record<ControlState, 'danger' | 'warning' | 'success' | 'neutral'> = { overdue: 'danger', failed: 'danger', never_done: 'warning', due_soon: 'warning', periodicity_missing: 'warning', up_to_date: 'success', no_control: 'neutral' };

export default function Inventory() {
  const { t } = useTranslation();
  const { me } = useReady();
  const types = useRows('inventoryTypes');
  const items = useRows('inventoryItems');
  const data = useDeadlines();
  const site = useSites();
  const [view, setView] = useState<'types' | 'table'>('types');
  const [state, setState] = useState<ControlState | ''>('');
  const [book, setBook] = useState<CodeBook | ''>('');
  if (!types || !items || !data) return <p className="muted">{t('common.loading')}</p>;
  const enabled = types.filter((x) => x.isEnabled).sort(byText((x) => x.label));
  const rows = data.controls.filter((c) => (!state || c.state === state) && (!book || c.codeBooks.includes(book)));
  return (
    <>
      <PageHead title={t('inventory.title')} sub={t('inventory.sub')}>
        <InventoryExport title={t('inventory.overview')} all={data.controls} state={view === 'table' ? state : ''} book={view === 'table' ? book : ''} />
        {me.role === 'admin' && <Link className="button" to="/reglages#inventaires">{t('inventory.enable')}</Link>}
      </PageHead>
      <div className="toolbar"><Segmented label={t('inventory.title')} value={view} onChange={setView} options={[['types', t('inventory.title')], ['table', t('inventory.overview')]]} /></div>
      {view === 'types' ? (
        <div className="cards">{enabled.map((type) => {
          const mine = data.controls.filter((c) => c.type.id === type.id);
          const late = mine.filter((c) => STATE_TONE[c.state] === 'danger').length, todo = mine.filter((c) => STATE_TONE[c.state] === 'warning').length;
          return (
            <Link key={type.id} to={`/inventaires/${type.id}`} className="panel card">
              <span className="row"><Tile icon="inventory" /><span className="grow"><strong>{type.label}</strong><small className="muted">{t('inventory.items', { count: items.filter((i) => i.typeId === type.id && i.status !== 'retired').length })}</small></span></span>
              <span className="row">{late > 0 && <Badge tone="danger">{late} {t('inventory.states.overdue').toLowerCase()}</Badge>}{todo > 0 && <Badge tone="warning">{todo} {t('dashboard.toComplete').toLowerCase()}</Badge>}{!late && !todo && mine.length > 0 && <Badge tone="success">{t('inventory.states.up_to_date')}</Badge>}</span>
            </Link>
          );
        })}</div>
      ) : (
        <>
          <div className="toolbar">
            <select className={`input compact ${state ? 'chosen' : ''}`} aria-label={t('inventory.state')} value={state} onChange={(e) => setState(e.target.value as ControlState | '')}><option value="">{t('inventory.all')}</option>{CONTROL_STATES.map((s) => <option key={s} value={s}>{t(`inventory.states.${s}`)}</option>)}</select>
            <BookFilter value={book} onChange={setBook} />
          </div>
          <Panel>{rows.length ? <ul className="rows">{rows.map((c) => (
            <li key={c.key}><Link to={`/inventaires/${c.type.id}`} className="line">
              <span className={`dot ${STATE_TONE[c.state]}`} aria-hidden="true" />
              <span className="grow"><strong>{[c.item.internalNumber, c.item.label].filter(Boolean).join(' · ')}</strong><small>{[c.type.label, c.schedule?.label, site.name(c.item.siteId), c.nextDueOn && `${t('inventory.next')} ${shortDate(c.nextDueOn)}`].filter(Boolean).join(' · ')}</small></span>
              <Badge tone={STATE_TONE[c.state]}>{t(`inventory.states.${c.state}`)}</Badge>
            </Link></li>
          ))}</ul> : <Empty>{t('inventory.empty')}</Empty>}</Panel>
        </>
      )}
      {!enabled.length && <Empty action={me.role === 'admin' && <Link className="button" to="/reglages">{t('inventory.enable')}</Link>}>{t('inventory.disabled')}</Empty>}
    </>
  );
}

/** Export des contrôles, avec les photos des éléments : tableau global ou un seul inventaire. */
export function InventoryExport({ title, all, state = '', book = '' }: { title: string; all: NonNullable<ReturnType<typeof useDeadlines>>['controls']; state?: ControlState | ''; book?: CodeBook | '' }) {
  const { t } = useTranslation();
  const engine = useEngine();
  const { me } = useReady();
  const site = useSites();
  return (
    <ExportButton list="inventory" title={title} columns={[{ label: t('inventory.title'), width: 18 }, { label: t('inventory.number'), width: 9 }, { label: t('inventory.label'), width: 22 }, { label: t('inventory.site'), width: 14 }, { label: t('inventory.control'), width: 18 }, { label: t('inventory.last'), width: 11, type: 'date' }, { label: t('inventory.next'), width: 11, type: 'date' }, { label: t('inventory.state'), width: 14 }]}
      all={all} row={(c) => [c.type.label, c.item.internalNumber, c.item.label, site.name(c.item.siteId) ?? '', c.schedule?.label ?? '', c.last?.inspection.inspectedOn ?? null, c.nextDueOn, { text: t(`inventory.states.${c.state}`), tone: PRINT_TONE[STATE_TONE[c.state]] }]}
      filters={[
        { label: t('inventory.title'), of: (c) => [c.type.id], name: (v) => all.find((c) => c.type.id === v)?.type.label ?? '–' },
        { label: t('inventory.state'), current: state, of: (c) => [c.state], name: (v) => t(`inventory.states.${v as ControlState}`) },
        { label: t('inventory.site'), of: (c) => [c.item.siteId], name: (v) => site.name(v) ?? '–' },
        { label: t('books.label'), current: book, of: (c) => c.codeBooks, name: (v) => `${v} · ${t(`books.${v as CodeBook}`)}` },
      ]}
      details={async (rows) => { const seen = await itemPhotos({ t, engine, me }, [...new Map(rows.map((c) => [c.item.id, c.item])).values()], site.name); return { sections: seen.length ? [{ title: t('exports.photos'), count: seen.length, items: seen }] : [] }; }} />
  );
}
