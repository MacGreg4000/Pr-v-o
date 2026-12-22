/** La version 4 n'a pas encore de types publiés : seulement ce que l'app utilise. */
declare module 'web-push' {
  export function getVapidHeaders(audience: string, subject: string, publicKey: string, privateKey: string, contentEncoding: 'aes128gcm'): { Authorization: string };
  export function sendNotification(subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string, options: { vapidDetails: null; headers: Record<string, string>; TTL: number; timeout: number; urgency: 'normal' }): Promise<unknown>;
}
