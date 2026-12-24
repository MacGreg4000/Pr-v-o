import { Button, Icon, Notice, PageHead, Panel } from '@preveo/ui';
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useCached, useRows } from '../data/store.tsx';
import { useSites } from '../lib/access.ts';
import { api } from '../lib/api.ts';
import { identity, logoData, longDate, saveBlob, today } from '../lib/format.ts';
import { useAction } from '../lib/hooks.ts';
import { BY_SITE, buildMap, type MapNode, type MapState, type MapView, type Share, shareAt, START, urgentAt, viewOf } from '../lib/map.ts';
import { useReady } from '../lib/session.tsx';
import { useDeadlines } from './Deadlines.tsx';

const PER_VIEW = 8, PAUSE = 'preveo-carte-pause';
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
  // Une orbite ne porte que huit bulles sans les serrer : au-delà, on tourne les pages.
  const [turned, setTurned] = useState({ id, page: 0 });
  const page = turned.id === id ? turned.page : 0;
  const wide = useWide();
  const [still, setStill] = useState(() => { try { return localStorage.getItem(PAUSE) === '1'; } catch { return false; } });
  const pause = () => { try { localStorage.setItem(PAUSE, still ? '0' : '1'); } catch { /* le choix vaut pour cette visite */ } setStill(!still); };
  const { busy, error, run } = useAction();
  const center = useRef<HTMLHeadingElement>(null), first = useRef(true);
  const name = company?.name ?? '';
  const map = useMemo(() => (loaded && visits && findings && actions && types && items && inspections && lines && due
    ? buildMap({ day: due.day, companyName: name, sites, teams, visits, findings, actions, types, items, inspections, lines, controls: due.controls, deadlines: due.list }, t) : null),
  [loaded, sites, teams, visits, findings, actions, types, items, inspections, lines, due, name, t]);
  // Le clavier et le lecteur d'écran suivent la bulle qui passe au centre.
  useEffect(() => { if (first.current) first.current = false; else center.current?.focus({ preventScroll: true }); }, [id]);
  if (!map) return <p className="muted">{t('common.loading')}</p>;
  const view = viewOf(map, id, onlyTodo, page, PER_VIEW), at = view.center.id, current = view.from / PER_VIEW, others = view.total - view.branches.length;
  const open = (to: string) => navigate(to === START ? '/carte' : `/carte?centre=${encodeURIComponent(to)}`, { state: { depth: depth + 1 } });

  const pdf = () => run(async () => {
    const box = (n: MapNode) => ({ title: n.title, sub: n.sub, tone: TONE[n.state] });
    const doc = {
      identity: identity(company!, await logoData(company!, me)), title: t('map.title'), subtitle: [at === START || at === BY_SITE ? null : view.center.title, onlyTodo && t('map.todo'), longDate(today()), `${t('exports.by')} ${me.user.fullName}`].filter(Boolean).join(' · '),
      center: box(view.center), branches: view.branches.map((b) => ({ ...box(b.node), leaves: b.leaves.map(box), more: b.more ? t('map.more', { count: b.more }) : null })),
      legend: [{ label: t('map.stateLate'), tone: TONE.late }, { label: t('map.stateSoon'), tone: TONE.soon }, { label: t('map.stateOk'), tone: TONE[''] }], note: others ? t('map.notShown', { count: others }) : null, empty: t('map.nothing'),
    };
    await api('POST', '/exports', { list: 'map', format: 'pdf' });
    const [{ toMapPdf }, { fileName }] = await Promise.all([import('@preveo/exports/map'), import('@preveo/exports')]);
    saveBlob(await toMapPdf(doc), fileName(`${t('map.title')} ${view.center.title}`, 'pdf'));
  });

  const middle = (
    <div className="map-center">
      <h2 ref={center} tabIndex={-1}><Icon name={view.center.icon} size={26} />{view.center.title}</h2>
      {view.center.sub && <p>{view.center.sub}</p>}
      {view.center.to && <Link to={view.center.to}>{t('map.openPage')}<Icon name="arrow" size={16} /></Link>}
    </div>
  );
  return (
    <>
      <PageHead title={t('map.title')} sub={t('map.sub')}>
        <Button icon={still ? 'play' : 'pause'} onClick={pause}>{t(still ? 'map.play' : 'map.pause')}</Button>
        <Button icon="file" busy={busy} onClick={() => void pdf()}>{t('exports.pdf')}</Button>
      </PageHead>
      <div className="toolbar">
        {depth > 0 && <Button icon="back" onClick={() => navigate(-1)}>{t('common.back')}</Button>}
        <div className="segmented" role="group" aria-label={t('map.start')}>
          <button type="button" aria-pressed={at === START} onClick={() => at !== START && open(START)}>{t('map.byDomain')}</button>
          <button type="button" aria-pressed={at === BY_SITE} onClick={() => at !== BY_SITE && open(BY_SITE)}>{t('map.bySite')}</button>
        </div>
        <div className="segmented"><button type="button" aria-pressed={onlyTodo} onClick={() => { setOnlyTodo(!onlyTodo); setTurned({ id, page: 0 }); }}>{t('map.todo')}</button></div>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <Panel>
        <div className="map-board">
          <Orbit view={view} middle={middle} open={open} narrow={!wide} still={still} />
          {!wide && <Tall key={at} view={view} open={open} />}
          <Figures share={/^(personne|equipe)/.test(at) ? null : shareAt(map, view.center)} urgent={urgentAt(map, view.center)} open={open} />
        </div>
        {!view.branches.length && <p className="muted center-text" role="status">{onlyTodo ? t('map.nothing') : t('map.noLink')}</p>}
        {view.total > PER_VIEW && <div className="row center-row">
          <Button icon="back" disabled={current === 0} onClick={() => setTurned({ id, page: current - 1 })}>{t('map.previous')}</Button>
          <span className="muted" role="status">{t('map.range', { from: view.from + 1, to: view.from + view.branches.length, total: view.total })}</span>
          <Button disabled={view.from + PER_VIEW >= view.total} onClick={() => setTurned({ id, page: current + 1 })}>{t('map.next')}<Icon name="arrow" size={18} /></Button>
        </div>}
        <p className="map-legend">{(['late', 'soon', ''] as const).map((s) => <span key={s}><span className={`dot ${s ? DOT[s] : 'success'}`} aria-hidden="true" />{t(s === 'late' ? 'map.stateLate' : s === 'soon' ? 'map.stateSoon' : 'map.stateOk')}</span>)}</p>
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

/** Dessin en unités fixes ; la page le met à l'échelle. */
const STAGE = { wide: { w: 1100, h: 880, near: [225, 192], far: [392, 352] }, narrow: { w: 360, h: 500, near: [128, 182], far: [0, 0] } } as const;
type Side = 'top' | 'bottom' | 'left' | 'right';
/** `id` : la fiche. `key` : la bulle ; une même fiche peut être au bout de plusieurs branches. */
type Spot = { key: string; id: string; x: number; y: number; side: Side; node?: MapNode; more?: { count: number; of: MapNode } ; leaf: boolean };
type Way = { key: string; d: string; owner: string; state: MapState; far: boolean };

/** Place les bulles en orbite. Chaque branche reçoit une part du cercle selon ce qu'elle porte. */
function orbit(view: MapView, narrow: boolean) {
  const { w, h, near, far } = STAGE[narrow ? 'narrow' : 'wide'], spots: Spot[] = [], ways: Way[] = [];
  const at = (angle: number, [rx, ry]: readonly [number, number], k = 1) => ({ x: w / 2 + Math.cos(angle) * rx * k, y: h / 2 + Math.sin(angle) * ry * k });
  const rows = view.branches.map((b) => (narrow ? 1 : Math.max(1.4, b.leaves.length + (b.more ? 1 : 0)))), total = rows.reduce((n, r) => n + r, 0);
  let turn = view.branches.length < 4 && !narrow ? Math.PI : -Math.PI / 2;
  turn -= ((rows[0] ?? 0) / total) * Math.PI;
  view.branches.forEach((b, i) => {
    const part = (rows[i]! / total) * 2 * Math.PI, angle = turn + part / 2, p = at(angle, near), start = at(angle, near, 0.4), sin = Math.sin(angle);
    turn += part;
    spots.push({ key: b.node.id, id: b.node.id, ...p, node: b.node, leaf: false, side: sin < -0.45 && !narrow ? 'top' : 'bottom' });
    ways.push({ key: b.node.id, owner: b.node.id, state: b.node.state, far: false, d: `M${start.x} ${start.y}L${p.x} ${p.y}` });
    if (narrow) return;
    const ends: Pick<Spot, 'id' | 'node' | 'more'>[] = [...b.leaves.map((node) => ({ id: node.id, node })), ...(b.more ? [{ id: `${b.node.id}+`, more: { count: b.more, of: b.node } }] : [])];
    const step = Math.min(part / ends.length, 0.36);
    ends.forEach((e, j) => {
      const a = angle + (j - (ends.length - 1) / 2) * step, q = at(a, far), cos = Math.cos(a), c1 = at(angle, far, 0.8), c2 = at(a, far, 0.74);
      spots.push({ ...e, key: `${b.node.id}>${e.id}`, ...q, leaf: true, side: Math.abs(cos) > 0.56 ? (cos > 0 ? 'right' : 'left') : Math.sin(a) < 0 ? 'top' : 'bottom' });
      ways.push({ key: `${b.node.id}>${e.id}`, owner: b.node.id, state: e.node?.state ?? '', far: true, d: `M${p.x} ${p.y}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${q.x} ${q.y}` });
    });
  });
  return { w, h, spots, ways, near, far };
}

/** Anneau d'une bulle : la part en retard, à prévoir et en ordre de ce qu'elle réunit. */
function Ring({ node }: { node: MapNode }) {
  const s = node.share, total = s ? s.late + s.soon + s.ok : 0;
  const parts = s && total ? (['late', 'soon', 'ok'] as const).map((k) => [k, (s[k] / total) * 100] as const) : [[node.state || 'calm', 100] as const];
  let from = 0;
  return <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">{parts.filter(([, n]) => n > 0).map(([k, n]) => { const gap = n < 100 ? 2 : 0, at = from; from += n; return <circle key={k} className={k} cx="50" cy="50" r="46" pathLength={100} strokeDasharray={`${Math.max(1, n - gap)} 100`} strokeDashoffset={-at} />; })}</svg>;
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** La carte : la bulle choisie au centre, ses liens en orbite. À chaque choix, les bulles glissent vers leur nouvelle place. */
function Orbit({ view, middle, open, narrow, still }: Part & { narrow: boolean; still: boolean }) {
  const { t } = useTranslation();
  const [over, setOver] = useState('');
  const { w, h, spots, ways, near, far } = orbit(view, narrow);
  // Places en parts du dessin : elles restent justes quand on passe de l'ordinateur au téléphone.
  const stage = useRef<HTMLDivElement>(null), before = useRef(new Map<string, { x: number; y: number }>());
  const id = view.center.id, places = JSON.stringify(spots.map((s) => [s.id, s.x, s.y]));
  useLayoutEffect(() => {
    const now = new Map<string, { x: number; y: number }>([[id, { x: 0.5, y: 0.5 }]]);
    for (const [key, x, y] of JSON.parse(places) as [string, number, number][]) now.set(key, { x: x / w, y: y / h });
    const old = before.current;
    before.current = now;
    if (calm()) return;
    const pct = (p: { x: number; y: number }) => ({ left: `${p.x * 100}%`, top: `${p.y * 100}%` });
    stage.current?.querySelectorAll<HTMLElement>('[data-spot]').forEach((el, i) => {
      // Chaque bulle va à sa propre place, même quand sa fiche en a plusieurs.
      const was = old.get(el.dataset.spot!), to = { left: el.style.left, top: el.style.top };
      // Une nouvelle bulle sort du centre ; une bulle déjà là glisse.
      el.animate([{ ...pct(was ?? { x: 0.5, y: 0.5 }), ...(was ? {} : { opacity: 0, scale: 0.3 }) }, { ...to, opacity: 1, scale: 1 }], { duration: 620, delay: was ? 0 : Math.min(i * 16, 260), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    });
  }, [id, places, w, h]);
  const place = (s: { x: number; y: number }): CSSProperties => ({ left: `${(s.x / w) * 100}%`, top: `${(s.y / h) * 100}%` });
  const item = (s: Spot) => {
    const owner = s.more?.of.id ?? s.id;
    return (
      <li key={s.key} data-spot={s.id} style={place(s)}>
        <button type="button" className={`orb ${s.leaf ? 'leaf' : ''} ${s.node?.state ?? 'more'}`} onClick={() => open(owner)} onPointerEnter={() => setOver(owner)} onPointerLeave={() => setOver('')} onFocus={() => setOver(owner)} onBlur={() => setOver('')}
          title={s.node ? [s.node.title, s.node.sub].filter(Boolean).join('\n') : undefined}>
          {s.node && <Ring node={s.node} />}
          <span className="orb-disc"><Icon name={s.node?.icon ?? 'more'} size={s.leaf ? 17 : 24} /></span>
          <span className={`orb-label ${s.side}`}><strong>{s.node?.title ?? t('map.more', { count: s.more!.count })}</strong>{s.node?.sub && !narrow && <small>{s.node.sub}</small>}{s.more && <span className="visually-hidden">, {s.more.of.title}</span>}</span>
          {s.node?.state && <span className="visually-hidden">{t(s.node.state === 'late' ? 'map.stateLate' : 'map.stateSoon')}</span>}
        </button>
      </li>
    );
  };
  const lit = (x: Way) => over !== '' && (x.owner === over || x.key.endsWith(`>${over}`));
  return (
    <div ref={stage} className={`orbit ${narrow ? 'narrow' : ''} ${still ? 'still' : ''} ${over ? 'hovering' : ''}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <svg className="sky" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <defs><radialGradient id="halo"><stop className="glow-1" stopOpacity=".5" /><stop className="glow-2" offset=".55" stopOpacity=".14" /><stop className="glow-2" offset="1" stopOpacity="0" /></radialGradient></defs>
        <ellipse className="halo" cx={w / 2} cy={h / 2} rx={near[0] * 1.35} ry={near[0] * 1.35} fill="url(#halo)" />
        {[near, far].map(([rx, ry], i) => rx > 0 && <ellipse key={i} className="track" cx={w / 2} cy={h / 2} rx={rx} ry={ry} />)}
        <circle className="ticks" cx={w / 2} cy={h / 2} r={narrow ? 88 : 122} pathLength={360} />
        <g key={id} className="ways">{ways.map((x, i) => <g key={x.key} className={`${x.state} ${x.far ? 'far' : ''} ${lit(x) ? 'lit' : ''}`}><path className="way" d={x.d} pathLength={100} /><path className="flow" d={x.d} pathLength={100} style={{ animationDelay: `${0.9 + (i % 7) * 0.55}s` }} /></g>)}</g>
      </svg>
      <div className="hub" data-spot={id} style={place({ x: w / 2, y: h / 2 })}>{middle}</div>
      <ul>{spots.map(item)}</ul>
    </div>
  );
}

/** Chiffres de la bulle au centre, et ce qu'il faut traiter en premier. Pas de chiffres sur une personne ou une équipe (question O12). */
function Figures({ share, urgent, open }: { share: Share | null; urgent: MapNode[]; open: (id: string) => void }) {
  const { t } = useTranslation();
  const parts = [['late', t('map.stateLate')], ['soon', t('map.stateSoon')], ['ok', t('map.stateOk')]] as const;
  return (
    <div className="map-figures">
      {share && <><h3>{t('map.situation')}</h3>
      <div className="map-bar" aria-hidden="true">{parts.map(([k]) => share[k] > 0 && <span key={k} className={k} style={{ flexGrow: share[k] }} />)}</div>
      <dl>{parts.map(([k, label]) => <div key={k}><dt><span className={`dot ${k === 'late' ? 'danger' : k === 'soon' ? 'warning' : 'success'}`} aria-hidden="true" />{label}</dt><dd>{share[k]}</dd></div>)}</dl></>}
      <h3>{t('map.first')}</h3>
      {urgent.length ? <ul className="map-first">{urgent.map((n) => <li key={n.id}><Bubble leaf node={n} onOpen={open} /></li>)}</ul> : <p className="muted">{t('map.nothing')}</p>}
    </div>
  );
}

/** Téléphone : sous la carte, les mêmes liens en toutes lettres, en branches qui se déplient. */
function Tall({ view, open }: Omit<Part, 'middle'>) {
  const { t } = useTranslation();
  const [unfolded, setUnfolded] = useState<string[]>([]);
  return (
    <div className="map-tall">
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
