import { type Company as CompanyData, type CompanyInput, CONSULTATION_BODIES, GROUP_CODES, isReadableBrandColor, LOGO_MAX_BYTES } from '@preveo/shared';
import { Button, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { brand } from '@preveo/ui-tokens';
import { type FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Art } from '../lib/Art.tsx';
import { api, RequestError } from '../lib/api.ts';
import { useAction } from '../lib/hooks.ts';
import { logoUrl, useReady, useSession } from '../lib/session.tsx';

type TextKey = 'name' | 'legalForm' | 'bceNumber' | 'street' | 'postalCode' | 'city' | 'phone' | 'email' | 'website' | 'documentFooter' | 'sector' | 'seppName';
const number = (v: string) => (v === '' ? null : Number(v));

export default function Company() {
  const { t } = useTranslation();
  const { refresh, notify } = useSession();
  const company = useReady().company!;
  const [v, setV] = useState<CompanyData>(company);
  const form = useAction();
  const look = useAction();
  const file = useRef<HTMLInputElement>(null);
  const logo = logoUrl(company);
  const text = (key: TextKey, label: string, extra: object = {}) => <TextField label={label} value={v[key] ?? ''} onChange={(x) => setV({ ...v, [key]: x })} {...extra} />;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const { id: _i, logoMediaId: _l, brandColor: _b, ...rest } = v;
    if (await form.run(async () => { await api('PATCH', '/company', rest satisfies CompanyInput); await refresh(); })) notify(t('common.saved'));
  };
  const color = (brandColor: string | null) => {
    if (brandColor && !isReadableBrandColor(brandColor)) return look.setError(t('company.tooLight'));
    void look.run(async () => { await api('PATCH', '/company', { brandColor }); await refresh(); });
  };
  const upload = (f?: File) => { if (f) void look.run(async () => { if (f.size > LOGO_MAX_BYTES) throw new RequestError('too_large'); await api('PUT', '/company/logo', f); await refresh(); }); };

  return (
    <>
      <PageHead art={<Art scene="company" />} title={t('company.title')} sub={t('company.sub')} />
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
        <div className="row">
          {brand.presets.map((p) => <button key={p.key} type="button" className="swatch" style={{ '--swatch': p.color } as React.CSSProperties} aria-label={t(`company.colors.${p.key as 'blue'}`)} aria-pressed={(company.brandColor ?? brand.color) === p.color} onClick={() => color(p.color)} />)}
          <label className="row muted">{t('company.custom')}<input key={company.brandColor} type="color" className="color-input" defaultValue={company.brandColor ?? brand.color} onBlur={(e) => { if (e.target.value !== (company.brandColor ?? brand.color)) color(e.target.value); }} /></label>
          {company.brandColor && <Button variant="link" onClick={() => color(null)}>{t('company.defaultColor')}</Button>}
        </div>
        {look.error && <Notice tone="danger">{look.error}</Notice>}
      </Panel>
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
        {form.error && <Notice tone="danger">{form.error}</Notice>}
        <div><Button variant="primary" type="submit" busy={form.busy}>{t('common.save')}</Button></div>
      </form>
    </>
  );
}
