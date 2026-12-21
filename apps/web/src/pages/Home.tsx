import type { Member, Person, Site, Teams } from '@preveo/shared';
import { Avatar, Badge, Icon, type IconName, PageHead, Panel, Tile } from '@preveo/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useResource } from '../lib/hooks.ts';
import { useReady } from '../lib/session.tsx';
import { managedBy } from '../lib/tree.ts';

export const PersonLine = ({ person, sub }: { person: Pick<Person, 'fullName'>; sub?: string | null }) => (
  <span className="person"><Avatar name={person.fullName} /><span><strong>{person.fullName}</strong>{sub && <small>{sub}</small>}</span></span>
);

export function Home() {
  const { t } = useTranslation();
  const { me, company } = useReady();
  const admin = me.role === 'admin';
  const today = new Date().toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sites = useResource<Site[]>('/sites').data;
  const teams = useResource<Teams>('/teams').data;
  return (
    <>
      <PageHead title={t('home.hello', { name: me.user.fullName.split(' ')[0] })} sub={`${today.charAt(0).toUpperCase()}${today.slice(1)} · ${company?.name}`} />
      {sites && teams ? <>
        <div className="figures">
          <Figure icon="site" value={sites.length} label={t('home.sitesCount')} to="/sites" />
          <Figure icon="members" value={teams.people.length} label={t('home.peopleCount')} to={admin ? '/membres' : '/equipes'} />
          <Figure icon="teams" value={teams.units.length} label={t('home.unitsCount')} to="/equipes" />
        </div>
        {admin && <Setup sites={sites} teams={teams} />}
        <Overview sites={sites} teams={teams} />
      </> : <p className="muted">{t('common.loading')}</p>}
    </>
  );
}

/** Un chiffre ouvre toujours la liste qu'il compte. */
const Figure = ({ icon, value, label, to }: { icon: IconName; value: number; label: string; to: string }) => (
  <Link to={to} className="panel figure"><Tile icon={icon} /><strong>{value}</strong><span className="muted">{label}</span></Link>
);

function Setup({ sites, teams }: { sites: Site[]; teams: Teams }) {
  const { t } = useTranslation();
  const { company } = useReady();
  const members = useResource<Member[]>('/members').data;
  if (!company) return null;
  const steps = [
    { key: 'identity', to: '/entreprise', done: Boolean(company.bceNumber && company.street && company.city) },
    { key: 'logo', to: '/entreprise', done: Boolean(company.logoMediaId) },
    { key: 'site', to: '/sites', done: sites.length > 0 },
    { key: 'member', to: '/membres', done: (members?.length ?? 0) > 1 },
    { key: 'team', to: '/equipes', done: teams.units.some((u) => u.kind !== 'sipp' && u.parentId) && teams.units.some((u) => u.managerUserId) },
  ] as const;
  const done = steps.filter((s) => s.done).length;
  const quick = [['site', '/sites?nouveau', 'newSite'], ['members', '/membres?nouveau', 'invite'], ['teams', '/equipes?nouveau', 'newTeam'], ['settings', '/entreprise', 'look']] as const;
  return (
    <>
      <nav className="panel quick" aria-label={t('home.quick')}>{quick.map(([icon, to, key]) => <Link key={key} to={to}><span><Icon name={icon} size={22} /></span>{t(`home.${key}`)}</Link>)}</nav>
      {members && done < steps.length && (
        <Panel title={t('home.setup')} sub={t('home.progress', { done, total: steps.length })}>
          <div className="progress"><span style={{ width: `${(done / steps.length) * 100}%` }} /></div>
          <ul className="rows">{steps.map((s) => (
            <li key={s.key}><Link to={s.to} className="line"><span className="grow"><strong>{t(`home.${s.key}`)}</strong><small>{t(`home.${s.key}Sub`)}</small></span><Badge tone={s.done ? 'success' : 'warning'}>{t(s.done ? 'home.done' : 'home.todo')}</Badge></Link></li>
          ))}</ul>
        </Panel>
      )}
    </>
  );
}

function Overview({ sites, teams }: { sites: Site[]; teams: Teams }) {
  const { t } = useTranslation();
  const { me } = useReady();
  const people = managedBy(teams, me.user.id);
  const all = (to: string) => <Link className="see-all" to={to}>{t('home.seeAll')}</Link>;
  return (
    <div className="halves">
      <Panel title={t('home.sites')} action={all('/sites')}>
        {sites.length ? <ul className="rows">{sites.slice(0, 6).map((s) => (
          <li key={s.id}><Link to="/sites" className="line"><Tile icon={s.siteType} /><span className="grow"><strong>{s.name}</strong><small>{[s.postalCode, s.city].filter(Boolean).join(' ') || t(`sites.types.${s.siteType}`)}</small></span><Badge>{t(`sites.types.${s.siteType}`)}</Badge></Link></li>
        ))}</ul> : <p className="muted">{t(me.role === 'admin' ? 'sites.empty' : 'home.noSite')}</p>}
      </Panel>
      <Panel title={t('home.team2')} sub={people.length ? t('home.managed') : undefined} action={all('/equipes')}>
        {people.length ? <ul className="rows">{people.slice(0, 6).map((p) => <li key={p.userId} className="line"><PersonLine person={p} sub={p.jobTitle ?? teams.units.find((u) => u.managerUserId === p.userId)?.name} /></li>)}</ul> : <p className="muted">{t('home.noTeam')}</p>}
      </Panel>
    </div>
  );
}
