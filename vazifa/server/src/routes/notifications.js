/**
 * Bildirishnomalar API.
 *
 * Xodim faqat O'ZIGA kelgan bildirishnomalarni ko'radi va faqat o'zinikini
 * o'qilgan deb belgilaydi — bu yerda rol farqi yo'q, chegara har doim `user_id`.
 */

import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, wrap } from '../lib/auth.js';
import { VAPID_PUBLIC, pushReady, notify, saveSubscription, dropSubscription } from '../lib/push.js';

const r = Router();

/**
 * Brauzerga kerakli ochiq kalit. Bu manzil AVTORIZATSIYASIZ ochiq:
 * VAPID ochiq kaliti maxfiy emas (u push xizmatiga ham beriladi), mijoz esa
 * uni service worker'ni ro'yxatdan o'tkazishdan oldin oladi.
 */
r.get('/key', (_req, res) => res.json({ key: VAPID_PUBLIC, enabled: pushReady }));

r.use(auth);

const SELECT = `SELECT n.id, n.type, n.title, n.body, n.url, n.task_id, n.read_at, n.created_at,
    a.full_name AS actor_name, a.avatar AS actor_avatar
  FROM notifications n LEFT JOIN users a ON a.id = n.actor_id`;

/** Oxirgi 50 ta — qo'ng'iroqcha ro'yxati shundan chiziladi */
r.get('/', wrap(async (req, res) => {
  const rows = await q(`${SELECT} WHERE n.user_id = ? ORDER BY n.id DESC LIMIT 50`, [req.user.id]);
  const unread = await one('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  res.json({ items: rows, unread: Number(unread?.c) || 0 });
}));

/** Hammasini yoki bittasini o'qilgan deb belgilash */
r.post('/read', wrap(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Boolean) : null;
  if (ids?.length) {
    await q(
      `UPDATE notifications SET read_at = NOW()
       WHERE user_id = ? AND read_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
      [req.user.id, ...ids]);
  } else {
    await q('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  }
  res.json({ ok: true });
}));

/** Ro'yxatni tozalash — o'qilganlari o'chadi */
r.delete('/', wrap(async (req, res) => {
  await q('DELETE FROM notifications WHERE user_id = ? AND read_at IS NOT NULL', [req.user.id]);
  res.json({ ok: true });
}));

/* ————————————————— Qurilma obunasi ————————————————— */

r.post('/subscribe', wrap(async (req, res) => {
  const ok = await saveSubscription(req.user.id, req.body?.subscription || req.body, req.headers['user-agent'] || '');
  if (!ok) return res.status(400).json({ error: 'Obuna ma’lumoti to‘liq emas' });
  res.json({ ok: true });
}));

r.post('/unsubscribe', wrap(async (req, res) => {
  if (req.body?.endpoint) await dropSubscription(req.user.id, req.body.endpoint);
  res.json({ ok: true });
}));

/** Sinov xabari — xodim ruxsat berganidan keyin «ishlayaptimi» deb tekshiradi */
r.post('/test', wrap(async (req, res) => {
  await notify(req.user.id, {
    type: 'test',
    title: 'Bildirishnomalar yoqildi ✅',
    body: 'Endi yangi vazifa va izohlar shu ko‘rinishda keladi.',
    url: '/',
  });
  res.json({ ok: true, push: pushReady });
}));

export default r;
