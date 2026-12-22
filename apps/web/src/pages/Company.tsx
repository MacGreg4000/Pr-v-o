import { type BackupStatus, type Company as CompanyData, type CompanyInput, CONSULTATION_BODIES, GROUP_CODES, isReadableBrandColor, isVisibleSecondColor, LOGO_MAX_BYTES, type ReminderStatus } from '@preveo/shared';
import { Button, Checkbox, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { brand, secondOf } from '@preveo/ui-tokens';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, RequestError } from '../lib/api.ts';
import { dateTime } from '../lib/format.ts';
import { useAction, useResource } from '../lib/hooks.ts';
import { logoUrl, useReady, useSession } from '../lib/session.tsx';

type TextKey = 'name' | 'legalForm' | 'bceNumber' | 'street' | 'postalCode' | 'city' | 'phone' | 'email' | 'website' | 'documentFooter' | 'sector' | 'seppName';
const number = (v: string) => (v === '' ? null : Number(v));

export default function Company() {
  const { t } = useTranslation();
  const { refresh, notify } = useSession();
  const ready = useReady();
  const company = ready.company!;
  const [v, setV] = useState<CompanyData>(company);
  const form = useAction();
  const look = useAction();
  const backup = useResource<BackupStatus>('/backup').data;
  const reminders = useResource<ReminderStatus>('/reminders').data;
  const mail = useAction();
  const remind = (change: CompanyInput) => void mail.run(async () => { await api('PATCH', '/company', change); await refresh(); });
  const file = useRef<HTMLInputElement>(null);
  const logo = logoUrl(company);
  const text = (key: TextKey, label: string, extra: object = {}) => <TextField label={label} value={v[key] ?? ''} onChange={(x) => setV({ ...v, [key]: x })} {...extra} />;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { id: _i, logoMediaId: _l, brandColor: _b, secondColor: _s, remindersEnabled: _r, remindersExternal: _e, ...rest } = v;
    if (await form.run(async () => { await api('PATCH', '/company', rest satisfies CompanyInput); await refresh(); })) notify(t('common.saved'));
  };
  const color = (key: 'brandColor' | 'secondColor', value: string | null) => {
    if (value && !(key === 'brandColor' ? isReadableBrandColor : isVisibleSecondColor)(value)) return look.setError(t(key === 'brandColor' ? 'company.tooLight' : 'company.invisible'));
    void look.run(async () => { await api('PATCH', '/company', { [key]: value }); await refresh(); });
  };
  const main = company.brandColor ?? brand.color;
  const palette = (key: 'brandColor' | 'secondColor', label: string, sub: string, presets: typeof brand.presets, current: string) => (
    <div className="stack" role="group" aria-label={label}>
      <div><strong>{label}</strong><p className="note">{sub}</p></div>
      <div className="row">
        {presets.map((p) => <button key={p.key} type="button" className="swatch" style={{ '--swatch': p.color } as React.CSSProperties} aria-label={t(`company.colors.${p.key as 'blue'}`)} aria-pressed={current === p.color} onClick={() => color(key, p.color)} />)}
        <label className="row muted">{t('company.custom')}<input key={current} type="color" className="color-input" defaultValue={current} onBlur={(e) => { if (e.target.value !== current) color(key, e.target.value); }} /></label>
        {company[key] && <Button variant="link" onClick={() => color(key, null)}>{t(key === 'brandColor' ? 'company.defaultColor' : 'company.autoColor')}</Button>}
      </div>
    </div>
  );
  const upload = (f?: File) => { if (f) void look.run(async () => { if (f.size > LOGO_MAX_BYTES) throw new RequestError('too_large'); await api('PUT', '/company/logo', f); await refresh(); }); };

  return (
    <>
      <PageHead title={t('company.title')} sub={t('company.sub')} />
      <Panel title={t('company.look')} sub={t('company.lookSub')}>
        <div className="row">
          <div className="logo-box">{logo ? <img src={logo} alt={t('company.logoAlt', { name: company.name })} /> : <p>{t('company.noLogo')}</p>}</div>
          <div className="stack">
            <div className="row"><Button busy={look.busy} onClick={() => file.current!.click()}>{t('company.chooseLogo')}</Button>
              {logo && <Button variant="danger" busy={look.busy} onClick={() => void look.run(async () => { await api('DELETE', '/company/logo'); await refresh(); })}>{t('common.remove')}</Button>}</div>
            <input ref={file} type="file" hidden accept="image/png,image/jpeg,image/webp" data-testid="logo" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="note">{t('company.logoSub')}</p>
          </div>
        </div>
        {palette('brandColor', t('company.mainColor'), t('company.mainColorSub'), brand.presets, main)}
        {palette('secondColor', t('company.secondColor'), t('company.secondColorSub'), brand.secondPresets, company.secondColor ?? secondOf(main))}
        {look.error && <Notice tone="danger">{look.error}</Notice>}
      </Panel>
      {reminders && <Panel title={t('reminders.title')} sub={t('reminders.sub')}>
        {!reminders.ready && <Notice tone="warning">{t('reminders.notReady')}</Notice>}
        <Checkbox label={t('reminders.enabled')} checked={company.remindersEnabled} onChange={(remindersEnabled) => remind({ remindersEnabled })} />
        {company.remindersEnabled && <Checkbox label={t('reminders.external')} checked={company.remindersExternal} onChange={(remindersExternal) => remind({ remindersExternal })} />}
        {reminders.lastRun && <p className="note">{t('reminders.lastRun', { date: dateTime(reminders.lastRun) })}</p>}
        {mail.error && <Notice tone="danger">{mail.error}</Notice>}
        {reminders.ready && <div><Button busy={mail.busy} onClick={() => void mail.run(async () => { await api('POST', '/reminders/test'); notify(t('reminders.testDone', { email: ready.me.user.email })); })}>{t('reminders.test')}</Button></div>}
      </Panel>}
      <form className="stack" onSubmit={save}>
        <Panel title={t('company.identity')}>
          <div className="grid">
            {text('name', t('common.name'), { required: true })}{text('legalForm', t('company.legalForm'))}{text('bceNumber', t('company.bce'), { inputMode: 'numeric' })}
            {text('street', t('company.street'), { autoComplete: 'street-address' })}{text('postalCode', t('company.postalCode'), { inputMode: 'numeric' })}{text('city', t('company.city'))}
            {text('phone', t('company.phone'), { type: 'tel' })}{text('email', t('common.email'), { type: 'email' })}{text('website', t('company.website'), { type: 'url', hint: t('company.websiteHint') })}
          </div>
          {text('documentFooter', t('company.footer'))}
        </Panel>
        <Panel title={t('company.prevention')}>
          <div className="grid">
            {text('sector', t('company.sector'))}
            <TextField label={t('company.employees')} type="number" min={0} value={v.employeeCount ?? ''} onChange={(x) => setV({ ...v, employeeCount: number(x) })} />
            <SelectField label={t('company.group')} hint={t('company.groupHint')} value={v.groupCode ?? ''} onChange={(x) => setV({ ...v, groupCode: (x || null) as CompanyData['groupCode'] })} options={[['', t('company.unknown')], ...GROUP_CODES.map((g) => [g, g] as const)]} />
            <SelectField label={t('company.consultation')} value={v.consultationBody ?? ''} onChange={(x) => setV({ ...v, consultationBody: (x || null) as CompanyData['consultationBody'] })} options={[['', t('company.unknown')], ...CONSULTATION_BODIES.map((c) => [c, t(`company.consultations.${c}`)] as const)]} />
            {text('seppName', t('company.sepp'))}
            <TextField label={t('company.escalation')} hint={t('company.escalationHint')} type="number" min={1} max={90} value={v.escalateAfterDays ?? ''} onChange={(x) => setV({ ...v, escalateAfterDays: number(x) })} />
          </div>
        </Panel>
        {backup && <Panel title={t('backup.title')} sub={t('backup.sub')}><Notice tone={backup.state === 'ok' ? 'success' : backup.state === 'none' ? 'warning' : 'danger'}>{t(`backup.${backup.state}`, { date: dateTime(backup.at) })}</Notice></Panel>}
        {form.error && <Notice tone="danger">{form.error}</Notice>}
        <div><Button variant="primary" type="submit" busy={form.busy}>{t('common.save')}</Button></div>
      </form>
    </>
  );
}
