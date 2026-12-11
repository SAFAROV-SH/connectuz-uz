import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { one, exec } from '../db.js';
import { wrap, fail, writeLog } from '../lib.js';
import {
  verifyPassword, hashPassword, signToken, setAuthCookie, clearAuthCookie,
  clearPartnerCookie, requireAuth, readSession,
} from '../auth.js';

const router = Router();

/** Parol tanlashga qarshi himoya: 15 daqiqada 10 urinish */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Juda ko\'p urinish. 15 daqiqadan so\'ng qayta urinib ko\'ring.' },
});

const publicUser = (u) => ({
  id: u.id, name: u.name, username: u.username, role: u.role, status: u.status,
});

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const username = String(req.body.username ?? '').trim();
  const password = String(req.body.password ?? '');
  if (!username || !password) fail('Login va parolni kiriting');

  const user = await one(
    'SELECT * FROM admins WHERE LOWER(username) = LOWER(?) LIMIT 1',
    [username],
  );

  // Bir xil xabar — login mavjudligini oshkor qilmaymiz
  if (!user || !user.password || !verifyPassword(password, user.password)) {
    fail("Login yoki parol noto'g'ri", 401);
  }
  if (user.status !== 'Faol') fail('Akkaunt bloklangan. Administratorga murojaat qiling', 403);

  const token = signToken(user);
  clearPartnerCookie(res); // bitta brauzerda ikkita sessiya turmasin
  setAuthCookie(res, token);
  req.user = { id: user.id };
  await writeLog(req, 'Tizimga kirdi', 'admin', user.id);

  res.json({ success: true, message: 'Kirish muvaffaqiyatli', kind: 'admin', user: publicUser(user) });
}));

/**
 * Sahifa yangilanganda kim kirganini aniqlaydi: xodimmi yoki hamkormi.
 * Ochiq marshrut — yaroqli cookie'siz `kind: null` qaytaradi.
 */
router.get('/session', wrap(async (req, res) => {
  const empty = { success: true, kind: null, user: null };
  const session = readSession(req);
  if (!session) return res.json(empty);

  if (session.kind === 'partner') {
    const p = await one(
      `SELECT id, name, username, role, status, phone, addr, logo_path, color, joined_date
       FROM partners WHERE id = ? LIMIT 1`,
      [session.payload.id],
    );
    if (!p || p.status !== 'Faol') return res.json(empty);
    const { status, ...user } = p;
    return res.json({ success: true, kind: 'partner', user });
  }

  const u = await one(
    'SELECT id,name,username,role,status FROM admins WHERE id = ? LIMIT 1',
    [session.payload.id],
  );
  if (!u || u.status !== 'Faol') return res.json(empty);
  return res.json({ success: true, kind: 'admin', user: publicUser(u) });
}));

router.post('/logout', wrap(async (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, message: 'Tizimdan chiqdingiz' });
}));

/** Sahifa yangilanganda sessiyani tiklash uchun */
router.get('/me', requireAuth, wrap(async (req, res) => {
  const user = await one(
    'SELECT id,name,username,role,status FROM admins WHERE id = ? LIMIT 1',
    [req.user.id],
  );
  if (!user) fail('Foydalanuvchi topilmadi', 401);
  if (user.status !== 'Faol') fail('Akkaunt bloklangan', 403);
  res.json({ success: true, user: publicUser(user) });
}));

/** O'z parolini almashtirish */
router.post('/change-password', requireAuth, wrap(async (req, res) => {
  const current = String(req.body.current_password ?? '');
  const next = String(req.body.new_password ?? '');
  if (next.length < 8) fail("Yangi parol kamida 8 ta belgidan iborat bo'lsin");

  const user = await one('SELECT * FROM admins WHERE id = ? LIMIT 1', [req.user.id]);
  if (!user || !verifyPassword(current, user.password)) fail("Joriy parol noto'g'ri");

  await exec('UPDATE admins SET password = ? WHERE id = ?', [hashPassword(next), req.user.id]);
  await writeLog(req, "Parolini o'zgartirdi", 'admin', req.user.id);
  res.json({ success: true, message: 'Parol yangilandi' });
}));

export default router;
