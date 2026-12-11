import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { q, one } from '../lib/db.js';
import { auth, wrap } from '../lib/auth.js';
import { isAdmin, isDirector, taskScope, manages } from '../lib/perm.js';
import { DEPT_IDS, numList } from '../lib/depts.js';
import { taskUpload, UPLOAD_PATH, fixName } from '../lib/upload.js';
import { now } from '../lib/time.js';
import { notify, notifyMany } from '../lib/push.js';

const r = Router();
r.use(auth);

const STATUSES = ['yangi', 'jarayonda', 'tekshiruvda', 'bajarildi'];
const PRIORITIES = ['past', 'orta', 'muhim'];
const SELECT = `SELECT t.*, a.full_name AS assignee_name, a.avatar AS assignee_avatar, a.position AS assignee_position,
  ${DEPT_IDS('a')} AS assignee_department_ids, a.role AS assignee_role, c.full_name AS creator_name,
  (SELECT COUNT(*) FROM task_comments tc WHERE tc.task_id = t.id) AS comments_count,
  (SELECT COUNT(*) FROM task_files tf WHERE tf.task_id = t.id) AS files_count
  FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id LEFT JOIN users c ON c.id = t.creator_id`;

// Xodim — o'ziniki, bo'lim boshlig'i — o'zi va bo'limi a'zolariniki, admin — hammasini.
const scope = (user, where, params) => {
  const { sql, params: p } = taskScope(user);
  if (sql !== '1=1') { where.push(sql); params.push(...p); }
};

/**
 * Vazifa shu odamning boshqaruvidami?
 * Admin — hamma vazifa. Boshliq — o'z bo'limlari a'zosiga berilgan yoki o'zi bergan vazifa.
 * Xodim — faqat O'ZI O'ZIGA qo'ygan vazifa.
 * `t` — tasks qatori, `assignee_department_ids` bilan birga o'qilgan bo'lishi kerak.
 */
const controls = (user, t) => {
  if (isAdmin(user)) return true;
  /**
   * O'zi o'ziga qo'ygan vazifa to'liq o'ziniki: nomini, muddatini o'zgartiradi
   * va kerak bo'lsa o'chiradi. Buni hech kim topshirmagan, shuning uchun uni
   * tahrirlash boshqa birovning ishiga aralashish emas.
   *
   * Shart IKKI tomonlama (`creator` VA `assignee`) — aks holda boshliq bergan
   * vazifani xodim tahrirlab yoki o'chirib yuborardi. Unday vazifada xodim
   * avvalgidek faqat holatni almashtiradi.
   */
  if (Number(t.creator_id) === user.id && Number(t.assignee_id) === user.id) return true;
  if (!isDirector(user)) return false;
  if (Number(t.creator_id) === user.id) return true;
  // Boshliqning o'ziga berilgan vazifa — u ham oddiy mas'ul xodim: faqat holatini almashtiradi,
  // admin bergan muddat va matnga tegmaydi.
  if (Number(t.assignee_id) === user.id) return false;
  // Admin a'zoning vazifasi boshliqqa yopiq — admin unga bo'ysunmaydi
  if (t.assignee_role === 'admin') return false;
  // Mas'ul xodim bir nechta bo'limda bo'lishi mumkin — bittasi yetarli
  return numList(t.assignee_department_ids).some((d) => user.led.includes(d));
};

/**
 * Muddatni bir xil ko'rinishga keltiradi, shunda taqqoslash ishonchli bo'ladi.
 * Bazadan "2026-08-28 18:00:00", formadan "2026-08-28T18:00" keladi — ikkalasi
 * ham soniyagacha kesilib bitta shaklga tushadi, aks holda har saqlashda
 * «o'zgardi» deb hisoblanib, tarix bekorga to'lib ketardi.
 */
const dl = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) : null);

/**
 * Muddat o'zgarishini tarixga yozadi. O'zgarmagan bo'lsa hech nima qilmaydi.
 * Yozuv `task_deadlines` da qoladi va vazifa o'chirilsa u ham o'chadi (CASCADE).
 */
const logDeadline = async (taskId, userId, before, after) => {
  if (dl(before) === dl(after)) return;
  await q(
    'INSERT INTO task_deadlines (task_id, user_id, old_deadline, new_deadline) VALUES (?,?,?,?)',
    [taskId, userId || null, dl(before), dl(after)]);
};

