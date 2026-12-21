import type { Member, Person, Site, Teams } from '@preveo/shared';
import { Avatar, Badge, Icon, PageHead, Panel } from '@preveo/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useResource } from '../lib/hooks.ts';
import { useReady } from '../lib/session.tsx';
import { managedBy } from '../lib/tree.ts';

export function Home() {
  const { t } = useTranslation();
  const { me } = useReady();
  const today = new Date().toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <PageHead title={t('home.hello', { name: me.user.fullName.split(' ')[0] })} sub={today.charAt(0).toUpperCase() + today.slice(1)} />
      {me.role === 'admin' && <Setup />}
      <Overview />
    </>
  );
}

function Setup() {
  const { t } = useTranslation();
  const { company } = useReady();
  const sites = useResource<Site[]>('/sites').data;
  const members = useResource<Member[]>('/members').data;
  const teams = useResource<Teams>('/teams').data;
  if (!company || !sites || !members || !teams) return null;
  const steps = [
    { key: 'identity', to: '/entreprise', done: Boolean(company.bceNumber && company.street && company.city) },
    { key: 'logo', to: '/entreprise', done: Boolean(company.logoMediaId) },
    { key: 'site', to: '/sites', done: sites.length > 0 },
    { key: 'member', to: '/membres', done: members.length > 1 },
    { key: 'team', to: '/equipes', done: teams.units.some((u) => u.kind !== 'sipp' && u.parentId) && teams.units.some((u) => u.managerUserId) },
  ] as const;
  const done = steps.filter((s) => s.done).length;
  const ready = done === steps.length;
  return (
    <section className="panel setup">
      <div><h2>{t(ready ? 'home.ready' : 'home.setup')}</h2><p className="muted">{ready ? t('home.readySub') : t('home.progress', { done, total: steps.length })}</p></div>
      {!ready && <>
        <div className="progress"><span style={{ width: `${(done / steps.length) * 100}%` }} /></div>
        <div className="todo">{steps.map((s) => (
          <Link key={s.key} to={s.to} data-done={s.done}>
            <span className="mark">{s.done && <Icon name="check" size={18} />}</span>
            <span className="text"><strong>{t(`home.${s.key}`)}</strong><span className="muted">{t(`home.${s.key}Sub`)}</span></span>
            <span>{t(s.done ? 'home.done' : 'home.todo')}</span>
          </Link>
        ))}</div>
      </>}
    </section>
  );
}

export const PersonLine = ({ person, sub }: { person: Pick<Person, 'fullName'>; sub?: string | null }) => (
  <span className="person"><Avatar name={person.fullName} /><span><strong>{person.fullName}</strong>{sub && <small>{sub}</small>}</span></span>
);

function Overview() {
  const { t } = useTranslation();
  const { me } = useReady();
  const sites = useResource<Site[]>('/sites').data;
  const teams = useResource<Teams>('/teams').data;
  if (!sites || !teams) return <p className="muted">{t('common.loading')}</p>;
  const people = managedBy(teams, me.user.id);
  return (
    <div className="grid">
      <Panel title={t('home.sites')}>{sites.length ? <ul className="people">{sites.map((s) => <li key={s.id} className="row"><Icon name="site" /><strong>{s.name}</strong><Badge>{t(`sites.types.${s.siteType}`)}</Badge></li>)}</ul> : <p className="muted">{t(me.role === 'admin' ? 'sites.empty' : 'home.noSite')}</p>}</Panel>
      <Panel title={t('home.team2')} sub={people.length ? t('home.managed') : undefined}>{people.length ? <ul className="people">{people.map((p) => <li key={p.userId}><PersonLine person={p} sub={p.jobTitle ?? teams.units.find((u) => u.managerUserId === p.userId)?.name} /></li>)}</ul> : <p className="muted">{t('home.noTeam')}</p>}</Panel>
    </div>
  );
}
