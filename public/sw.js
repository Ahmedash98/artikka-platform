// Artikka — Service Worker: بيستقبل الإشعارات حتى والمنصة مقفولة
const BASE = self.registration.scope;   // مثلًا https://ahmedash98.github.io/artikka-platform/

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: 'أرتيكا', body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'أرتيكا', {
    body: d.body || '',
    icon: BASE + 'logo-192.png',
    badge: BASE + 'favicon.png',
    dir: 'rtl', lang: 'ar',
    tag: d.tag, renotify: !!d.tag,
    data: { url: BASE + (d.url || '') },
  }));
});

// الضغط على الإشعار بيفتح المنصة على الصفحة المناسبة
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || BASE;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = wins.find((w) => w.url.startsWith(BASE));
    if (open) { await open.focus(); return open.navigate ? open.navigate(url) : undefined; }
    return self.clients.openWindow(url);
  })());
});