/** Vazifa muddati tarixi — eng yangisi tepada */
const deadlineHistory = (taskId) => q(
  `SELECT d.id, d.old_deadline, d.new_deadline, d.created_at,
          u.full_name AS user_name, u.avatar AS user_avatar
     FROM task_deadlines d LEFT JOIN users u ON u.id = d.user_id
    WHERE d.task_id = ? ORDER BY d.id DESC LIMIT 50`, [taskId]);

/** Vazifa + mas'ul xodimning bo'limlari va roli (huquq tekshiruvi uchun) */
const taskWithDept = (id) => one(
  `SELECT t.*, ${DEPT_IDS('a')} AS assignee_department_ids, a.role AS assignee_role FROM tasks t
   LEFT JOIN users a ON a.id = t.assignee_id WHERE t.id = ?`, [id]);

/**
 * Vazifani shu xodimga biriktirish mumkinmi?
 * Admin — istalgan xodimga (yoki biriktirmasdan qoldirishga) haqli.
 * Boshliq — faqat o'z bo'limi a'zosiga yoki o'ziga; «biriktirilmagan» holat unga yopiq.
 * Oddiy xodim — FAQAT o'ziga: o'z ishini rejalashtira oladi, lekin hamkasbiga
 * topshiriq bera olmaydi.
 */
const canAssignTo = async (user, assigneeId) => {
  if (isAdmin(user)) return { ok: true };
  if (!isDirector(user)) {
    return Number(assigneeId) === user.id
      ? { ok: true }
      : { ok: false, error: 'Vazifani faqat o‘zingizga qo‘sha olasiz' };
  }
  if (!assigneeId) return { ok: false, error: 'Vazifani bo‘lim xodimiga biriktiring' };
  if (Number(assigneeId) === user.id) return { ok: true };
  const m = await one(`SELECT u.id, u.role, ${DEPT_IDS()} AS department_ids FROM users u WHERE u.id = ?`, [assigneeId]);
  if (!m) return { ok: false, error: 'Xodim topilmadi' };
  return manages(user, m)
    ? { ok: true }
    : { ok: false, error: 'Faqat o‘z bo‘limingiz xodimiga vazifa bera olasiz' };
};

