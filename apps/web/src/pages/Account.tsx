import type { Device } from '@preveo/shared';
import { Badge, Button, Checkbox, Dialog, Notice, PageHead, Panel, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PushSettings } from '../lib/Bell.tsx';
import { api } from '../lib/api.ts';
import { dateTime } from '../lib/format.ts';
import { useAction, useResource } from '../lib/hooks.ts';
import { LogoutButton } from '../lib/LogoutButton.tsx';
import { PasskeySettings } from '../lib/PasskeySettings.tsx';
import { useReady, useSession } from '../lib/session.tsx';
import { PasswordField } from './Login.tsx';
import { MfaSetup } from './MfaSetup.tsx';

export function Account() {
  const { t } = useTranslation();
  const { me } = useReady();
  const { refresh, notify } = useSession();
  const devices = useResource<Device[]>('/me/devices');
  const profile = useAction(), password = useAction(), code = useAction(), reminders = useAction();
  const [fullName, setFullName] = useState(me.user.fullName);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [dialog, setDialog] = useState<'enable' | 'disable' | null>(null);
  const [digits, setDigits] = useState('');
  // Un nouveau mot de passe retire les accès par Face ID : la liste est relue.
  const [changes, setChanges] = useState(0);
  const saveProfile = async (e: FormEvent) => { e.preventDefault(); if (await profile.run(async () => { await api('PATCH', '/me', { fullName }); await refresh(); })) notify(t('common.saved')); };
  const savePassword = async (e: FormEvent) => { e.preventDefault(); if (await password.run(() => api('POST', '/me/password', { current, next }))) { setCurrent(''); setNext(''); notify(t('account.passwordDone')); setChanges(changes + 1); void devices.reload(); } };
  const disable = async (e: FormEvent) => { e.preventDefault(); if (await code.run(async () => { await api('POST', '/me/totp/disable', { code: digits }); await refresh(); })) setDialog(null); };
  return (
    <>
      <PageHead title={t('account.title')} sub={`${me.user.email}, ${t(`roles.${me.role}`).toLowerCase()}`}><LogoutButton /></PageHead>
      <div className="grid">
        <Panel title={t('account.profile')}><form className="stack" onSubmit={saveProfile}>
          <TextField label={t('link.fullName')} value={fullName} onChange={setFullName} autoComplete="name" required />
          {profile.error && <Notice tone="danger">{profile.error}</Notice>}
          <div><Button variant="primary" type="submit" busy={profile.busy}>{t('common.save')}</Button></div>
        </form></Panel>
        <Panel title={t('account.code')}>
          <p>{t(me.user.totpEnabled ? 'account.codeOn' : 'account.codeOff')}</p>
          {!me.user.totpEnabled ? <div><Button variant="primary" onClick={() => setDialog('enable')}>{t('account.enable')}</Button></div>
            : !me.codeMandatory && <div><Button onClick={() => setDialog('disable')}>{t('account.disable')}</Button></div>}
        </Panel>
      </div>
      <Panel title={t('account.password')}><form className="stack" onSubmit={savePassword}>
        <input type="text" name="username" autoComplete="username" value={me.user.email} readOnly hidden />
        <div className="grid">
          <PasswordField label={t('account.current')} value={current} onChange={setCurrent} autoComplete="current-password" />
          <PasswordField label={t('account.next')} value={next} onChange={setNext} autoComplete="new-password" />
        </div>
        <p className="note">{t('link.hint')}</p>
        {password.error && <Notice tone="danger">{password.error}</Notice>}
        <div><Button variant="primary" type="submit" busy={password.busy} disabled={next.length < 12}>{t('common.save')}</Button></div>
      </form></Panel>
      <Panel title={t('passkey.title')} sub={t('passkey.sub')}><PasskeySettings key={changes} /></Panel>
      <Panel title={t('bell.title')} sub={t('bell.sub')}><PushSettings /></Panel>
      <Panel title={t('reminders.title')} sub={t('reminders.mineSub')}>
        <Checkbox label={t('reminders.mine')} checked={me.reminders} onChange={(on) => void reminders.run(async () => { await api('PUT', '/me/reminders', { reminders: on }); await refresh(); })} />
        {reminders.error && <Notice tone="danger">{reminders.error}</Notice>}
      </Panel>
      <Panel title={t('account.devices')}><ul className="people">{devices.data?.map((d) => (
        <li key={d.id} className="row"><span><strong>{d.label}</strong> <span className="muted">{t('account.lastSeen', { date: new Date(d.lastSeenAt).toLocaleString('fr-BE', { dateStyle: 'medium', timeStyle: 'short' }) })}</span></span>
          {d.shared && <Badge>{t('account.shared')}</Badge>}
          {d.current ? <Badge tone="success">{t('account.current2')}</Badge> : <Button onClick={() => void api('DELETE', `/me/devices/${d.id}`).then(devices.reload, devices.reload)}>{t('account.disconnect')}</Button>}</li>
      ))}</ul></Panel>
      <p className="note">{t('account.version', { date: dateTime(__BUILT_AT__) })}</p>
      {dialog === 'enable' && <Dialog title={t('account.code')} closeLabel={t('common.close')} onClose={() => { setDialog(null); void refresh(); }}><MfaSetup onDone={async () => { setDialog(null); await refresh(); }} /></Dialog>}
      {dialog === 'disable' && <Dialog title={t('account.disable')} closeLabel={t('common.close')} onClose={() => setDialog(null)}><form className="stack" onSubmit={disable}>
        <TextField label={t('login.code')} value={digits} onChange={setDigits} autoComplete="one-time-code" inputMode="numeric" autoFocus required />
        {code.error && <Notice tone="danger">{code.error}</Notice>}
        <Button variant="danger" type="submit" busy={code.busy}>{t('account.disable')}</Button>
      </form></Dialog>}
    </>
  );
}
