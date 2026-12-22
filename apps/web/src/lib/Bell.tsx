import type { Notification, NotificationList } from '@preveo/shared';
import { Button, Dialog, Empty, Icon, Notice } from '@preveo/ui';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useEngine } from '../data/store.tsx';
import { api } from './api.ts';
import { dateTime } from './format.ts';
import { useAction } from './hooks.ts';
import { disablePush, enablePush, type PushState, pushState, refreshDevice } from './push.ts';
import { useReady, useSession } from './session.tsx';

type Value = { list: NotificationList | null; reload: () => Promise<void>; open: boolean; setOpen: (v: boolean) => void };
const Context = createContext<Value | null>(null);
const useNotifications = () => useContext(Context)!;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { me } = useReady();
  const { switchTo } = useSession();
  const engine = useEngine();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<NotificationList | null>(null);
  const [open, setOpen] = useState(false);
  const reload = useCallback(async () => {
    const next = await api<NotificationList>('GET', '/notifications').catch(() => null);
    if (!next) return; // Hors ligne : la dernière liste reste affichée.
    setList(next);
    void (next.unread ? navigator.setAppBadge?.(next.unread) : navigator.clearAppBadge?.())?.catch(() => {});
  }, []);

  useEffect(() => {
    const visible = () => { if (document.visibilityState === 'visible') void reload(); };
    const message = (e: MessageEvent) => {
      if (e.data?.type === 'notifications') void reload();
      if (e.data?.type !== 'open') return;
      void reload();
      // Une fiche ouverte n'est jamais fermée : la notification reste dans la clochette.
      if (!document.querySelector('dialog[open]')) void navigate(String(e.data.url));
    };
    visible(); void refreshDevice();
    const timer = setInterval(visible, 60_000);
    document.addEventListener('visibilitychange', visible);
    navigator.serviceWorker?.addEventListener('message', message);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visible); navigator.serviceWorker?.removeEventListener('message', message); };
  }, [reload, navigate]);

  // Adresse ouverte depuis une notification : bonne entreprise, puis marquée comme lue.
  const org = params.get('org'), read = params.get('lue'), bell = params.has('cloche');
  const handled = useRef('');
  useEffect(() => {
    if (!org && !read && !bell) { handled.current = ''; return; }
    if (handled.current === location.search) return;
    handled.current = location.search;
    if (org && org !== me.organizationId && me.organizations.some((o) => o.id === org)) { void switchTo(org); return; }
    if (read) void api('POST', '/notifications/read', { id: read }).then(reload, () => {});
    if (bell) setOpen(true);
    void engine.run();
    setParams((p) => { for (const k of ['org', 'lue', 'cloche']) p.delete(k); return p; }, { replace: true });
  }, [org, read, bell, me, switchTo, reload, engine, setParams]);

  return <Context value={{ list, reload, open, setOpen }}>{children}</Context>;
}

export function Bell() {
  const { t } = useTranslation();
  const { list, reload, open, setOpen } = useNotifications();
  const unread = list?.unread ?? 0;
  return (
    <>
      <button type="button" className="icon-button bell" aria-label={unread ? t('bell.unread', { count: unread }) : t('bell.title')} onClick={() => { setOpen(true); void reload(); }}>
        <Icon name="bell" />{unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && <BellDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function BellDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { list, reload } = useNotifications();
  const engine = useEngine();
  const navigate = useNavigate();
  const all = useAction();
  const follow = (n: Notification) => {
    onClose();
    if (!n.readAt) void api('POST', '/notifications/read', { id: n.id }).then(reload, () => {});
    void engine.run();
    void navigate(n.path);
  };
  return (
    <Dialog title={t('bell.title')} closeLabel={t('common.close')} onClose={onClose}>
      <div className="stack">
        {!list ? <p className="muted">{t('bell.offline')}</p> : list.items.length ? <ul className="rows bell-list">{list.items.map((n) => (
          <li key={n.id}><button type="button" className="line" onClick={() => follow(n)}>
            <span className="grow"><strong>{n.title}</strong><small>{n.detail}</small><small>{dateTime(n.createdAt)}</small></span>
            {!n.readAt && <span className="dot unread" role="img" aria-label={t('bell.new')} />}
          </button></li>
        ))}</ul> : <Empty>{t('bell.empty')}</Empty>}
        {all.error && <Notice tone="danger">{all.error}</Notice>}
        {Boolean(list?.unread) && <div><Button icon="check" busy={all.busy} onClick={() => void all.run(async () => { await api('POST', '/notifications/read', {}); await reload(); })}>{t('bell.readAll')}</Button></div>}
        <PushSettings />
      </div>
    </Dialog>
  );
}

/** Activation des notifications sur l'appareil utilisé. */
export function PushSettings() {
  const { t } = useTranslation();
  const { notify } = useSession();
  const { list } = useNotifications();
  const [state, setState] = useState<PushState | null>(null);
  const action = useAction();
  const look = useCallback(() => pushState().then(setState), []);
  useEffect(() => { void look(); }, [look]);
  if (!list || !state) return null;
  const change = (fn: () => Promise<void>) => void action.run(fn).then(look);
  const key = list.pushKey;
  return (
    <section className="stack push">
      <p className="muted">{t(key ? `bell.push.${state}` : 'bell.push.shared')}</p>
      {action.error && <Notice tone="danger">{action.error}</Notice>}
      {key && state === 'off' && <div><Button variant="primary" icon="bell" busy={action.busy} onClick={() => change(() => enablePush(key))}>{t('bell.enable')}</Button></div>}
      {key && state === 'on' && <div className="row">
        <Button busy={action.busy} onClick={() => change(async () => { await api('POST', '/me/push/test'); notify(t('bell.testDone')); })}>{t('bell.test')}</Button>
        <Button busy={action.busy} onClick={() => change(disablePush)}>{t('bell.disable')}</Button>
      </div>}
    </section>
  );
}
