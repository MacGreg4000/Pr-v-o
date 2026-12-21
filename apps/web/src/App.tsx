import { Avatar, Button, Icon } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { navigation } from './config/navigation.ts';
import { Cover } from './lib/Cover.tsx';
import { logoUrl, useReady, useSession } from './lib/session.tsx';
import { Account } from './pages/Account.tsx';
import { Home } from './pages/Home.tsx';
import { Link } from './pages/Link.tsx';
import { Login } from './pages/Login.tsx';
import { MfaSetup } from './pages/MfaSetup.tsx';

const Company = lazy(() => import('./pages/Company.tsx'));
const Members = lazy(() => import('./pages/Members.tsx'));
const Sites = lazy(() => import('./pages/Sites.tsx'));
const Teams = lazy(() => import('./pages/Teams.tsx'));
const Design = import.meta.env.DEV ? lazy(() => import('./pages/Design.tsx')) : null;

export function App() {
  const { state, refresh } = useSession();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (pathname === '/lien') return <Link />;
  if (Design && pathname === '/design') return <Suspense><Design /></Suspense>;
  if (state.status === 'loading') return <p className="center muted">{t('common.loading')}</p>;
  if (state.status === 'error') return <div className="center stack"><p>{t('errors.network')}</p><Button variant="primary" onClick={() => void refresh()}>{t('common.retry')}</Button></div>;
  if (state.status === 'signed-out') return <Login />;
  if (state.me.mfaSetupRequired) return <Cover><MfaSetup onDone={refresh} mandatory /></Cover>;
  return <Shell key={state.me.organizationId} />;
}

function Shell() {
  const { t } = useTranslation();
  const { signOut, switchTo } = useSession();
  const { me, company } = useReady();
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  const items = navigation.filter((n) => n.visible(me.role));
  const logo = logoUrl(company);
  return (
    <div className="app">
      <header className="bar">
        <div className="identity">
          {logo && <img src={logo} alt={t('company.logoAlt', { name: company!.name })} />}
          <div><p className="wordmark">{brand.appName}</p>
            {me.organizations.length > 1
              ? <select aria-label={t('nav.organization')} value={me.organizationId} onChange={(e) => void switchTo(e.target.value)}>{me.organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
              : <p className="company-name">{company?.name}</p>}
          </div>
        </div>
        <nav aria-label={t('nav.main')}>
          {items.map((n) => <NavLink key={n.path} to={n.path} end={n.path === '/'}><Icon name={n.icon} />{t(`nav.${n.label}`)}</NavLink>)}
          <NavLink to="/compte" className="only-mobile"><Icon name="account" />{t('nav.account')}</NavLink>
        </nav>
        <div className="me">
          <NavLink to="/compte"><Avatar name={me.user.fullName} /><span><strong>{me.user.fullName}</strong><small>{t(`roles.${me.role}`)}</small></span></NavLink>
          <button type="button" onClick={() => void signOut()}>{t('nav.logout')}</button>
        </div>
      </header>
      <main className="content">
        {needRefresh && <div className="notice success row"><span>{t('update.ready')}</span><Button variant="link" onClick={() => void updateServiceWorker(true)}>{t('update.reload')}</Button></div>}
        <Suspense fallback={<p className="muted">{t('common.loading')}</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/equipes" element={<Teams />} />
            <Route path="/sites" element={<Sites />} />
            {items.some((n) => n.path === '/membres') && <Route path="/membres" element={<Members />} />}
            {items.some((n) => n.path === '/entreprise') && <Route path="/entreprise" element={<Company />} />}
            <Route path="/compte" element={<Account />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}
