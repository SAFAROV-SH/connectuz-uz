import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { q, one, exec, tx } from '../db.js';
import {
  wrap, fail, required, toInt, toNum, toIntOrNull, buildUpdate, writeLog, recordEvent,
} from '../lib.js';
import {
  verifyPassword, hashPassword, signPartnerToken,
  setPartnerCookie, clearPartnerCookie, clearAuthCookie, requirePartner,
} from '../auth.js';
import { uploader, publicPath, removeUpload } from '../upload.js';
import {
  SUB_PENDING, SUB_APPROVED, SUB_REJECTED, SUB_STATUSES, SUB_FIELDS,
  SUB_COLS_PARTNER, withImages,
} from '../submissions.js';

const router = Router();

/**
 * HAMKOR KABINETI
 *
 * Ikkita qat'iy qoida:
 *
 * 1. Har bir so'rov faqat `req.partner.id` ga tegishli qatorlarni qaytaradi —
 *    boshqa hamkorning mahsuloti yoki to'lovi hech qachon chiqmaydi.
 * 2. Mahsulot ustunlari qo'lda sanab o'tilgan, `SELECT p.*` ishlatilmaydi.
 *    Sotuv narxi (`price`) ataylab yuborilmaydi: `price - buy_price` —
 *    kompaniya foydasi, hamkor uni bilmasligi kerak. Hamkorga ko'rinadigan
 *    yagona summa — `buy_price`, ya'ni uning o'z ulushi (`payout`).
 *
 * Mijozlar, buyurtmalar, boshqa hamkorlar va umumiy statistika bu yerda yo'q.
 */

const SELLABLE = ['Sotuvda', 'Band qilingan', 'Sotildi'];
const CURRENCIES = ['USD', 'UZS'];

/** Valyuta ENUM ustun — ro'yxatdan tashqari qiymat so'rovni yiqitadi */
const asCurrency = (v) => (CURRENCIES.includes(v) ? v : 'USD');

const PRODUCT_COLS = `
  p.id, p.category, p.emoji, p.name, p.condition, p.battery, p.cycle,
  p.region, p.imei, p.serial, p.box, p.verified, p.status,
  p.self_sold, p.buy_price AS payout, p.currency, p.created_at, p.sold_at,
  DATE_FORMAT(p.created_at, '%d.%m.%Y') AS created_uz,
  DATE_FORMAT(p.sold_at, '%d.%m.%Y')    AS sold_uz,
  (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS image`;

/** `YYYY-MM-DD` ko'rinishidagi sana yoki null */
const asDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) ? String(v) : null);

const publicPartner = (p) => ({
  id: p.id, name: p.name, username: p.username, role: p.role,
  phone: p.phone, addr: p.addr, logo_path: p.logo_path, color: p.color,
  joined_date: p.joined_date ?? null,
});

/**
 * Hamkorning qarz holati.
 *
 * `accrued`   — kompaniya orqali sotilganlardan jami hisoblangan summa
 * `paid`      — shu paytgacha olingan to'lovlar
 * `remaining` — hamkor hali olishi kerak bo'lgan summa (to'liq to'langanda 0)
 *
 * `self_sold = 1` chiqarib tashlanadi: hamkor o'zi sotgan mahsulot uchun
 * kompaniya pul to'lamaydi.
 */
async function balanceOf(partnerId) {
  const row = await one(
    `SELECT
      (SELECT COALESCE(SUM(buy_price), 0) FROM products
        WHERE partner_id = ? AND status = 'Sotildi' AND self_sold = 0) AS accrued,
      (SELECT COALESCE(SUM(amount), 0) FROM partner_payments
        WHERE partner_id = ?) AS paid`,
    [partnerId, partnerId],
  );
  const accrued = Number(row.accrued);
  const paid = Number(row.paid);
  return { accrued, paid, remaining: Math.max(0, accrued - paid) };
}

// ── OCHIQ: KIRISH VA CHIQISH ─────────────────────────────────────

/** Parol tanlashga qarshi himoya: 15 daqiqada 10 urinish */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Juda ko'p urinish. 15 daqiqadan so'ng qayta urinib ko'ring." },
});

