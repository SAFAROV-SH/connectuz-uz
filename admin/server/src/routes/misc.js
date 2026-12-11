import { Router } from 'express';
import { q, one, exec } from '../db.js';
import { wrap, fail, required, toInt, buildUpdate, writeLog } from '../lib.js';
import { superOnly, canManage } from '../auth.js';

const router = Router();

// ── KATEGORIYALAR ────────────────────────────────────────────────

router.get('/categories', wrap(async (_req, res) => {
  const categories = await q(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category = c.name) AS products_count
     FROM categories c ORDER BY c.sort_order, c.id`,
  );
  res.json({ success: true, categories });
}));

router.post('/categories', canManage, wrap(async (req, res) => {
  const name = required(req.body.name, 'Kategoriya nomi');
  const dup = await one('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1', [name]);
  if (dup) fail('Bu kategoriya allaqachon mavjud');

  const r = await exec(
    'INSERT INTO categories (name, icon, color, prefix, sort_order) VALUES (?,?,?,?,?)',
    [name, req.body.icon ?? 'Tag', req.body.color ?? '#6366f1',
      (req.body.prefix ?? 'PRD').toUpperCase(), toInt(req.body.sort_order)],
  );
  await writeLog(req, "Kategoriya qo'shdi", 'category', r.insertId, name);
  res.json({ success: true, id: r.insertId, message: "Kategoriya qo'shildi" });
}));

router.put('/categories/:id', canManage, wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const { sets, vals } = buildUpdate(req.body, {
    name: 's', icon: 's', color: 's', prefix: 's', sort_order: 'i',
  });
  if (!sets.length) fail("Hech qanday o'zgarish kiritilmadi");

  const r = await exec(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  if (!r.affectedRows) fail('Kategoriya topilmadi', 404);
  await writeLog(req, 'Kategoriyani tahrirladi', 'category', id);
  res.json({ success: true, message: 'Kategoriya yangilandi' });
}));

router.delete('/categories/:id', canManage, wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const cat = await one('SELECT name FROM categories WHERE id = ? LIMIT 1', [id]);
  if (!cat) fail('Kategoriya topilmadi', 404);

  const [{ c }] = await q('SELECT COUNT(*) AS c FROM products WHERE category = ?', [cat.name]);
  if (Number(c) > 0) fail(`Bu kategoriyada ${c} ta mahsulot bor — avval ularni ko'chiring`);

  await exec('DELETE FROM categories WHERE id = ?', [id]);
  await writeLog(req, "Kategoriyani o'chirdi", 'category', id, cat.name);
  res.json({ success: true, message: "Kategoriya o'chirildi" });
}));

// ── SOZLAMALAR ───────────────────────────────────────────────────

router.get('/settings', superOnly, wrap(async (_req, res) => {
  const rows = await q('SELECT * FROM settings ORDER BY key_name');
  res.json({
    success: true,
    settings: Object.fromEntries(rows.map((r) => [r.key_name, r.value])),
  });
}));

router.post('/settings', superOnly, wrap(async (req, res) => {
  const entries = Object.entries(req.body ?? {});
  if (!entries.length) fail('Saqlash uchun sozlama yuborilmadi');

  for (const [key, value] of entries) {
    await exec(
      'INSERT INTO settings (key_name, value) VALUES (?,?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
      [String(key).slice(0, 80), value === null ? '' : String(value)],
    );
  }
  await writeLog(req, "Sozlamalarni o'zgartirdi", 'settings', '', entries.map(([k]) => k).join(', '));
  res.json({ success: true, message: 'Sozlamalar saqlandi' });
}));

// ── BILDIRISHNOMA TASMASI ────────────────────────────────────────

/**
 * Mahsulot holati o'zgarishlari. `after` berilmasa faqat joriy kursor
 * qaytadi — panel ochilganda eski voqealar bildirishnoma bo'lib yog'ilmasin.
 * O'z amalini o'zi bildirmaslik uchun mijoz `admin_id` ni solishtiradi.
 */
router.get('/events', wrap(async (req, res) => {
  const after = toInt(req.query.after, 0);
  const [{ last }] = await q('SELECT COALESCE(MAX(id), 0) AS last FROM product_events');

  let events = [];
  if (after > 0 && Number(last) > after) {
    events = await q(
      `SELECT e.id, e.product_id, e.status, e.source, e.admin_id, e.detail,
              DATE_FORMAT(e.created_at, '%H:%i') AS time_uz,
              p.name AS prod_name, p.emoji AS prod_emoji,
              pt.name AS partner_name
       FROM product_events e
       LEFT JOIN products p  ON p.id = e.product_id
       LEFT JOIN partners pt ON pt.id = e.partner_id
       WHERE e.id > ?
       ORDER BY e.id ASC LIMIT 20`,
      [after],
    );
  }
  res.json({ success: true, events, lastId: Number(last) });
}));

// ── JURNAL ───────────────────────────────────────────────────────

router.get('/logs', superOnly, wrap(async (req, res) => {
  const limit = Math.min(500, Math.max(1, toInt(req.query.limit, 200)));
  // Eski kod `l.user_id` ustuniga JOIN qilardi — bunday ustun yo'q, so'rov xato berardi
  const logs = await q(
    `SELECT l.*, a.name AS admin_name, a.username AS admin_username,
            DATE_FORMAT(l.created_at, '%d.%m.%Y %H:%i') AS created_uz
     FROM logs l LEFT JOIN admins a ON l.admin_id = a.id
     ORDER BY l.created_at DESC, l.id DESC LIMIT ?`,
    [limit],
  );
  res.json({ success: true, logs });
}));

