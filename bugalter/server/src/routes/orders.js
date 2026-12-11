/**
 * BUYURTMALAR — bazadan buyurtmalar; tannarx, dostavka, komissiya, soliq va
 * moliyaviy natija (TZ 2). Buyurtmaning o'zi bu yerda o'zgartirilmaydi —
 * faqat tannarx (xarid narxi) kiritiladi/tasdiqlanadi.
 */
import { Router } from 'express';
import { q, one, holders } from '../lib/db.js';
import { wrap, bookkeeper, audit } from '../lib/auth.js';
import { rangeOf } from '../lib/time.js';
import { getSettings } from '../lib/settings.js';
import { int, paymentCharges, deliveryDiff, orderResult, taxOf, expectedDelivery } from '../lib/rules.js';
import { orderAmounts } from '../lib/postings.js';
import { orderCosts, repostOrder, courierKeyMap, refreshIssues } from '../lib/sync.js';
import { names } from '../lib/books.js';
import { labelOf } from '../lib/chart.js';

const r = Router();

/** Bitta buyurtmaning moliyaviy natijasi (sahifa uchun) */
export function computeOrder(o, costs, pays, s) {
  const am = orderAmounts(o, costs);
  let C = 0; let B = 0; let paid = 0;
  for (const p of pays) {
    if (p.state !== 'paid') continue;
    const ch = paymentCharges({ provider: p.provider, deliveryType: o.delivery_type, gross: p.amount }, s);
    C += ch.fee; B += ch.bank; paid += ch.gross;
  }
  const post = o.delivery_type === 'uzpost' || o.delivery_type === 'bts';
  const A = post ? (o.shipment_cost === null || o.shipment_cost === undefined ? null : int(o.shipment_cost))
    : (o.delivery_type === 'tezkor' ? int(s.tezkor_cost) : null);
  const delivered = o.status === 'delivered';
  const Q = delivered ? int(s.packaging_cost) : 0;
  const tax = delivered ? taxOf({ P: am.P, D: am.D }, s) : 0;
  const res = delivered ? orderResult({ P: am.P, T: am.T, D: am.D, A, C, B, Q, tax }) : null;
  return {
    P: am.P, D: am.D, T: am.T, T_known: am.T_known, costs_total: am.costs_total, costs_known: am.costs_known,
    costs_confirmed: am.costs_confirmed, A, C, B, Q, tax, paid,
    diff: deliveryDiff(am.D, A),
    result: res,
    cancelledCost: o.status === 'canceled' && A ? -A : null,
  };
}

