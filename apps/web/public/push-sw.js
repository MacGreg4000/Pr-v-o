/* Ajouté au service worker de l'app : affiche les notifications et ouvre la bonne page. */
const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (event) => {
  let m = {};
  try { m = event.data.json(); } catch { /* message illisible : le signal reste affiché, sans détail */ }
  const shown = self.registration.showNotification(m.title || 'Nouvelle notification', { body: m.body || '', tag: m.id, icon: '/icon-192.png', data: { url: m.url || '/' } });
  const badge = Number.isInteger(m.unread) && self.navigator.setAppBadge ? self.navigator.setAppBadge(m.unread).catch(() => {}) : null;
  event.waitUntil(Promise.all([shown, badge, windows().then((all) => all.forEach((c) => c.postMessage({ type: 'notifications' })))]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(windows().then(async (all) => {
    const open = all[0];
    if (!open) return self.clients.openWindow(url);
    await open.focus().catch(() => {});
    // L'app décide elle-même : une fiche en cours de saisie ne doit pas se fermer.
    open.postMessage({ type: 'open', url });
  }));
});
