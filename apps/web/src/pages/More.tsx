import { Icon, PageHead } from '@preveo/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { navigation } from '../config/navigation.ts';
import { LogoutButton } from '../lib/LogoutButton.tsx';
import { useReady } from '../lib/session.tsx';

/** Téléphone : tout ce qui ne tient pas dans le menu du bas. */
export default function More() {
  const { t } = useTranslation();
  const { me } = useReady();
  const items = navigation.filter((n) => !n.phone && n.visible(me.role));
  return (
    <>
      <PageHead title={t('more.title')} sub={t('more.sub')} />
      <nav className="cards" aria-label={t('more.title')}>
        {items.map((n) => <Link key={n.path} to={n.path} className="panel card row"><span className="tile"><Icon name={n.icon} /></span><strong>{t(`nav.${n.label}`)}</strong></Link>)}
        <Link to="/compte" className="panel card row"><span className="tile"><Icon name="account" /></span><strong>{t('nav.account')}</strong></Link>
        <LogoutButton place="card" />
      </nav>
    </>
  );
}