// ── STATISTIKA / HISOB-KITOB ─────────────────────────────────────

router.get('/statistics', superOnly, wrap(async (_req, res) => {
  const [byCategory, byMonth, byPartner, totals] = await Promise.all([
    q(`SELECT p.category AS name, COUNT(o.id) AS count,
              COALESCE(SUM(o.price), 0) AS revenue,
              COALESCE(SUM(o.price - p.buy_price), 0) AS profit
       FROM orders o JOIN products p ON o.product_id = p.id
       WHERE o.status = 'Sotildi' GROUP BY p.category ORDER BY revenue DESC`),
    q(`SELECT DATE_FORMAT(o.created_at, '%Y-%m') AS month,
              DATE_FORMAT(o.created_at, '%m.%Y') AS label,
              COUNT(*) AS count,
              COALESCE(SUM(o.price), 0) AS revenue,
              COALESCE(SUM(o.price - p.buy_price), 0) AS profit
       FROM orders o JOIN products p ON o.product_id = p.id
       WHERE o.status = 'Sotildi' AND o.created_at >= CURDATE() - INTERVAL 12 MONTH
       GROUP BY month, label ORDER BY month`),
    q(`SELECT pt.name, pt.color, COUNT(o.id) AS count,
              COALESCE(SUM(o.price), 0) AS revenue,
              COALESCE(SUM(o.price - p.buy_price), 0) AS profit
       FROM orders o
       JOIN products p  ON o.product_id = p.id
       JOIN partners pt ON p.partner_id = pt.id
       WHERE o.status = 'Sotildi' GROUP BY pt.id ORDER BY revenue DESC LIMIT 10`),
    one(`SELECT COUNT(*) AS sold_count,
                COALESCE(SUM(o.price), 0) AS revenue,
                COALESCE(SUM(p.buy_price), 0) AS cost,
                COALESCE(SUM(o.price - p.buy_price), 0) AS profit
         FROM orders o JOIN products p ON o.product_id = p.id
         WHERE o.status = 'Sotildi'`),
  ]);
  res.json({ success: true, byCategory, byMonth, byPartner, totals });
}));

/** Kunlik hisob-kitob — oxirgi 30 kun */
router.get('/hisob', superOnly, wrap(async (_req, res) => {
  const rows = await q(
    `SELECT DATE(o.created_at) AS d,
            DATE_FORMAT(o.created_at, '%d.%m.%Y') AS label,
            COUNT(*) AS count,
            COALESCE(SUM(o.price), 0) AS revenue,
            COALESCE(SUM(p.buy_price), 0) AS cost,
            COALESCE(SUM(o.price - p.buy_price), 0) AS profit
     FROM orders o JOIN products p ON o.product_id = p.id
     WHERE o.status = 'Sotildi'
     GROUP BY d, label ORDER BY d DESC LIMIT 30`,
  );
  res.json({ success: true, hisob: rows });
}));

/** Menejerlar ro'yxati */
router.get('/managers', canManage, wrap(async (_req, res) => {
  const managers = await q(
    `SELECT id, name, username, role, status, created_at,
            DATE_FORMAT(created_at, '%d.%m.%Y') AS created_uz
     FROM admins WHERE role = 'Manager' ORDER BY name`,
  );
  res.json({ success: true, managers });
}));

// ── TELEGRAM KANALLARI ───────────────────────────────────────────

router.get('/telegram', canManage, wrap(async (_req, res) => {
  const channels = await q('SELECT * FROM telegram_channels ORDER BY id');
  // Bot tokeni maxfiy — ro'yxatda faqat mavjudligini ko'rsatamiz
  res.json({
    success: true,
    channels: channels.map(({ bot_token, ...rest }) => ({ ...rest, has_token: Boolean(bot_token) })),
  });
}));

router.post('/telegram', canManage, wrap(async (req, res) => {
  const name = required(req.body.name, 'Kanal nomi');
  const r = await exec(
    'INSERT INTO telegram_channels (name, username, bot_token, category, status) VALUES (?,?,?,?,?)',
    [name, req.body.username ?? '', req.body.bot_token ?? '', req.body.category ?? '',
      req.body.status === 'Nofaol' ? 'Nofaol' : 'Faol'],
  );
  await writeLog(req, "Telegram kanal qo'shdi", 'telegram', r.insertId, name);
  res.json({ success: true, id: r.insertId, message: "Kanal qo'shildi" });
}));

router.put('/telegram/:id', canManage, wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const { sets, vals } = buildUpdate(req.body, {
    name: 's', username: 's', bot_token: 's', category: 's', status: 's',
  });
  if (!sets.length) fail("Hech qanday o'zgarish kiritilmadi");
  const r = await exec(`UPDATE telegram_channels SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  if (!r.affectedRows) fail('Kanal topilmadi', 404);
  res.json({ success: true, message: 'Kanal yangilandi' });
}));

router.delete('/telegram/:id', canManage, wrap(async (req, res) => {
  const r = await exec('DELETE FROM telegram_channels WHERE id = ?', [toInt(req.params.id)]);
  if (!r.affectedRows) fail('Kanal topilmadi', 404);
  res.json({ success: true, message: "Kanal o'chirildi" });
}));

export default router;
