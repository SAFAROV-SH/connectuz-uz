import { Router } from 'express';
import { q, one } from '../db.js';
import { wrap } from '../lib.js';
import { seesCompany } from '../auth.js';

const router = Router();

// Bazadagi haqiqiy enum qiymatlari (eski kod mavjud bo'lmagan
// 'Tasdiqlandi'/'Qaytarildi' statuslarini so'rar edi — natija doim 0 chiqardi)
const SOLD = 'Sotildi';
const RESERVED = 'Band qilingan';
const CANCELLED = 'Bekor qilindi';

const pct = (today, yest) => {
  if (!yest) return today > 0 ? 100 : 0;
  return Math.round(((today - yest) / yest) * 1000) / 10;
};

router.get('/', wrap(async (req, res) => {
  const [totals, prod, lastOrders, weekly, topCats] = await Promise.all([
    // Bugun va kecha bir so'rovda — 8 ta alohida query o'rniga
    one(
      `SELECT
        SUM(DATE(created_at) = CURDATE())                                AS t_orders,
        COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN price END), 0)          AS t_revenue,
        SUM(DATE(created_at) = CURDATE() AND status = ?)                 AS t_sold,
        SUM(DATE(created_at) = CURDATE() AND status = ?)                 AS t_reserved,
        SUM(DATE(created_at) = CURDATE() AND status = ?)                 AS t_cancelled,
        SUM(DATE(created_at) = CURDATE() - INTERVAL 1 DAY)               AS y_orders,
        COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() - INTERVAL 1 DAY THEN price END), 0) AS y_revenue,
        SUM(DATE(created_at) = CURDATE() - INTERVAL 1 DAY AND status = ?) AS y_sold,
        SUM(DATE(created_at) = CURDATE() - INTERVAL 1 DAY AND status = ?) AS y_reserved,
        SUM(DATE(created_at) = CURDATE() - INTERVAL 1 DAY AND status = ?) AS y_cancelled
      FROM orders`,
      [SOLD, RESERVED, CANCELLED, SOLD, RESERVED, CANCELLED],
    ),
    one(
      `SELECT
        COUNT(*)                                    AS total,
        SUM(status = 'Sotuvda')                     AS sotuvda,
        SUM(status = 'Band qilingan')               AS band,
        SUM(status = 'Sotildi')                     AS sotildi,
        COALESCE(SUM(CASE WHEN status = 'Sotuvda' THEN price END), 0) AS stock_value
      FROM products`,
    ),
    q(
      `SELECT o.id, o.status, o.price, o.zalog_sum, o.remaining_sum, o.created_at,
              c.name AS client_name, c.phone AS client_phone,
              p.name AS prod_name, p.emoji AS prod_emoji, p.category AS prod_cat,
              (SELECT path FROM product_images WHERE product_id = p.id AND is_main = 1 LIMIT 1) AS prod_image,
              pt.name AS partner_name, pt.color AS partner_color,
              DATE_FORMAT(o.created_at, '%d.%m.%Y %H:%i') AS created_uz
       FROM orders o
       LEFT JOIN clients  c  ON o.client_id  = c.id
       LEFT JOIN products p  ON o.product_id = p.id
       LEFT JOIN partners pt ON p.partner_id = pt.id
       ORDER BY o.created_at DESC LIMIT 6`,
    ),
    // Oxirgi 7 kunlik grafik
    q(
      `SELECT DATE(created_at) AS d,
              DATE_FORMAT(created_at, '%d.%m') AS label,
              COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN status = ? THEN price END), 0) AS revenue
       FROM orders
       WHERE created_at >= CURDATE() - INTERVAL 6 DAY
       GROUP BY d, label ORDER BY d`,
      [SOLD],
    ),
    q(
      `SELECT p.category AS name, COUNT(*) AS value
       FROM products p GROUP BY p.category ORDER BY value DESC LIMIT 6`,
    ),
  ]);

  const n = (v) => Number(v || 0);

  // Kompaniyaning umumiy moliyaviy manzarasi faqat SuperAdmin uchun:
  // tushum, ombor qiymati va haftalik daromad grafigi javobga umuman
  // qo'shilmaydi — na Admin, na sotuv menejeri ularni ko'rmaydi
  const money = seesCompany(req);

  res.json({
    success: true,
    money,
    dash: {
      orders: n(totals.t_orders),
      revenue: money ? n(totals.t_revenue) : null,
      sold: n(totals.t_sold),
      reserved: n(totals.t_reserved),
      cancelled: n(totals.t_cancelled),
      pct_orders: pct(n(totals.t_orders), n(totals.y_orders)),
      pct_revenue: money ? pct(n(totals.t_revenue), n(totals.y_revenue)) : null,
      pct_sold: pct(n(totals.t_sold), n(totals.y_sold)),
      pct_cancelled: pct(n(totals.t_cancelled), n(totals.y_cancelled)),
      prod_total: n(prod.total),
      prod_sotuvda: n(prod.sotuvda),
      prod_band: n(prod.band),
      prod_sotildi: n(prod.sotildi),
      stock_value: money ? n(prod.stock_value) : null,
    },
    lastOrders: money ? lastOrders : lastOrders.map(({ price, ...o }) => o),
    weekly: money ? weekly : weekly.map(({ revenue, ...w }) => w),
    topCats,
  });
}));

export default router;
