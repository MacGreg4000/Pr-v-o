import { Button, Checkbox, Notice, TextField } from '@preveo/ui';
import { toDataURL } from 'qrcode';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
import { useSession } from '../lib/session.tsx';

export function MfaSetup({ onDone, mandatory }: { onDone: () => Promise<void> | void; mandatory?: boolean }) {
  const { t } = useTranslation();
  const { signOut, notify } = useSession();
  const { busy, error, run } = useAction();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [kept, setKept] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(async () => {
      const { secret, uri } = await api<{ secret: string; uri: string }>('POST', '/me/totp/start');
      setSetup({ secret, qr: await toDataURL(uri, { margin: 2, width: 400 }) });
    });
  });
  const enable = (e: FormEvent) => { e.preventDefault(); void run(async () => setCodes((await api<{ recoveryCodes: string[] }>('POST', '/me/totp/enable', { code })).recoveryCodes)); };

  if (codes) return (
    <div className="stack">
      <h1>{t('mfa.recoveryTitle')}</h1>
      <p>{t('mfa.recovery')}</p>
      <ul className="recovery" data-testid="recovery">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="row"><Button onClick={() => void navigator.clipboard.writeText(codes.join('\n')).then(() => notify(t('common.copied')))}>{t('common.copy')}</Button></div>
      <Checkbox label={t('mfa.kept')} checked={kept} onChange={setKept} />
      <Button variant="primary" disabled={!kept} onClick={() => void onDone()}>{t('common.close')}</Button>
    </div>
  );
  return (
    <form className="stack" onSubmit={enable}>
      <h1>{t('mfa.title')}</h1>
      {mandatory && <p className="muted">{t('mfa.why')}</p>}
      <ol className="steps stack">
        <li>{t('mfa.step1')}</li>
        <li><div className="stack"><span>{t('mfa.step2')}</span>{setup && <><img className="qr" src={setup.qr} alt={t('mfa.qr')} /><span className="muted">{t('mfa.manual')} <span className="key" data-testid="secret">{setup.secret}</span></span></>}</div></li>
        <li><TextField label={t('mfa.step3')} className="input code" value={code} onChange={setCode} inputMode="numeric" autoComplete="one-time-code" required /></li>
      </ol>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" type="submit" busy={busy} disabled={!setup}>{t('mfa.enable')}</Button>
      {mandatory && <div><Button variant="link" onClick={() => void signOut()}>{t('nav.logout')}</Button></div>}
    </form>
  );
}
