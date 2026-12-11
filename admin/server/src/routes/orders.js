import { Router } from 'express';
import { q, one, tx } from '../db.js';
import {
  wrap, fail, required, toInt, toNum, generateOrderId, writeLog,
  setProductStatus, recordEvent,
} from '../lib.js';
import { canSell, seesProfit } from '../auth.js';

const router = Router();

const RESERVED = 'Band qilingan';
const SOLD = 'Sotildi';
const CANCELLED = 'Bekor qilindi';

/**
 * Buyurtma so'rovining umumiy qismi.
 * `withTimer` — band qilinganlar ro'yxatida 24 soatlik hisoblagich ustunlarini qo'shadi.
 */
const selectOrder = (withTimer = false) => `
  SELECT o.*,
         c.name  AS client_name,  c.phone AS client_phone,
         p.name  AS prod_name,    p.emoji AS prod_emoji, p.category AS prod_cat,
         p.buy_price AS prod_buy_price,
         (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS prod_image,
         pt.name AS partner_name, pt.color AS partner_color,
         s.name  AS seller_name,
         DATE_FORMAT(o.created_at, '%d.%m.%Y %H:%i') AS created_uz
         ${withTimer ? `,
         TIMESTAMPDIFF(SECOND, o.created_at, NOW()) AS elapsed_secs,
         86400 - TIMESTAMPDIFF(SECOND, o.created_at, NOW()) AS remaining_secs` : ''}
  FROM orders o
  LEFT JOIN clients  c  ON o.client_id  = c.id
  LEFT JOIN products p  ON o.product_id = p.id
  LEFT JOIN partners pt ON p.partner_id = pt.id
  LEFT JOIN admins   s  ON o.seller_id  = s.id`;

const SELECT_ORDER = selectOrder();

/**
 * Mahsulotning olish narxini javobdan olib tashlaydi.
 * Sotuv menejeri buyurtmani ko'radi, lekin undan foydani hisoblab
 * chiqara olmasligi kerak.
 */
const stripCost = (req, rows) => (seesProfit(req)
  ? rows
  : rows.map(({ prod_buy_price, ...r }) => r));

