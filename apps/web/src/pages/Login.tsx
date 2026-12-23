import { Button, Checkbox, Icon, Notice, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Cover } from '../lib/Cover.tsx';
import { api, RequestError } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
import { signInWithPasskey, usePasskeySupport } from '../lib/passkey.ts';
import { useSession } from '../lib/session.tsx';

export function PasswordField({ label, value, onChange, autoComplete, hint, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string; autoFocus?: boolean }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className="password">
      <TextField label={label} type={visible ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} autoFocus={autoFocus} required />
      <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{t(visible ? 'login.hide' : 'login.show')}</button>
      {hint && <p className="note visually-hidden">{hint}</p>}
    </div>
  );
}

export function Login() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const { busy, error, run, setError } = useAction();
  const [step, setStep] = useState<'password' | 'code' | 'forgot' | 'sent'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sharedDevice, setShared] = useState(false);
  const passkeys = usePasskeySupport();
  const touch = () => void run(async () => { await signInWithPasskey(sharedDevice); await refresh(); });
  const go = (s: typeof step) => { setStep(s); setCode(''); setError(null); };

  const signIn = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      try { await api('POST', '/auth/login', { email, password, sharedDevice, ...(step === 'code' ? { code } : {}) }); }
      catch (x) { if (x instanceof RequestError && x.code === 'code_required') return go('code'); setCode(''); throw x; }
      await refresh();
    });
  };
  const forgot = (e: FormEvent) => { e.preventDefault(); void run(async () => { await api('POST', '/auth/forgot', { email }); go('sent'); }); };
  const back = <Button variant="link" onClick={() => go('password')}>{t('common.back')}</Button>;
  const emailField = <div className="with-icon"><Icon name="mail" size={22} /><TextField label={t('common.email')} type="email" value={email} onChange={setEmail} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required /></div>;
  const heading = (title: string, sub?: string) => <div className="cover-title"><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>;
  const submit = (label: string) => <button type="submit" className="cover-go" disabled={busy} aria-busy={busy}><span><Icon name="arrow" size={26} /></span>{label}</button>;
  const forgetting = step === 'forgot' || step === 'sent';
  const tabs = step !== 'code' && (
    <div className="cover-tabs">
      <button type="button" aria-pressed={!forgetting} onClick={() => go('password')}>{t('login.tab')}</button>
      <button type="button" aria-pressed={forgetting} onClick={() => go('forgot')}>{t('login.forgot')}</button>
    </div>
  );

  return (
    <Cover busy={busy} tabs={tabs} touch={passkeys && step === 'password' && { label: t('login.touch'), onClick: touch }}>
      {step === 'password' && (
        <form className="stack" onSubmit={signIn}>
          {heading(t('login.title'), t(passkeys ? 'login.subTouch' : 'login.sub'))}
          {emailField}
          <div className="with-icon"><Icon name="lock" size={22} /><PasswordField label={t('common.password')} value={password} onChange={setPassword} autoComplete="current-password" /></div>
          <Checkbox label={t('login.shared')} checked={sharedDevice} onChange={setShared} />
          {error && <Notice tone="danger">{error}</Notice>}
          {submit(t('login.submit'))}
        </form>
      )}
      {step === 'code' && (
        <form className="stack" onSubmit={signIn}>
          {heading(t('login.codeTitle'), t('login.codeHelp'))}
          <TextField label={t('login.code')} className="input code" value={code} onChange={setCode} autoComplete="one-time-code" inputMode="numeric" autoFocus required />
          {error && <Notice tone="danger">{error}</Notice>}
          {submit(t('login.validate'))}
          <div className="cover-back">{back}</div>
        </form>
      )}
      {step === 'forgot' && (
        <form className="stack" onSubmit={forgot}>
          {heading(t('login.forgotTitle'), t('login.forgotSub'))}
          {emailField}
          {error && <Notice tone="danger">{error}</Notice>}
          {submit(t('login.forgotSubmit'))}
        </form>
      )}
      {step === 'sent' && heading(t('login.sentTitle'), t('login.sent'))}
    </Cover>
  );
}
