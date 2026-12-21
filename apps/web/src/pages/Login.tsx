import { Button, Checkbox, Notice, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Cover } from '../lib/Cover.tsx';
import { api, RequestError } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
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
  const emailField = <TextField label={t('common.email')} type="email" value={email} onChange={setEmail} autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required />;

  return (
    <Cover>
      {step === 'password' && (
        <form className="stack" onSubmit={signIn}>
          <h1>{t('login.title')}</h1>
          {emailField}
          <PasswordField label={t('common.password')} value={password} onChange={setPassword} autoComplete="current-password" />
          <Checkbox label={t('login.shared')} checked={sharedDevice} onChange={setShared} />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button variant="primary" type="submit" busy={busy}>{t('login.submit')}</Button>
          <div><Button variant="link" onClick={() => go('forgot')}>{t('login.forgot')}</Button></div>
        </form>
      )}
      {step === 'code' && (
        <form className="stack" onSubmit={signIn}>
          <h1>{t('login.codeTitle')}</h1>
          <p className="muted">{t('login.codeHelp')}</p>
          <TextField label={t('login.code')} className="input code" value={code} onChange={setCode} autoComplete="one-time-code" inputMode="numeric" autoFocus required />
          {error && <Notice tone="danger">{error}</Notice>}
          <Button variant="primary" type="submit" busy={busy}>{t('login.validate')}</Button>
          <div>{back}</div>
        </form>
      )}
      {step === 'forgot' && (
        <form className="stack" onSubmit={forgot}>
          <h1>{t('login.forgotTitle')}</h1>
          {emailField}
          {error && <Notice tone="danger">{error}</Notice>}
          <Button variant="primary" type="submit" busy={busy}>{t('login.forgotSubmit')}</Button>
          <div>{back}</div>
        </form>
      )}
      {step === 'sent' && <div className="stack"><h1>{t('login.sentTitle')}</h1><p>{t('login.sent')}</p><div>{back}</div></div>}
    </Cover>
  );
}