router.get('/', wrap(async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(200, Math.max(1, toInt(req.query.limit, 50)));
  const offset = (page - 1) * limit;

  const where = [];
  const params = [];
  if (req.query.status) { where.push('o.status = ?'); params.push(req.query.status); }
  if (req.query.date_from) { where.push('DATE(o.created_at) >= ?'); params.push(req.query.date_from); }
  if (req.query.date_to) { where.push('DATE(o.created_at) <= ?'); params.push(req.query.date_to); }
  if (req.query.q) {
    const s = `%${req.query.q}%`;
    where.push('(c.name LIKE ? OR c.phone LIKE ? OR o.id LIKE ? OR p.name LIKE ?)');
    params.push(s, s, s, s);
  }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ c: total }] = await q(
    `SELECT COUNT(*) AS c FROM orders o
     LEFT JOIN clients c ON o.client_id = c.id
     LEFT JOIN products p ON o.product_id = p.id ${w}`,
    params,
  );
  const orders = await q(
    `${SELECT_ORDER} ${w} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  res.json({ success: true, orders: stripCost(req, orders), total: Number(total), page, limit });
}));

/** Band qilingan buyurtmalar — 24 soatlik taymer bilan */
router.get('/reserved', wrap(async (req, res) => {
  const orders = await q(
    `${selectOrder(true)} WHERE o.status = ? ORDER BY o.created_at ASC`,
    [RESERVED],
  );
  res.json({ success: true, orders: stripCost(req, orders) });
}));

router.get('/:id', wrap(async (req, res) => {
  const order = await one(`${SELECT_ORDER} WHERE o.id = ? LIMIT 1`, [req.params.id]);
  if (!order) fail('Buyurtma topilmadi', 404);
  res.json({ success: true, order: stripCost(req, [order])[0] });
}));

router.post('/', canSell, wrap(async (req, res) => {
  const b = req.body;
  const productId = required(b.product_id, 'Mahsulot');
  const clientName = required(b.client_name, 'Mijoz ismi');
  const clientPhone = required(b.client_phone, 'Telefon raqami');
  const status = [RESERVED, SOLD].includes(b.status) ? b.status : RESERVED;
  const zalogSum = toNum(b.zalog_sum, 0);
  const payType = b.pay_type || 'Naqd';
  const deliveryType = b.delivery_type || 'Olib ketadi';
  const deliveryAddr = b.delivery_addr || '';
  const note = b.note || '';

  const result = await tx(async (conn) => {
    // FOR UPDATE — ikki admin bir vaqtda bir mahsulotni band qilib yubormasligi uchun
    const [[product]] = await conn.query(
      'SELECT * FROM products WHERE id = ? LIMIT 1 FOR UPDATE',
      [productId],
    );
    if (!product) fail('Mahsulot topilmadi', 404);
    if (product.status !== 'Sotuvda') fail(`Bu mahsulot allaqachon "${product.status}" holatida`);

    const price = Number(product.price);
    if (zalogSum > price) fail('Zalog summasi mahsulot narxidan oshmasligi kerak');

    // Mijozni telefon raqami bo'yicha topamiz yoki yangisini yaratamiz
    const [[found]] = await conn.query('SELECT id FROM clients WHERE phone = ? LIMIT 1', [clientPhone]);
    let clientId = found?.id;
    if (!clientId) {
      const [ins] = await conn.query(
        'INSERT INTO clients (name, phone, addr, created_at) VALUES (?,?,?,NOW())',
        [clientName, clientPhone, deliveryAddr],
      );
      clientId = ins.insertId;
    }

    const orderId = await generateOrderId(conn);
    const remaining = status === RESERVED ? Math.max(0, price - zalogSum) : 0;

    await conn.query(
      `INSERT INTO orders
       (id, product_id, client_id, seller_id, status, price, currency, zalog_sum, remaining_sum,
        pay_type, delivery_type, delivery_addr, note, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NOW())`,
      // Valyuta ham narx kabi sotuv paytida muzlatiladi
      [orderId, productId, clientId, req.user.id, status, price, product.currency,
        zalogSum, remaining, payType, deliveryType, deliveryAddr, note],
    );

    const nextStatus = status === SOLD ? SOLD : RESERVED;
    await setProductStatus(conn, productId, nextStatus);
    await recordEvent(conn, {
      productId, partnerId: product.partner_id, status: nextStatus,
      adminId: req.user.id, detail: product.name,
    });

    if (status === RESERVED && zalogSum > 0) {
      await conn.query(
        `INSERT INTO zalogs
         (order_id, product_id, client_id, zalog_sum, remaining_sum, pay_type, status, created_at)
         VALUES (?,?,?,?,?,?,'Kutilmoqda',NOW())`,
        [orderId, productId, clientId, zalogSum, remaining, payType],
      );
    }
    return { orderId, clientId };
  });

  await writeLog(req, 'Buyurtma yaratdi', 'order', result.orderId);
  res.json({
    success: true, order_id: result.orderId, client_id: result.clientId,
    message: 'Buyurtma yaratildi',
  });
}));

/**
 * Buyurtma statusini o'zgartirish. Mahsulot va zalog holati
 * har doim buyurtma bilan birga yangilanadi — shuning uchun bitta tranzaksiya.
 */
async function changeStatus(req, id, next) {
  return tx(async (conn) => {
    const [[order]] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (!order) fail('Buyurtma topilmadi', 404);
    if (order.status === next) fail(`Buyurtma allaqachon "${next}" holatida`);

    await conn.query('UPDATE orders SET status = ?, remaining_sum = ? WHERE id = ?', [
      next, next === SOLD ? 0 : order.remaining_sum, id,
    ]);

    const productStatus = next === CANCELLED ? 'Sotuvda' : next;
    await setProductStatus(conn, order.product_id, productStatus);

    const [[product]] = await conn.query(
      'SELECT name, partner_id FROM products WHERE id = ? LIMIT 1',
      [order.product_id],
    );
    await recordEvent(conn, {
      productId: order.product_id, partnerId: product?.partner_id, status: productStatus,
      adminId: req.user.id, detail: product?.name,
    });

    await conn.query('UPDATE zalogs SET status = ? WHERE order_id = ? AND status = ?', [
      next === SOLD ? 'Yakunlandi' : CANCELLED, id, 'Kutilmoqda',
    ]);
    return order;
  });
}

router.put('/:id', canSell, wrap(async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  await tx(async (conn) => {
    const [[order]] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [id]);
    if (!order) fail('Buyurtma topilmadi', 404);

    const status = [RESERVED, SOLD, CANCELLED].includes(b.status) ? b.status : order.status;
    const zalog = b.zalog_sum !== undefined ? toNum(b.zalog_sum) : Number(order.zalog_sum);
    const price = Number(order.price);
    if (zalog > price) fail('Zalog summasi mahsulot narxidan oshmasligi kerak');
    const remaining = status === RESERVED ? Math.max(0, price - zalog) : 0;

    await conn.query(
      `UPDATE orders SET status = ?, note = ?, zalog_sum = ?, remaining_sum = ?,
              pay_type = ?, delivery_type = ?, delivery_addr = ? WHERE id = ?`,
      [status, b.note ?? order.note ?? '', zalog, remaining,
        b.pay_type ?? order.pay_type, b.delivery_type ?? order.delivery_type,
        b.delivery_addr ?? order.delivery_addr, id],
    );

    if (status !== order.status) {
      const productStatus = status === CANCELLED ? 'Sotuvda' : status;
      await setProductStatus(conn, order.product_id, productStatus);

      const [[product]] = await conn.query(
        'SELECT name, partner_id FROM products WHERE id = ? LIMIT 1',
        [order.product_id],
      );
      await recordEvent(conn, {
        productId: order.product_id, partnerId: product?.partner_id, status: productStatus,
        adminId: req.user.id, detail: product?.name,
      });

      await conn.query('UPDATE zalogs SET status = ? WHERE order_id = ? AND status = ?', [
        status === SOLD ? 'Yakunlandi' : CANCELLED, id, 'Kutilmoqda',
      ]);
    } else {
      await conn.query('UPDATE zalogs SET zalog_sum = ?, remaining_sum = ? WHERE order_id = ? AND status = ?',
        [zalog, remaining, id, 'Kutilmoqda']);
    }
  });

  await writeLog(req, 'Buyurtmani tahrirladi', 'order', id);
  res.json({ success: true, message: 'Buyurtma yangilandi' });
}));

router.post('/:id/complete', canSell, wrap(async (req, res) => {
  await changeStatus(req, req.params.id, SOLD);
  await writeLog(req, 'Buyurtmani yakunladi', 'order', req.params.id);
  res.json({ success: true, message: 'Buyurtma yakunlandi — mahsulot sotildi' });
}));

router.post('/:id/cancel', canSell, wrap(async (req, res) => {
  await changeStatus(req, req.params.id, CANCELLED);
  await writeLog(req, 'Buyurtmani bekor qildi', 'order', req.params.id);
  res.json({ success: true, message: 'Buyurtma bekor qilindi — mahsulot sotuvga qaytdi' });
}));

export default router;