router.post('/auth/login', loginLimiter, wrap(async (req, res) => {
  const username = String(req.body.username ?? '').trim();
  const password = String(req.body.password ?? '');
  if (!username || !password) fail('Login va parolni kiriting');

  const partner = await one(
    'SELECT * FROM partners WHERE LOWER(username) = LOWER(?) LIMIT 1',
    [username],
  );

  // Bir xil xabar — login mavjudligini oshkor qilmaymiz
  if (!partner || !partner.password || !verifyPassword(password, partner.password)) {
    fail("Login yoki parol noto'g'ri", 401);
  }
  if (partner.status !== 'Faol') {
    fail('Kabinet vaqtincha yopilgan. Administratorga murojaat qiling', 403);
  }

  // Bitta brauzerda ikkita sessiya turmasin
  clearAuthCookie(res);
  setPartnerCookie(res, signPartnerToken(partner));
  await writeLog(req, 'Hamkor kabinetiga kirdi', 'partner', partner.id, partner.name);

  res.json({
    success: true, message: 'Kirish muvaffaqiyatli',
    kind: 'partner', user: publicPartner(partner),
  });
}));

router.post('/auth/logout', wrap(async (_req, res) => {
  clearPartnerCookie(res);
  res.json({ success: true, message: 'Kabinetdan chiqdingiz' });
}));

// ── BU CHIZIQDAN KEYIN — FAQAT FAOL HAMKOR ───────────────────────

/**
 * Token 12 soat yashaydi. Admin hamkorni shu oraliqda bloklab qo'ysa,
 * eski token bilan kirib turmasligi uchun holatni har so'rovda tekshiramiz.
 */
const activePartner = wrap(async (req, _res, next) => {
  const row = await one('SELECT * FROM partners WHERE id = ? LIMIT 1', [req.partner.id]);
  if (!row) fail('Hamkor topilmadi', 401);
  if (row.status !== 'Faol') fail('Kabinet vaqtincha yopilgan', 403);
  req.partnerRow = row;
  next();
});

router.use(requirePartner, activePartner);

router.get('/auth/me', wrap(async (req, res) => {
  res.json({ success: true, kind: 'partner', user: publicPartner(req.partnerRow) });
}));