r.get('/', wrap(async (req, res) => {
  const where = [], params = [];
  scope(req.user, where, params);
  const { status, assignee, priority, search, overdue } = req.query;
  if (STATUSES.includes(status)) { where.push('t.status = ?'); params.push(status); }
  if (PRIORITIES.includes(priority)) { where.push('t.priority = ?'); params.push(priority); }
  if (assignee && assignee !== 'all') { where.push('t.assignee_id = ?'); params.push(Number(assignee)); }
  if (overdue === '1') where.push("t.status <> 'bajarildi' AND t.deadline IS NOT NULL AND t.deadline < NOW()");
  if (search) { where.push('(t.title LIKE ? OR t.description LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  // Tartib — yangi qo'shilgani doim tepada. Doskadagi har bir ustun (Yangi, Jarayonda,
  // Tekshiruvda, Bajarildi) shu ro'yxatdan to'ldiriladi, shuning uchun ustunlarning
  // hammasida ham eng so'nggi vazifa birinchi bo'lib turadi.
  // `created_at` bir xil bo'lib qolsa (bir soniyada qo'shilgan vazifalar) `id` hal qiladi.
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY t.created_at DESC, t.id DESC LIMIT 500`;
  res.json(await q(sql, params));
}));

r.get('/:id', wrap(async (req, res) => {
  const t = await one(`${SELECT} WHERE t.id = ?`, [req.params.id]);
  if (!t) return res.status(404).json({ error: 'Vazifa topilmadi' });
  if (!controls(req.user, t) && t.assignee_id !== req.user.id && t.creator_id !== req.user.id)
    return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const comments = await q(
    `SELECT c.*, u.full_name, u.avatar, u.position FROM task_comments c LEFT JOIN users u ON u.id = c.user_id
     WHERE c.task_id = ? ORDER BY c.id`, [t.id]);
  const files = await q(
    `SELECT f.*, u.full_name FROM task_files f LEFT JOIN users u ON u.id = f.user_id
     WHERE f.task_id = ? ORDER BY f.id DESC`, [t.id]);
  const deadlines = await deadlineHistory(t.id);
  res.json({
    task: t, comments, deadlines,
    files: files.map((f) => ({ ...f, url: `/uploads/tasks/${f.stored_name}` })),
  });
}));

/**
 * Yangi vazifa. `leadOnly` ATAYLAB qo'yilmagan — har bir xodim o'ziga vazifa
 * qo'sha oladi (o'z ishini rejalashtirish uchun), kimga biriktirish mumkinligini
 * esa `canAssignTo` hal qiladi: xodim — faqat o'ziga, boshliq — bo'limi a'zosiga,
 * admin — istalganiga.
 *
 * Bunday vazifa yashirin emas: ko'rish chegarasi o'zgarmagani uchun
 * (`taskScope`, `lib/perm.js`) u bo'lim boshlig'iga va adminga darhol ko'rinadi.
 */
r.post('/', wrap(async (req, res) => {
  const b = req.body;
  const title = String(b.title || '').trim();
  if (!title) return res.status(400).json({ error: 'Vazifa nomini kiriting' });
  const allow = await canAssignTo(req.user, b.assignee_id);
  if (!allow.ok) return res.status(403).json({ error: allow.error });
  const rs = await q(
    `INSERT INTO tasks (title, description, assignee_id, creator_id, status, priority, deadline)
     VALUES (?,?,?,?,?,?,?)`,
    [title, String(b.description || ''), b.assignee_id || null, req.user.id,
      STATUSES.includes(b.status) ? b.status : 'yangi',
      PRIORITIES.includes(b.priority) ? b.priority : 'orta',
      b.deadline ? b.deadline.replace('T', ' ').slice(0, 19) : null]);

  // Muddat bilan yaratilgan bo'lsa — tarix shu yerdan boshlanadi
  await logDeadline(rs.insertId, req.user.id, null, b.deadline);

  // Vazifa biriktirilgan xodimga bildirishnoma — o'ziga o'zi vazifa qo'ygan
  // bo'lsa `notify` uni o'zi tashlab yuboradi.
  await notify(b.assignee_id, {
    actorId: req.user.id, type: 'task', taskId: rs.insertId,
    title: 'Sizga yangi vazifa berildi',
    body: `${title} — ${req.user.full_name}`,
    url: `/vazifalar/${rs.insertId}`,
  });

  res.status(201).json(await one(`${SELECT} WHERE t.id = ?`, [rs.insertId]));
}));

r.put('/:id', wrap(async (req, res) => {
  const t = await taskWithDept(req.params.id);
  if (!t) return res.status(404).json({ error: 'Vazifa topilmadi' });
  const isOwner = t.assignee_id === req.user.id;
  const full = controls(req.user, t);
  if (!full && !isOwner) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const b = req.body;

  // Vazifani bermagan odam (oddiy mas'ul xodim) faqat holatni almashtira oladi.
  if (!full) {
    if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'Noto‘g‘ri holat' });
    await q('UPDATE tasks SET status = ?, completed_at = ? WHERE id = ?',
      [b.status, b.status === 'bajarildi' ? now() : null, t.id]);
    return res.json(await one(`${SELECT} WHERE t.id = ?`, [t.id]));
  }

  // Mas'ulni almashtirish — boshliq uchun faqat o'z bo'limi ichida
  if (b.assignee_id !== undefined && Number(b.assignee_id) !== Number(t.assignee_id)) {
    const allow = await canAssignTo(req.user, b.assignee_id);
    if (!allow.ok) return res.status(403).json({ error: allow.error });
  }

  const status = STATUSES.includes(b.status) ? b.status : t.status;
  await q(
    `UPDATE tasks SET title=?, description=?, assignee_id=?, status=?, priority=?, deadline=?, sort_order=?, completed_at=? WHERE id=?`,
    [String(b.title ?? t.title).trim() || t.title, b.description ?? t.description,
      b.assignee_id === undefined ? t.assignee_id : (b.assignee_id || null), status,
      PRIORITIES.includes(b.priority) ? b.priority : t.priority,
      b.deadline === undefined ? t.deadline : (b.deadline ? String(b.deadline).replace('T', ' ').slice(0, 19) : null),
      b.sort_order === undefined ? t.sort_order : Number(b.sort_order) || 0,
      status === 'bajarildi' ? (t.completed_at || now()) : null, t.id]);

  const saved = await one(`${SELECT} WHERE t.id = ?`, [t.id]);

  // Muddat ko'chirilgan bo'lsa tarixga tushadi — kim va qachon surganini
  // keyin ham ko'rish mumkin bo'lsin
  await logDeadline(t.id, req.user.id, t.deadline, saved.deadline);

  // Mas'ul almashgan bo'lsa — yangi xodim uchun bu ham «yangi vazifa»
  if (saved.assignee_id && Number(saved.assignee_id) !== Number(t.assignee_id)) {
    await notify(saved.assignee_id, {
      actorId: req.user.id, type: 'task', taskId: t.id,
      title: 'Sizga yangi vazifa berildi',
      body: `${saved.title} — ${req.user.full_name}`,
      url: `/vazifalar/${t.id}`,
    });
  }

  res.json(saved);
}));

r.delete('/:id', wrap(async (req, res) => {
  const t = await taskWithDept(req.params.id);
  if (!t) return res.status(404).json({ error: 'Vazifa topilmadi' });
  if (!controls(req.user, t)) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  const files = await q('SELECT stored_name FROM task_files WHERE task_id = ?', [req.params.id]);
  await q('DELETE FROM tasks WHERE id = ?', [req.params.id]);
  for (const f of files) fs.promises.unlink(path.join(UPLOAD_PATH, 'tasks', f.stored_name)).catch(() => {});
  res.json({ ok: true });
}));

// Izoh yozish va fayl yuklash: vazifa egasi, uni bergan odam, bo'lim boshlig'i va admin
const canTouch = async (req, res) => {
  const t = await taskWithDept(req.params.id);
  if (!t) { res.status(404).json({ error: 'Vazifa topilmadi' }); return null; }
  if (!controls(req.user, t) && t.assignee_id !== req.user.id && t.creator_id !== req.user.id) {
    res.status(403).json({ error: 'Ruxsat yo‘q' }); return null;
  }
  return t;
};

r.post('/:id/comments', wrap(async (req, res) => {
  const t = await canTouch(req, res); if (!t) return;
  const body = String(req.body.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Izoh bo‘sh' });
  const rs = await q('INSERT INTO task_comments (task_id, user_id, body) VALUES (?,?,?)', [t.id, req.user.id, body]);

  /**
   * Izohdan xabardor bo'lishi kerak bo'lganlar: vazifa mas'uli, uni bergan odam
   * va suhbatga qo'shilgan boshqalar. Izoh yozganning o'ziga xabar bormaydi
   * (`notify` uni tashlab yuboradi), takrorlanganini `notifyMany` yig'ishtiradi.
   */
  const talked = await q('SELECT DISTINCT user_id FROM task_comments WHERE task_id = ? AND user_id IS NOT NULL', [t.id]);
  await notifyMany(
    [t.assignee_id, t.creator_id, ...talked.map((c) => c.user_id)],
    {
      actorId: req.user.id, type: 'comment', taskId: t.id,
      title: `${req.user.full_name} izoh yozdi`,
      body: `${t.title}: ${body}`,
      url: `/vazifalar/${t.id}`,
    });

  res.status(201).json(await one(
    `SELECT c.*, u.full_name, u.avatar, u.position FROM task_comments c LEFT JOIN users u ON u.id = c.user_id WHERE c.id = ?`, [rs.insertId]));
}));

r.post('/:id/files', taskUpload.array('files', 10), wrap(async (req, res) => {
  const t = await canTouch(req, res); if (!t) return;
  const out = [];
  for (const f of req.files || []) {
    const name = fixName(f.originalname);
    const rs = await q(
      'INSERT INTO task_files (task_id, user_id, original_name, stored_name, mime, size) VALUES (?,?,?,?,?,?)',
      [t.id, req.user.id, name, f.filename, f.mimetype, f.size]);
    out.push({ id: rs.insertId, task_id: t.id, original_name: name, stored_name: f.filename, mime: f.mimetype, size: f.size, url: `/uploads/tasks/${f.filename}`, full_name: req.user.full_name, created_at: now() });
  }
  res.status(201).json(out);
}));

r.delete('/:id/files/:fileId', wrap(async (req, res) => {
  const t = await canTouch(req, res); if (!t) return;
  const f = await one('SELECT * FROM task_files WHERE id = ? AND task_id = ?', [req.params.fileId, t.id]);
  if (!f) return res.status(404).json({ error: 'Fayl topilmadi' });
  if (!controls(req.user, t) && f.user_id !== req.user.id) return res.status(403).json({ error: 'Ruxsat yo‘q' });
  await q('DELETE FROM task_files WHERE id = ?', [f.id]);
  fs.promises.unlink(path.join(UPLOAD_PATH, 'tasks', f.stored_name)).catch(() => {});
  res.json({ ok: true });
}));

export default r;
