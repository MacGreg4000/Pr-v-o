import { brand } from '@preveo/ui-tokens';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Fond de marque des écrans ouverts avant l'app : connexion, lien, code. */
export function Cover({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <main className="cover">
      <div className="cover-brand"><p className="wordmark">{brand.appName}</p><p>{t('tagline')}</p></div>
      <div className="panel cover-panel">{children}</div>
    </main>
  );
}
