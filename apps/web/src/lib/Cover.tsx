import { Icon } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Helmet } from './Mark.tsx';
import { isDark, setDark } from './theme.ts';

/** Écrans ouverts avant l'app : connexion, lien, code. Carte en relief doux ; l'anneau tourne pendant l'attente. */
export function Cover({ children, busy, tabs }: { children: ReactNode; busy?: boolean; tabs?: ReactNode }) {
  const { t } = useTranslation();
  const [dark, set] = useState(isDark);
  return (
    <main className="cover">
      <div className="cover-top">
        <p className="wordmark">{brand.appName}</p>
        <button type="button" role="switch" aria-checked={dark} aria-label={t('nav.dark')} className="cover-switch" onClick={() => { setDark(!dark); set(!dark); }}><span><Icon name={dark ? 'moon' : 'sun'} size={18} /></span></button>
      </div>
      <div className="cover-card">
        {tabs}
        <div className="cover-ring" data-busy={busy || undefined} aria-hidden="true">
          <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" pathLength="100" /></svg>
          <span><Helmet size={52} /></span>
        </div>
        {children}
      </div>
    </main>
  );
}
