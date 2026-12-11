import { Router } from 'express';
import { q, one, exec } from '../db.js';
import { wrap, fail, required, toInt, buildUpdate, writeLog } from '../lib.js';
import { canManage, hashPassword, ADMIN_ROLES } from '../auth.js';

const router = Router();

/** Tizimdagi xodim rollari — ro'yxat `auth.js` da */
const ROLES = ADMIN_ROLES;

// Xodimlarni boshqarish — SuperAdmin va Admin
router.use(canManage);

/**
 * ADMIN FAQAT SOTUV MENEJERLARINI BOSHQARADI.
 *
 * SuperAdmin istalgan akkauntga tegadi. Admin esa faqat `Manager` rolidagi
 * qatorlarni yarata, tahrirlay va o'chira oladi — SuperAdmin va boshqa
 * Admin akkauntlari uning uchun yopiq.
 *
 * Bu ayni paytda huquqni oshirishning ham oldini oladi: Admin o'ziga yoki
 * boshqa birovga SuperAdmin roli bera olmaydi, chunki `Manager` dan boshqa
 * har qanday rol shu tekshiruvda to'xtaydi.
 */
function assertTarget(req, role, xabar) {
  if (req.user.role === 'SuperAdmin') return;
  if (role !== 'Manager') fail(xabar, 403);
}

router.get('/', wrap(async (_req, res) => {
  const admins = await q(
    `SELECT id, name, username, role, status, created_at,
            DATE_FORMAT(created_at, '%d.%m.%Y') AS created_uz,
            (SELECT MAX(created_at) FROM logs WHERE admin_id = admins.id AND action = 'Tizimga kirdi') AS last_login
     FROM admins ORDER BY id`,
  );
  res.json({ success: true, admins });
}));

router.post('/', wrap(async (req, res) => {
  const name = required(req.body.name, 'Ism');
  const username = required(req.body.username, 'Login').trim();
  const password = String(req.body.password ?? '');
  if (password.length < 8) fail("Parol kamida 8 ta belgidan iborat bo'lsin");

  const dup = await one('SELECT id FROM admins WHERE LOWER(username) = LOWER(?) LIMIT 1', [username]);
  if (dup) fail('Bu login allaqachon band');

  const role = ROLES.includes(req.body.role) ? req.body.role : 'Manager';
  assertTarget(req, role, "Siz faqat «Sotuv menejeri» qo'sha olasiz");

  const r = await exec(
    "INSERT INTO admins (name, username, password, role, status, created_at) VALUES (?,?,?,?,'Faol',NOW())",
    [name, username, hashPassword(password), role],
  );
  await writeLog(req, "Admin qo'shdi", 'admin', r.insertId, username);
  res.json({ success: true, id: r.insertId, message: "Admin qo'shildi" });
}));

router.put('/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const target = await one('SELECT * FROM admins WHERE id = ? LIMIT 1', [id]);
  if (!target) fail('Admin topilmadi', 404);

  // Avval qatorning O'ZIGA tegish mumkinmi, keyin unga beriladigan rol
  assertTarget(req, target.role, 'Bu akkauntni tahrirlashga ruxsatingiz yo\'q — siz faqat sotuv menejerlarini boshqarasiz');

  const body = { ...req.body };
  if (body.username !== undefined) {
    body.username = String(body.username).trim();
    if (!body.username) fail("Login bo'sh bo'lmasligi kerak");
    const dup = await one(
      'SELECT id FROM admins WHERE LOWER(username) = LOWER(?) AND id <> ? LIMIT 1',
      [body.username, id],
    );
    if (dup) fail('Bu login allaqachon band');
  }
  if (body.role !== undefined && !ROLES.includes(body.role)) delete body.role;
  if (body.role !== undefined) assertTarget(req, body.role, 'Siz faqat «Sotuv menejeri» rolini tayinlay olasiz');

  // O'zini bloklab yoki rolini pasaytirib qo'yishning oldini olamiz
  if (id === req.user.id) {
    if (body.status === 'Nofaol') fail("O'z akkauntingizni bloklay olmaysiz");
    if (body.role && body.role !== target.role) fail("O'z rolingizni o'zgartira olmaysiz");
  }
  // Oxirgi faol SuperAdmin tizimsiz qolmasligi kerak
  if (target.role === 'SuperAdmin' && (body.role && body.role !== 'SuperAdmin' || body.status === 'Nofaol')) {
    const [{ c }] = await q(
      "SELECT COUNT(*) AS c FROM admins WHERE role = 'SuperAdmin' AND status = 'Faol' AND id <> ?",
      [id],
    );
    if (Number(c) === 0) fail("Tizimda kamida bitta faol SuperAdmin qolishi kerak");
  }

  const { sets, vals } = buildUpdate(body, { name: 's', username: 's', role: 's', status: 's' });
  if (body.password) {
    if (String(body.password).length < 8) fail("Parol kamida 8 ta belgidan iborat bo'lsin");
    sets.push('`password` = ?');
    vals.push(hashPassword(body.password));
  }
  if (!sets.length) fail("Hech qanday o'zgarish kiritilmadi");

  await exec(`UPDATE admins SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  await writeLog(req, 'Adminni tahrirladi', 'admin', id, target.username);
  res.json({ success: true, message: 'Admin yangilandi' });
}));

router.delete('/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  if (id === req.user.id) fail("O'z akkauntingizni o'chira olmaysiz");

  const target = await one('SELECT * FROM admins WHERE id = ? LIMIT 1', [id]);
  if (!target) fail('Admin topilmadi', 404);
  assertTarget(req, target.role, "Bu akkauntni o'chirishga ruxsatingiz yo'q");

  if (target.role === 'SuperAdmin') {
    const [{ c }] = await q(
      "SELECT COUNT(*) AS c FROM admins WHERE role = 'SuperAdmin' AND id <> ?", [id],
    );
    if (Number(c) === 0) fail('Oxirgi SuperAdmin akkauntini o\'chirib bo\'lmaydi');
  }

  await exec('DELETE FROM admins WHERE id = ?', [id]);
  await writeLog(req, "Adminni o'chirdi", 'admin', id, target.username);
  res.json({ success: true, message: "Admin o'chirildi" });
}));

export default router;
