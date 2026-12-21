import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, RequestError } from './api.ts';

export function useErrorText() {
  const { t, i18n } = useTranslation();
  return useCallback((e: unknown) => {
    const code = e instanceof RequestError ? e.code : 'internal';
    return i18n.exists(`errors.${code}`) ? t(`errors.${code}` as 'errors.internal') : t('errors.internal');
  }, [t, i18n]);
}

/** Charge une ressource ; « reload » garde l'ancienne valeur affichée pendant la mise à jour. */
export function useResource<T>(path: string) {
  const [state, set] = useState<{ data?: T; error?: unknown }>({});
  const reload = useCallback(() => api<T>('GET', path).then((data) => set({ data }), (error) => set((s) => ({ ...s, error }))), [path]);
  useEffect(() => { void reload(); }, [reload]);
  return { ...state, reload };
}

/** Exécute une action : bouton occupé, message d'erreur traduit. */
export function useAction() {
  const text = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); return true; } catch (e) { setError(text(e)); return false; } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}
