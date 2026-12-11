import { Router } from 'express';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { q, one } from '../lib/db.js';
import {
  auth, adminOnly, publicUser, briefUser, viewUser, parseDuties, wrap,
  USER_FIELDS, USER_FROM, USER_SELECT,
} from '../lib/auth.js';
import { isAdmin, manages, canSee } from '../lib/perm.js';
import { numList } from '../lib/depts.js';
import { clearDismissal } from '../lib/discipline.js';
import { OPEN, DONE, OVERDUE, cnt } from '../lib/stats.js';
import { avatarUpload, UPLOAD_PATH, AVATAR_DIR, avatarName } from '../lib/upload.js';
import { processAvatar } from '../lib/image.js';

const r = Router();
r.use(auth);

// Raqamlar bosh sahifadagilar bilan bir xil bo'lishi uchun umumiy ta'riflardan olinadi
const STATS = `
  ${cnt(OPEN())}    AS active_tasks,
  ${cnt(DONE())}    AS done_tasks,
  ${cnt(OVERDUE())} AS overdue_tasks`;

/**
 * Ro'yxat hammaga bir xil so'rovdan keladi, lekin har bir qator ko'ruvchining
 * huquqiga qarab qisqartiriladi (`viewUser`). Statistika esa faqat o'sha odamni
 * boshqara oladiganga (admin yoki bo'lim boshlig'iga) qo'shiladi.
 */
r.get('/', wrap(async (req, res) => {
  const rows = await q(
    `SELECT ${USER_FIELDS}, ${STATS},
       (SELECT COUNT(*) FROM warnings w WHERE w.user_id = u.id) AS warnings_count,
       (SELECT COUNT(*) FROM warnings w WHERE w.user_id = u.id
          AND DATE_FORMAT(w.warn_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')) AS month_warnings
     ${USER_FROM} LEFT JOIN tasks t ON t.assignee_id = u.id
     ${isAdmin(req.user) ? '' : "WHERE u.status <> 'nofaol'"}
     GROUP BY u.id ORDER BY (u.role = 'admin') DESC, u.full_name`);

  res.json(rows.map((u) => {
    const view = viewUser(u, req.user);
    if (!canSee(req.user, u)) return view;
    return {
      ...view,
      active_tasks: +u.active_tasks || 0,
      done_tasks: +u.done_tasks || 0,
      overdue_tasks: +u.overdue_tasks || 0,
      warnings_count: +u.warnings_count || 0,
      month_warnings: +u.month_warnings || 0,
    };
  }));
}));

