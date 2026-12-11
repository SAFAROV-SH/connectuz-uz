/**
 * Service worker — bildirishnomalar uchun.
 *
 * ATAYLAB fayl keshlamaydi: ilova tez-tez yangilanadi va kesh eskirgan JS'ni
 * ushlab qolsa, foydalanuvchi tushunarsiz xatolarga duch keladi. Bu yerdagi
 * yagona vazifa — push xabarini ko'rsatish va bosilganda kerakli sahifani ochish.
 *
 * `sw.js` `/vazifa/` ichida turadi, shuning uchun uning ta'sir doirasi ham
 * o'sha papka bilan cheklanadi.
 */

const BASE = '/vazifa';
const ICON = `${BASE}/icon-192.png`;

// Yangi versiya darhol kuchga kirsin — eski worker'ni kutib turmaymiz
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/**
 * Kelgan xabar. Server JSON yuboradi: { title, body, url, type }.
 * Ma'lumot buzuq bo'lsa ham bildirishnoma ko'rsatiladi — «jim qolish»
 * eng yomon holat, chunki xodim vazifadan bexabar qoladi.
 */
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }

  const title = d.title || 'Connect Mobile';
  const options = {
    body: d.body || '',
    icon: ICON,
    badge: ICON,
    lang: 'uz',
    // Bir vazifa yoki bir CHAT XONASI bo'yicha xabarlar bitta bildirishnomaga
    // to'planadi — aks holda faol suhbat qurilmani o'nlab xabar bilan ko'mib tashlardi
    tag: d.roomId ? `chat-${d.roomId}` : d.taskId ? `task-${d.taskId}` : undefined,
    renotify: Boolean(d.roomId || d.taskId),
    data: { url: d.url ? `${BASE}${d.url}` : `${BASE}/` },
    vibrate: [90, 50, 90],
    requireInteraction: false,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

/**
 * Bosilganda: ilova allaqachon ochiq bo'lsa — o'sha oynani old planga chiqarib
 * kerakli sahifaga o'tkazamiz (yangi tab ochilmaydi), aks holda yangisini ochamiz.
 */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || `${BASE}/`;

  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.includes(BASE)) {
        await c.focus();
        // Sahifa ochiq bo'lsa React router bilan o'tadi — to'liq qayta yuklash shart emas
        if ('navigate' in c) { try { await c.navigate(url); } catch { c.postMessage({ type: 'navigate', url }); } }
        else c.postMessage({ type: 'navigate', url });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
