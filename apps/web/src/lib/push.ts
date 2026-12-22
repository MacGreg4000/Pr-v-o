import { api, RequestError } from './api.ts';

/** install : iPhone ou iPad, où seule l'app posée sur l'écran d'accueil peut recevoir des notifications. */
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'unsupported';
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const available = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const current = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;
const register = (x: PushSubscription) => { const { endpoint, keys } = x.toJSON(); return api('PUT', '/me/push', { endpoint, keys }); };

export async function pushState(): Promise<PushState> {
  if (!available()) return isApple() && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
}
/** À appeler directement dans un clic : iOS refuse la question sinon. */
export async function enablePush(key: string) {
  if (await Notification.requestPermission() !== 'granted') return;
  const registration = await navigator.serviceWorker.ready;
  // Un ancien abonnement, fait avec une autre clé, empêcherait le nouveau.
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => { throw new RequestError('push_failed'); });
  await register(subscription).catch(async (e: unknown) => { await subscription.unsubscribe(); throw e; });
}
export async function disablePush() {
  if (available()) await (await current())?.unsubscribe();
  await api('DELETE', '/me/push');
}
/** À la déconnexion : l'appareil ne doit plus rien recevoir, même sans réseau. */
export const forgetDevice = async () => { if (available()) await (await current())?.unsubscribe(); void navigator.clearAppBadge?.().catch(() => {}); };
/** Le navigateur change parfois l'adresse d'un appareil : elle est renvoyée à chaque ouverture. */
export async function refreshDevice() {
  if (!available() || Notification.permission !== 'granted') return;
  const subscription = await current();
  if (subscription) await register(subscription).catch(() => {});
}
