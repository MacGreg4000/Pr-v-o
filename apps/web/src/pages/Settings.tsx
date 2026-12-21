import { type ChecklistItem, type ControlSchedule, DEADLINE_RULES, type DeadlineType, defaultVisitChecklist, inventoryChecklist, legalLimit, SITE_TYPES, type SiteType } from '@preveo/shared';
import { Badge, Button, Checkbox, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCached, useRows, useWrite } from '../data/store.tsx';
import { isEditor } from '../lib/access.ts';
import { byText } from '../lib/format.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { BookPicker } from '../lib/widgets.tsx';

export default function Settings() {
  const { t } = useTranslation();
  const { me } = useReady();
  return (
    <>
      <PageHead title={t('settings.title')} sub={t('settings.sub')} />
      {me.role === 'admin' ? <><DeadlineSettings /><Inventories /></> : <Notice tone="warning">{t('settings.adminOnly')}</Notice>}
      {isEditor(me.role) && <Checklists />}
    </>
  );
}

function DeadlineSettings() {
  const { t } = useTranslation();
  const settings = useRows('deadlineSettings');
  const company = useCached('company');
  if (!settings || !company) return null;
  return (
    <Panel title={t('settings.deadlines')} sub={t('settings.deadlinesSub')}>
      <ul className="rows">{DEADLINE_RULES.map((r) => <DeadlineRow key={r.type} type={r.type} legal={legalLimit(r.type, company)} current={settings.find((s) => s.deadlineType === r.type && !s.siteId)} />)}</ul>
    </Panel>
  );
}
function DeadlineRow({ type, legal, current }: { type: DeadlineType; legal: number | null; current: ReturnType<typeof useRows<'deadlineSettings'>> extends (infer U)[] | undefined ? U | undefined : never }) {
  const { t } = useTranslation();
  const write = useWrite();
  const { notify } = useSession();
  const [v, setV] = useState({ isEnabled: current?.isEnabled ?? true, periodicityMonths: current?.periodicityMonths ?? null as number | null, leadDays: current?.leadDays ?? 0, reminderDays: current?.reminderDays ?? 30, overrideReason: current?.overrideReason ?? '' });
  const exceeds = legal !== null && v.periodicityMonths !== null && v.periodicityMonths > legal;
  const needReason = exceeds || !v.isEnabled;
  const save = async () => {
    const values = { ...v, overrideReason: v.overrideReason || null };
    if (current) await write.update('deadlineSettings', current.id, values); else await write.create('deadlineSettings', { deadlineType: type, siteId: null, ...values });
    notify(t('common.saved'));
  };
  return (
    <li className="line wrap setting">
      <span className="grow"><strong>{t(`deadlines.types.${type}`)}</strong><small>{legal ? t('settings.legal', { months: legal }) : t('settings.noLegal')}</small></span>
      <Checkbox label={t('settings.enabled')} checked={v.isEnabled} onChange={(x) => setV({ ...v, isEnabled: x })} />
      <TextField label={t('settings.months')} type="number" min={1} max={600} value={v.periodicityMonths ?? ''} placeholder={legal ? String(legal) : t('settings.toComplete')} onChange={(x) => setV({ ...v, periodicityMonths: x ? Number(x) : null })} />
      <TextField label={t('settings.reminder')} type="number" min={0} max={365} value={v.reminderDays} onChange={(x) => setV({ ...v, reminderDays: Number(x) || 0 })} />
      {needReason && <TextField label={t('settings.reason')} value={v.overrideReason} onChange={(x) => setV({ ...v, overrideReason: x })} required error={!v.overrideReason ? t('settings.reasonRequired') : undefined} />}
      <Button onClick={() => void save()} disabled={needReason && !v.overrideReason}>{t('common.save')}</Button>
    </li>
  );
}

