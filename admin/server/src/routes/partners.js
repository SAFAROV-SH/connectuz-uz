import { Router } from 'express';
import { q, one, exec } from '../db.js';
import { wrap, fail, required, toInt, toNum, buildUpdate, writeLog } from '../lib.js';
import { canManage, hashPassword } from '../auth.js';
import { uploader, publicPath, removeUpload } from '../upload.js';

const router = Router();
const upload = uploader('partners');

// Hamkorlar va ular bilan hisob-kitob — sotuv menejeriga umuman ko'rinmaydi
router.use(canManage);

/**
 * owed      — kompaniya orqali sotilganlarning olish narxi (hamkorga to'lanishi kerak)
 * paid      — hamkorga shu paytgacha to'langan summa
 * remaining — qolgan qarz
 *
 * `self_sold = 1` — hamkor mahsulotni o'z kanali orqali sotgan. Kompaniya
 * bunday mahsulot uchun pul qarzdor emas va undan foyda ham ko'rmaydi,
 * shuning uchun u owed va total_profit hisobidan chiqarib tashlanadi.
 */
const PARTNER_STATS = `
  SELECT p.*,
         COALESCE(pa.products_count, 0)  AS products_count,
         COALESCE(pa.in_stock, 0)        AS in_stock,
         COALESCE(pa.sold_count, 0)      AS sold_count,
         COALESCE(pa.self_sold_count, 0) AS self_sold_count,
         COALESCE(pa.owed, 0)            AS owed,
         COALESCE(pa.total_profit, 0)    AS total_profit,
         COALESCE(pp.paid, 0)            AS paid,
         GREATEST(COALESCE(pa.owed, 0) - COALESCE(pp.paid, 0), 0) AS remaining,
         DATE_FORMAT(p.joined_date, '%d.%m.%Y') AS joined_uz
  FROM partners p
  LEFT JOIN (
    SELECT partner_id,
           COUNT(*)                        AS products_count,
           SUM(status = 'Sotuvda')         AS in_stock,
           SUM(status = 'Sotildi')         AS sold_count,
           SUM(self_sold = 1)              AS self_sold_count,
           SUM(CASE WHEN status = 'Sotildi' AND self_sold = 0 THEN buy_price ELSE 0 END) AS owed,
           SUM(CASE WHEN status = 'Sotildi' AND self_sold = 0 THEN price - buy_price ELSE 0 END) AS total_profit
    FROM products WHERE partner_id IS NOT NULL GROUP BY partner_id
  ) pa ON pa.partner_id = p.id
  LEFT JOIN (
    SELECT partner_id, SUM(amount) AS paid FROM partner_payments GROUP BY partner_id
  ) pp ON pp.partner_id = p.id`;

router.get('/', wrap(async (_req, res) => {
  const partners = await q(`${PARTNER_STATS} ORDER BY p.name`);
  res.json({ success: true, partners: partners.map(({ password, ...rest }) => rest) });
}));

router.get('/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const partner = await one(`${PARTNER_STATS} WHERE p.id = ? LIMIT 1`, [id]);
  if (!partner) fail('Hamkor topilmadi', 404);
  delete partner.password;

  const [products, payments] = await Promise.all([
    q(`SELECT p.*, (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS image
       FROM products p WHERE p.partner_id = ? ORDER BY p.created_at DESC`, [id]),
    q(`SELECT *, DATE_FORMAT(created_at, '%d.%m.%Y %H:%i') AS created_uz
       FROM partner_payments WHERE partner_id = ? ORDER BY created_at DESC`, [id]),
  ]);
  res.json({ success: true, partner: { ...partner, products, payments } });
}));

router.post('/',  upload.single('logo'), wrap(async (req, res) => {
  const b = req.body;
  const name = required(b.name, 'Hamkor nomi');
  const username = (b.username ?? '').trim();

  if (username) {
    const dup = await one('SELECT id FROM partners WHERE LOWER(username) = LOWER(?) LIMIT 1', [username]);
    if (dup) fail('Bu login allaqachon band');
  }

  const r = await exec(
    `INSERT INTO partners (name, phone, addr, role, status, username, password, color, logo_path, joined_date)
     VALUES (?,?,?,?,?,?,?,?,?,NOW())`,
    [
      name, b.phone ?? '', b.addr ?? '',
      ['Hamkor', 'Agent', 'Ulgurji'].includes(b.role) ? b.role : 'Hamkor',
      b.status === 'Nofaol' ? 'Nofaol' : 'Faol',
      // `username` UNIQUE — loginsiz hamkorlar uchun bo'sh satr emas, NULL
      // yozamiz, aks holda ikkinchisi "duplicate key" bilan qulaydi
      username || null,
      b.password ? hashPassword(b.password) : '',
      b.color ?? '#6366f1',
      req.file ? publicPath('partners', req.file.filename) : '',
    ],
  );
  await writeLog(req, "Hamkor qo'shdi", 'partner', r.insertId, name);
  res.json({ success: true, id: r.insertId, message: "Hamkor qo'shildi" });
}));