r.get('/:id', wrap(async (req, res) => {
  const u = await one(
    `SELECT ${USER_FIELDS}, ${STATS} ${USER_FROM}
     LEFT JOIN tasks t ON t.assignee_id = u.id WHERE u.id = ? GROUP BY u.id`, [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Xodim topilmadi' });

  // Begona xodimning kartasi: vazifalari, ogohlantirishlari va shaxsiy ma'lumotlari yopiq.
  // Bo'lim boshlig'i o'z a'zosinikini ko'radi (maoshdan tashqari — `teamUser`).
  if (!canSee(req.user, u))
    return res.json({ user: briefUser(u), tasks: [], warnings: [], limited: true });
  const tasks = await q(
    `SELECT t.*, a.full_name AS assignee_name, c.full_name AS creator_name
     FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id LEFT JOIN users c ON c.id = t.creator_id
     WHERE t.assignee_id = ? ORDER BY (t.status = 'bajarildi'), t.deadline IS NULL, t.deadline LIMIT 100`, [req.params.id]);
  const warnings = await q(
    `SELECT w.*, a.full_name AS admin_name FROM warnings w LEFT JOIN users a ON a.id = w.admin_id
     WHERE w.user_id = ? ORDER BY w.warn_date DESC, w.id DESC`, [req.params.id]);
  res.json({
    user: { ...viewUser(u, req.user), active_tasks: +u.active_tasks || 0, done_tasks: +u.done_tasks || 0, overdue_tasks: +u.overdue_tasks || 0 },
    tasks, warnings,
    managed: manages(req.user, u),
  });
}));

const clean = (b) => ({
  full_name: String(b.full_name || '').trim(),
  position: String(b.position || '').trim(),
  phone: String(b.phone || '').trim(),
  email: String(b.email || '').trim(),
  start_date: b.start_date || null,
  work_from: b.work_from || '10:00:00',
  work_to: b.work_to || '19:00:00',
  status: ['faol', 'tatilda', 'nofaol'].includes(b.status) ? b.status : 'faol',
  role: b.role === 'admin' ? 'admin' : 'xodim',
  duties: JSON.stringify(parseDuties(b.duties)),
  salary: Math.max(0, Math.round(Number(b.salary) || 0)),
  payday: Math.min(31, Math.max(1, Math.round(Number(b.payday) || 5))),
});

/**
 * Xodimning bo'limlari — bir nechta bo'lishi mumkin.
 * `department_ids` massivi kutiladi; eski mijozlar yuboradigan yagona
 * `department_id` ham qabul qilinadi.
 */
const deptsFrom = (b) => {
  if (b.department_ids !== undefined) return [...new Set(numList(b.department_ids))];
  if (b.department_id !== undefined) return b.department_id ? [Number(b.department_id)] : [];
  return null; // maydon umuman yuborilmagan — tegilmaydi
};

/**
 * A'zolikni ro'yxatga moslaydi: ortiqchasi o'chadi, yetishmagani qo'shiladi.
 * Bo'limdan chiqarilgan xodim o'sha bo'lim rahbarligidan ham ozod bo'ladi —
 * aks holda «a'zo bo'lmagan boshliq» degan chalkash holat qoladi.
 */
const syncDepts = async (userId, ids) => {
  if (ids === null) return;
  const keep = ids.length ? ` AND id NOT IN (${ids.map(() => '?').join(',')})` : '';
  if (ids.length) {
    await q(`DELETE FROM user_departments WHERE user_id = ? AND department_id NOT IN (${ids.map(() => '?').join(',')})`,
      [userId, ...ids]);
    await q(`INSERT IGNORE INTO user_departments (user_id, department_id) VALUES ${ids.map(() => '(?,?)').join(',')}`,
      ids.flatMap((d) => [userId, d]));
  } else {
    await q('DELETE FROM user_departments WHERE user_id = ?', [userId]);
  }
  await q(`UPDATE departments SET director_id = NULL WHERE director_id = ?${keep}`, [userId, ...ids]);
};

r.post('/', adminOnly, wrap(async (req, res) => {
  const d = clean(req.body);
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!d.full_name || !username || password.length < 6)
    return res.status(400).json({ error: 'Ism, login va kamida 6 belgili parol kerak' });
  if (await one('SELECT id FROM users WHERE username = ?', [username]))
    return res.status(409).json({ error: 'Bu login band' });
  const rs = await q(
    `INSERT INTO users (full_name, username, password_hash, role, position, phone, email, start_date, work_from, work_to, status, duties, salary, payday)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [d.full_name, username, bcrypt.hashSync(password, 10), d.role, d.position, d.phone, d.email, d.start_date, d.work_from, d.work_to, d.status, d.duties, d.salary, d.payday]);
  await syncDepts(rs.insertId, deptsFrom(req.body) || []);
  res.status(201).json(publicUser(await one(`${USER_SELECT} WHERE u.id = ?`, [rs.insertId])));
}));

/**
 * Xodim ma'lumotlarini FAQAT admin o'zgartiradi. Xodimning o'zi esa ismi,
 * telefoni va emailini yangilay oladi — qolgan hamma maydon (lavozim, bo'lim,
 * majburiyat, ish vaqti, holat, rol, maosh) admin ixtiyorida qoladi.
 * Bo'lim boshlig'i a'zosining ma'lumotiga umuman tegmaydi — u faqat vazifa,
 * ogohlantirish va e'lon beradi.
 */
const SELF_FIELDS = ['full_name', 'phone', 'email'];

r.put('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const isSelf = req.user.id === id;
  if (!isAdmin(req.user) && !isSelf)
    return res.status(403).json({ error: 'Xodim ma’lumotlarini faqat admin o‘zgartiradi' });
  const target = await one('SELECT * FROM users WHERE id = ?', [id]);
  if (!target) return res.status(404).json({ error: 'Xodim topilmadi' });

  // Admin bo'lmasa — faqat ruxsat etilgan maydonlar o'tadi, qolgani bazadagicha qoladi
  const patch = isAdmin(req.user)
    ? req.body
    : Object.fromEntries(SELF_FIELDS.filter((k) => k in req.body).map((k) => [k, req.body[k]]));
  const d = clean({ ...target, duties: patch.duties ?? target.duties, ...patch });

  await q(
    `UPDATE users SET full_name=?, position=?, phone=?, email=?, start_date=?, work_from=?, work_to=?, status=?, role=?, duties=?, salary=?, payday=? WHERE id=?`,
    [d.full_name, d.position, d.phone, d.email, d.start_date, d.work_from, d.work_to, d.status, d.role, d.duties, d.salary, d.payday, id]);

  // Bo'lim a'zoligini faqat admin o'zgartiradi (xodim o'zini bo'limga qo'sha olmaydi)
  if (isAdmin(req.user)) await syncDepts(id, deptsFrom(req.body));

  // Ishdan bo'shatilgan xodimni admin qaytadan faol qilsa — chetlashtirish bekor bo'ladi
  // va u tizimga yana kira oladi. Ogohlantirishlari esa tarixda qolaveradi.
  if (isAdmin(req.user) && target.dismissed_at && d.status !== 'nofaol') await clearDismissal(id);


  if (req.body.password) {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Parolni faqat admin o‘zgartiradi' });
    if (String(req.body.password).length < 6) return res.status(400).json({ error: 'Parol kamida 6 belgi' });
    await q('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(String(req.body.password), 10), id]);
  }
  res.json(publicUser(await one(`${USER_SELECT} WHERE u.id = ?`, [id])));
}));

/**
 * Avatar yuklash. Fayl diskka asl holida tushmaydi: xotirada siqilib, 512 px
 * WebP ko'rinishida saqlanadi (`lib/image.js`). Shu sababli 3 MB'lik telefon
 * rasmi ~50 KB bo'lib qoladi, tiniqligi esa o'zgarmaydi.
 */
r.post('/:id/avatar', avatarUpload.single('avatar'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role !== 'admin' && req.user.id !== id) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  if (!req.file?.buffer?.length) return res.status(400).json({ error: 'Rasm yuklanmadi' });

  let data;
  try { data = await processAvatar(req.file.buffer); }
  catch { return res.status(400).json({ error: 'Rasmni o‘qib bo‘lmadi — boshqa fayl tanlang' }); }

  const name = avatarName();
  await fs.promises.writeFile(path.join(AVATAR_DIR, name), data);

  const old = await one('SELECT avatar FROM users WHERE id = ?', [id]);
  const url = `/uploads/avatars/${name}`;
  await q('UPDATE users SET avatar = ? WHERE id = ?', [url, id]);
  // Eski fayl endi kerak emas — o'chirilmasa papka o'sib boraveradi
  if (old?.avatar) fs.promises.unlink(path.join(UPLOAD_PATH, old.avatar.replace('/uploads/', ''))).catch(() => {});
  res.json({ avatar: url });
}));

r.delete('/:id', adminOnly, wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'O‘zingizni o‘chira olmaysiz' });
  await q('DELETE FROM users WHERE id = ?', [id]);
  res.json({ ok: true });
}));

export default r;
