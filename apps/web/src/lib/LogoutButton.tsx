import { Button, Dialog, Icon, Notice } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEngine } from '../data/store.tsx';
import { useSession } from './session.tsx';

/** Rien de non envoyé ne disparaît sans un choix explicite, qui en donne le nombre. */
export function LogoutButton({ place = 'page' }: { place?: 'page' | 'topbar' | 'card' }) {
  const { t } = useTranslation();
  const { signOut } = useSession();
  const engine = useEngine();
  const [waiting, setWaiting] = useState(0);
  // La session est fermée quoi qu'il arrive à l'effacement local.
  const leave = async () => { try { await engine.erase(); } finally { await signOut(); } };
  const click = async () => {
    await engine.run().catch(() => {});
    const n = await engine.waiting();
    if (n) setWaiting(n); else await leave();
  };
  return (
    <>
      {place === 'card' ? <button type="button" className="panel card row" onClick={() => void click()}><span className="tile"><Icon name="logout" /></span><strong>{t('nav.logout')}</strong></button>
        : <Button icon="logout" className={place === 'topbar' ? 'topbar-logout' : ''} onClick={() => void click()}>{t('nav.logout')}</Button>}
      {waiting > 0 && <Dialog title={t('nav.logout')} closeLabel={t('common.close')} onClose={() => setWaiting(0)}>
        <div className="stack">
          <Notice tone="danger">{t('sync.pendingLogout', { count: waiting })}</Notice>
          <div className="row"><Button variant="primary" onClick={() => setWaiting(0)}>{t('sync.stay')}</Button><Button variant="danger" onClick={() => void leave()}>{t('sync.logoutAnyway')}</Button></div>
        </div>
      </Dialog>}
    </>
  );
}
