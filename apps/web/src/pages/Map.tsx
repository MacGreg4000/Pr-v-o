import { Button, Icon, Notice, PageHead, Panel } from '@preveo/ui';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCached, useRows } from '../data/store.tsx';
import { useSites } from '../lib/access.ts';
import { api } from '../lib/api.ts';
import { identity, logoData, longDate, saveBlob, today } from '../lib/format.ts';
import { useAction } from '../lib/hooks.ts';
import { BY_SITE, buildMap, type MapBranch, type MapNode, type MapState, type MapView, START, viewOf } from '../lib/map.ts';
import { useReady } from '../lib/session.tsx';
import { useDeadlines } from './Deadlines.tsx';

const PER_VIEW = 8, ROW = 64, GAP = 14;
const DOT: Record<MapState, string> = { late: 'danger', soon: 'warning', '': 'neutral' };
const TONE = { late: 'critical', soon: 'medium', '': 'neutral' } as const;

/** Assez de place pour déployer la carte des deux côtés ; sinon, des branches de haut en bas. */
function useWide() {
  const [wide, set] = useState(() => matchMedia('(min-width: 1000px)').matches);
  useEffect(() => { const m = matchMedia('(min-width: 1000px)'), on = () => set(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return wide;
}

export default function CompanyMap() {
  const { t } = useTranslation();
  const { me, company } = useReady();
  const { sites, loaded } = useSites();
  const teams = useCached('teams');
  const visits = useRows('visits'), findings = useRows('findings'), actions = useRows('actions'), types = useRows('inventoryTypes'), items = useRows('inventoryItems'), inspections = useRows('inspections'), lines = useRows('inspectionLines');
  const due = useDeadlines();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const depth = (useLocation().state as { depth?: number } | null)?.depth ?? 0;
  const id = params.get('centre') ?? START;
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [extra, setExtra] = useState({ id, shown: PER_VIEW });
  const shown = extra.id === id ? extra.shown : PER_VIEW;
  const wide = useWide();
  const { busy, error, run } = useAction();
  const center = useRef<HTMLHeadingElement>(null), first = useRef(true);
  const name = company?.name ?? '';
  const map = useMemo(() => (loaded && visits && findings && actions && types && items && inspections && lines && due
    ? buildMap({ day: due.day, companyName: name, sites, teams, visits, findings, actions, types, items, inspections, lines, controls: due.controls, deadlines: due.list }, t) : null),
  [loaded, sites, teams, visits, findings, actions, types, items, inspections, lines, due, name, t]);
  // Le clavier et le lecteur d'écran suivent la bulle qui passe au centre.
  useEffect(() => { if (first.current) first.current = false; else center.current?.focus({ preventScroll: true }); }, [id]);
  if (!map) return <p className="muted">{t('common.loading')}</p>;
  const view = viewOf(map, id, onlyTodo, shown), at = view.center.id;
  const open = (to: string) => navigate(to === START ? '/carte' : `/carte?centre=${encodeURIComponent(to)}`, { state: { depth: depth + 1 } });

  const pdf = () => run(async () => {
    const box = (n: MapNode) => ({ title: n.title, sub: n.sub, tone: TONE[n.state] });
    const doc = {
      identity: identity(company!, await logoData(company!, me)), title: t('map.title'), subtitle: [at === START || at === BY_SITE ? null : view.center.title, onlyTodo && t('map.todo'), longDate(today()), `${t('exports.by')} ${me.user.fullName}`].filter(Boolean).join(' · '),
      center: box(view.center), branches: view.branches.map((b) => ({ ...box(b.node), leaves: b.leaves.map(box), more: b.more ? t('map.more', { count: b.more }) : null })),
      legend: [{ label: t('map.stateLate'), tone: TONE.late }, { label: t('map.stateSoon'), tone: TONE.soon }, { label: t('map.stateOk'), tone: TONE[''] }], note: view.more ? t('map.notShown', { count: view.more }) : null, empty: t('map.nothing'),
    };
    await api('POST', '/exports', { list: 'map', format: 'pdf' });
    const [{ toMapPdf }, { fileName }] = await Promise.all([import('@preveo/exports/map'), import('@preveo/exports')]);
    saveBlob(await toMapPdf(doc), fileName(`${t('map.title')} ${view.center.title}`, 'pdf'));
  });

  const middle = (
    <div className="map-center">
      <h2 ref={center} tabIndex={-1}><Icon name={view.center.icon} size={22} />{view.center.title}</h2>
      {view.center.sub && <p>{view.center.sub}</p>}
      {view.center.to && <Link to={view.center.to}>{t('map.openPage')}<Icon name="arrow" size={16} /></Link>}
    </div>
  );
  return (
    <>
      <PageHead title={t('map.title')} sub={t('map.sub')}>
        <Button icon="file" busy={busy} onClick={() => void pdf()}>{t('exports.pdf')}</Button>
      </PageHead>
      <div className="toolbar">
        {depth > 0 && <Button icon="back" onClick={() => navigate(-1)}>{t('common.back')}</Button>}
        <div className="segmented" role="group" aria-label={t('map.start')}>
          <button type="button" aria-pressed={at === START} onClick={() => at !== START && open(START)}>{t('map.byDomain')}</button>
          <button type="button" aria-pressed={at === BY_SITE} onClick={() => at !== BY_SITE && open(BY_SITE)}>{t('map.bySite')}</button>
        </div>
        <div className="segmented"><button type="button" aria-pressed={onlyTodo} onClick={() => setOnlyTodo(!onlyTodo)}>{t('map.todo')}</button></div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <Panel>
        {wide ? <Wide view={view} middle={middle} open={open} /> : <Tall key={at} view={view} middle={middle} open={open} />}
        {!view.branches.length && <p className="muted center-text" role="status">{onlyTodo ? t('map.nothing') : t('map.noLink')}</p>}
        {view.more > 0 && <div className="row center-row"><Button onClick={() => setExtra({ id, shown: shown + PER_VIEW })}>{t('map.showMore', { count: Math.min(PER_VIEW, view.more) })}</Button></div>}
        <p className="map-legend">{(['late', 'soon', ''] as const).map((s) => <span key={s}><span className={`dot ${DOT[s]}`} aria-hidden="true" />{t(s === 'late' ? 'map.stateLate' : s === 'soon' ? 'map.stateSoon' : 'map.stateOk')}</span>)}</p>
      </Panel>
    </>
  );
}

type Part = { view: MapView; middle: React.ReactNode; open: (id: string) => void };

function Bubble({ node, leaf, style, onOpen }: { node: MapNode; leaf?: boolean; style?: CSSProperties; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" className={`map-node ${node.state} ${leaf ? 'leaf' : ''}`} style={style} title={[node.title, node.sub].filter(Boolean).join('\n')} onClick={() => onOpen(node.id)}>
      {leaf ? <span className={`dot ${DOT[node.state]}`} aria-hidden="true" /> : <Icon name={node.icon} size={20} />}
      <span><strong>{node.title}</strong>{node.sub && <small>{node.sub}</small>}</span>
      {node.state && <span className="visually-hidden">{t(node.state === 'late' ? 'map.stateLate' : 'map.stateSoon')}</span>}
    </button>
  );
}

/** Ordinateur : la bulle choisie au milieu, ses liens de chaque côté, puis les liens suivants. */
function Wide({ view, middle, open }: Part) {
  const { t } = useTranslation();
  const rows = (b: MapBranch) => Math.max(1, b.leaves.length + (b.more ? 1 : 0));
  const size = (list: MapBranch[]) => list.reduce((n, b) => n + rows(b) * ROW + GAP, 0);
  // Les branches gardent leur ordre, et se partagent pour que les deux côtés aient à peu près la même hauteur.
  const total = size(view.branches);
  let half = 0;
  while (half < view.branches.length && size(view.branches.slice(0, half + 1)) <= total / 2 + ROW) half++;
  const sides = [view.branches.slice(0, half), view.branches.slice(half)], height = Math.max(220, ...sides.map(size));
  const paths: string[] = [];
  const curve = (x1: number, y1: number, x2: number, y2: number) => paths.push(`M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`);
  const placed = sides.flatMap((list, side) => {
    const right = side === 1;
    let y = (height - size(list)) / 2 + GAP / 2;
    return list.map((b) => {
      const n = rows(b), mid = y + (n * ROW) / 2, top = y;
      y += n * ROW + GAP;
      curve(right ? 59 : 41, height / 2, right ? 64 : 36, mid);
      for (let i = 0; i < b.leaves.length + (b.more ? 1 : 0); i++) curve(right ? 81 : 19, mid, right ? 84 : 16, top + (i + 0.5) * ROW);
      const leaf = (i: number): CSSProperties => ({ left: right ? '83.5%' : 0, width: '16.5%', top: top + (i + 0.5) * ROW });
      return (
        <li key={b.node.id}>
          <Bubble node={b.node} onOpen={open} style={{ left: right ? '63.5%' : '18.5%', width: '18%', top: mid }} />
          {(b.leaves.length > 0) && <ul>
            {b.leaves.map((l, i) => <li key={l.id}><Bubble leaf node={l} onOpen={open} style={leaf(i)} /></li>)}
            {b.more > 0 && <li><button type="button" className="map-node leaf more" style={leaf(b.leaves.length)} onClick={() => open(b.node.id)}>{t('map.more', { count: b.more })}<span className="visually-hidden">, {b.node.title}</span></button></li>}
          </ul>}
        </li>
      );
    });
  });
  return (
    <div className="map" style={{ height }}>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true"><path d={paths.join('')} /></svg>
      {middle}
      <ul>{placed}</ul>
    </div>
  );
}

/** Téléphone : les mêmes liens, en branches qui se déplient. */
function Tall({ view, middle, open }: Part) {
  const { t } = useTranslation();
  const [unfolded, setUnfolded] = useState<string[]>([]);
  return (
    <div className="map-tall">
      {middle}
      <ul>{view.branches.map((b) => {
        const on = unfolded.includes(b.node.id);
        return (
          <li key={b.node.id}>
            <div className="map-row"><Bubble node={b.node} onOpen={open} />
              {b.leaves.length > 0 && <button type="button" className="icon-button" aria-expanded={on} aria-label={t('map.unfold', { title: b.node.title })} onClick={() => setUnfolded(on ? unfolded.filter((x) => x !== b.node.id) : [...unfolded, b.node.id])}><Icon name="down" /></button>}</div>
            {on && <ul>
              {b.leaves.map((l) => <li key={l.id}><Bubble leaf node={l} onOpen={open} /></li>)}
              {b.more > 0 && <li><button type="button" className="map-node leaf more" onClick={() => open(b.node.id)}>{t('map.more', { count: b.more })}</button></li>}
            </ul>}
          </li>
        );
      })}</ul>
    </div>
  );
}
