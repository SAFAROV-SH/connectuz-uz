import { Router } from 'express';
import { q, one, exec } from '../db.js';
import { wrap, fail, required, toInt, writeLog } from '../lib.js';
import { canSell } from '../auth.js';

const router = Router();

router.get('/', wrap(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.q) {
    const s = `%${req.query.q}%`;
    where.push('(c.name LIKE ? OR c.phone LIKE ?)');
    params.push(s, s);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const clients = await q(
    `SELECT c.*,
            COUNT(DISTINCT o.id) AS orders_count,
            COALESCE(SUM(CASE WHEN o.status = 'Sotildi' THEN o.price END), 0) AS total_spent,
            MAX(o.created_at) AS last_date,
            DATE_FORMAT(c.created_at, '%d.%m.%Y') AS created_uz
     FROM clients c
     LEFT JOIN orders o ON o.client_id = c.id
     ${w}
     GROUP BY c.id
     ORDER BY c.created_at DESC`,
    params,
  );
  res.json({ success: true, clients });
}));

/** Mijoz kartochkasi uchun — buyurtmalari bilan */
router.get('/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const client = await one('SELECT * FROM clients WHERE id = ? LIMIT 1', [id]);
  if (!client) fail('Mijoz topilmadi', 404);

  client.orders = await q(
    `SELECT o.*, p.name AS prod_name, p.emoji AS prod_emoji,
            (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS prod_image,
            DATE_FORMAT(o.created_at, '%d.%m.%Y %H:%i') AS created_uz
     FROM orders o LEFT JOIN products p ON o.product_id = p.id
     WHERE o.client_id = ? ORDER BY o.created_at DESC`,
    [id],
  );
  res.json({ success: true, client });
}));

const readBody = (b) => ({
  name: required(b.name, 'Ism'),
  phone: required(b.phone, 'Telefon raqami'),
  addr: b.addr ?? '',
  social: b.social ?? '',
  note: b.note ?? '',
});

router.post('/', canSell, wrap(async (req, res) => {
  const c = readBody(req.body);
  const dup = await one('SELECT id FROM clients WHERE phone = ? LIMIT 1', [c.phone]);
  if (dup) fail("Bu telefon raqami allaqachon ro'yxatdan o'tgan");

  const r = await exec(
    'INSERT INTO clients (name, phone, addr, social, note, created_at) VALUES (?,?,?,?,?,NOW())',
    [c.name, c.phone, c.addr, c.social, c.note],
  );
  await writeLog(req, "Mijoz qo'shdi", 'client', r.insertId, c.name);
  res.json({ success: true, id: r.insertId, message: "Mijoz qo'shildi" });
}));

router.put('/:id', canSell, wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const c = readBody(req.body);
  const dup = await one('SELECT id FROM clients WHERE phone = ? AND id <> ? LIMIT 1', [c.phone, id]);
  if (dup) fail('Bu telefon raqami boshqa mijozga biriktirilgan');

  const r = await exec(
    'UPDATE clients SET name = ?, phone = ?, addr = ?, social = ?, note = ? WHERE id = ?',
    [c.name, c.phone, c.addr, c.social, c.note, id],
  );
  if (!r.affectedRows) fail('Mijoz topilmadi', 404);
  await writeLog(req, 'Mijozni tahrirladi', 'client', id, c.name);
  res.json({ success: true, message: "Mijoz ma'lumotlari yangilandi" });
}));

router.delete('/:id', canSell, wrap(async (req, res) => {
  const id = toInt(req.params.id);
  // Buyurtmasi bor mijozni o'chirish FK cheklovini buzadi
  const [{ c: used }] = await q('SELECT COUNT(*) AS c FROM orders WHERE client_id = ?', [id]);
  if (Number(used) > 0) fail(`Bu mijozda ${used} ta buyurtma bor — o'chirib bo'lmaydi`);

  const r = await exec('DELETE FROM clients WHERE id = ?', [id]);
  if (!r.affectedRows) fail('Mijoz topilmadi', 404);
  await writeLog(req, "Mijozni o'chirdi", 'client', id);
  res.json({ success: true, message: "Mijoz o'chirildi" });
}));

export default router;