router.post('/auth/change-password', wrap(async (req, res) => {
  const current = String(req.body.current_password ?? '');
  const next = String(req.body.new_password ?? '');
  if (next.length < 8) fail("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
  if (!verifyPassword(current, req.partnerRow.password)) fail("Joriy parol noto'g'ri");

  await exec('UPDATE partners SET password = ? WHERE id = ?', [
    hashPassword(next), req.partner.id,
  ]);
  await writeLog(req, "Hamkor parolini o'zgartirdi", 'partner', req.partner.id, req.partnerRow.name);
  res.json({ success: true, message: 'Parol yangilandi' });
}));

// ── KABINET MA'LUMOTLARI ─────────────────────────────────────────

/** Bosh sahifa: mahsulot sanoqlari + hisob-kitob + oxirgi sotilganlar */
router.get('/summary', wrap(async (req, res) => {
  const id = req.partner.id;

  const [counts, balance, recentSold, queue] = await Promise.all([
    one(
      `SELECT COUNT(*) AS products_count,
              COALESCE(SUM(status = 'Sotuvda'), 0)       AS in_stock,
              COALESCE(SUM(status = 'Band qilingan'), 0) AS reserved,
              COALESCE(SUM(status = 'Sotildi'), 0)       AS sold_count,
              COALESCE(SUM(self_sold = 1), 0)            AS self_sold_count,
              COALESCE(SUM(CASE WHEN status <> 'Sotildi' THEN buy_price ELSE 0 END), 0) AS stock_value
       FROM products WHERE partner_id = ?`,
      [id],
    ),
    balanceOf(id),
    q(
      `SELECT ${PRODUCT_COLS} FROM products p
       WHERE p.partner_id = ? AND p.status = 'Sotildi'
       ORDER BY p.sold_at IS NULL, p.sold_at DESC, p.created_at DESC LIMIT 5`,
      [id],
    ),
    // Tasdiq kutayotgan arizalar — bosh sahifada ko'rinib tursin
    one(
      `SELECT COALESCE(SUM(status = 'Kutilmoqda'), 0) AS pending,
              COALESCE(SUM(status = 'Rad etildi'), 0) AS rejected
       FROM partner_submissions WHERE partner_id = ?`,
      [id],
    ),
  ]);

  res.json({
    success: true,
    summary: {
      products_count: Number(counts.products_count),
      in_stock: Number(counts.in_stock),
      reserved: Number(counts.reserved),
      sold_count: Number(counts.sold_count),
      self_sold_count: Number(counts.self_sold_count),
      stock_value: Number(counts.stock_value),
      pending_subs: Number(queue.pending),
      rejected_subs: Number(queue.rejected),
      ...balance,
    },
    recentSold,
  });
}));

// ── HAMKORNING O'Z SOTUVI ────────────────────────────────────────

/**
 * Hamkor mahsulotni o'z kanali orqali sotgan bo'lsa shu yerda belgilaydi.
 *
 * Faqat "Sotuvda" turgan mahsulotni belgilash mumkin: "Band qilingan"
 * bo'lsa kompaniyada mijoz kutayotgan bo'ladi, uni hamkor bir tomonlama
 * uzib yubormasligi kerak.
 */
router.post('/products/:id/sold', wrap(async (req, res) => {
  const id = String(req.params.id);
  const product = await one(
    'SELECT id, name, status, self_sold FROM products WHERE id = ? AND partner_id = ? LIMIT 1',
    [id, req.partner.id],
  );
  if (!product) fail('Mahsulot topilmadi', 404);
  if (product.status === 'Band qilingan') {
    fail('Bu mahsulot kompaniyada band qilingan — avval administrator bilan bog\'laning');
  }
  if (product.status === 'Sotildi') fail('Bu mahsulot allaqachon sotilgan');

  const r = await exec(
    `UPDATE products SET status = 'Sotildi', self_sold = 1, sold_at = NOW()
     WHERE id = ? AND partner_id = ? AND status = 'Sotuvda'`,
    [id, req.partner.id],
  );
  if (!r.affectedRows) fail('Mahsulot holati o‘zgarib ketdi, sahifani yangilang');

  await recordEvent(null, {
    productId: id, partnerId: req.partner.id, status: 'Sotildi',
    source: 'partner', detail: product.name,
  });
  await writeLog(req, "Hamkor o'zi sotdi", 'product', id, `${req.partnerRow.name}: ${product.name}`);
  res.json({ success: true, message: "Mahsulot \"Sotildi\" deb belgilandi" });
}));

/** O'z sotuvini qaytarish — kompaniya orqali sotilganga tegib bo'lmaydi */
router.post('/products/:id/unsold', wrap(async (req, res) => {
  const id = String(req.params.id);
  const product = await one(
    'SELECT id, name, status, self_sold FROM products WHERE id = ? AND partner_id = ? LIMIT 1',
    [id, req.partner.id],
  );
  if (!product) fail('Mahsulot topilmadi', 404);
  if (product.status !== 'Sotildi') fail('Bu mahsulot sotilgan holatda emas');
  if (!product.self_sold) {
    fail('Bu mahsulot kompaniya orqali sotilgan — uni faqat administrator qaytara oladi');
  }

  const r = await exec(
    `UPDATE products SET status = 'Sotuvda', self_sold = 0, sold_at = NULL
     WHERE id = ? AND partner_id = ? AND self_sold = 1`,
    [id, req.partner.id],
  );
  if (!r.affectedRows) fail('Mahsulot holati o‘zgarib ketdi, sahifani yangilang');

  await recordEvent(null, {
    productId: id, partnerId: req.partner.id, status: 'Sotuvda',
    source: 'partner', detail: product.name,
  });
  await writeLog(req, 'Hamkor sotuvni qaytardi', 'product', id, `${req.partnerRow.name}: ${product.name}`);
  res.json({ success: true, message: 'Mahsulot sotuvga qaytarildi' });
}));

/**
 * Bildirishnoma tasmasi. `after` berilmasa hech narsa qaytarmaydi — faqat
 * joriy kursorni beradi, shunda kabinet ochilganda eski voqealar to'satdan
 * bildirishnoma bo'lib yog'ilmaydi.
 */
router.get('/events', wrap(async (req, res) => {
  const after = toInt(req.query.after, 0);
  const [{ last }] = await q(
    'SELECT COALESCE(MAX(id), 0) AS last FROM product_events WHERE partner_id = ?',
    [req.partner.id],
  );

  let events = [];
  if (after > 0 && Number(last) > after) {
    events = await q(
      `SELECT e.id, e.product_id, e.status, e.source, e.detail,
              DATE_FORMAT(e.created_at, '%H:%i') AS time_uz,
              p.name AS prod_name, p.emoji AS prod_emoji
       FROM product_events e
       LEFT JOIN products p ON p.id = e.product_id
       WHERE e.partner_id = ? AND e.id > ?
       ORDER BY e.id ASC LIMIT 20`,
      [req.partner.id, after],
    );
  }
  res.json({ success: true, events, lastId: Number(last) });
}));

/** Mahsulotlarim — holat bo'yicha filtr, qidiruv va sahifalash */
router.get('/products', wrap(async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(60, Math.max(1, toInt(req.query.limit, 24)));
  const offset = (page - 1) * limit;

  const where = ['p.partner_id = ?'];
  const params = [req.partner.id];

  if (SELLABLE.includes(req.query.status)) {
    where.push('p.status = ?');
    params.push(req.query.status);
  }
  if (req.query.q) {
    const s = `%${req.query.q}%`;
    where.push('(p.name LIKE ? OR p.id LIKE ? OR p.imei LIKE ? OR p.serial LIKE ?)');
    params.push(s, s, s, s);
  }
  const w = `WHERE ${where.join(' AND ')}`;

  const [{ c: total }] = await q(`SELECT COUNT(*) AS c FROM products p ${w}`, params);
  const products = await q(
    `SELECT ${PRODUCT_COLS} FROM products p ${w}
     ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  res.json({ success: true, products, total: Number(total), page, limit });
}));

/**
 * Hisob-kitob.
 *
 * Umumiy qoldiq (`accrued` / `paid` / `remaining`) har doim to'liq tarix
 * bo'yicha hisoblanadi — bu haqiqiy qarz va sana filtri unga ta'sir qilmaydi.
 * `from` / `to` berilsa, qo'shimcha ravishda shu oraliqdagi ro'yxatlar va
 * ularning yig'indisi (`range`) qaytariladi.
 */
router.get('/payments', wrap(async (req, res) => {
  const id = req.partner.id;
  const from = asDate(req.query.from);
  const to = asDate(req.query.to);

  const payWhere = ['partner_id = ?'];
  const payParams = [id];
  const soldWhere = ['p.partner_id = ?', "p.status = 'Sotildi'"];
  const soldParams = [id];

  if (from) {
    payWhere.push('DATE(created_at) >= ?'); payParams.push(from);
    soldWhere.push('DATE(p.sold_at) >= ?'); soldParams.push(from);
  }
  if (to) {
    payWhere.push('DATE(created_at) <= ?'); payParams.push(to);
    soldWhere.push('DATE(p.sold_at) <= ?'); soldParams.push(to);
  }

  const [balance, payments, sold] = await Promise.all([
    balanceOf(id),
    // `admin_id` ataylab yuborilmaydi — bu ichki ma'lumot
    q(
      `SELECT id, amount, pay_type, note, created_at,
              DATE_FORMAT(created_at, '%d.%m.%Y %H:%i') AS created_uz
       FROM partner_payments WHERE ${payWhere.join(' AND ')}
       ORDER BY created_at DESC LIMIT 300`,
      payParams,
    ),
    q(
      `SELECT ${PRODUCT_COLS} FROM products p
       WHERE ${soldWhere.join(' AND ')}
       ORDER BY p.sold_at DESC LIMIT 300`,
      soldParams,
    ),
  ]);

  const sum = (rows, key) => rows.reduce((acc, r) => acc + Number(r[key] ?? 0), 0);

  res.json({
    success: true,
    ...balance,
    payments,
    sold,
    range: {
      from, to,
      active: Boolean(from || to),
      // Davr ichida o'zi sotgan mahsulotlar pul keltirmaydi — hisobga olinmaydi
      accrued: sum(sold.filter((s) => !s.self_sold), 'payout'),
      paid: sum(payments, 'amount'),
      sold_count: sold.length,
      payments_count: payments.length,
    },
  });
}));

// ── MAHSULOT QO'SHISH ARIZALARI ──────────────────────────────────
//
// Hamkor mahsulotni to'g'ridan-to'g'ri sotuvga qo'ya olmaydi: ariza
// `partner_submissions` ga tushadi va SuperAdmin tasdiqlagandagina
// `products` da haqiqiy mahsulot paydo bo'ladi.

const subUpload = uploader('products');
const MAX_IMAGES = 10;
/** Bir vaqtda ko'rib chiqilmagan arizalar chegarasi — navbat tiqilib qolmasin */
const MAX_PENDING = 50;

/** Ariza yaroqsiz bo'lsa multer allaqachon yozib ulgurgan fayllarni tozalash */
const dropFiles = (files) =>
  (files ?? []).forEach((f) => removeUpload(publicPath('products', f.filename)));

/** Faqat o'z arizasi — boshqa hamkorning yozuviga hech qachon tegib bo'lmaydi */
async function ownSubmission(partnerId, id) {
  const row = await one(
    'SELECT * FROM partner_submissions WHERE id = ? AND partner_id = ? LIMIT 1',
    [toInt(id), partnerId],
  );
  if (!row) fail('Ariza topilmadi', 404);
  return row;
}

/** Tasdiqlangan arizani hamkor o'zgartira olmaydi — u endi kompaniya mahsuloti */
function assertEditable(sub) {
  if (sub.status === SUB_APPROVED) {
    fail('Tasdiqlangan ariza tahrirlanmaydi — mahsulot allaqachon sotuvda');
  }
}

/**
 * IMEI takrorlanmasligini tekshiramiz: bir qurilma bazaga ikki marta
 * tushib qolsa hisob-kitob ham, vitrina ham buziladi.
 */
async function assertFreeImei(imei, exceptId = 0) {
  if (!imei) return;
  const inProducts = await one('SELECT id FROM products WHERE imei = ? LIMIT 1', [imei]);
  if (inProducts) fail('Bu IMEI bilan mahsulot bazada allaqachon bor');
  const inQueue = await one(
    `SELECT id FROM partner_submissions
     WHERE imei = ? AND status <> ? AND id <> ? LIMIT 1`,
    [imei, SUB_REJECTED, toInt(exceptId)],
  );
  if (inQueue) fail("Bu IMEI bo'yicha arizangiz allaqachon yuborilgan");
}

/** Kategoriya ro'yxatdagilardan bo'lishi shart — forma tanlovi shundan to'ladi */
async function assertCategory(name) {
  const row = await one('SELECT id FROM categories WHERE name = ? LIMIT 1', [name]);
  if (!row) fail('Bunday kategoriya mavjud emas');
}

/** Ariza formasi uchun kategoriyalar */
router.get('/categories', wrap(async (_req, res) => {
  const categories = await q(
    'SELECT id, name, icon, color FROM categories ORDER BY sort_order, id',
  );
  res.json({ success: true, categories });
}));

/** Arizalarim — holat bo'yicha filtr va sahifalash */
router.get('/submissions', wrap(async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(60, Math.max(1, toInt(req.query.limit, 24)));
  const offset = (page - 1) * limit;

  const where = ['s.partner_id = ?'];
  const params = [req.partner.id];
  if (SUB_STATUSES.includes(req.query.status)) {
    where.push('s.status = ?');
    params.push(req.query.status);
  }
  if (req.query.q) {
    const like = `%${req.query.q}%`;
    where.push('(s.name LIKE ? OR s.imei LIKE ? OR s.serial LIKE ?)');
    params.push(like, like, like);
  }
  const w = `WHERE ${where.join(' AND ')}`;

  const [{ c: total }] = await q(`SELECT COUNT(*) AS c FROM partner_submissions s ${w}`, params);
  const counts = await one(
    `SELECT COALESCE(SUM(status = ?), 0) AS pending,
            COALESCE(SUM(status = ?), 0) AS approved,
            COALESCE(SUM(status = ?), 0) AS rejected,
            COUNT(*) AS total
     FROM partner_submissions WHERE partner_id = ?`,
    [SUB_PENDING, SUB_APPROVED, SUB_REJECTED, req.partner.id],
  );
  const rows = await q(
    `SELECT ${SUB_COLS_PARTNER} FROM partner_submissions s ${w}
     ORDER BY s.created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  res.json({
    success: true,
    submissions: await withImages(rows),
    counts: {
      pending: Number(counts.pending), approved: Number(counts.approved),
      rejected: Number(counts.rejected), total: Number(counts.total),
    },
    total: Number(total), page, limit,
  });
}));

router.post('/submissions', subUpload.array('images', MAX_IMAGES), wrap(async (req, res) => {
  try {
    const b = req.body;
    const name = required(b.name, 'Mahsulot nomi');
    const category = required(b.category, 'Kategoriya');
    await assertCategory(category);

    const buyPrice = toNum(b.buy_price);
    if (buyPrice <= 0) fail("Narx noldan katta bo'lishi kerak");

    const imei = String(b.imei ?? '').trim();
    await assertFreeImei(imei);

    const [{ c: pending }] = await q(
      'SELECT COUNT(*) AS c FROM partner_submissions WHERE partner_id = ? AND status = ?',
      [req.partner.id, SUB_PENDING],
    );
    if (Number(pending) >= MAX_PENDING) {
      fail(`Ko'rib chiqilmagan arizalar soni ${MAX_PENDING} taga yetdi — avval ular tasdiqlansin`);
    }

    const cols = Object.keys(SUB_FIELDS);
    const values = cols.map((k) => {
      const cast = SUB_FIELDS[k];
      const raw = b[k];
      if (k === 'name') return name;
      if (k === 'category') return category;
      if (k === 'buy_price') return buyPrice;
      if (k === 'imei') return imei;
      if (cast === 'i?') return toIntOrNull(raw);
      if (cast === 'd') return toNum(raw);
      if (cast === 'b') return raw === '1' || raw === 1 || raw === true || raw === 'true' ? 1 : 0;
      if (k === 'currency') return asCurrency(raw);
      if (k === 'emoji') return raw || '📱';
      // `condition` ataylab to'ldirilmaydi — formada tanlanmagan bo'lsa
      // bo'sh qoladi (xodimlar panelidagi qoida bilan bir xil)
      if (k === 'serial') return raw || imei || '';
      return raw ?? '';
    });

    const files = req.files ?? [];
    const id = await tx(async (conn) => {
      const [ins] = await conn.query(
        `INSERT INTO partner_submissions (partner_id, ${cols.map((c) => `\`${c}\``).join(', ')})
         VALUES (?, ${cols.map(() => '?').join(', ')})`,
        [req.partner.id, ...values],
      );
      if (files.length) {
        await conn.query(
          `INSERT INTO partner_submission_images (submission_id, path, is_main, sort_order)
           VALUES ${files.map(() => '(?,?,?,?)').join(',')}`,
          files.flatMap((f, i) => [
            ins.insertId, publicPath('products', f.filename), i === 0 ? 1 : 0, i,
          ]),
        );
      }
      return ins.insertId;
    });

    await writeLog(req, "Hamkor mahsulot arizasi yubordi", 'submission', id,
      `${req.partnerRow.name}: ${name}`);
    res.json({
      success: true, id,
      message: "Ariza yuborildi — administrator ko'rib chiqqach mahsulot sotuvga qo'shiladi",
    });
  } catch (err) {
    dropFiles(req.files);
    throw err;
  }
}));

/**
 * Arizani tahrirlash. Rad etilgan ariza tuzatilgach yana navbatga qaytadi —
 * hamkor har safar yangi ariza ochishi shart emas.
 */
router.put('/submissions/:id', subUpload.array('images', MAX_IMAGES), wrap(async (req, res) => {
  try {
    const sub = await ownSubmission(req.partner.id, req.params.id);
    assertEditable(sub);

    const b = req.body;
    if (b.category !== undefined) await assertCategory(required(b.category, 'Kategoriya'));
    if (b.name !== undefined) required(b.name, 'Mahsulot nomi');
    if (b.buy_price !== undefined && toNum(b.buy_price) <= 0) {
      fail("Narx noldan katta bo'lishi kerak");
    }
    if (b.imei !== undefined) await assertFreeImei(String(b.imei).trim(), sub.id);

    const clean = { ...b };
    if (clean.currency !== undefined) clean.currency = asCurrency(clean.currency);
    const { sets, vals } = buildUpdate(clean, SUB_FIELDS);
    const files = req.files ?? [];
    if (!sets.length && !files.length) fail("Hech qanday o'zgarish kiritilmadi");

    const [{ c: existing }] = await q(
      'SELECT COUNT(*) AS c FROM partner_submission_images WHERE submission_id = ?',
      [sub.id],
    );
    const start = Number(existing);
    if (start + files.length > MAX_IMAGES) {
      fail(`Rasmlar soni ${MAX_IMAGES} tadan oshmasligi kerak`);
    }

    // Rad etilgani tahrirlansa qaytadan navbatga tushadi
    if (sub.status === SUB_REJECTED) {
      sets.push('`status` = ?', '`reject_reason` = ?', '`reviewed_by` = NULL', '`reviewed_at` = NULL');
      vals.push(SUB_PENDING, '');
    }

    await tx(async (conn) => {
      if (sets.length) {
        await conn.query(
          `UPDATE partner_submissions SET ${sets.join(', ')} WHERE id = ? AND partner_id = ?`,
          [...vals, sub.id, req.partner.id],
        );
      }
      if (files.length) {
        await conn.query(
          `INSERT INTO partner_submission_images (submission_id, path, is_main, sort_order)
           VALUES ${files.map(() => '(?,?,?,?)').join(',')}`,
          files.flatMap((f, i) => [
            sub.id, publicPath('products', f.filename), start === 0 && i === 0 ? 1 : 0, start + i,
          ]),
        );
      }
    });

    await writeLog(req, 'Hamkor arizasini tahrirladi', 'submission', sub.id, sub.name);
    res.json({
      success: true,
      message: sub.status === SUB_REJECTED
        ? "Ariza tuzatildi va qayta ko'rib chiqishga yuborildi"
        : 'Ariza yangilandi',
    });
  } catch (err) {
    dropFiles(req.files);
    throw err;
  }
}));

router.delete('/submissions/:id/images/:imageId', wrap(async (req, res) => {
  const sub = await ownSubmission(req.partner.id, req.params.id);
  assertEditable(sub);

  const img = await one(
    'SELECT * FROM partner_submission_images WHERE id = ? AND submission_id = ? LIMIT 1',
    [toInt(req.params.imageId), sub.id],
  );
  if (!img) fail('Rasm topilmadi', 404);

  await exec('DELETE FROM partner_submission_images WHERE id = ?', [img.id]);
  removeUpload(img.path);

  // Asosiy rasm o'chsa keyingisi asosiy bo'ladi
  if (img.is_main) {
    const next = await one(
      'SELECT id FROM partner_submission_images WHERE submission_id = ? ORDER BY sort_order, id LIMIT 1',
      [sub.id],
    );
    if (next) await exec('UPDATE partner_submission_images SET is_main = 1 WHERE id = ?', [next.id]);
  }
  res.json({ success: true, message: "Rasm o'chirildi" });
}));

/**
 * Asosiy rasmni almashtirish.
 *
 * Ariza tasdiqlanganda rasmlar `is_main DESC, sort_order` bo'yicha ko'chadi,
 * ya'ni bu yerda tanlangan asosiy rasm mahsulotda ham asosiy bo'lib qoladi.
 */
router.put('/submissions/:id/images/:imageId/main', wrap(async (req, res) => {
  const sub = await ownSubmission(req.partner.id, req.params.id);
  assertEditable(sub);

  const img = await one(
    'SELECT id FROM partner_submission_images WHERE id = ? AND submission_id = ? LIMIT 1',
    [toInt(req.params.imageId), sub.id],
  );
  if (!img) fail('Rasm topilmadi', 404);

  await tx(async (conn) => {
    await conn.query(
      'UPDATE partner_submission_images SET is_main = 0 WHERE submission_id = ?', [sub.id],
    );
    await conn.query(
      'UPDATE partner_submission_images SET is_main = 1 WHERE id = ?', [img.id],
    );
  });

  res.json({ success: true, message: "Asosiy rasm o'zgartirildi" });
}));

router.delete('/submissions/:id', wrap(async (req, res) => {
  const sub = await ownSubmission(req.partner.id, req.params.id);
  assertEditable(sub);

  const imgs = await q(
    'SELECT path FROM partner_submission_images WHERE submission_id = ?', [sub.id],
  );
  await exec('DELETE FROM partner_submissions WHERE id = ? AND partner_id = ?', [
    sub.id, req.partner.id,
  ]);
  imgs.forEach((i) => removeUpload(i.path));

  await writeLog(req, "Hamkor arizasini o'chirdi", 'submission', sub.id, sub.name);
  res.json({ success: true, message: "Ariza o'chirildi" });
}));

export default router;
