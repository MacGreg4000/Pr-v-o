import { can, type Site, type SiteInput, SITE_TYPES } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, Notice, PageHead, Panel, SelectField, Table, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { useAction, useResource } from '../lib/hooks.ts';
import { openedFromHome } from '../lib/quick.ts';
import { useReady, useSession } from '../lib/session.tsx';

const address = (s: Site) => [s.street, [s.postalCode, s.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

export default function Sites() {
  const { t } = useTranslation();
  const { me } = useReady();
  const { data, reload } = useResource<Site[]>('/sites');
  const [edited, setEdited] = useState<Site | 'new' | null>(openedFromHome);
  const add = can.manageSites(me.role) && me.scope === 'all' && <Button variant="primary" icon="add" onClick={() => setEdited('new')}>{t('sites.new')}</Button>;
  if (!data) return <p className="muted">{t('common.loading')}</p>;
  return (
    <>
      <PageHead title={t('sites.title')} sub={t('sites.sub')}>
        {data.length > 0 && <ExportButton list="sites" title={t('sites.title')} columns={[{ label: t('common.name'), width: 24 }, { label: t('sites.type'), width: 14 }, { label: t('sites.address'), width: 34 }, { label: t('sites.contact'), width: 22 }, { label: t('company.phone'), width: 18 }]}
          all={data} row={(s) => [s.name, t(`sites.types.${s.siteType}`), address(s), s.contactName, s.contactPhone]} filters={[{ label: t('sites.type'), of: (s) => [s.siteType], name: (v) => t(`sites.types.${v as Site['siteType']}`) }]} />}
        {data.length > 0 && add}
      </PageHead>
      <Panel>
        {data.length ? <Table caption={t('sites.title')} rows={data} rowKey={(s) => s.id} columns={[
          { label: t('common.name'), cell: (s) => <strong>{s.name}</strong> },
          { label: t('sites.type'), cell: (s) => <Badge>{t(`sites.types.${s.siteType}`)}</Badge> },
          { label: t('sites.address'), cell: (s) => address(s) || '–' },
          { label: t('sites.contact'), cell: (s) => s.contactName ?? '–' },
          { label: '', cell: (s) => s.canWrite && <Button icon="edit" onClick={() => setEdited(s)}>{t('common.edit')}</Button> },
        ]} /> : <Empty action={add}>{t(me.role === 'admin' ? 'sites.empty' : 'home.noSite')}</Empty>}
      </Panel>
      {edited && <SiteDialog site={edited === 'new' ? null : edited} onClose={(changed) => { setEdited(null); if (changed) void reload(); }} />}
    </>
  );
}

function SiteDialog({ site, onClose }: { site: Site | null; onClose: (changed?: boolean) => void }) {
  const { t } = useTranslation();
  const { notify } = useSession();
  const { busy, error, run } = useAction();
  const [v, setV] = useState<SiteInput>(site ?? { name: '', siteType: 'bureau' });
  const text = (key: Exclude<keyof SiteInput, 'siteType'>, label: string, extra: object = {}) => <TextField label={label} value={v[key] ?? ''} onChange={(x) => setV({ ...v, [key]: x })} {...extra} />;
  const finish = (ok: boolean) => { if (ok) { notify(t('common.saved')); onClose(true); } };
  const submit = async (e: FormEvent) => { e.preventDefault(); finish(await run(() => api(site ? 'PUT' : 'POST', site ? `/sites/${site.id}` : '/sites', v))); };
  return (
    <Dialog title={t(site ? 'sites.edit' : 'sites.new')} closeLabel={t('common.close')} onClose={() => onClose()}>
      <form className="stack" onSubmit={submit}>
        {text('name', t('common.name'), { required: true, autoFocus: true })}
        <SelectField label={t('sites.type')} value={v.siteType} onChange={(x) => setV({ ...v, siteType: x as Site['siteType'] })} options={SITE_TYPES.map((k) => [k, t(`sites.types.${k}`)] as const)} />
        {text('street', t('company.street'))}
        <div className="grid">{text('postalCode', t('company.postalCode'), { inputMode: 'numeric', pattern: '[1-9][0-9]{3}' })}{text('city', t('company.city'))}</div>
        {text('contactName', t('sites.contact'))}
        <div className="grid">{text('contactPhone', t('sites.contactPhone'), { type: 'tel' })}{text('contactEmail', t('sites.contactEmail'), { type: 'email' })}</div>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="row"><Button variant="primary" type="submit" busy={busy}>{t('common.save')}</Button>
          {site && <Button variant="danger" busy={busy} onClick={async () => { if (confirm(t('sites.confirmRemove', { name: site.name }))) finish(await run(() => api('DELETE', `/sites/${site.id}`))); }}>{t('common.remove')}</Button>}</div>
      </form>
    </Dialog>
  );
}
