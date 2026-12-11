import { Router } from 'express';
import { q, one, exec, tx } from '../db.js';
import {
  wrap, fail, toInt, toNum, generateProductId, writeLog, recordEvent,
} from '../lib.js';
import { canManage } from '../auth.js';
import { removeUpload } from '../upload.js';
import {
  SUB_PENDING, SUB_APPROVED, SUB_REJECTED, SUB_STATUSES,
  COPIED_TO_PRODUCT, SUB_COLS_ADMIN, SUB_JOIN_ADMIN, withImages,
} from '../submissions.js';

/**
 * HAMKOR MAHSULOTLARI — moderatsiya
 *
 * Butun marshrut `canManage`: hamkor qo'shgan mahsulot vitrinaga tushishidan
 * oldin uni SuperAdmin yoki Admin ko'rib chiqadi. Sotuv menejeri bu
 * navbatni umuman ko'rmaydi.
 *
 * Tasdiqlash — yagona tranzaksiya: mahsulot yaratiladi, rasm qatorlari
 * ko'chiriladi va ariza yopiladi. Oradan uzilsa hech biri qolmaydi, ya'ni
 * "mahsulot yaratildi-yu ariza hamon kutilmoqda" holati bo'lishi mumkin emas.
 */

const router = Router();
router.use(canManage);

const LIST_LIMIT_MAX = 100;

/** Yorliqlardagi sanoqlar — bitta arzon so'rov */
const countsQuery = () => one(
  `SELECT
     COALESCE(SUM(status = ?), 0) AS pending,
     COALESCE(SUM(status = ?), 0) AS approved,
     COALESCE(SUM(status = ?), 0) AS rejected,
     COUNT(*)                     AS total
   FROM partner_submissions`,
  [SUB_PENDING, SUB_APPROVED, SUB_REJECTED],
);

const asCounts = (r) => ({
  pending: Number(r.pending), approved: Number(r.approved),
  rejected: Number(r.rejected), total: Number(r.total),
});

/** Yon menyudagi qizil sanoq shu yerdan o'qiladi — yengil bo'lishi kerak */
router.get('/counts', wrap(async (_req, res) => {
  res.json({ success: true, counts: asCounts(await countsQuery()) });
}));

router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(LIST_LIMIT_MAX, Math.max(1, toInt(req.query.limit, 24)));
  const offset = (page - 1) * limit;

  const where = [];
  const params = [];
  if (SUB_STATUSES.includes(req.query.status)) {
    where.push('s.status = ?');
    params.push(req.query.status);
  }
  if (req.query.partner_id) {
    where.push('s.partner_id = ?');
    params.push(toInt(req.query.partner_id));
  }
  if (req.query.q) {
    const like = `%${req.query.q}%`;
    where.push('(s.name LIKE ? OR s.imei LIKE ? OR s.serial LIKE ? OR p.name LIKE ?)');
    params.push(like, like, like, like);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ c: total }] = await q(
    `SELECT COUNT(*) AS c FROM partner_submissions s
     LEFT JOIN partners p ON p.id = s.partner_id ${w}`,
    params,
  );
  const rows = await q(
    `SELECT ${SUB_COLS_ADMIN} ${SUB_JOIN_ADMIN} ${w}
     ORDER BY s.status = '${SUB_PENDING}' DESC, s.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  res.json({
    success: true,
    submissions: await withImages(rows),
    counts: asCounts(await countsQuery()),
    total: Number(total), page, limit,
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const row = await one(
    `SELECT ${SUB_COLS_ADMIN} ${SUB_JOIN_ADMIN} WHERE s.id = ? LIMIT 1`,
    [toInt(req.params.id)],
  );
  if (!row) fail('Ariza topilmadi', 404);
  const [submission] = await withImages([row]);
  res.json({ success: true, submission });
}));

/**
 * TASDIQLASH — arizadan haqiqiy mahsulot yaratadi.
 *
 * `price` majburiy: hamkor faqat o'z ulushini (`buy_price`) so'raydi, sotuv
 * narxini kompaniya belgilaydi. `buy_price` ni admin kelishuvga qarab
 * to'g'rilashi mumkin — o'shanda hamkor bilan hisob-kitob shu yangi summadan
 * yuritiladi. `verified` — qurilmani xodim o'z ko'zi bilan tekshirganini
 * bildiruvchi kompaniya kafolati, shuning uchun u faqat shu yerda qo'yiladi.
 */
router.post('/:id/approve', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const price = toNum(req.body.price);
  if (price <= 0) fail("Sotish narxi noldan katta bo'lishi kerak");
  const verified = req.body.verified === true || req.body.verified === 1
    || req.body.verified === '1' ? 1 : 0;

  const hasOverride = req.body.buy_price !== undefined
    && req.body.buy_price !== null && req.body.buy_price !== '';
  const override = hasOverride ? toNum(req.body.buy_price) : null;
  if (hasOverride && override < 0) fail("Olish narxi manfiy bo'lishi mumkin emas");

  const result = await tx(async (conn) => {
    const [[sub]] = await conn.query(
      'SELECT * FROM partner_submissions WHERE id = ? LIMIT 1 FOR UPDATE',
      [id],
    );
    if (!sub) fail('Ariza topilmadi', 404);
    if (sub.status !== SUB_PENDING) fail(`Bu ariza allaqachon "${sub.status}" holatida`);

    const buyPrice = override ?? Number(sub.buy_price);
    if (buyPrice > price) fail("Olish narxi sotish narxidan katta bo'lmasligi kerak");

    const productId = await generateProductId(sub.category);
    const cols = [...COPIED_TO_PRODUCT, 'price', 'partner_id', 'status', 'verified'];
    const values = [
      ...COPIED_TO_PRODUCT.map((k) => (k === 'buy_price' ? buyPrice : sub[k])),
      price, sub.partner_id, 'Sotuvda', verified,
    ];

    await conn.query(
      `INSERT INTO products (id, ${cols.map((c) => `\`${c}\``).join(', ')})
       VALUES (?, ${cols.map(() => '?').join(', ')})`,
      [productId, ...values],
    );

    // Fayllar joyida qoladi — faqat qatorlar ko'chadi. `is_main` va tartib
    // qaytadan raqamlanadi, shunda mahsulotda aynan bitta asosiy rasm bo'ladi.
    const [imgs] = await conn.query(
      `SELECT path FROM partner_submission_images
       WHERE submission_id = ? ORDER BY is_main DESC, sort_order, id`,
      [id],
    );
    if (imgs.length) {
      await conn.query(
        `INSERT INTO product_images (product_id, path, is_main, sort_order)
         VALUES ${imgs.map(() => '(?,?,?,?)').join(',')}`,
        imgs.flatMap((im, i) => [productId, im.path, i === 0 ? 1 : 0, i]),
      );
    }

    await conn.query(
      `UPDATE partner_submissions
       SET status = ?, price = ?, buy_price = ?, product_id = ?,
           reviewed_by = ?, reviewed_at = NOW(), reject_reason = ''
       WHERE id = ?`,
      [SUB_APPROVED, price, buyPrice, productId, req.user.id, id],
    );

    // Hamkor natijani kabinetidagi bildirishnoma tasmasidan biladi
    await recordEvent(conn, {
      productId, partnerId: sub.partner_id, status: SUB_APPROVED,
      source: 'admin', adminId: req.user.id, detail: sub.name,
    });

    return { productId, name: sub.name, images: imgs.length };
  });

  await writeLog(req, 'Hamkor mahsulotini tasdiqladi', 'submission', id,
    `${result.name} → ${result.productId}`);
  res.json({
    success: true, product_id: result.productId,
    message: `Tasdiqlandi — ${result.productId} raqami bilan sotuvga qo'shildi`,
  });
}));

