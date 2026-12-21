import { urgency } from '@preveo/shared';
import { Button, Checkbox, Dialog, Icon, type IconName, Panel, Tile } from '@preveo/ui';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useRows } from '../data/store.tsx';
import { isEditor, usePeople, useSites } from '../lib/access.ts';
import { api } from '../lib/api.ts';
import { shortDate } from '../lib/format.ts';
import { useReady } from '../lib/session.tsx';
import { isOpen, sortActions, tone } from './Actions.tsx';
import { useDeadlines } from './Deadlines.tsx';

export const BLOCKS = ['figures', 'quick', 'mine', 'deadlines', 'bySite', 'load', 'setup', 'team'] as const;
export type BlockKey = (typeof BLOCKS)[number];
type Block = { key: BlockKey; visible: boolean };

/** Blocs de l'accueil, réglés par chaque personne. Sans réseau : la dernière version connue. */
export function useBlocks(): [Block[], (b: Block[] | null) => void] {
  const [blocks, setBlocks] = useState<Block[]>(() => JSON.parse(localStorage.getItem('preveo-blocks') ?? '[]') as Block[]);
  useEffect(() => { void api<{ blocks: Block[] | null }>('GET', '/dashboard').then((r) => { setBlocks(r.blocks ?? []); localStorage.setItem('preveo-blocks', JSON.stringify(r.blocks ?? [])); }).catch(() => {}); }, []);
  return [blocks, (b) => { setBlocks(b ?? []); localStorage.setItem('preveo-blocks', JSON.stringify(b ?? [])); void api('PUT', '/dashboard', { blocks: b }).catch(() => {}); }];
}

