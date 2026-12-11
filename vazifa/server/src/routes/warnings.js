import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, adminOnly, wrap } from '../lib/auth.js';
import { isAdmin, teamScope } from '../lib/perm.js';
import { today, period as currentPeriod } from '../lib/time.js';
import { DEPT_IDS } from '../lib/depts.js';
import { WARN_LIMIT, monthOf, monthCount, state, enforce, relax } from '../lib/discipline.js';

const r = Router();
r.use(auth);

const SELECT = `SELECT w.*, u.full_name, u.position, u.avatar,
    ${DEPT_IDS('u')} AS department_ids,
    (SELECT GROUP_CONCAT(dd.name ORDER BY dd.name SEPARATOR ', ')
       FROM user_departments ud JOIN departments dd ON dd.id = ud.department_id
      WHERE ud.user_id = u.id) AS department_names,
    a.full_name AS admin_name
  FROM warnings w
  LEFT JOIN users u ON u.id = w.user_id
  LEFT JOIN users a ON a.id = w.admin_id`;

/**
 * Ogohlantirishni FAQAT admin beradi va o'chiradi — bo'lim boshlig'i ham bera olmaydi.
 * Sabab: ogohlantirish ishdan bo'shatishga olib keladigan rasmiy hujjat
 * (`server/src/lib/discipline.js`), shuning uchun mas'uliyat bitta odamda qoladi.
 *
 * Ko'rish chegarasi esa o'zgarmagan: admin — hammasini, bo'lim boshlig'i — o'ziniki
 * va bo'limi a'zolariniki, xodim — faqat o'ziniki.
 */
r.get('/', wrap(async (req, res) => {
  const { sql, params } = teamScope(req.user, 'w.user_id');
  const rows = await q(
    `${SELECT} ${sql === '1=1' ? '' : `WHERE ${sql}`} ORDER BY w.warn_date DESC, w.id DESC LIMIT 300`,
    sql === '1=1' ? [] : params);
  res.json(rows.map((w) => ({ ...w, can_delete: isAdmin(req.user) })));
}));

/**
 * Xodimning intizom holati — ogohlantirish oynasi shu ma'lumot bilan chiziladi.
 * Ro'yxatdan farqli o'laroq ogohlantirishni «o'qildi» deb BELGILAMAYDI: xodim uni
 * faqat oynadagi tugma orqali tasdiqlaydi, shunda ogohlantirish e'tibordan chetda qolmaydi.
 */
r.get('/alert', wrap(async (req, res) => {
  const period = currentPeriod();
  const count = await monthCount(req.user.id, period);
  const unseen = await q(
    `SELECT w.id, w.reason, w.note, w.warn_date, w.created_at, a.full_name AS admin_name
     FROM warnings w LEFT JOIN users a ON a.id = w.admin_id
     WHERE w.user_id = ? AND w.seen_at IS NULL ORDER BY w.warn_date DESC, w.id DESC`, [req.user.id]);
  const total = await one('SELECT COUNT(*) c FROM warnings WHERE user_id = ?', [req.user.id]);
  res.json({ period, total: Number(total?.c) || 0, ...state(count), unseen });
}));

/** «Tanishdim» — xodim ogohlantirish oynasini tasdiqlaydi */
r.post('/seen', wrap(async (req, res) => {
  await q('UPDATE warnings SET seen_at = NOW() WHERE user_id = ? AND seen_at IS NULL', [req.user.id]);
  res.json({ ok: true });
}));

/** Admin ogohlantirish berishdan oldin ko'radi: bu xodim shu oyda nechta olgan */
r.get('/stats/:userId', adminOnly, wrap(async (req, res) => {
  const period = monthOf(req.query.period || undefined);
  const count = await monthCount(req.params.userId, period);
  res.json({ period, ...state(count) });
}));

r.post('/', adminOnly, wrap(async (req, res) => {
  const { user_id, reason, note, warn_date } = req.body;
  if (!user_id || !String(reason || '').trim()) return res.status(400).json({ error: 'Xodim va sababni tanlang' });

  const target = await one('SELECT id, full_name, role FROM users WHERE id = ?', [user_id]);
  if (!target) return res.status(404).json({ error: 'Xodim topilmadi' });

  const date = warn_date || today();
  const rs = await q('INSERT INTO warnings (user_id, admin_id, reason, note, warn_date) VALUES (?,?,?,?,?)',
    [user_id, req.user.id, String(reason).trim(), String(note || ''), date]);

  // Chegara oshib ketgan bo'lsa xodim shu zahoti ishdan bo'shatiladi va hisobi bloklanadi
  const discipline = await enforce(user_id, monthOf(date));
  const w = await one(`${SELECT} WHERE w.id = ?`, [rs.insertId]);
  res.status(201).json({ ...w, discipline });
}));

/**
 * O'chirish ham faqat admin qo'lida. Ortiqcha ogohlantirish o'chirilsa va xodim
 * chegaradan tushsa — ishdan bo'shatish bekor qilinadi (xatoni to'g'irlashning yo'li shu).
 */
r.delete('/:id', adminOnly, wrap(async (req, res) => {
  const w = await one('SELECT * FROM warnings WHERE id = ?', [req.params.id]);
  if (!w) return res.status(404).json({ error: 'Ogohlantirish topilmadi' });
  await q('DELETE FROM warnings WHERE id = ?', [w.id]);
  const restored = await relax(w.user_id);
  res.json({ ok: true, restored, limit: WARN_LIMIT });
}));

export default r;