const ORDER_COLS = `order_id, order_number, status, delivery_type, pickup_type, service, payment_method, payment_status,
  total_amount, discount_amount, delivery_fee, final_amount, shipment_cost, shipment_cost_source, shipment_status,
  courier_mongo_id, recipient_name, pickup_name, handed_off_at, created_at, created_day, delivered_at, delivered_day, cancel_reason`;

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const by = req.query.by === 'created' ? 'created_day' : 'delivered_day';
  const w = [`${by} >= ?`, `${by} < ?`]; const p = [R.from, R.toExcl];
  if (req.query.status) { w.push('status = ?'); p.push(String(req.query.status)); }
  if (req.query.type) { w.push('delivery_type = ?'); p.push(String(req.query.type)); }
  if (req.query.pay) { w.push('payment_method = ?'); p.push(String(req.query.pay)); }
  if (req.query.q) { w.push('(order_number LIKE ? OR recipient_name LIKE ? OR order_id = ?)'); const s = `%${String(req.query.q).trim()}%`; p.push(s, s, String(req.query.q).trim()); }
  const rows = await q(`SELECT ${ORDER_COLS} FROM src_orders WHERE ${w.join(' AND ')} ORDER BY ${by} DESC, created_at DESC LIMIT 2000`, p);
  const ids = rows.map((x) => x.order_id);
  const costs = await orderCosts(ids);
  const pays = ids.length ? await q(`SELECT * FROM src_payments WHERE order_id IN (${holders(ids)})`, ids) : [];
  const pm = new Map(); for (const x of pays) { if (!pm.has(x.order_id)) pm.set(x.order_id, []); pm.get(x.order_id).push(x); }
  const s = await getSettings();
  let list = rows.map((o) => ({ ...o, fin: computeOrder(o, costs.get(o.order_id) || [], pm.get(o.order_id) || [], s) }));
  const flag = String(req.query.flag || '');
  if (flag === 'tannarx') list = list.filter((o) => o.status === 'delivered' && o.fin.T === null);
  if (flag === 'taxminiy') list = list.filter((o) => o.status === 'delivered' && o.fin.T !== null && o.fin.costs_confirmed < o.fin.costs_total);
  if (flag === 'api') list = list.filter((o) => ['uzpost', 'bts'].includes(o.delivery_type) && o.fin.A === null && (o.handed_off_at || o.status === 'delivered'));
  if (flag === 'zarar') list = list.filter((o) => o.fin.result && o.fin.result.partial < 0);

  const tot = { n: list.length, delivered: 0, P: 0, T: 0, D: 0, A: 0, C: 0, B: 0, Q: 0, tax: 0, result: 0, provisional: 0 };
  for (const o of list) {
    if (o.status !== 'delivered') continue;
    tot.delivered += 1;
    for (const k of ['P', 'D', 'C', 'B', 'Q', 'tax']) tot[k] += o.fin[k] || 0;
    tot.T += o.fin.T_known; tot.A += o.fin.A || 0;
    tot.result += o.fin.result.partial;
    if (!o.fin.result.final || o.fin.costs_confirmed < o.fin.costs_total) tot.provisional += 1;
  }
  const courierNames = Object.fromEntries((await q('SELECT mongo_user_id, name FROM courier_links')).map((x) => [x.mongo_user_id, x.name]));
  res.json({ range: R, by, totals: tot, rows: list.map((o) => ({ ...o, courier: courierNames[o.courier_mongo_id] || null })) });
}));

r.get('/:id', wrap(async (req, res) => {
  const id = String(req.params.id);
  const o = await one('SELECT * FROM src_orders WHERE order_id = ? OR order_number = ?', [id, id]);
  if (!o) return res.status(404).json({ error: 'Buyurtma topilmadi' });
  const s = await getSettings();
  const items = await q('SELECT * FROM src_order_items WHERE order_id = ? ORDER BY idx', [o.order_id]);
  const costs = (await orderCosts([o.order_id])).get(o.order_id) || [];
  const pays = await q('SELECT * FROM src_payments WHERE order_id = ? ORDER BY created_at', [o.order_id]);
  const fin = computeOrder(o, costs, pays, s);
  const history = await q('SELECT cost, ref, seen_at FROM shipment_cost_history WHERE order_id = ? ORDER BY id', [o.order_id]);
  const nm = await names();
  const entries = await q('SELECT * FROM ledger_entries WHERE order_id = ? ORDER BY id', [o.order_id]);
  const lines = entries.length ? await q(`SELECT * FROM ledger_lines WHERE entry_id IN (${holders(entries.map((e) => e.id))})`, entries.map((e) => e.id)) : [];
  const ck = await courierKeyMap();
  const link = o.courier_mongo_id ? await one('SELECT * FROM courier_links WHERE mongo_user_id = ?', [o.courier_mongo_id]) : null;
  const recorded = await one('SELECT courier_entry_id FROM courier_meta WHERE order_id = ?', [o.order_id]);
  const P = fin.P;
  const sumCat = items.reduce((a, i) => a + (int(i.catalog_price) * i.qty), 0);
  res.json({
    order: o,
    items: items.map((i) => {
      const c = costs.find((x) => x.idx === i.idx);
      // Mahsulot savdosidagi ulush — katalog narxi nisbatida (buyurtmada qator narxi saqlanmaydi)
      const share = sumCat > 0 ? Math.round((P * int(i.catalog_price) * i.qty) / sumCat) : Math.round(P / Math.max(items.length, 1));
      return { ...i, cost: c || null, share };
    }),
    payments: pays.map((p) => ({ ...p, charges: paymentCharges({ provider: p.provider, deliveryType: o.delivery_type, gross: p.amount }, s) })),
    fin,
    expectedDelivery: expectedDelivery(o.service, s.free_threshold_base === 'after_discount' ? P : int(o.total_amount), s.tariffs),
    shipmentHistory: history,
    courier: link ? { ...link, key: ck.get(o.courier_mongo_id) } : null,
    recordedToWallet: recorded?.courier_entry_id || null,
    entries: entries.map((e) => ({
      ...e,
      lines: lines.filter((l) => l.entry_id === e.id).map((l) => ({ ...l, label: labelOf(l.account, nm) })),
    })),
  });
}));

