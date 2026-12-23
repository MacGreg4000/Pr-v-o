import { can, type OrgUnit, resolveLegalRef, type Teams as TeamsData } from '@preveo/shared';
import { Button, Dialog, Notice, PageHead, Panel, SelectField, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { useAction, useResource } from '../lib/hooks.ts';
import { openedFromHome } from '../lib/quick.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { childrenOf, subtree } from '../lib/tree.ts';
import { PersonLine } from './Home.tsx';

export default function Teams() {
  const { t } = useTranslation();
  const { me } = useReady();
  const { data, reload } = useResource<TeamsData>('/teams');
  const [open, setOpen] = useState<string | 'new' | null>(openedFromHome);
  if (!data) return <p className="muted">{t('common.loading')}</p>;
  const editable = can.manageTeams(me.role);
  const root = data.units.find((u) => !u.parentId)!;
  const sipp = data.units.find((u) => u.kind === 'sipp');
  const person = (id: string | null) => data.people.find((p) => p.userId === id);
  const managers = new Set(data.units.map((u) => u.managerUserId));
  const loose = data.people.filter((p) => !p.unitId && !managers.has(p.userId));

  const Unit = ({ unit }: { unit: OrgUnit }) => {
    const manager = person(unit.managerUserId);
    const content = <>
      <span className="unit-title">{unit.name}<small>{unit.name === t(`teams.kinds.${unit.kind}`) ? '' : t(`teams.kinds.${unit.kind}`)}</small></span>
      {manager ? <PersonLine person={manager} sub={t('teams.manager')} /> : unit.managerName ? <PersonLine person={{ fullName: unit.managerName }} sub={t('teams.manager')} /> : <small>{t('teams.noManager')}</small>}
      {data.people.filter((p) => p.unitId === unit.id && p.userId !== unit.managerUserId).map((p) => <PersonLine key={p.userId} person={p} sub={p.jobTitle} />)}
    </>;
    return editable ? <button type="button" className="unit" data-kind={unit.kind} onClick={() => setOpen(unit.id)}>{content}</button> : <div className="unit" data-kind={unit.kind}>{content}</div>;
  };
  const Branch = ({ unit }: { unit: OrgUnit }) => <div className="branch"><Unit unit={unit} />{childrenOf(data, unit.id).map((c) => <Branch key={c.id} unit={c} />)}</div>;
  const top = childrenOf(data, root.id);
  const law = resolveLegalRef('II.1-15');

  return (
    <>
      <PageHead title={t('teams.title')} sub={t('teams.sub')}>
        <ExportButton list="teams" title={t('teams.title')} columns={[{ label: t('common.name'), width: 26 }, { label: t('teams.kind'), width: 14 }, { label: t('teams.parent'), width: 24 }, { label: t('teams.manager'), width: 24 }, { label: t('teams.people'), width: 40 }]}
          all={subtree(data, root)} row={(u) => [u.name, t(`teams.kinds.${u.kind}`), data.units.find((p) => p.id === u.parentId)?.name ?? null, person(u.managerUserId)?.fullName ?? u.managerName, data.people.filter((p) => p.unitId === u.id).map((p) => p.fullName).join(', ')]}
          filters={[{ label: t('teams.kind'), of: (u) => [u.kind], name: (v) => t(`teams.kinds.${v as OrgUnit['kind']}`) }]} />
        {editable && <Button variant="primary" icon="add" onClick={() => setOpen('new')}>{t('teams.new')}</Button>}
      </PageHead>
      {sipp && sipp.parentId !== root.id && <Notice tone="warning">{t('teams.sippWarning')} <a href={law.url} target="_blank" rel="noreferrer">{t('teams.law')}</a></Notice>}
      <div className="tree"><div className="tree-top"><Unit unit={root} /></div>{top.length > 0 && <div className="branches">{top.map((u) => <Branch key={u.id} unit={u} />)}</div>}</div>
      {editable && loose.length > 0 && <Panel title={t('teams.unassigned')} sub={t('teams.unassignedSub')}><div className="grid">{loose.map((p) => <PersonLine key={p.userId} person={p} />)}</div></Panel>}
      <p className="muted">{data.escalateAfterDays ? t('teams.escalation', { days: data.escalateAfterDays }) : t('teams.noEscalation')}</p>
      {open && <UnitDialog key={open} data={data} unit={open === 'new' ? null : data.units.find((u) => u.id === open) ?? null} rootId={root.id} reload={reload} onClose={() => setOpen(null)} />}
    </>
  );
}

function UnitDialog({ data, unit, rootId, reload, onClose }: { data: TeamsData; unit: OrgUnit | null; rootId: string; reload: () => Promise<void>; onClose: () => void }) {
  const { t } = useTranslation();
  const { notify } = useSession();
  const { busy, error, run } = useAction();
  const [name, setName] = useState(unit?.name ?? '');
  const [kind, setKind] = useState<string>(unit?.kind ?? 'department');
  const [parentId, setParent] = useState(unit?.parentId ?? rootId);
  const [managerUserId, setManager] = useState(unit?.managerUserId ?? '');
  const [added, setAdded] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const isRoot = unit?.id === rootId;
  const inside = unit ? new Set(subtree(data, unit).map((u) => u.id)) : new Set<string>();
  const people = unit ? data.people.filter((p) => p.unitId === unit.id) : [];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = { name, managerUserId: managerUserId || null, ...(isRoot ? {} : { kind, parentId }) };
    if (await run(() => api(unit ? 'PATCH' : 'POST', unit ? `/teams/${unit.id}` : '/teams', body))) { await reload(); notify(t('common.saved')); onClose(); }
  };
  const place = (userId: string, unitId: string | null, title: string | null) => run(async () => { await api('PUT', `/members/${userId}/unit`, { unitId, jobTitle: title }); await reload(); setAdded(''); setJobTitle(''); });
  return (
    <Dialog title={t(unit ? 'teams.edit' : 'teams.new')} closeLabel={t('common.close')} onClose={onClose}>
      <div className="stack">
        <form className="stack" onSubmit={submit}>
          <TextField label={t('common.name')} value={name} onChange={setName} required autoFocus={!unit} />
          {!isRoot && <div className="grid">
            <SelectField label={t('teams.kind')} value={kind} onChange={setKind} options={(['department', 'team', 'sipp'] as const).map((k) => [k, t(`teams.kinds.${k}`)] as const)} />
            <SelectField label={t('teams.parent')} value={parentId} onChange={setParent} options={data.units.filter((u) => !inside.has(u.id)).map((u) => [u.id, u.name] as const)} />
          </div>}
          <SelectField label={t('teams.manager')} value={managerUserId} onChange={setManager} options={[['', t('teams.noManager')], ...data.people.map((p) => [p.userId, p.fullName] as const)]} />
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="row"><Button variant="primary" type="submit" busy={busy}>{t('common.save')}</Button>
            {unit && !isRoot && <Button variant="danger" busy={busy} onClick={async () => { if (confirm(t('teams.confirmRemove', { name: unit.name })) && await run(() => api('DELETE', `/teams/${unit.id}`))) { await reload(); onClose(); } }}>{t('common.remove')}</Button>}</div>
        </form>
        {unit && <section className="stack"><h3>{t('teams.people')}</h3>
          {people.length > 0 && <ul className="people">{people.map((p) => <li key={p.userId} className="row"><PersonLine person={p} sub={p.jobTitle} /><button type="button" className="icon-button" aria-label={t('teams.removePerson', { name: p.fullName })} onClick={() => void place(p.userId, null, null)}><span aria-hidden="true">×</span></button></li>)}</ul>}
          <SelectField label={t('teams.addPerson')} value={added} onChange={setAdded} options={[['', t('teams.choose')], ...data.people.filter((p) => p.unitId !== unit.id).map((p) => [p.userId, p.fullName] as const)]} />
          {added && <><TextField label={t('teams.jobTitle')} value={jobTitle} onChange={setJobTitle} /><Button busy={busy} onClick={() => void place(added, unit.id, jobTitle)}>{t('common.add')}</Button></>}
        </section>}
      </div>
    </Dialog>
  );
}
