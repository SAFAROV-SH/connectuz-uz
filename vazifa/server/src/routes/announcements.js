import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { auth, leadOnly, wrap } from '../lib/auth.js';
import { isAdmin, isDirector, annScope, ownsDepartment } from '../lib/perm.js';

const r = Router();
r.use(auth);

const SELECT = `SELECT a.*, u.full_name AS author_name, u.avatar AS author_avatar, d.name AS department_name
  FROM announcements a
  LEFT JOIN users u ON u.id = a.author_id
  LEFT JOIN departments d ON d.id = a.department_id`;

/**
 * E'lonning manzili — `department_id`:
 *   NULL  → butun kompaniya (faqat admin chiqara oladi)
 *   raqam → faqat o'sha bo'lim a'zolari ko'radi
 * Bo'lim boshlig'i e'lonni faqat o'z bo'limiga yozadi, manzilni o'zgartira olmaydi.
 */
const targetFor = (user, body, current = null) => {
  if (isAdmin(user)) {
    if (body.department_id === undefined) return { ok: true, id: current?.department_id ?? null };
    return { ok: true, id: body.department_id ? Number(body.department_id) : null };
  }
  if (!isDirector(user)) return { ok: false, error: 'Ruxsat yo‘q' };
  // Boshliq: bir nechta bo'limga mas'ul bo'lsa tanlaydi, aks holda yagona bo'limi
  const asked = body.department_id ? Number(body.department_id) : (current?.department_id ?? user.led[0]);
  if (!ownsDepartment(user, asked))
    return { ok: false, error: 'E’lonni faqat o‘z bo‘limingizga chiqara olasiz' };
  return { ok: true, id: asked };
};

/** Shu e'lonni tahrirlash/o'chirish huquqi: admin yoki uni yozgan bo'lim boshlig'i */
const controls = (user, a) => isAdmin(user)
  || (isDirector(user) && a.author_id === user.id && ownsDepartment(user, a.department_id));

r.get('/', wrap(async (req, res) => {
  const { sql, params } = annScope(req.user);
  const rows = await q(
    `${SELECT} ${sql === '1=1' ? '' : `WHERE ${sql}`} ORDER BY a.important DESC, a.created_at DESC LIMIT 200`,
    sql === '1=1' ? [] : params);
  const read = await q('SELECT announcement_id FROM announcement_reads WHERE user_id = ?', [req.user.id]);
  const seen = new Set(read.map((x) => x.announcement_id));
  res.json(rows.map((a) => ({ ...a, is_read: seen.has(a.id), can_edit: controls(req.user, a) })));
}));

r.post('/:id/read', wrap(async (req, res) => {
  await q('INSERT IGNORE INTO announcement_reads (announcement_id, user_id) VALUES (?,?)', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

r.post('/', leadOnly, wrap(async (req, res) => {
  const { title, body, important } = req.body;
  if (!String(title || '').trim() || !String(body || '').trim())
    return res.status(400).json({ error: 'Sarlavha va matn kerak' });
  const target = targetFor(req.user, req.body);
  if (!target.ok) return res.status(403).json({ error: target.error });
  const rs = await q(
    'INSERT INTO announcements (author_id, title, body, important, department_id) VALUES (?,?,?,?,?)',
    [req.user.id, String(title).trim(), String(body).trim(), important ? 1 : 0, target.id]);
  res.status(201).json(await one(`${SELECT} WHERE a.id = ?`, [rs.insertId]));
}));

r.put('/:id', leadOnly, wrap(async (req, res) => {
  const cur = await one('SELECT * FROM announcements WHERE id = ?', [req.params.id]);
  if (!cur) return res.status(404).json({ error: 'E’lon topilmadi' });
  if (!controls(req.user, cur)) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const { title, body, important } = req.body;
  if (!String(title || '').trim() || !String(body || '').trim())
    return res.status(400).json({ error: 'Sarlavha va matn kerak' });
  const target = targetFor(req.user, req.body, cur);
  if (!target.ok) return res.status(403).json({ error: target.error });
  await q('UPDATE announcements SET title=?, body=?, important=?, department_id=? WHERE id=?',
    [String(title).trim(), String(body).trim(), important ? 1 : 0, target.id, cur.id]);
  res.json(await one(`${SELECT} WHERE a.id = ?`, [cur.id]));
}));

r.delete('/:id', leadOnly, wrap(async (req, res) => {
  const cur = await one('SELECT * FROM announcements WHERE id = ?', [req.params.id]);
  if (!cur) return res.status(404).json({ error: 'E’lon topilmadi' });
  if (!controls(req.user, cur)) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  await q('DELETE FROM announcements WHERE id = ?', [cur.id]);
  res.json({ ok: true });
}));

export default r;
