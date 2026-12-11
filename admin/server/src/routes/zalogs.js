import { Router } from 'express';
import { q, tx } from '../db.js';
import { wrap, fail, writeLog, setProductStatus, recordEvent } from '../lib.js';
import { canSell } from '../auth.js';

const router = Router();

const SELECT_ZALOG = `
  SELECT z.*,
         o.status AS order_status, o.price AS order_price, o.currency,
         c.name AS client_name, c.phone AS client_phone,
         p.name AS prod_name, p.emoji AS prod_emoji, p.category AS prod_cat,
         (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS prod_image,
         pt.name AS partner_name, pt.color AS partner_color,
         TIMESTAMPDIFF(SECOND, z.created_at, NOW()) AS elapsed_secs,
         86400 - TIMESTAMPDIFF(SECOND, z.created_at, NOW()) AS remaining_secs,
         DATE_FORMAT(z.created_at, '%d.%m.%Y %H:%i') AS created_uz
  FROM zalogs z
  LEFT JOIN orders   o  ON z.order_id   = o.id
  LEFT JOIN clients  c  ON z.client_id  = c.id
  LEFT JOIN products p  ON z.product_id = p.id
  LEFT JOIN partners pt ON p.partner_id = pt.id`;

/** Kutilayotgan zaloglar + umumiy ko'rsatkichlar */
router.get('/', wrap(async (_req, res) => {
  const zalogs = await q(`${SELECT_ZALOG} WHERE z.status = 'Kutilmoqda' ORDER BY z.created_at ASC`);

  const stats = zalogs.reduce(
    (acc, z) => {
      acc.total_zalog += Number(z.zalog_sum);
      acc.total_remain += Number(z.remaining_sum);
      if (Number(z.remaining_secs) <= 0) acc.over24 += 1;
      return acc;
    },
    { total_zalog: 0, total_remain: 0, over24: 0 },
  );

  res.json({
    success: true,
    zalogs,
    stats: { ...stats, total: zalogs.length, under24: zalogs.length - stats.over24 },
  });
}));

/** Yakunlangan va bekor qilingan zaloglar tarixi */
router.get('/history', wrap(async (_req, res) => {
  const zalogs = await q(
    `${SELECT_ZALOG} WHERE z.status IN ('Yakunlandi','Bekor qilindi')
     ORDER BY z.created_at DESC LIMIT 200`,
  );
  res.json({ success: true, zalogs });
}));

/** Zalogni yakunlash yoki bekor qilish — buyurtma va mahsulot bilan birga */
async function resolve(req, orderId, done) {
  return tx(async (conn) => {
    const [[zalog]] = await conn.query(
      'SELECT * FROM zalogs WHERE order_id = ? AND status = ? LIMIT 1 FOR UPDATE',
      [orderId, 'Kutilmoqda'],
    );
    if (!zalog) fail('Faol zalog topilmadi', 404);

    const orderStatus = done ? 'Sotildi' : 'Bekor qilindi';
    await conn.query('UPDATE zalogs SET status = ? WHERE id = ?', [
      done ? 'Yakunlandi' : 'Bekor qilindi', zalog.id,
    ]);
    await conn.query('UPDATE orders SET status = ?, remaining_sum = ? WHERE id = ?', [
      orderStatus, done ? 0 : zalog.remaining_sum, orderId,
    ]);
    const productStatus = done ? 'Sotildi' : 'Sotuvda';
    await setProductStatus(conn, zalog.product_id, productStatus);

    const [[product]] = await conn.query(
      'SELECT name, partner_id FROM products WHERE id = ? LIMIT 1',
      [zalog.product_id],
    );
    await recordEvent(conn, {
      productId: zalog.product_id, partnerId: product?.partner_id, status: productStatus,
      adminId: req.user?.id ?? null, detail: product?.name,
    });
  });
}

router.post('/:orderId/complete', canSell, wrap(async (req, res) => {
  await resolve(req, req.params.orderId, true);
  await writeLog(req, 'Zalogni yakunladi', 'zalog', req.params.orderId);
  res.json({ success: true, message: 'Zalog yakunlandi — mahsulot sotildi' });
}));

router.post('/:orderId/cancel', canSell, wrap(async (req, res) => {
  await resolve(req, req.params.orderId, false);
  await writeLog(req, 'Zalogni bekor qildi', 'zalog', req.params.orderId);
  res.json({ success: true, message: 'Zalog bekor qilindi — mahsulot sotuvga qaytdi' });
}));

export default router;