export function Customize({ blocks, onChange, onClose }: { blocks: Block[]; onChange: (b: Block[] | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const visible = (k: BlockKey) => blocks.find((b) => b.key === k)?.visible !== false;
  const names: Record<BlockKey, string> = { figures: t('home.quick'), quick: t('dashboard.quickVisit'), mine: t('dashboard.myActions'), deadlines: t('dashboard.deadlines'), bySite: t('dashboard.bySite'), load: t('dashboard.load'), setup: t('home.setup'), team: t('home.team2') };
  return (
    <Dialog title={t('dashboard.customizeTitle')} closeLabel={t('common.close')} onClose={onClose}>
      <div className="stack">
        {BLOCKS.filter((k) => (k !== 'load' && k !== 'setup') || me.role === 'admin').map((k) => <Checkbox key={k} label={names[k]} checked={visible(k)} onChange={(v) => onChange(BLOCKS.map((key) => ({ key, visible: key === k ? v : visible(key) })))} />)}
        <Button variant="link" onClick={() => onChange(null)}>{t('dashboard.reset')}</Button>
      </div>
    </Dialog>
  );
}

/** Chaque chiffre et chaque graphique répond à une question et ouvre sa liste. Aucun score. */
export function Dashboard({ show }: { show: (k: BlockKey) => boolean }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const actions = useRows('actions');
  const visits = useRows('visits');
  const data = useDeadlines();
  const site = useSites();
  const { name, people } = usePeople();
  const navigate = useNavigate();
  const editor = isEditor(me.role);
  const stats = useMemo(() => {
    if (!actions || !data) return null;
    const open = actions.filter(isOpen);
    const late = open.filter((a) => urgency(a.dueDate, data.day) === 'late');
    const bySite = [...site.sites, { id: '', name: t('actions.none') }].map((s) => {
      const mine = open.filter((a) => (a.siteId ?? '') === s.id);
      return { id: s.id, name: s.name, late: mine.filter((a) => urgency(a.dueDate, data.day) === 'late').length, onTime: mine.filter((a) => urgency(a.dueDate, data.day) !== 'late').length };
    }).filter((s) => s.late + s.onTime > 0);
    const load = [...new Set(open.map((a) => a.assigneeUserId ?? a.assigneeName ?? ''))].filter(Boolean).map((k) => {
      const mine = open.filter((a) => (a.assigneeUserId ?? a.assigneeName) === k);
      return { name: name(k) ?? k, late: mine.filter((a) => urgency(a.dueDate, data.day) === 'late').length, onTime: mine.filter((a) => urgency(a.dueDate, data.day) !== 'late').length };
    }).sort((a, b) => b.late + b.onTime - a.late - a.onTime).slice(0, 10);
    return {
      late, bySite, load,
      soon: data.list.filter((d) => ['late', 'soon'].includes(urgency(d.dueDate, data.day, d.reminderDays))),
      missing: data.list.filter((d) => d.missing),
      controls: data.controls.filter((c) => c.state === 'overdue' || c.state === 'failed'),
      mine: sortActions(open.filter((a) => a.assigneeUserId === me.user.id)),
      drafts: (visits ?? []).filter((v) => v.status === 'draft' && v.inspectorUserId === me.user.id),
    };
  }, [actions, data, visits, site.sites, me.user.id, name, t, people]);
  if (!stats || !data) return <p className="muted">{t('common.loading')}</p>;
  const quick: [IconName, string, string][] = [
    ...(editor ? [['visit', '/visites?nouveau', t('dashboard.quickVisit')], ['action', '/actions?nouveau', t('dashboard.quickAction')]] as [IconName, string, string][] : [['action', '/actions?miennes', t('dashboard.myActions')]] as [IconName, string, string][]),
    ['inventory', '/inventaires', t('dashboard.quickTour')], ['calendar', '/echeances', t('dashboard.quickDeadlines')],
  ];
  return (
    <>
      {show('figures') && <div className="figures four">
        <Figure icon="action" value={stats.late.length} label={t('dashboard.late')} to="/actions?retard" alert={stats.late.length > 0} />
        <Figure icon="calendar" value={stats.soon.length} label={t('dashboard.soon')} to="/echeances" />
        <Figure icon="inventory" value={stats.controls.length} label={t('dashboard.controls')} to="/echeances?controles" alert={stats.controls.length > 0} />
        <Figure icon="visit" value={stats.drafts.length} label={t('dashboard.drafts')} to="/visites?brouillons" />
      </div>}
      {show('quick') && <nav className="panel quick" aria-label={t('home.quick')}>{quick.map(([icon, to, label]) => <Link key={to} to={to}><span><Icon name={icon} size={22} /></span>{label}</Link>)}</nav>}
      <div className="halves">
        {show('mine') && <Panel title={t('dashboard.myActions')} action={<Link className="see-all" to="/actions?miennes">{t('home.seeAll')}</Link>}>
          {stats.mine.length ? <ul className="rows">{stats.mine.slice(0, 5).map((a) => <li key={a.id}><Link to="/actions?miennes" className="line"><span className={`dot ${tone(a)}`} /><span className="grow"><strong>{a.title}</strong><small>{[site.name(a.siteId), a.dueDate && shortDate(a.dueDate)].filter(Boolean).join(' · ')}</small></span></Link></li>)}</ul> : <p className="muted">{t('actions.empty')}</p>}
        </Panel>}
        {show('deadlines') && <Panel title={t('dashboard.deadlines')} action={<Link className="see-all" to="/echeances">{t('home.seeAll')}</Link>}>
          {[...stats.soon, ...stats.missing].length ? <ul className="rows">{[...stats.soon, ...stats.missing].slice(0, 6).map((d) => (
            <li key={d.key}><Link to="/echeances" className="line"><span className={`dot ${d.missing ? 'warning' : urgency(d.dueDate, data.day) === 'late' ? 'danger' : 'warning'}`} /><span className="grow"><strong>{d.label ?? t(`deadlines.types.${d.type}`)}</strong><small>{[site.name(d.siteId), d.dueDate ? shortDate(d.dueDate) : t(`deadlines.missing.${d.missing!}`)].filter(Boolean).join(' · ')}</small></span></Link></li>
          ))}</ul> : <p className="muted">{t('deadlines.empty')}</p>}
        </Panel>}
      </div>
      {(show('bySite') && stats.bySite.length > 0) || (show('load') && stats.load.length > 0) ? <div className="halves">
        {show('bySite') && stats.bySite.length > 0 && <Panel title={t('dashboard.bySite')} sub={t('dashboard.bySiteQ')}>
          <Chart data={stats.bySite} onPick={(i) => navigate(`/actions?site=${stats.bySite[i]?.id ?? ''}`)} />
        </Panel>}
        {show('load') && me.role === 'admin' && stats.load.length > 0 && <Panel title={t('dashboard.load')} sub={t('dashboard.loadQ')}>
          <Chart data={stats.load} onPick={() => navigate('/actions')} />
        </Panel>}
      </div> : null}
    </>
  );
}

const Figure = ({ icon, value, label, to, alert }: { icon: IconName; value: number; label: string; to: string; alert?: boolean }) => (
  <Link to={to} className={`panel figure ${alert ? 'alert' : ''}`}><Tile icon={icon} /><strong>{value}</strong><span className="muted">{label}</span></Link>
);

/** Barres empilées : en retard / à l'heure. Un clic ouvre la liste correspondante. */
function Chart({ data, onPick }: { data: { name: string; late: number; onTime: number }[]; onPick: (index: number) => void }) {
  const { t } = useTranslation();
  return (
    <div className="chart" style={{ height: Math.max(160, data.length * 44 + 60) }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 12, top: 4, bottom: 4 }} barCategoryGap={10} onClick={(e) => { const i = Number(e?.activeTooltipIndex ?? -1); if (i >= 0) onPick(i); }}>
          <CartesianGrid horizontal={false} className="chart-grid" />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} className="chart-axis" />
          <YAxis type="category" dataKey="name" width={110} tickLine={false} axisLine={false} className="chart-axis" />
          <Tooltip cursor={{ className: 'chart-cursor' }} wrapperClassName="chart-tip" />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
          <Bar dataKey="late" name={t('dashboard.lateLegend')} stackId="a" className="chart-late" radius={[0, 0, 0, 0]} cursor="pointer" />
          <Bar dataKey="onTime" name={t('dashboard.openLegend')} stackId="a" className="chart-open" radius={[0, 4, 4, 0]} cursor="pointer" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
