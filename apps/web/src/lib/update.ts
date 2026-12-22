import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

/**
 * Nouvelle version : posée toute seule quand rien ne peut être perdu, proposée sinon.
 * Une app installée ne se ferme presque jamais : sans cela, un téléphone garde l'ancienne version pendant des jours.
 */
export function useUpdate() {
  const registration = useRef<ServiceWorkerRegistration>(undefined);
  const touched = useRef(false);
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_url, r) => { registration.current = r; } });
  useEffect(() => {
    const touch = () => { touched.current = true; };
    const check = () => { if (document.visibilityState === 'visible') void registration.current?.update().catch(() => {}); };
    addEventListener('pointerdown', touch, true); addEventListener('keydown', touch, true);
    document.addEventListener('visibilitychange', check);
    return () => { removeEventListener('pointerdown', touch, true); removeEventListener('keydown', touch, true); document.removeEventListener('visibilitychange', check); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const apply = () => void updateServiceWorker(true);
    if (!touched.current) { apply(); return; }
    // App mise de côté : jamais pendant une fiche ouverte (l'appareil photo la met aussi de côté), une visite ou une tournée.
    const aside = () => {
      if (document.visibilityState === 'hidden' && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input, textarea, select') && !/^\/(visites|tournees)\/./.test(location.pathname)) apply();
    };
    document.addEventListener('visibilitychange', aside);
    return () => document.removeEventListener('visibilitychange', aside);
  }, [ready, updateServiceWorker]);
  return { ready, apply: () => void updateServiceWorker(true) };
}
