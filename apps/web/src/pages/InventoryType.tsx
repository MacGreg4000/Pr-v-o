import { type Chemical, inventoryChecklist, type InventoryItem, ITEM_STATUSES, type Performer } from '@preveo/shared';
import { Badge, Button, Dialog, Empty, Icon, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { useEngine, useFileUrl, useRow, useRows, useWrite } from '../data/store.tsx';
import { isEditor, useSites } from '../lib/access.ts';
import { byText, shortDate, today } from '../lib/format.ts';
import { useReady } from '../lib/session.tsx';
import { PhotoField, useAddPhoto } from '../lib/widgets.tsx';
import { useDeadlines } from './Deadlines.tsx';
import { InventoryExport, STATE_TONE } from './Inventory.tsx';

export default function InventoryType() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { me } = useReady();
  const type = useRow('inventoryTypes', id);
  const items = useRows('inventoryItems');
  const inspections = useRows('inspections');
  const schedules = useRows('controlSchedules');
  const data = useDeadlines();
  const site = useSites();
  const [edited, setEdited] = useState<InventoryItem | 'new' | null>(null);
  const [tour, setTour] = useState(false);
  if (type === undefined || !items || !data) return <p className="muted">{t('common.loading')}</p>;
  if (!type) return <Empty>{t('errors.not_found')}</Empty>;
  const mine = items.filter((i) => i.typeId === type.id).sort(byText((i) => `${i.internalNumber ?? ''} ${i.label}`));
  const editor = isEditor(me.role) && site.sites.some((s) => s.canWrite);
  const tours = (inspections ?? []).filter((i) => i.typeId === type.id).sort((a, b) => b.inspectedOn.localeCompare(a.inspectedOn));
  return (
    <>
      <Link to="/inventaires" className="back"><Icon name="back" size={18} />{t('inventory.title')}</Link>
      <PageHead title={type.label} sub={(schedules ?? []).filter((s) => s.typeId === type.id && !s.itemId).map((s) => `${s.label} : ${s.periodicityMonths ? `${s.periodicityMonths} mois` : t('settings.toComplete')}`).join(' · ')}>
        {mine.length > 0 && <InventoryExport title={type.label} rows={data.controls.filter((c) => c.type.id === type.id)} />}
        {editor && mine.length > 0 && <Button variant="primary" icon="check" onClick={() => setTour(true)}>{t('inventory.startTour')}</Button>}
        {editor && <Button icon="add" onClick={() => setEdited('new')}>{t('inventory.newItem')}</Button>}
      </PageHead>
      {!type.isEnabled && <Notice tone="warning">{t('inventory.disabled')}</Notice>}
      {tours.some((x) => x.status === 'draft') && <Panel title={t('inventory.drafts')}><ul className="rows">{tours.filter((x) => x.status === 'draft').map((x) => <li key={x.id}><Link className="line" to={`/tournees/${x.id}`}><Icon name="check" /><span className="grow"><strong>{shortDate(x.inspectedOn)}</strong><small>{site.name(x.siteId) ?? t('inventory.noSite')}</small></span><Badge tone="warning">{t('visits.status.draft')}</Badge></Link></li>)}</ul></Panel>}
      <Panel>
        {mine.length ? <ul className="rows">{mine.map((i) => {
          const rows = data.controls.filter((c) => c.item.id === i.id);
          const worst = rows[0];
          return (
            <li key={i.id}><button type="button" className="line" onClick={() => setEdited(i)}>
              <span className={`dot ${worst ? STATE_TONE[worst.state] : 'neutral'}`} aria-hidden="true" />
              <span className="grow"><strong>{[i.internalNumber, i.label].filter(Boolean).join(' · ')}</strong><small>{[site.name(i.siteId), i.location, worst?.nextDueOn && `${t('inventory.next')} ${shortDate(worst.nextDueOn)}`].filter(Boolean).join(' · ')}</small></span>
              <Badge tone={i.status !== 'in_service' ? 'neutral' : worst ? STATE_TONE[worst.state] : 'neutral'}>{i.status !== 'in_service' ? t(`inventory.status.${i.status}`) : worst ? t(`inventory.states.${worst.state}`) : '–'}</Badge>
            </button></li>
          );
        })}</ul> : <Empty action={editor && <Button variant="primary" icon="add" onClick={() => setEdited('new')}>{t('inventory.newItem')}</Button>}>{t('inventory.empty')}</Empty>}
      </Panel>
      {tours.some((x) => x.status === 'issued') && <Panel title={t('inventory.reports')}><ul className="rows">{tours.filter((x) => x.status === 'issued').map((x) => <TourLine key={x.id} id={x.reportMediaId} label={`${shortDate(x.inspectedOn)} · ${t(`inventory.performers.${x.performedBy}`)}`} sub={site.name(x.siteId) ?? t('inventory.noSite')} />)}</ul></Panel>}
      {edited && <ItemDialog typeId={type.id} chemical={type.code === 'CHEMICALS'} item={edited === 'new' ? null : edited} onClose={() => setEdited(null)} />}
      {tour && <StartTour typeId={type.id} onClose={() => setTour(false)} />}
    </>
  );
}
function TourLine({ id, label, sub }: { id: string | null; label: string; sub: string }) {
  const url = useFileUrl(id);
  return <li><a className="line" href={url ?? undefined} target="_blank" rel="noreferrer"><Icon name="file" /><span className="grow"><strong>{label}</strong><small>{sub}</small></span></a></li>;
}

