import { Router } from 'express';
import { q, one, exec, tx } from '../db.js';
import {
  wrap, fail, required, toInt, toNum, toIntOrNull, buildUpdate, generateProductId,
  writeLog, setProductStatus, recordEvent,
} from '../lib.js';
import { canManage, seesProfit } from '../auth.js';
import { uploader, publicPath, removeUpload } from '../upload.js';

const router = Router();
const upload = uploader('products');

const STATUSES = ['Sotuvda', 'Band qilingan', 'Sotildi'];
const CURRENCIES = ['USD', 'UZS'];

/** Valyuta ENUM ustun — ro'yxatdan tashqari qiymat bazani xato bilan to'xtatadi */
const asCurrency = (v) => (CURRENCIES.includes(v) ? v : 'USD');

// Mahsulot ustunlari va ularning turlari — buildUpdate va INSERT uchun yagona manba
const FIELDS = {
  category: 's', emoji: 's', name: 's', condition: 's',
  battery: 'i?', cycle: 'i?', buy_price: 'd', price: 'd', currency: 's',
  region: 's', imei: 's', serial: 's', screen: 's', body: 's',
  box: 'b', verified: 'b', sim: 's', face_id: 's', touch_id: 's',
  buttons: 's', buttons_note: 's', camera: 's', camera_note: 's',
  true_tone: 's', speaker: 's', speaker_note: 's', keyboard: 's',
  ports: 's', ports_note: 's', charger: 's',
  partner_id: 'i', status: 's', note: 's', description: 's',
};

/**
 * Tahrirlashda ishlatiladigan maydonlar — `status` dan tashqari hammasi.
 *
 * Holatni oddiy `UPDATE ... SET status = ?` bilan o'zgartirib bo'lmaydi:
 * u `sold_at` va voqealar tasmasi bilan birga yangilanishi shart, aks holda
 * hisob-kitobdagi sana filtri buziladi va hamkorga bildirishnoma bormaydi.
 * Shuning uchun PUT ichida holat alohida, `setProductStatus()` orqali yuriladi.
 */
const { status: _statusHandledSeparately, ...EDITABLE } = FIELDS;

