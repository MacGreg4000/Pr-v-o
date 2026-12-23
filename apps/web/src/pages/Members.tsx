import { type AccessInput, type InviteResult, type Member, type Role, ROLES, type Site } from '@preveo/shared';
import { Badge, Button, Dialog, Notice, PageHead, Panel, SelectField, Table, TextField } from '@preveo/ui';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api.ts';
import { ExportButton } from '../lib/ExportButton.tsx';
import { useAction, useResource } from '../lib/hooks.ts';
import { openedFromHome } from '../lib/quick.ts';
import { useReady, useSession } from '../lib/session.tsx';
import { PersonLine } from './Home.tsx';

export default function Members() {
  const { t } = useTranslation();
  const { data, reload } = useResource<Member[]>('/members');
  const sites = useResource<Site[]>('/sites').data;
  const [open, setOpen] = useState<Member | 'new' | null>(openedFromHome);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  if (!data || !sites) return <p className="muted">{t('common.loading')}</p>;
  const access = (m: Member) => (m.scope === 'all' ? t('members.all') : t('members.sitesCount', { count: m.grants.length }));
  const close = (changed?: boolean, invitation?: { name: string; url: string } | null) => { setOpen(null); if (invitation) setLink(invitation); if (changed) void reload(); };
  return (
    <>
      <PageHead title={t('members.title')} sub={t('members.sub')}>
        <ExportButton list="members" title={t('members.title')} columns={[{ label: t('common.name'), width: 24 }, { label: t('common.email'), width: 32 }, { label: t('members.role'), width: 24 }, { label: t('members.access'), width: 20 }, { label: t('members.status'), width: 18 }, { label: t('members.lastLogin'), width: 16, type: 'date' }]}
          all={data} row={(m) => [m.fullName, m.email, t(`roles.${m.role}`), access(m), t(`members.${m.status}`), m.lastLoginAt]}
          filters={[{ label: t('members.role'), of: (m) => [m.role], name: (v) => t(`roles.${v as Role}`) }, { label: t('members.status'), of: (m) => [m.status], name: (v) => t(`members.${v as Member['status']}`) }]} />
        <Button variant="primary" icon="add" onClick={() => setOpen('new')}>{t('members.invite')}</Button>
      </PageHead>
      <Panel>
        <Table caption={t('members.title')} rows={data} rowKey={(m) => m.userId} columns={[
          { label: t('common.name'), cell: (m) => <PersonLine person={m} sub={m.email} /> },
          { label: t('members.role'), cell: (m) => t(`roles.${m.role}`) },
          { label: t('members.access'), cell: access },
          { label: t('members.status'), cell: (m) => <Badge tone={m.status === 'active' ? 'success' : 'warning'}>{t(`members.${m.status}`)}</Badge> },
          { label: t('members.code'), cell: (m) => t(m.totpEnabled ? 'members.codeOn' : 'members.codeOff') },
          { label: '', cell: (m) => <Button onClick={() => setOpen(m)}>{t('members.manage')}</Button> },
        ]} />
      </Panel>
      {open && <MemberDialog member={open === 'new' ? null : open} sites={sites} onClose={close} />}
      {link && <LinkDialog {...link} onClose={() => setLink(null)} />}
    </>
  );
}

function LinkDialog({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { notify } = useSession();
  return (
    <Dialog title={t('members.linkTitle')} closeLabel={t('common.close')} onClose={onClose}>
      <div className="stack">
        <p>{t('members.linkHelp', { name })}</p>
        <TextField label={t('members.linkTitle')} value={url} onChange={() => {}} readOnly onFocus={(e) => e.target.select()} data-testid="invite-link" />
        <Button variant="primary" onClick={() => void navigator.clipboard.writeText(url).then(() => notify(t('common.copied')))}>{t('common.copy')}</Button>
      </div>
    </Dialog>
  );
}

function MemberDialog({ member, sites, onClose }: { member: Member | null; sites: Site[]; onClose: (changed?: boolean, link?: { name: string; url: string } | null) => void }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const { notify } = useSession();
  const { busy, error, run } = useAction();
  const [fullName, setFullName] = useState(member?.fullName ?? '');
  const [email, setEmail] = useState('');
  const [access, setAccess] = useState<Required<AccessInput>>({ role: member?.role ?? 'contributor', scope: member?.scope ?? 'all', grants: member?.grants ?? [] });
  const self = member?.userId === me.user.id;
  const grant = (siteId: string, permission: string) => setAccess({ ...access, grants: [...access.grants.filter((g) => g.siteId !== siteId), ...(permission ? [{ siteId, permission: permission as 'read' | 'write' }] : [])] });
  const act = async (fn: () => Promise<unknown>, message = t('common.saved')) => { if (await run(fn)) { notify(message); onClose(true); } };
  const invited = (r: InviteResult) => { notify(r.link ? t('common.saved') : t('members.invitedOk')); onClose(true, r.link ? { name: fullName, url: r.link } : null); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (member) void act(() => api('PUT', `/members/${member.userId}/access`, access));
    else void run(async () => invited(await api<InviteResult>('POST', '/members', { fullName, email, ...access })));
  };
  return (
    <Dialog title={member ? member.fullName : t('members.inviteTitle')} closeLabel={t('common.close')} onClose={() => onClose()}>
      <form className="stack" onSubmit={submit}>
        {member ? <p className="muted">{member.email}</p> : <>
          <TextField label={t('common.name')} value={fullName} onChange={setFullName} required autoFocus />
          <TextField label={t('common.email')} type="email" value={email} onChange={setEmail} required autoComplete="off" />
        </>}
        <SelectField label={t('members.role')} hint={t(`roleHelp.${access.role}`)} value={access.role} onChange={(r) => setAccess({ ...access, role: r as Role })} options={ROLES.map((r) => [r, t(`roles.${r}`)] as const)} />
        {access.role !== 'admin' && <SelectField label={t('members.access')} value={access.scope} onChange={(s) => setAccess({ ...access, scope: s as 'all' })} options={[['all', t('members.all')], ['assigned', t('members.assigned')]]} />}
        {access.role !== 'admin' && access.scope === 'assigned' && (sites.length ? sites.map((s) => (
          <SelectField key={s.id} label={s.name} value={access.grants.find((g) => g.siteId === s.id)?.permission ?? ''} onChange={(p) => grant(s.id, p)} options={[['', t('members.noAccess')], ['read', t('members.read')], ['write', t('members.write')]]} />
        )) : <p className="muted">{t('members.noSite')}</p>)}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button variant="primary" type="submit" busy={busy}>{t(member ? 'common.save' : 'members.send')}</Button>
        {member && !self && <div className="row">
          {member.status === 'invited' && <Button busy={busy} onClick={() => void run(async () => invited(await api<InviteResult>('POST', `/members/${member.userId}/invite`)))}>{t('members.resend')}</Button>}
          {member.totpEnabled && <Button busy={busy} onClick={() => { if (confirm(t('members.confirmReset', { name: member.fullName }))) void act(() => api('POST', `/members/${member.userId}/reset-code`)); }}>{t('members.resetCode')}</Button>}
          <Button variant="danger" busy={busy} onClick={() => { if (confirm(t('members.confirmRemove', { name: member.fullName }))) void act(() => api('DELETE', `/members/${member.userId}`)); }}>{t('members.remove')}</Button>
        </div>}
      </form>
    </Dialog>
  );
}