function ItemDialog({ typeId, item, chemical, onClose }: { typeId: string; item: InventoryItem | null; chemical: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const write = useWrite();
  const engine = useEngine();
  const { sites } = useSites();
  const chemicals = useRows('chemicalDetails');
  const before = chemicals?.find((c) => c.itemId === item?.id) ?? null;
  const writable = sites.filter((s) => s.canWrite);
  const editable = isEditor(me.role) && (!item || writable.some((s) => s.id === item.siteId) || (!item.siteId && me.scope === 'all'));
  const [v, setV] = useState<Partial<InventoryItem>>(item ?? { typeId, label: '', status: 'in_service', siteId: writable[0]?.id ?? null });
  const [c, setC] = useState<Partial<Chemical>>({});
  const [sds, setSds] = useState<File | null>(null);
  const [drafts, setDrafts] = useState<Blob[]>([]);
  const addPhoto = useAddPhoto();
  const chem = { hazardCodes: [], ...before, ...c } as Partial<Chemical>;
  const set = (p: Partial<InventoryItem>) => setV({ ...v, ...p });
  const fields = ['typeId', 'siteId', 'internalNumber', 'label', 'location', 'brand', 'model', 'serialNumber', 'commissionedOn', 'expiresOn', 'status', 'statusReason', 'notes'] as const;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const changes = Object.fromEntries(fields.filter((k) => k in v && (!item || v[k] !== item[k])).map((k) => [k, v[k] || null]));
    if (!item && !changes.siteId && me.scope !== 'all') changes.siteId = writable[0]?.id ?? null;
    let id = item?.id;
    if (item) await write.update('inventoryItems', item.id, changes); else id = await write.create('inventoryItems', { ...changes, typeId, status: v.status ?? 'in_service' });
    if (id) for (const b of drafts) await addPhoto('inventory_item', id, b);
    if (chemical && id) {
      let sdsMediaId = chem.sdsMediaId ?? null;
      if (sds) { sdsMediaId = crypto.randomUUID(); await engine.addFile({ id: sdsMediaId, entityType: 'inventory_item', entityId: id, blob: sds, caption: null }, { entityType: 'inventory_item', mimeType: 'application/pdf' }); }
      const all = { supplier: chem.supplier ?? null, casNumber: chem.casNumber || null, hazardCodes: chem.hazardCodes ?? [], isCmr: chem.isCmr ?? null, usedFor: chem.usedFor ?? null, maxQuantity: chem.maxQuantity ?? null, quantityUnit: chem.quantityUnit ?? null, sdsRevisionOn: chem.sdsRevisionOn || null, sdsReceivedOn: chem.sdsReceivedOn || null, sdsLanguage: chem.sdsLanguage ?? null, sdsMediaId };
      if (before) await write.update('chemicalDetails', before.id, all); else await write.create('chemicalDetails', { itemId: id, ...all });
    }
    onClose();
  };
  const text = (k: 'internalNumber' | 'label' | 'location' | 'brand' | 'model' | 'serialNumber' | 'notes', label: string, extra: object = {}) => <TextField label={label} value={(v[k] as string | null) ?? ''} onChange={(x) => set({ [k]: x })} readOnly={!editable} {...extra} />;
  const date = (k: 'commissionedOn' | 'expiresOn', label: string) => <TextField label={label} type="date" value={v[k] ?? ''} onChange={(x) => set({ [k]: x || null })} readOnly={!editable} />;
  const sdsUrl = useFileUrl(chem.sdsMediaId);
  return (
    <Dialog title={t(item ? 'inventory.editItem' : 'inventory.newItem')} closeLabel={t('common.close')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="grid">{text('internalNumber', t('inventory.number'), { maxLength: 60 })}{text('label', t('inventory.label'), { required: true, maxLength: 300, autoFocus: !item })}</div>
        <div className="grid">
          <SelectField label={t('inventory.site')} value={v.siteId ?? ''} disabled={!editable} onChange={(x) => set({ siteId: x || null })} options={[...(me.scope === 'all' ? [['', t('inventory.noSite')] as const] : []), ...(editable ? writable : sites).map((s) => [s.id, s.name] as const)]} />
          {text('location', t('inventory.location'))}
        </div>
        <PhotoField entityType="inventory_item" id={item?.id} drafts={drafts} setDrafts={setDrafts} canAdd={editable} canRemove={editable} />
        {!chemical && <div className="grid">{text('brand', t('inventory.brand'))}{text('model', t('inventory.model'))}{text('serialNumber', t('inventory.serial'))}</div>}
        <div className="grid">{date('commissionedOn', t('inventory.commissioned'))}{date('expiresOn', t('inventory.expires'))}</div>
        {chemical && <fieldset className="stack"><legend className="label">{t('inventory.chemical')}</legend>
          <div className="grid">
            <TextField label={t('inventory.supplier')} value={chem.supplier ?? ''} onChange={(x) => setC({ ...c, supplier: x })} readOnly={!editable} />
            <TextField label={t('inventory.cas')} value={chem.casNumber ?? ''} onChange={(x) => setC({ ...c, casNumber: x })} pattern="\d{2,7}-\d{2}-\d" readOnly={!editable} />
          </div>
          <TextField label={t('inventory.hazards')} hint={t('inventory.hazardsHint')} value={(chem.hazardCodes ?? []).join(' ')} onChange={(x) => setC({ ...c, hazardCodes: x.toUpperCase().split(/[\s,;]+/).filter(Boolean) })} readOnly={!editable} />
          <SelectField label={t('inventory.cmr')} value={chem.isCmr === true ? 'yes' : chem.isCmr === false ? 'no' : ''} disabled={!editable} onChange={(x) => setC({ ...c, isCmr: x === 'yes' ? true : x === 'no' ? false : null })} options={[['', t('inventory.cmrUnknown')], ['yes', t('common.yes')], ['no', t('common.no')]]} />
          <div className="grid">
            <TextField label={t('inventory.usedFor')} value={chem.usedFor ?? ''} onChange={(x) => setC({ ...c, usedFor: x })} readOnly={!editable} />
            <TextField label={t('inventory.maxQuantity')} type="number" min={0} step="any" value={chem.maxQuantity ?? ''} onChange={(x) => setC({ ...c, maxQuantity: x === '' ? null : Number(x) })} readOnly={!editable} />
            <SelectField label={t('inventory.unit')} value={chem.quantityUnit ?? ''} disabled={!editable} onChange={(x) => setC({ ...c, quantityUnit: (x || null) as Chemical['quantityUnit'] })} options={[['', '–'], ['L', 'L'], ['kg', 'kg'], ['m3', 'm³'], ['piece', 'pièce']]} />
          </div>
          <div className="grid">
            <TextField label={t('inventory.sdsRevision')} type="date" value={chem.sdsRevisionOn ?? ''} onChange={(x) => setC({ ...c, sdsRevisionOn: x })} readOnly={!editable} />
            <TextField label={t('inventory.sdsReceived')} type="date" value={chem.sdsReceivedOn ?? ''} onChange={(x) => setC({ ...c, sdsReceivedOn: x })} readOnly={!editable} />
            <TextField label={t('inventory.sdsLanguage')} value={chem.sdsLanguage ?? ''} onChange={(x) => setC({ ...c, sdsLanguage: x })} maxLength={20} readOnly={!editable} />
          </div>
          {sdsUrl && <a href={sdsUrl} target="_blank" rel="noreferrer">{t('inventory.sds')}</a>}
          {editable && <div className="field"><label htmlFor="sds">{t('inventory.sdsFile')}</label><input id="sds" type="file" accept="application/pdf" onChange={(e) => setSds(e.target.files?.[0] ?? null)} /></div>}
          <p className="note">{t('inventory.sdsNote')}</p>
        </fieldset>}
        <SelectField label={t('inventory.state')} value={v.status ?? 'in_service'} disabled={!editable} onChange={(x) => set({ status: x as InventoryItem['status'] })} options={ITEM_STATUSES.map((s) => [s, t(`inventory.status.${s}`)] as const)} />
        {v.status !== 'in_service' && <TextField label={t('inventory.reason')} value={v.statusReason ?? ''} onChange={(x) => set({ statusReason: x })} readOnly={!editable} />}
        {text('notes', t('inventory.notes'))}
        {editable && <div className="row"><Button variant="primary" type="submit">{t('common.save')}</Button></div>}
      </form>
    </Dialog>
  );
}

/** Une tournée : un type, un site, un contrôle. Une ligne par élément en service. */
function StartTour({ typeId, onClose }: { typeId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const type = useRow('inventoryTypes', typeId);
  const items = useRows('inventoryItems');
  const schedules = useRows('controlSchedules');
  const templates = useRows('checklistTemplates');
  const { sites } = useSites();
  const write = useWrite();
  const navigate = useNavigate();
  const controls = (schedules ?? []).filter((s) => s.typeId === typeId && !s.itemId && s.isActive);
  const writable = sites.filter((s) => s.canWrite);
  const [picked, setSiteId] = useState('');
  const siteId = picked || writable[0]?.id || '';
  const [pickedCode, setCode] = useState('');
  const code = pickedCode || controls[0]?.controlCode || 'PERIODIC';
  const [pickedBy, setBy] = useState<Performer | ''>('');
  const by: Performer = pickedBy || (controls.find((c) => c.controlCode === code)?.performedBy ?? 'internal');
  const targets = (items ?? []).filter((i) => i.typeId === typeId && i.status === 'in_service' && (i.siteId ?? '') === siteId);
  const start = async (e: FormEvent) => {
    e.preventDefault();
    if (!type || !templates) return;
    const id = await write.create('inspections', { typeId, siteId: siteId || null, controlCode: code, inspectedOn: today(), performedBy: by, inspectorName: null, inspectorBody: null, checklistSnapshot: inventoryChecklist(type, templates), summary: null, codeBooks: type.codeBooks, status: 'draft', origin: 'app', reportMediaId: null, supersedesId: null });
    for (const i of targets) await write.create('inspectionLines', { inspectionId: id, itemId: i.id, answers: {}, result: null, remarks: null });
    navigate(`/tournees/${id}`);
  };
  return (
    <Dialog title={t('inventory.startTour')} closeLabel={t('common.close')} onClose={onClose}>
      <form className="stack" onSubmit={start}>
        <SelectField label={t('inventory.site')} value={siteId} onChange={setSiteId} options={writable.map((s) => [s.id, s.name] as const)} />
        {controls.length > 1 && <SelectField label={t('inventory.control')} value={code} onChange={(x) => { setCode(x); setBy(''); }} options={controls.map((c) => [c.controlCode, c.label] as const)} />}
        <SelectField label={t('inventory.by')} value={by} onChange={(x) => setBy(x as Performer)} options={(['internal', 'sect', 'approved_body', 'supplier', 'expert'] as const).map((p) => [p, t(`inventory.performers.${p}`)] as const)} />
        <p className="muted">{t('inventory.items', { count: targets.length })}</p>
        {!targets.length && <Notice tone="warning">{t('inventory.noItems')}</Notice>}
        <div className="row"><Button variant="primary" type="submit" icon="arrow" disabled={!targets.length}>{t('visits.start')}</Button></div>
      </form>
    </Dialog>
  );
}
