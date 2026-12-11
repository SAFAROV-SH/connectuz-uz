// ── SO'ROVLAR (buyurtma tarixi) ─────────────────────────────────
// Do'kon tizimda buyurtma yaratmaydi — bu ro'yxat yuborilgan
// so'rovlar tarixi. Xodim "Gaplashdim" tugmasini bosgach holat
// "Bog'lanildi" ga o'tadi.
import { Router } from 'express';
import { query, one } from '../db.js';
import { fmtTotals } from '../catalog.js';
import { placeRequest } from '../requests.js';
import { requireUser } from '../session.js';

const r = Router();

/** So'rov qatoriga hisoblab qo'shiladigan maydonlar */
function shapeOrder(o, items) {
  return {
    ...o,
    items,
    state: o.handled_at ? 'contacted' : 'new',
    total_text: fmtTotals({ USD: Number(o.total_usd), UZS: Number(o.total_uzs) }),
  };
}

r.post('/orders', async (req, res) => {
  res.json(await placeRequest(req.sid, req.uid, req.body));
});

r.get('/orders', async (req, res) => {
  if (!req.uid) return res.json({ success: true, data: [] });

  const orders = await query(
    'SELECT * FROM bot_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
    [req.uid],
  );
  if (!orders.length) return res.json({ success: true, data: [] });

  // Barcha mahsulotlar bitta so'rovda — har bir so'rovga alohida
  // so'rov yuborish ro'yxat uzayganda sezilarli sekinlashtirardi
  const ids = orders.map((o) => o.id);
  const items = await query(
    `SELECT * FROM bot_order_items WHERE bot_order_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
    ids,
  );
  const byOrder = {};
  for (const it of items) (byOrder[it.bot_order_id] ??= []).push(it);

  res.json({ success: true, data: orders.map((o) => shapeOrder(o, byOrder[o.id] ?? [])) });
});

/**
 * Bitta so'rov. Faqat EGASI ko'ra oladi: aks holda id larni
 * ketma-ket sinab ko'rib boshqa mijozlarning ismi va telefonini
 * o'qib olish mumkin bo'lardi.
 */
r.get('/orders/:id', requireUser, async (req, res) => {
  const order = await one('SELECT * FROM bot_orders WHERE id = ? AND user_id = ? LIMIT 1',
    [Number(req.params.id) || 0, req.uid]);
  if (!order) return res.status(404).json({ success: false, message: "So'rov topilmadi" });

  const items = await query('SELECT * FROM bot_order_items WHERE bot_order_id = ? ORDER BY id',
    [order.id]);
  res.json({ success: true, data: shapeOrder(order, items) });
});

export default r;
