// ── KIRISH, PROFIL, BILDIRISHNOMALAR ────────────────────────────
// Parol yo'q: Mini App Telegram imzosini yuboradi, biz uni
// tekshiramiz va foydalanuvchi kiradi (`telegram.js`).
import { Router } from 'express';
import { query, one, run } from '../db.js';
import { verifyInitData, upsertUser } from '../telegram.js';
import { login, logout, requireUser } from '../session.js';
import { ADMIN_TG_IDS } from '../env.js';
import { cartCount } from './cart.js';

const r = Router();

/** Kirgan foydalanuvchini mijoz uchun tayyorlash */
function publicUser(u) {
  return {
    id: Number(u.id),
    tg_id: String(u.tg_id ?? ''),
    name: u.name ?? '',
    username: u.username ?? '',
    phone: u.phone ?? '',
    avatar: u.avatar ?? '',
    created_at: u.created_at ?? null,
    is_admin: ADMIN_TG_IDS.includes(String(u.tg_id ?? '')),
  };
}

/**
 * Telegram orqali kirish — Mini App ochilishida chaqiriladi.
 * Parol ham, ro'yxatdan o'tish ham yo'q; soxta `user.id` yuborib
 * bo'lmaydi, chunki imzo bot tokeni bilan tekshiriladi.
 */
r.post('/auth/telegram', async (req, res) => {
  const tgUser = verifyInitData(String(req.body.init_data ?? ''));
  if (!tgUser) return res.status(401).json({ success: false, message: 'Telegram imzosi tasdiqlanmadi' });

  const u = await upsertUser(tgUser);
  login(res, u.id);

  // Kirishdan oldin savatga solingan narsalar shu foydalanuvchiga bog'lanadi
  await run('UPDATE bot_cart SET user_id = ? WHERE session_id = ?', [u.id, req.sid]);

  res.json({ success: true, user: publicUser(u) });
});

/** Sahifa ochilishida: kim kirgan, savatda nechta, nechta o'qilmagan xabar */
r.get('/session', async (req, res) => {
  const out = {
    success: true,
    logged_in: Boolean(req.uid),
    user: null,
    cart_count: await cartCount(req.sid),
    unread: 0,
  };

  if (req.uid) {
    const u = await one('SELECT * FROM bot_users WHERE id = ? LIMIT 1', [req.uid]);
    if (u) {
      out.user = publicUser(u);
      const n = await one('SELECT COUNT(*) c FROM bot_notifications WHERE user_id = ? AND is_read = 0',
        [req.uid]);
      out.unread = Number(n?.c ?? 0);
    } else {
      // Foydalanuvchi bazadan o'chirilgan — cookie ni ham tozalaymiz
      logout(res);
      out.logged_in = false;
    }
  }
  res.json(out);
});

r.post('/logout', (req, res) => {
  logout(res);
  res.json({ success: true });
});

// ── PROFIL ──────────────────────────────────────────────────────
r.get('/profile', requireUser, async (req, res) => {
  const u = await one('SELECT * FROM bot_users WHERE id = ?', [req.uid]);
  if (!u) return res.status(404).json({ success: false, message: 'Topilmadi' });

  const c = await one('SELECT COUNT(*) c FROM bot_orders WHERE user_id = ?', [req.uid]);
  res.json({ success: true, data: { ...publicUser(u), order_count: Number(c?.c ?? 0) } });
});

r.put('/profile', requireUser, async (req, res) => {
  const name  = String(req.body.name ?? '').trim();
  const phone = String(req.body.phone ?? '').replace(/[^0-9+]/g, '');
  if (!name) return res.json({ success: false, message: 'Ismingizni kiriting' });

  await run('UPDATE bot_users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.uid]);
  res.json({ success: true });
});

// ── BILDIRISHNOMALAR ────────────────────────────────────────────
r.get('/notifications', async (req, res) => {
  if (!req.uid) return res.json({ success: true, data: [], unread: 0 });

  const data = await query(
    'SELECT * FROM bot_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    [req.uid],
  );
  const n = await one('SELECT COUNT(*) c FROM bot_notifications WHERE user_id = ? AND is_read = 0',
    [req.uid]);
  res.json({ success: true, data, unread: Number(n?.c ?? 0) });
});

r.post('/notifications/read', async (req, res) => {
  if (req.uid) await run('UPDATE bot_notifications SET is_read = 1 WHERE user_id = ?', [req.uid]);
  res.json({ success: true });
});

export default r;
