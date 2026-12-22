import { createECDH, hkdfSync } from 'node:crypto';
import { getVapidHeaders, sendNotification } from 'web-push';
import type { Config } from '../config.ts';

export type Device = { endpoint: string; p256dh: string; auth: string };
export type PushMessage = { title: string; body: string; url: string; id: string; unread: number };
/** « gone » : l'appareil ne veut plus de notifications, son abonnement est à effacer. */
export type Pusher = { publicKey: string; send(device: Device, message: PushMessage): Promise<'ok' | 'gone'> };

/** Le serveur n'écrit qu'aux services des navigateurs : une adresse libre permettrait de lui faire appeler n'importe quelle machine. */
const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
export function isPushEndpoint(value: string) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.port && !u.username && !u.password && HOSTS.test(u.hostname); } catch { return false; }
}

/** Les clés du serveur viennent de AUTH_ENCRYPTION_KEY : rien de plus à régler, et elles survivent à une réinstallation. */
export function createPusher(config: Pick<Config, 'key' | 'origin'>): Pusher {
  const pair = createECDH('prime256v1');
  const secret = Buffer.from(hkdfSync('sha256', config.key, '', 'preveo web push', 32));
  pair.setPrivateKey(secret);
  const publicKey = pair.getPublicKey('base64url'), privateKey = secret.toString('base64url');
  const subject = config.origin.startsWith('https:') ? config.origin : 'mailto:no-reply@exemple.test';
  // Apple demande de ne pas refaire cette signature plus d'une fois par heure. Elle vaut 12 heures.
  const signed = new Map<string, { value: string; until: number }>();
  const authorization = (origin: string) => {
    const known = signed.get(origin);
    if (known && known.until > Date.now()) return known.value;
    const value = getVapidHeaders(origin, subject, publicKey, privateKey, 'aes128gcm').Authorization;
    signed.set(origin, { value, until: Date.now() + 6 * 3_600_000 });
    return value;
  };
  return {
    publicKey,
    async send({ endpoint, p256dh, auth }, message) {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), { vapidDetails: null, headers: { Authorization: authorization(new URL(endpoint).origin) }, TTL: 86_400, timeout: 10_000, urgency: 'normal' });
        return 'ok';
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return 'gone';
        // L'adresse de l'appareil et la réponse complète restent hors des journaux.
        throw new Error(`Notification refusée par ${new URL(endpoint).hostname} (${status ?? (e as Error).message})`);
      }
    },
  };
}
