import { Button, Notice, TextField } from '@preveo/ui';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Cover } from '../lib/Cover.tsx';
import { api } from '../lib/api.ts';
import { useAction, useErrorText } from '../lib/hooks.ts';
import { useSession } from '../lib/session.tsx';
import { PasswordField } from './Login.tsx';

type Info = { purpose: 'invitation' | 'password_reset'; email: string; fullName: string };
/** Jeton lu une fois puis retiré de la barre d'adresse et de l'historique. */
const token = location.pathname === '/lien' ? location.hash.slice(1) : '';
if (token) history.replaceState(null, '', '/lien');

/** Invitation ou mot de passe oublié. */
export function Link() {
  const { t } = useTranslation();
  const text = useErrorText();
  const navigate = useNavigate();
  const { signOut } = useSession();
  const { busy, error, run } = useAction();
  const [info, setInfo] = useState<Info | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => {
    if (!token) return setFailure(t('link.invalid'));
    api<Info>('POST', '/auth/token', { token }).then((i) => { setInfo(i); setFullName(i.fullName); }, (e) => setFailure(text(e)));
  }, [t, text]);
  const submit = (e: FormEvent) => { e.preventDefault(); void run(async () => { await api('POST', '/auth/accept', { token, password, fullName }); await signOut(); setDone(true); }); };
  const toLogin = <Button variant="primary" onClick={() => void navigate('/')}>{t('link.toLogin')}</Button>;

  return (
    <Cover>
      {failure || done ? <div className="stack"><Notice tone={done ? 'success' : 'danger'}>{done ? t('link.done') : failure}</Notice>{toLogin}</div>
        : !info ? <p>{t('common.loading')}</p> : (
          <form className="stack" onSubmit={submit}>
            <h1>{t(info.purpose === 'invitation' ? 'link.welcome' : 'link.reset')}</h1>
            <p className="muted">{t('link.for', { email: info.email })}</p>
            <input type="text" name="username" autoComplete="username" value={info.email} readOnly hidden />
            {info.purpose === 'invitation' && <TextField label={t('link.fullName')} value={fullName} onChange={setFullName} autoComplete="name" required />}
            <PasswordField label={t('link.newPassword')} value={password} onChange={setPassword} autoComplete="new-password" />
            <p className="note">{t('link.hint')}</p>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button variant="primary" type="submit" busy={busy} disabled={password.length < 12}>{t('link.submit')}</Button>
          </form>
        )}
    </Cover>
  );
}
