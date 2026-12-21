import { brand } from '@preveo/ui-tokens';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Mark } from './Mark.tsx';
import { ThemeButton } from './ThemeButton.tsx';

/** Écrans ouverts avant l'app : connexion, lien, code. */
export function Cover({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <main className="cover">
      <div className="cover-theme"><ThemeButton round /></div>
      <div className="cover-brand"><Mark size={64} /><p className="wordmark">{brand.appName}</p><p className="muted">{t('tagline')}</p></div>
      <div className="panel cover-panel">{children}</div>
    </main>
  );
}
