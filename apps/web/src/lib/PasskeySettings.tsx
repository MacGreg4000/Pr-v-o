import type { Passkey } from '@preveo/shared';
import { Button, Dialog, Notice } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PasswordField } from '../pages/Login.tsx';
import { api } from './api.ts';
import { dateTime } from './format.ts';
import { useAction, useResource } from './hooks.ts';
import { addPasskey, usePasskeySupport } from './passkey.ts';
import { useReady, useSession } from './session.tsx';

/** Activer Face ID ou l'empreinte sur cet appareil, et retirer ceux qui ne servent plus. */
export function PasskeySettings() {
  const { t } = useTranslation();
  const { me } = useReady();
  const { notify } = useSession();
  const supported = usePasskeySupport();
  const keys = useResource<Passkey[]>('/me/passkeys');
  const add = useAction(), drop = useAction();
  const [password, setPassword] = useState('');
  const [open, setOpen] = useState(false);
  const close = () => { setOpen(false); setPassword(''); add.setError(null); };
  const submit = async (e: FormEvent) => { e.preventDefault(); if (await add.run(() => addPasskey(password))) { close(); notify(t('passkey.added')); void keys.reload(); } };
  const remove = async (id: string) => { if (await drop.run(() => api('DELETE', `/me/passkeys/${id}`))) notify(t('passkey.removed')); void keys.reload(); };
  return (
    <>
      {Boolean(keys.data?.length) && <ul className="people">{keys.data?.map((k) => (
        <li key={k.id} className="row"><span><strong>{k.label}</strong> <span className="muted">{k.lastUsedAt ? t('passkey.used', { date: dateTime(k.lastUsedAt) }) : t('passkey.created', { date: dateTime(k.createdAt) })}</span></span>
          <Button busy={drop.busy} aria-label={t('passkey.removeOne', { name: k.label })} onClick={() => void remove(k.id)}>{t('passkey.remove')}</Button></li>
      ))}</ul>}
      {drop.error && <Notice tone="danger">{drop.error}</Notice>}
      {me.sharedDevice ? <p className="note">{t('passkey.shared')}</p> : supported ? <div><Button variant="primary" onClick={() => setOpen(true)}>{t('passkey.enable')}</Button></div> : <p className="note">{t('passkey.unsupported')}</p>}
      <p className="note">{t('passkey.note')}</p>
      {open && <Dialog title={t('passkey.title')} closeLabel={t('common.close')} onClose={close}><form className="stack" onSubmit={submit}>
        <p>{t('passkey.confirm')}</p>
        <input type="text" name="username" autoComplete="username" value={me.user.email} readOnly hidden />
        <PasswordField label={t('account.current')} value={password} onChange={setPassword} autoComplete="current-password" autoFocus />
        {add.error && <Notice tone="danger">{add.error}</Notice>}
        <Button variant="primary" type="submit" busy={add.busy}>{t('passkey.enable')}</Button>
      </form></Dialog>}
    </>
  );
}