/**
 * RAD ETISH — sabab majburiy. Hamkor kabinetida aynan shu matnni ko'radi va
 * arizani tuzatib qayta yuborishi mumkin, shuning uchun sabab aniq bo'lsin.
 */
router.post('/:id/reject', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const reason = String(req.body.reason ?? '').trim();
  if (!reason) fail('Rad etish sababini yozing');

  const sub = await tx(async (conn) => {
    const [[row]] = await conn.query(
      'SELECT id, partner_id, name, status FROM partner_submissions WHERE id = ? LIMIT 1 FOR UPDATE',
      [id],
    );
    if (!row) fail('Ariza topilmadi', 404);
    if (row.status !== SUB_PENDING) fail(`Bu ariza allaqachon "${row.status}" holatida`);

    await conn.query(
      `UPDATE partner_submissions
       SET status = ?, reject_reason = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [SUB_REJECTED, reason.slice(0, 255), req.user.id, id],
    );

    // Rad etilgan arizada mahsulot yo'q — `product_id` bo'sh qoladi.
    // Tasma so'rovi LEFT JOIN qilgani uchun nom `detail` dan olinadi.
    await recordEvent(conn, {
      productId: '', partnerId: row.partner_id, status: SUB_REJECTED,
      source: 'admin', adminId: req.user.id, detail: row.name,
    });
    return row;
  });

  await writeLog(req, 'Hamkor mahsulotini rad etdi', 'submission', id, `${sub.name}: ${reason}`);
  res.json({ success: true, message: 'Ariza rad etildi' });
}));

/**
 * Arizani ro'yxatdan o'chirish.
 *
 * Tasdiqlangan arizaning rasm fayllari endi mahsulotga tegishli — ular
 * o'chirilmaydi, aks holda sotuvdagi mahsulot rasmsiz qolardi.
 */
router.delete('/:id', wrap(async (req, res) => {
  const id = toInt(req.params.id);
  const sub = await one('SELECT id, name, status FROM partner_submissions WHERE id = ? LIMIT 1', [id]);
  if (!sub) fail('Ariza topilmadi', 404);

  const imgs = sub.status === SUB_APPROVED
    ? []
    : await q('SELECT path FROM partner_submission_images WHERE submission_id = ?', [id]);

  await exec('DELETE FROM partner_submissions WHERE id = ?', [id]);
  imgs.forEach((i) => removeUpload(i.path));

  await writeLog(req, "Hamkor arizasini o'chirdi", 'submission', id, sub.name);
  res.json({ success: true, message: "Ariza o'chirildi" });
}));

export default router;