function Inventories() {
  const { t } = useTranslation();
  const types = useRows('inventoryTypes');
  const schedules = useRows('controlSchedules');
  const write = useWrite();
  if (!types || !schedules) return null;
  return (
    <section id="inventaires"><Panel title={t('settings.inventories')}>
      <ul className="rows">{[...types].sort(byText((x) => x.label)).map((type) => (
        <li key={type.id} className="stack setting-group">
          <Checkbox label={type.label} checked={type.isEnabled} onChange={(x) => void write.update('inventoryTypes', type.id, { isEnabled: x })} />
          {type.isEnabled && schedules.filter((s) => s.typeId === type.id && !s.itemId).map((s) => <ScheduleRow key={s.id} schedule={s} />)}
        </li>
      ))}</ul>
    </Panel></section>
  );
}
function ScheduleRow({ schedule: s }: { schedule: ControlSchedule }) {
  const { t } = useTranslation();
  const write = useWrite();
  const { notify } = useSession();
  const [months, setMonths] = useState<number | null>(s.periodicityMonths);
  const [reason, setReason] = useState(s.overrideReason ?? '');
  const exceeds = s.legalMaxMonths !== null && months !== null && months > s.legalMaxMonths;
  return (
    <div className="line wrap setting">
      <span className="grow"><strong>{s.label}</strong><small>{[t(`settings.basis.${s.basis}`), s.legalMaxMonths && t('settings.legal', { months: s.legalMaxMonths }), s.legalRefCode, t(`inventory.performers.${s.performedBy}`)].filter(Boolean).join(' · ')}</small></span>
      {months === null && <Badge tone="warning">{t('settings.toComplete')}</Badge>}
      <TextField label={t('settings.months')} type="number" min={1} max={600} value={months ?? ''} onChange={(x) => setMonths(x ? Number(x) : null)} />
      {exceeds && <TextField label={t('settings.reason')} value={reason} onChange={setReason} required />}
      <Button disabled={exceeds && !reason} onClick={async () => { await write.update('controlSchedules', s.id, { periodicityMonths: months, overrideReason: reason || null }); notify(t('common.saved')); }}>{t('common.save')}</Button>
    </div>
  );
}

/** Points de départ à relire : l'entreprise les adapte, la visite en garde une copie figée. */
function Checklists() {
  const { t } = useTranslation();
  const templates = useRows('checklistTemplates');
  const types = useRows('inventoryTypes');
  const write = useWrite();
  const { notify } = useSession();
  const [which, setWhich] = useState('visit:atelier');
  if (!templates || !types) return null;
  const [usage, key] = which.split(':') as ['visit' | 'inventory', string];
  const type = types.find((x) => x.code === key);
  const current = templates.find((x) => x.usage === usage && (usage === 'visit' ? x.siteType === key : x.inventoryTypeCode === key));
  const proposed = usage === 'visit' ? defaultVisitChecklist(key as SiteType) : type ? inventoryChecklist(type, []) : [];
  const options = [...SITE_TYPES.map((s) => [`visit:${s}`, t('settings.visitChecklist', { type: t(`sites.types.${s}`) })] as const), ...types.filter((x) => x.isEnabled).map((x) => [`inventory:${x.code}`, t('settings.inventoryChecklist', { type: x.label })] as const)];
  const save = async (items: ChecklistItem[]) => {
    if (current) await write.update('checklistTemplates', current.id, { items });
    else await write.create('checklistTemplates', { name: options.find((o) => o[0] === which)![1], usage, siteType: usage === 'visit' ? key : null, inventoryTypeCode: usage === 'inventory' ? key : null, items });
    notify(t('common.saved'));
  };
  return (
    <Panel title={t('settings.checklists')} sub={t('settings.checklistsSub')}>
      <SelectField label={t('settings.checklists')} value={which} onChange={setWhich} options={options} />
      <ChecklistEditor key={`${which}-${current?.revision ?? 0}`} items={current?.items ?? proposed} onSave={save} onReset={current ? async () => { await write.remove('checklistTemplates', current.id); notify(t('common.saved')); } : undefined} />
    </Panel>
  );
}
function ChecklistEditor({ items, onSave, onReset }: { items: ChecklistItem[]; onSave: (i: ChecklistItem[]) => Promise<void>; onReset?: () => Promise<void> }) {
  const { t } = useTranslation();
  const [list, setList] = useState(items);
  const [open, setOpen] = useState<string | null>(null);
  const change = (key: string, p: Partial<ChecklistItem>) => setList(list.map((i) => (i.key === key ? { ...i, ...p } : i)));
  return (
    <div className="stack">
      <ol className="rows">{list.map((i) => (
        <li key={i.key} className="line wrap">
          <TextField label={t('settings.point')} value={i.label} onChange={(x) => change(i.key, { label: x })} maxLength={300} />
          <Button variant="link" onClick={() => setOpen(open === i.key ? null : i.key)}>{i.codeBooks.join(', ') || t('books.none')}</Button>
          <Button variant="danger" aria-label={t('settings.removePoint')} icon="close" onClick={() => setList(list.filter((x) => x.key !== i.key))} />
          {open === i.key && <BookPicker value={i.codeBooks} onChange={(b) => change(i.key, { codeBooks: b })} />}
        </li>
      ))}</ol>
      <div className="row">
        <Button icon="add" onClick={() => setList([...list, { key: `p${Date.now().toString(36)}`, label: '', codeBooks: [] }])}>{t('settings.addPoint')}</Button>
        <Button variant="primary" onClick={() => void onSave(list.filter((i) => i.label.trim()))}>{t('common.save')}</Button>
        {onReset && <Button variant="link" onClick={() => void onReset()}>{t('settings.reset')}</Button>}
      </div>
    </div>
  );
}
