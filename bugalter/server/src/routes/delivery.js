/**
 * POCHTA VA YETKAZISH (TZ 2, 4): mijoz to'lovi (D), API xarajati (A), kompaniya
 * qoplagan farq, jo'natma holati va kutilayotgan tushum.
 *
 * Kompaniya qoplagan farq — AXBOROT ko'rsatkichi: D va A foyda hisobida turgani
 * uchun farq alohida xarajat qilib yana ayirilmaydi.
 */
import { Router } from 'express';
import { q, one } from '../lib/db.js';
import { wrap } from '../lib/auth.js';
import { rangeOf } from '../lib/time.js';
import { getSettings } from '../lib/settings.js';
import { deliveryDiff, expectedDelivery, int } from '../lib/rules.js';
import { balances, sumBy } from '../lib/books.js';

const r = Router();

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const s = await getSettings();
  const by = req.query.by === 'created' ? 'created_day' : 'COALESCE(delivered_day, DATE(handed_off_at), created_day)';
  const w = [`${by} >= ?`, `${by} < ?`, "delivery_type IN ('uzpost','bts','tezkor')"]; const p = [R.from, R.toExcl];
  if (req.query.type) { w.push('delivery_type = ?'); p.push(String(req.query.type)); }
  if (req.query.status) { w.push('status = ?'); p.push(String(req.query.status)); }
  const rows = await q(`SELECT order_id, order_number, status, delivery_type, pickup_type, service, total_amount, discount_amount,
      delivery_fee, shipment_cost, shipment_cost_ref, shipment_status, shipment_barcode, pickup_name, handed_off_at,
      created_day, delivered_day, payment_method, payment_status, final_amount
    FROM src_orders WHERE ${w.join(' AND ')} ORDER BY ${by} DESC LIMIT 3000`, p);

  const list = rows.map((o) => {
    const post = o.delivery_type !== 'tezkor';
    const A = post ? (o.shipment_cost === null ? null : int(o.shipment_cost)) : int(s.tezkor_cost);
    const base = s.free_threshold_base === 'after_discount' ? int(o.total_amount) - int(o.discount_amount) : int(o.total_amount);
    const exp = expectedDelivery(o.service, base, s.tariffs);
    // Kutilayotgan tushum: pochtada (EKOM) mijoz hali to'lamagan, jo'natilgan buyurtma
    const expected = post && o.payment_method === 'cod' && o.payment_status !== 'paid' && o.status === 'in_transit' && o.handed_off_at
      ? int(o.final_amount) : 0;
    return { ...o, A, diff: deliveryDiff(o.delivery_fee, A), expected_fee: exp, tariff_ok: exp === null || exp === int(o.delivery_fee), expected_income: expected };
  });

  const agg = {};
  for (const o of list) {
    const k = o.service || o.delivery_type;
    const a = agg[k] = agg[k] || { service: k, label: s.tariffs[k]?.label || k, n: 0, free: 0, D: 0, A: 0, covered: 0, excess: 0, pending: 0, expected_income: 0 };
    a.n += 1; a.D += int(o.delivery_fee);
    if (!int(o.delivery_fee)) a.free += 1;
    if (o.diff.pending) { if (o.delivery_type !== 'tezkor' && (o.handed_off_at || o.status === 'delivered')) a.pending += 1; } else { a.A += o.A; a.covered += o.diff.covered; a.excess += o.diff.excess; }
    a.expected_income += o.expected_income;
  }
  const bal = await balances({ like: ['ar:', 'ap:carrier:'], untilExcl: R.toExcl });
  const providers = ['click', 'uzpost', 'bts'].map((pv) => ({
    provider: pv, receivable: sumBy(bal, (x) => x === `ar:${pv}`),
    carrier_payable: pv === 'click' ? 0 : -sumBy(bal, (x) => x === `ap:carrier:${pv}`),
  }));
  const settlements = await q(`SELECT st.*, a.name account_name FROM settlements st LEFT JOIN accounts a ON a.id = st.account_id
    ORDER BY st.op_date DESC, st.id DESC LIMIT 50`);
  res.json({ range: R, rows: list, byService: Object.values(agg), providers, settlements, tariffs: s.tariffs });
}));

export default r;