/** GET /products — filtr, qidiruv va sahifalash */
router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(200, Math.max(1, toInt(req.query.limit, 50)));
  const offset = (page - 1) * limit;

  const where = [];
  const params = [];
  if (req.query.category) { where.push('p.category = ?'); params.push(req.query.category); }
  if (req.query.status) { where.push('p.status = ?'); params.push(req.query.status); }
  if (req.query.partner_id) { where.push('p.partner_id = ?'); params.push(toInt(req.query.partner_id)); }
  if (req.query.q) {
    const s = `%${req.query.q}%`;
    where.push('(p.name LIKE ? OR p.id LIKE ? OR p.imei LIKE ? OR p.serial LIKE ?)');
    params.push(s, s, s, s);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ c: total }] = await q(`SELECT COUNT(*) AS c FROM products p ${w}`, params);

  const rows = await q(
    `SELECT p.*, pt.name AS partner_name, pt.color AS partner_color,
            GROUP_CONCAT(pi.path ORDER BY pi.is_main DESC, pi.sort_order SEPARATOR '|') AS images,
            DATE_FORMAT(p.created_at, '%d.%m.%Y %H:%i') AS created_uz
     FROM products p
     LEFT JOIN partners pt ON p.partner_id = pt.id
     LEFT JOIN product_images pi ON pi.product_id = p.id
     ${w}
     GROUP BY p.id
     ORDER BY p.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  // Sotuv menejeri foydani ko'rmasligi kerak — `buy_price` javobdan
  // butunlay olib tashlanadi, ya'ni uni brauzerdan ham topib bo'lmaydi
  const hideCost = !seesProfit(req);

  res.json({
    success: true,
    products: rows.map(({ buy_price, ...r }) => ({
      ...r,
      ...(hideCost ? {} : { buy_price }),
      images: r.images ? r.images.split('|') : [],
    })),
    total: Number(total), page, limit,
  });
}));

/** GET /products/:id — rasmlari bilan bitta mahsulot */
router.get('/:id', wrap(async (req, res) => {
  const product = await one(
    `SELECT p.*, pt.name AS partner_name, pt.color AS partner_color
     FROM products p LEFT JOIN partners pt ON p.partner_id = pt.id
     WHERE p.id = ? LIMIT 1`,
    [req.params.id],
  );
  if (!product) fail('Mahsulot topilmadi', 404);
  if (!seesProfit(req)) delete product.buy_price;
  product.images = await q(
    'SELECT id, path, is_main, sort_order FROM product_images WHERE product_id = ? ORDER BY is_main DESC, sort_order',
    [req.params.id],
  );
  res.json({ success: true, product });
}));

router.post('/', canManage, upload.array('images', 10), wrap(async (req, res) => {
  const b = req.body;
  required(b.name, 'Mahsulot nomi');
  required(b.category, 'Kategoriya');
  required(b.partner_id, 'Hamkor');
  if (b.price === undefined || b.price === '') fail('Narx kiritilishi shart');

  const id = await generateProductId(b.category);
  const status = STATUSES.includes(b.status) ? b.status : 'Sotuvda';
  const cols = Object.keys(FIELDS);
  const values = cols.map((k) => {
    const cast = FIELDS[k];
    const raw = b[k];
    if (cast === 'i?') return toIntOrNull(raw);
    if (cast === 'i') return toInt(raw);
    if (cast === 'd') return toNum(raw);
    if (cast === 'b') return raw === '1' || raw === 1 || raw === true || raw === 'true' ? 1 : 0;
    if (k === 'currency') return asCurrency(raw);
    if (k === 'emoji') return raw || '📱';
    // `condition` ataylab to'ldirilmaydi: formada tanlanmagan bo'lsa bo'sh
    // qoladi. Avval bu yerda `|| 'A+'` turardi — hech kim tekshirmagan
    // qurilmaga "A+" yozib qo'yish mijozga noto'g'ri va'da bo'lardi
    if (k === 'status') return status;
    if (k === 'serial') return raw || b.imei || '';
    return raw ?? '';
  });

  await exec(
    `INSERT INTO products (id, ${cols.map((c) => `\`${c}\``).join(', ')})
     VALUES (?, ${cols.map(() => '?').join(', ')})`,
    [id, ...values],
  );

  // Darhol "Sotildi" holatida qo'shilsa sotilgan sana ham yozilishi kerak —
  // aks holda mahsulot hisob-kitobning sana filtriga umuman tushmaydi
  if (status === 'Sotildi') await setProductStatus(null, id, status);

  const files = req.files ?? [];
  if (files.length) {
    await exec(
      `INSERT INTO product_images (product_id, path, is_main, sort_order) VALUES ${files.map(() => '(?,?,?,?)').join(',')}`,
      files.flatMap((f, i) => [id, publicPath('products', f.filename), i === 0 ? 1 : 0, i]),
    );
  }

  await writeLog(req, "Mahsulot qo'shdi", 'product', id, b.name);
  res.json({ success: true, id, message: "Mahsulot qo'shildi" });
}));

router.put('/:id', canManage, upload.array('images', 10), wrap(async (req, res) => {
  const { id } = req.params;
  const current = await one('SELECT id, status FROM products WHERE id = ? LIMIT 1', [id]);
  if (!current) fail('Mahsulot topilmadi', 404);

  // Holat alohida ishlanadi (yuqoridagi EDITABLE izohiga qarang)
  let nextStatus = null;
  if (req.body.status !== undefined) {
    nextStatus = String(req.body.status);
    if (!STATUSES.includes(nextStatus)) fail("Mahsulot holati noto'g'ri");
    if (nextStatus === current.status) nextStatus = null; // o'zgarish yo'q
  }

  // ENUM ustun — yaroqsiz qiymat kelsa so'rov butunlay yiqilardi
  const body = { ...req.body };
  if (body.currency !== undefined) body.currency = asCurrency(body.currency);

  const { sets, vals } = buildUpdate(body, EDITABLE);
  const files = req.files ?? [];
  // Tekshiruv yozishdan OLDIN: eski kod avval yozib, keyin xato qaytarardi
  if (!sets.length && !files.length && !nextStatus) fail("Hech qanday o'zgarish kiritilmadi");

  await tx(async (conn) => {
    if (sets.length) {
      await conn.query(`UPDATE products SET ${sets.join(', ')} WHERE id = ?`, [...vals, id]);
    }

    if (nextStatus) {
      await setProductStatus(conn, id, nextStatus);
      // Hamkor shu tahrirda almashtirilgan bo'lishi mumkin — yangi qatordan
      // o'qiymiz, shunda bildirishnoma to'g'ri hamkorga boradi
      const [[fresh]] = await conn.query(
        'SELECT name, partner_id FROM products WHERE id = ? LIMIT 1', [id],
      );
      await recordEvent(conn, {
        productId: id, partnerId: fresh?.partner_id, status: nextStatus,
        adminId: req.user.id, detail: fresh?.name,
      });
    }

    if (files.length) {
      const [[{ c }]] = await conn.query(
        'SELECT COUNT(*) AS c FROM product_images WHERE product_id = ?', [id],
      );
      const start = Number(c);
      await conn.query(
        `INSERT INTO product_images (product_id, path, is_main, sort_order) VALUES ${files.map(() => '(?,?,?,?)').join(',')}`,
        files.flatMap((f, i) => [
          id, publicPath('products', f.filename), start === 0 && i === 0 ? 1 : 0, start + i,
        ]),
      );
    }
  });

  await writeLog(req, 'Mahsulotni tahrirladi', 'product', id,
    nextStatus ? `${current.status} → ${nextStatus}` : '');
  res.json({ success: true, message: 'Mahsulot yangilandi' });
}));

/** Rasmni o'chirish — asosiy rasm o'chsa keyingisi asosiy bo'ladi */
router.delete('/:id/images/:imageId', canManage, wrap(async (req, res) => {
  const img = await one('SELECT * FROM product_images WHERE id = ? AND product_id = ?', [
    toInt(req.params.imageId), req.params.id,
  ]);
  if (!img) fail('Rasm topilmadi', 404);

  await exec('DELETE FROM product_images WHERE id = ?', [img.id]);
  removeUpload(img.path);

  if (img.is_main) {
    const next = await one(
      'SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order LIMIT 1',
      [req.params.id],
    );
    if (next) await exec('UPDATE product_images SET is_main = 1 WHERE id = ?', [next.id]);
  }
  res.json({ success: true, message: "Rasm o'chirildi" });
}));

/**
 * Asosiy rasmni almashtirish.
 *
 * Kartochkada, vitrinada va hamkor kabinetida aynan `is_main = 1` rasm
 * ko'rinadi. Avval buni faqat rasmlarni qaytadan yuklab o'zgartirish
 * mumkin edi — 10 ta rasmdan 5-chisini asosiy qilish uchun hammasini
 * qayta tartiblashga to'g'ri kelardi.
 */
router.put('/:id/images/:imageId/main', canManage, wrap(async (req, res) => {
  const { id } = req.params;
  const imageId = toInt(req.params.imageId);

  const img = await one(
    'SELECT id FROM product_images WHERE id = ? AND product_id = ? LIMIT 1',
    [imageId, id],
  );
  if (!img) fail('Rasm topilmadi', 404);

  // Bitta tranzaksiya — oradan uzilsa mahsulot asosiy rasmsiz qolmaydi
  await tx(async (conn) => {
    await conn.query('UPDATE product_images SET is_main = 0 WHERE product_id = ?', [id]);
    await conn.query('UPDATE product_images SET is_main = 1 WHERE id = ?', [imageId]);
  });

  await writeLog(req, "Asosiy rasmni o'zgartirdi", 'product', id);
  res.json({ success: true, message: "Asosiy rasm o'zgartirildi" });
}));

router.delete('/:id', canManage, wrap(async (req, res) => {
  const { id } = req.params;

  // Buyurtmasi bor mahsulotni o'chirish FK cheklovini buzadi — oldindan tekshiramiz
  const [{ c: used }] = await q('SELECT COUNT(*) AS c FROM orders WHERE product_id = ?', [id]);
  if (Number(used) > 0) {
    fail("Bu mahsulotga buyurtma bog'langan. Avval buyurtmalarni o'chiring yoki mahsulotni arxivlang");
  }

  const images = await q('SELECT path FROM product_images WHERE product_id = ?', [id]);
  await tx(async (conn) => {
    await conn.query('DELETE FROM product_images WHERE product_id = ?', [id]);
    const [r] = await conn.query('DELETE FROM products WHERE id = ?', [id]);
    if (!r.affectedRows) fail('Mahsulot topilmadi', 404);
  });
  images.forEach((i) => removeUpload(i.path));

  await writeLog(req, "Mahsulotni o'chirdi", 'product', id);
  res.json({ success: true, message: "Mahsulot o'chirildi" });
}));

export default router;
