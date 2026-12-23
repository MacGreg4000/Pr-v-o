import { Avatar, Button, Icon } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link as To, Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { type Group, isInGroup, menuFor } from './config/navigation.ts';
import { DataProvider } from './data/store.tsx';
import { Bell, NotificationsProvider } from './lib/Bell.tsx';
import { Cover } from './lib/Cover.tsx';
import { LogoutButton } from './lib/LogoutButton.tsx';
import { SyncBar } from './lib/SyncBar.tsx';
import { Mark } from './lib/Mark.tsx';
import { ThemeButton } from './lib/ThemeButton.tsx';
import { logoUrl, useReady, useSession } from './lib/session.tsx';
import { useUpdate } from './lib/update.ts';
import { Account } from './pages/Account.tsx';
import { Home } from './pages/Home.tsx';
import { Link } from './pages/Link.tsx';
import { Login } from './pages/Login.tsx';
import { MfaSetup } from './pages/MfaSetup.tsx';

const Company = lazy(() => import('./pages/Company.tsx'));
const Members = lazy(() => import('./pages/Members.tsx'));
const Sites = lazy(() => import('./pages/Sites.tsx'));
const Teams = lazy(() => import('./pages/Teams.tsx'));
const Visits = lazy(() => import('./pages/Visits.tsx'));
const Visit = lazy(() => import('./pages/Visit.tsx'));
const Actions = lazy(() => import('./pages/Actions.tsx'));
const Deadlines = lazy(() => import('./pages/Deadlines.tsx'));
const Inventory = lazy(() => import('./pages/Inventory.tsx'));
const InventoryType = lazy(() => import('./pages/InventoryType.tsx'));
const Tour = lazy(() => import('./pages/Tour.tsx'));
const Settings = lazy(() => import('./pages/Settings.tsx'));
const Ai = lazy(() => import('./pages/Ai.tsx'));
const AiConsent = lazy(() => import('./pages/Ai.tsx').then((m) => ({ default: m.AiConsent })));
const Import = lazy(() => import('./pages/Import.tsx'));
const CompanyMap = lazy(() => import('./pages/Map.tsx'));
const Design = import.meta.env.DEV ? lazy(() => import('./pages/Design.tsx')) : null;

export function App() {
  const { state, refresh } = useSession();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const update = useUpdate();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (pathname === '/lien') return <Link />;
  if (Design && pathname === '/design') return <Suspense><Design /></Suspense>;
  if (state.status === 'loading') return <p className="center muted">{t('common.loading')}</p>;
  if (state.status === 'error') return <div className="center stack"><p>{t('errors.network')}</p><Button variant="primary" onClick={() => void refresh()}>{t('common.retry')}</Button></div>;
  if (state.status === 'signed-out') return <Login />;
  if (state.me.mfaSetupRequired) return <Cover><MfaSetup onDone={refresh} mandatory /></Cover>;
  return <DataProvider key={`${state.me.user.id}-${state.me.organizationId}`}><NotificationsProvider><Shell update={update} /></NotificationsProvider></DataProvider>;
}

function Shell({ update }: { update: ReturnType<typeof useUpdate> }) {
  const { t } = useTranslation();
  const { switchTo } = useSession();
  const { me, company } = useReady();
  const { pathname } = useLocation();
  const groups = menuFor(me.role);
  const allowed = (path: string) => groups.some((g) => g.tabs.some((x) => x.path === path));
  // Les onglets sont sur les pages du groupe, pas sur une fiche ouverte depuis l'une d'elles.
  const tabs = groups.find((g) => g.tabs.length > 1 && g.tabs.some((x) => x.path === pathname))?.tabs;
  const entry = (g: Group) => {
    const open = isInGroup(g, pathname);
    return <To key={g.label} to={g.tabs[0]!.path} aria-current={open || undefined} className={`bubble ${open ? 'active' : ''}`}><span className="bubble-body"><Icon name={g.icon} /><span className="bubble-name">{t(`nav.${g.label}`)}</span></span></To>;
  };
  const logo = logoUrl(company);
  return (
    <div className="app">
      <aside className="rail glass">
        <NavLink to="/" className="brand" aria-label={brand.appName}>{logo ? <img src={logo} alt="" /> : <Mark />}</NavLink>
        <p className="brand-name"><strong>{brand.appName}</strong><small>{company?.name}</small></p>
        <nav aria-label={t('nav.main')}>
          {groups.filter((g) => !g.end).map(entry)}
        </nav>
        <div className="rail-end">
          {groups.filter((g) => g.end).map(entry)}
          <ThemeButton />
          <NavLink to="/compte" aria-label={t('nav.accountOf', { name: me.user.fullName })} className="bubble account"><span className="bubble-body"><Avatar name={me.user.fullName} /><span className="bubble-name">{me.user.fullName}</span></span></NavLink>
        </div>
      </aside>
      <main className="content">
        {me.organizations.length > 1 && <select className="input organization" aria-label={t('nav.organization')} value={me.organizationId} onChange={(e) => void switchTo(e.target.value)}>{me.organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
        <div className="topbar"><SyncBar /><Bell /><LogoutButton place="topbar" /></div>
        {update.ready && <div className="notice success row"><span>{t('update.ready')}</span><Button variant="link" onClick={update.apply}>{t('update.reload')}</Button></div>}
        {tabs && <nav className="tabs" aria-label={t('nav.pages')}>{tabs.map((x) => <NavLink key={x.path} to={x.path}>{t(`nav.${x.label}`)}</NavLink>)}</nav>}
        <Suspense fallback={<p className="muted">{t('common.loading')}</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/carte" element={<CompanyMap />} />
            <Route path="/visites" element={<Visits />} />
            <Route path="/visites/:id" element={<Visit />} />
            <Route path="/actions" element={<Actions />} />
            <Route path="/echeances" element={<Deadlines />} />
            <Route path="/inventaires" element={<Inventory />} />
            <Route path="/inventaires/:id" element={<InventoryType />} />
            <Route path="/tournees/:id" element={<Tour />} />
            {allowed('/reglages') && <Route path="/reglages" element={<Settings />} />}
            <Route path="/ia" element={<Ai />} />
            <Route path="/ia/autoriser" element={<AiConsent />} />
            {allowed('/import') && <Route path="/import" element={<Import />} />}
            <Route path="/equipes" element={<Teams />} />
            <Route path="/sites" element={<Sites />} />
            {allowed('/membres') && <Route path="/membres" element={<Members />} />}
            {allowed('/entreprise') && <Route path="/entreprise" element={<Company />} />}
            <Route path="/compte" element={<Account />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
