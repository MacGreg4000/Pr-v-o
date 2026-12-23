import { Icon } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mark } from './Mark.tsx';
import { isDark, setDark } from './theme.ts';

/** Écrans ouverts avant l'app : connexion, lien, code. Carte en relief doux ; l'anneau tourne pendant l'attente, et devient un bouton quand Face ID ou l'empreinte est possible. */
export function Cover({ children, busy, tabs, touch }: { children: ReactNode; busy?: boolean; tabs?: ReactNode; touch?: { label: string; onClick: () => void } | false }) {
  const { t } = useTranslation();
  const [dark, set] = useState(isDark);
  const ring = <svg viewBox="0 0 100 100"><defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop className="glow-1" /><stop className="glow-2" offset="1" /></linearGradient></defs><circle cx="50" cy="50" r="48" pathLength="100" /></svg>;
  return (
    <main className="cover">
      <div className="cover-top">
        <p className="wordmark"><Mark size={40} />{brand.appName}</p>
        <button type="button" role="switch" aria-checked={dark} aria-label={t('nav.dark')} className="cover-switch" onClick={() => { setDark(!dark); set(!dark); }}><span><Icon name={dark ? 'moon' : 'sun'} size={18} /></span></button>
      </div>
      <div className="cover-card">
        {tabs}
        {touch
          ? <button type="button" className="cover-ring" data-busy={busy || undefined} aria-label={touch.label} disabled={busy} onClick={touch.onClick}>{ring}<span><Icon name="fingerprint" size={52} /></span></button>
          : <div className="cover-ring" data-busy={busy || undefined} aria-hidden="true">{ring}<span><img src="/shield.svg" alt="" /></span></div>}
        {children}
      </div>
    </main>
  );
}