/**
 * PUT /api/orders/:id/costs { items: [{ idx, unit_cost }], note }
 * Haqiqiy xarid narxi. Snapshot sifatida saqlanadi va tasdiqlanadi;
 * buyurtmaning jurnal yozuvi darhol yangi versiyaga o'tadi (eski versiya
 * teskari yozuv bilan yopiladi — tarix qoladi).
 */
r.put('/:id/costs', bookkeeper, wrap(async (req, res) => {
  const o = await one('SELECT order_id, order_number FROM src_orders WHERE order_id = ?', [String(req.params.id)]);
  if (!o) return res.status(404).json({ error: 'Buyurtma topilmadi' });
  const items = await q('SELECT * FROM src_order_items WHERE order_id = ?', [o.order_id]);
  const note = String(req.body?.note || '').slice(0, 255);
  for (const it of req.body?.items || []) {
    const row = items.find((x) => x.idx === Number(it.idx));
    if (!row) continue;
    const v = it.unit_cost === '' || it.unit_cost === null || it.unit_cost === undefined ? null : Math.round(Number(it.unit_cost));
    if (v !== null && (!Number.isFinite(v) || v < 0)) return res.status(400).json({ error: 'Tannarx noto‘g‘ri' });
    await q(`INSERT INTO order_costs (order_id, idx, product_id, qty, unit_cost, source, confirmed, note, updated_by, updated_by_name)
      VALUES (?,?,?,?,?,'qolda',?,?,?,?)
      ON DUPLICATE KEY UPDATE unit_cost = VALUES(unit_cost), source = 'qolda', confirmed = VALUES(confirmed), note = VALUES(note),
        updated_by = VALUES(updated_by), updated_by_name = VALUES(updated_by_name), qty = VALUES(qty)`,
    [o.order_id, row.idx, row.product_id, row.qty, v, v === null ? 0 : 1, note, req.user.id, req.user.full_name]);
  }
  const r2 = await repostOrder(o.order_id, req.user);
  await audit(req.user, 'tannarx', o.order_number, req.body);
  refreshIssues().catch(() => {});
  res.json({ ok: true, posting: r2 });
}));

/** POST /api/orders/confirm-costs { order_ids } — katalog tannarxini haqiqiy deb tasdiqlash */
r.post('/confirm-costs', bookkeeper, wrap(async (req, res) => {
  const ids = (req.body?.order_ids || []).map(String).slice(0, 500);
  if (!ids.length) return res.status(400).json({ error: 'Buyurtma tanlanmagan' });
  const rs = await q(`UPDATE order_costs SET confirmed = 1, updated_by = ?, updated_by_name = ?
    WHERE order_id IN (${holders(ids)}) AND unit_cost IS NOT NULL AND confirmed = 0`, [req.user.id, req.user.full_name, ...ids]);
  await audit(req.user, 'tannarx_tasdiq', '', { n: rs.affectedRows, ids: ids.length });
  refreshIssues().catch(() => {});
  res.json({ ok: true, confirmed: rs.affectedRows });
}));

export default r;
