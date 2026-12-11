/**
 * Bildirishnomalar — bitta joyda.
 *
 * Har bir bildirishnoma IKKI joyga boradi:
 *   1. `notifications` jadvaliga yozuv — qo'ng'iroqcha ro'yxati shundan chiziladi.
 *      Bu har doim bajariladi: xodim push'ga ruxsat bermagan bo'lsa ham, brauzeri
 *      yopiq bo'lsa ham xabar yo'qolmaydi.
 *   2. Web Push orqali qurilmaga — faqat obuna bo'lganlarga.
 *
 * Push YUBORISH so'rovni kutib turmaydi: bazaga yozuv tushgach javob qaytadi,
 * qurilmalarga jo'natish fonda ketadi. Sabab — FCM/APNs sekin javob berishi
 * mumkin, vazifa qo'shish esa shu sababli sekinlashmasligi kerak.
 *
 * VAPID kalitlari `.env` da (`VAPID_PUBLIC`, `VAPID_PRIVATE`). Ular bo'lmasa
 * tizim xatoga tushmaydi — shunchaki push yuborilmaydi, ro'yxat esa ishlayveradi.
 */

import crypto from 'crypto';
import webpush from 'web-push';
import { q } from './db.js';

export const VAPID_PUBLIC = process.env.VAPID_PUBLIC || '';
const VAPID_PRIVATE = process.env.VAPID_PRIVATE || '';

/** Push sozlanganmi — kalitlar bo'lmasa faqat ichki ro'yxat ishlaydi */
export const pushReady = Boolean(VAPID_PUBLIC && VAPID_PRIVATE);

if (pushReady) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@connectuz.uz', VAPID_PUBLIC, VAPID_PRIVATE);
} else {
  console.warn('[push] VAPID kalitlari yo‘q — bildirishnomalar faqat ilova ichida ko‘rinadi');
}

/** Obuna manzili uzun bo'lgani uchun indeks hash bo'yicha quriladi */
export const hashEndpoint = (endpoint) =>
  crypto.createHash('sha256').update(String(endpoint)).digest('hex');

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/**
 * Qurilmalarga jo'natish. Obuna eskirgan bo'lsa (404/410) — o'chiriladi,
 * aks holda o'lik obunalarga har safar bekorga urinib turardik.
 */
async function deliver(userId, payload) {
  if (!pushReady) return;
  const subs = await q('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId]);
  if (!subs.length) return;

  const data = JSON.stringify(payload);
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        data,
        { TTL: 24 * 3600, urgency: 'high' });
    } catch (err) {
      const code = err?.statusCode;
      if (code === 404 || code === 410) {
        await q('DELETE FROM push_subscriptions WHERE id = ?', [s.id]).catch(() => {});
      } else {
        console.error('[push] yuborilmadi:', code || err?.message);
      }
    }
  }));
}

/**
 * FAQAT qurilmaga jo'natish — `notifications` jadvaliga yozmasdan.
 *
 * Chat uchun kerak: u yerda ro'yxatdagi yozuv xona bo'yicha YIG'ILADI (bittasi
 * yangilanadi), push esa har xabarda ketishi kerak. Ikkalasi bir funksiyada
 * bo'lganida buni ajratib bo'lmasdi.
 */
export const pushTo = (userId, payload) => deliver(Number(userId), payload).catch(() => {});

/**
 * Bitta xodimga bildirishnoma.
 * `actorId` — kim sabab bo'lgani; o'ziga o'zi xabar bermaymiz.
 */
export async function notify(userId, { actorId = null, type = 'task', title, body = '', url = '/', taskId = null } = {}) {
  const uid = Number(userId);
  if (!uid || !title) return;
  if (actorId && Number(actorId) === uid) return; // o'z amali uchun xabar kelmaydi

  const row = {
    title: clip(title, 200),
    body: clip(body, 500),
    url: clip(url, 255) || '/',
  };

  await q(
    `INSERT INTO notifications (user_id, actor_id, type, title, body, url, task_id)
     VALUES (?,?,?,?,?,?,?)`,
    [uid, actorId || null, clip(type, 30) || 'task', row.title, row.body, row.url, taskId || null]);

  // Fonda jo'natamiz — so'rov javobini kutib turmaydi
  void deliver(uid, { ...row, type, taskId }).catch(() => {});
}

/** Bir nechta xodimga bir xil bildirishnoma (takrorlanganlari tashlanadi) */
export async function notifyMany(userIds, payload) {
  const ids = [...new Set((userIds || []).map(Number).filter(Boolean))];
  await Promise.all(ids.map((id) => notify(id, payload).catch((e) => console.error('[push] xato:', e.message))));
}

/** Obunani saqlash — bir qurilma ikki marta yozilib qolmasin */
export async function saveSubscription(userId, sub, ua = '') {
  const endpoint = String(sub?.endpoint || '');
  const p256dh = String(sub?.keys?.p256dh || '');
  const auth = String(sub?.keys?.auth || '');
  if (!endpoint || !p256dh || !auth) return false;

  // Bir qurilma boshqa hisobga o'tishi mumkin (umumiy kompyuter) —
  // shuning uchun `user_id` ham yangilanadi.
  await q(
    `INSERT INTO push_subscriptions (user_id, endpoint, endpoint_hash, p256dh, auth, ua)
     VALUES (?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), endpoint = VALUES(endpoint),
       p256dh = VALUES(p256dh), auth = VALUES(auth), ua = VALUES(ua)`,
    [userId, endpoint.slice(0, 600), hashEndpoint(endpoint), p256dh.slice(0, 255), auth.slice(0, 255), clip(ua, 255)]);
  return true;
}

/** Obunani o'chirish — xodim bildirishnomani o'chirganda */
export const dropSubscription = (userId, endpoint) =>
  q('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint_hash = ?', [userId, hashEndpoint(endpoint)]);
