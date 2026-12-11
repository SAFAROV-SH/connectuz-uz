/**
 * KIRISH VA RUXSATLAR (TZ 8 — "Ruxsat faqat menyuda emas, backendda ham tekshiriladi").
 *
 * Foydalanuvchilar — vazifa xodimlari. Alohida parol yo'q: kirishning ikki yo'li bor
 *   1. SSO — vazifa'dagi "Buxgalteriya" menyusi bir martalik chipta beradi
 *      (`POST /vazifa/api/portal/bugalter-ticket`), bu panel uni tekshirib
 *      o'z seansini (HttpOnly cookie) ochadi. Odam hech narsa kiritmaydi.
 *   2. Vazifa login/paroli — to'g'ridan-to'g'ri kirish uchun zaxira yo'l.
 *
 * Huquq HAR SO'ROVDA vazifa bazasidan qayta o'qiladi: Buxgalteriya bo'limidan
 * chiqarilgan, bloklangan yoki ishdan bo'shatilgan odam eski cookie bilan ham
 * o'tolmaydi.
 *
 * ROLLAR:
 *   asoschi   — vazifa admini: hamma hisobot, sozlamalar, davrni yopish
 *   buxgalter — moliya bo'limi (`departments.finance = 1`) a'zosi: xarajat,
 *               ish haqi, ichki o'tkazma va boshqa kiritmalar
 *   rahbar    — jamoa bo'limiga bog'langan vazifa bo'limi boshlig'i: faqat o'z kesimi
 */
import jwt from 'jsonwebtoken';
import { q, one, V } from './db.js';

export const COOKIE = 'bg_session';
const HOURS = Number(process.env.SESSION_HOURS || 12);

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Vazifa xodimi + buxgalteriya roli. null — ruxsat yo'q. */
export async function loadPrincipal(userId) {
  const u = await one(
    `SELECT u.id, u.full_name, u.username, u.role, u.position, u.avatar, u.status, u.dismissed_at,
       (SELECT COUNT(*) FROM ${V('user_departments')} ud JOIN ${V('departments')} d ON d.id = ud.department_id
         WHERE ud.user_id = u.id AND d.finance = 1) AS fin
     FROM ${V('users')} u WHERE u.id = ?`, [userId]);
  if (!u) return { error: 'Foydalanuvchi topilmadi', status: 401 };
  if (u.dismissed_at) return { error: 'Hisob faol emas', status: 403 };
  if (u.status === 'nofaol') return { error: 'Hisob bloklangan', status: 403 };

  let role = null; let ccs = [];
  if (u.role === 'admin') role = 'asoschi';
  else if (Number(u.fin) > 0) role = 'buxgalter';
  else {
    const led = await q(`SELECT DISTINCT m.cc_id FROM ${V('departments')} d
      JOIN cc_vazifa_map m ON m.vazifa_department_id = d.id WHERE d.director_id = ?`, [u.id]);
    ccs = led.map((r) => r.cc_id);
    if (ccs.length) role = 'rahbar';
  }
  if (!role) return { error: 'Buxgalteriya bo‘limiga ruxsatingiz yo‘q', status: 403 };
  return {
    user: {
      id: u.id, full_name: u.full_name, username: u.username, position: u.position || '',
      avatar: u.avatar || null, role, ccs,
    },
  };
}

export function setSession(res, user) {
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: `${HOURS}h` });
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: true, path: '/bugalter', maxAge: HOURS * 3600 * 1000,
  });
}

export const clearSession = (res) => res.clearCookie(COOKIE, { path: '/bugalter' });

export const auth = wrap(async (req, res, next) => {
  const token = req.cookies?.[COOKIE];
  if (!token) return res.status(401).json({ error: 'Kirish talab qilinadi' });
  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); } catch {
    clearSession(res);
    return res.status(401).json({ error: 'Sessiya muddati tugagan' });
  }
  const p = await loadPrincipal(payload.id);
  if (p.error) { clearSession(res); return res.status(p.status).json({ error: p.error }); }
  req.user = p.user;
  next();
});

/** Kiritish huquqi — asoschi va buxgalter */
export const bookkeeper = (req, res, next) => (['asoschi', 'buxgalter'].includes(req.user?.role)
  ? next() : res.status(403).json({ error: 'Bu amal buxgalteriya uchun' }));

export const founderOnly = (req, res, next) => (req.user?.role === 'asoschi'
  ? next() : res.status(403).json({ error: 'Bu amal faqat asoschi (admin) uchun' }));

/** Bo'lim rahbari faqat Bo'limlar kesimini ko'radi — qolgan hamma sahifa buxgalteriyaniki */
export const fullView = bookkeeper;

export async function audit(user, action, ref = '', data = null) {
  await q('INSERT INTO audit (user_id, user_name, action, ref, data) VALUES (?,?,?,?,?)',
    [user?.id || null, user?.full_name || '', action, String(ref || '').slice(0, 64), data ? JSON.stringify(data) : null]);
}