router.put('/:id',  upload.single('logo'), wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const current = await one('SELECT * FROM partners WHERE id = ? LIMIT 1', [id]);
  if (!current) fail('Hamkor topilmadi', 404);

  if (req.body.username) {
    const dup = await one(
      'SELECT id FROM partners WHERE LOWER(username) = LOWER(?) AND id <> ? LIMIT 1',
      [req.body.username.trim(), id],
    );
    if (dup) fail('Bu login allaqachon band');
  }

  const { sets, vals } = buildUpdate(req.body, {
    name: 's', phone: 's', addr: 's', role: 's', status: 's', color: 's',
  });
  // Login alohida: tozalanganda bo'sh satr emas, NULL bo'lishi kerak
  if (req.body.username !== undefined) {
    sets.push('`username` = ?');
    vals.push(String(req.body.username).trim() || null);
  }
  if (req.body.password) {
    sets.push('`password` = ?');
    vals.push(hashPassword(req.body.password));
  }
  if (req.file) {
    sets.push('`logo_path` = ?');
    vals.push(publicPath('partners', req.file.filename));
  }
  if (!sets.length) fail("Hech qanday o'zgarish kiritilmadi");

  await exec(`UPDATE partners SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
  if (req.file && current.logo_path) removeUpload(current.logo_path);

  await writeLog(req, 'Hamkorni tahrirladi', 'partner', id);
  res.json({ success: true, message: "Hamkor ma'lumotlari yangilandi" });
}));

router.delete('/:id',  wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const partner = await one('SELECT logo_path FROM partners WHERE id = ? LIMIT 1', [id]);
  if (!partner) fail('Hamkor topilmadi', 404);

  // Mahsulotlar FK ON DELETE SET NULL bilan saqlanib qoladi
  await exec('DELETE FROM partners WHERE id = ?', [id]);
  removeUpload(partner.logo_path);
  await writeLog(req, "Hamkorni o'chirdi", 'partner', id);
  res.json({ success: true, message: "Hamkor o'chirildi" });
}));

// ── Hamkorga to'lovlar ────────────────────────────────────────────

router.get('/payments/all', wrap(async (_req, res) => {
  const payments = await q(
    `SELECT pp.*, p.name AS partner_name, a.name AS admin_name,
            DATE_FORMAT(pp.created_at, '%d.%m.%Y %H:%i') AS created_uz
     FROM partner_payments pp
     LEFT JOIN partners p ON p.id = pp.partner_id
     LEFT JOIN admins   a ON a.id = pp.admin_id
     ORDER BY pp.created_at DESC LIMIT 300`,
  );
  res.json({ success: true, payments });
}));

router.post('/payments',  wrap(async (req, res) => {
  const partnerId = toInt(req.body.partner_id);
  const amount = toNum(req.body.amount);
  if (!partnerId) fail('Hamkorni tanlang');
  if (amount <= 0) fail("To'lov summasi noldan katta bo'lishi kerak");

  const partner = await one('SELECT id, name FROM partners WHERE id = ? LIMIT 1', [partnerId]);
  if (!partner) fail('Hamkor topilmadi', 404);

  const totals = await one(
    `SELECT
      (SELECT COALESCE(SUM(buy_price), 0) FROM products
        WHERE partner_id = ? AND status = 'Sotildi' AND self_sold = 0) AS owed,
      (SELECT COALESCE(SUM(amount), 0) FROM partner_payments WHERE partner_id = ?) AS paid`,
    [partnerId, partnerId],
  );
  const remaining = Math.max(0, Number(totals.owed) - Number(totals.paid));
  if (amount > remaining + 0.01) {
    fail(`To'lov summasi qolgan qarzdan (${remaining.toFixed(2)} $) oshib ketdi`);
  }

  const r = await exec(
    'INSERT INTO partner_payments (partner_id, amount, pay_type, note, admin_id) VALUES (?,?,?,?,?)',
    [partnerId, amount, 'Naqd', req.body.note ?? '', req.user.id],
  );
  await writeLog(req, "Hamkorga to'lov qildi", 'payment', r.insertId, `${partner.name}: ${amount}$`);

  res.json({
    success: true, id: r.insertId,
    owed: Number(totals.owed), paid: Number(totals.paid) + amount,
    remaining: remaining - amount,
    message: "To'lov saqlandi",
  });
}));

export default router;
