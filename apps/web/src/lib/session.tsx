import type { Company, Me } from '@preveo/shared';
import { brand, secondOf } from '@preveo/ui-tokens';
import { Button, Dialog, Notice, TextField } from '@preveo/ui';
import { createContext, type FormEvent, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, RequestError, setCodePrompt, setOrganization, setSignedOutHandler } from './api.ts';
import { useAction } from './hooks.ts';
import { forgetDevice } from './push.ts';
import { applyTheme } from './theme.ts';

type State = { status: 'loading' } | { status: 'signed-out' } | { status: 'error' } | { status: 'ready'; me: Me; company: Company | null };
type SessionValue = { state: State; refresh: () => Promise<void>; signOut: () => Promise<void>; switchTo: (id: string) => Promise<void>; notify: (message: string) => void };
const Context = createContext<SessionValue | null>(null);
export const useSession = () => useContext(Context)!;
/** À utiliser dans les pages ouvertes après connexion. */
export function useReady() {
  const { state } = useSession();
  if (state.status !== 'ready') throw new Error('Session absente');
  return state as Extract<State, { me: Me }>;
}
let logoOrganization = '';
export const logoUrl = (c: Company | null) => (c?.logoMediaId ? `/api/company/logo/${c.logoMediaId}?organization=${logoOrganization}` : null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [message, setMessage] = useState('');
  const [prompt, setPrompt] = useState<((ok: boolean) => void) | null>(null);
  const timer = useRef<number>(undefined);

  const refresh = useCallback(async () => {
    try {
      const me = await api<Me>('GET', '/me');
      setOrganization(me.organizationId);
      logoOrganization = me.organizationId;
      const company = me.mfaSetupRequired ? null : await api<Company>('GET', '/company');
      const color = company?.brandColor ?? brand.color;
      applyTheme({ color, second: company?.secondColor ?? secondOf(color) });
      setState({ status: 'ready', me, company });
    } catch (e) {
      const code = e instanceof RequestError ? e.code : '';
      if (code === 'not_found' || code === 'unauthenticated' || code === 'no_organization') { setOrganization(null); applyTheme(); setState({ status: 'signed-out' }); if (code === 'no_organization') throw e; }
      else setState((s) => (s.status === 'ready' ? s : { status: 'error' }));
    }
  }, []);
  const signOut = useCallback(async () => {
    await forgetDevice().catch(() => {});
    await api('POST', '/auth/logout').catch(() => {});
    setOrganization(null); applyTheme(); setState({ status: 'signed-out' });
  }, []);
  const switchTo = useCallback(async (id: string) => { setOrganization(id); await refresh(); }, [refresh]);
  const notify = useCallback((m: string) => { setMessage(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setMessage(''), 4000); }, []);

  useEffect(() => {
    void refresh().catch(() => {});
    setSignedOutHandler(() => { setOrganization(null); applyTheme(); setState({ status: 'signed-out' }); });
    setCodePrompt(() => new Promise<boolean>((done) => setPrompt(() => done)));
  }, [refresh]);

  return (
    <Context value={{ state, refresh, signOut, switchTo, notify }}>
      {children}
      {prompt && <ConfirmCode onDone={(ok) => { setPrompt(null); prompt(ok); }} />}
      <div className="toast" role="status" data-open={Boolean(message)}>{message}</div>
    </Context>
  );
}

function ConfirmCode({ onDone }: { onDone: (ok: boolean) => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const { busy, error, run } = useAction();
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await run(() => api('POST', '/me/confirm', { code }))) onDone(true); };
  return (
    <Dialog title={t('mfa.confirmTitle')} closeLabel={t('common.close')} onClose={() => onDone(false)}>
      <form className="stack" onSubmit={submit}>
        <p>{t('mfa.confirm')}</p>
        <TextField label={t('login.code')} value={code} onChange={setCode} autoComplete="one-time-code" inputMode="numeric" autoFocus required />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button variant="primary" type="submit" busy={busy}>{t('login.validate')}</Button>
      </form>
    </Dialog>
  );
}
