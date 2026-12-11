/**
 * SINXRONLASH — TZ ish tartibining 1-qadami: "manbalar va identifikatorlar
 * moslashtiriladi, keyin jurnal".
 *
 *   1. Mongo (do'kon) → src_orders / src_order_items / src_payments nusxasi.
 *      Mongo faqat O'QILADI. Topshirilgan sana, tannarx va API narxi
 *      birinchi ko'rilganda saqlanadi (snapshot).
 *   2. Kuryer bog'lanishi: Mongo kuryeri ↔ vazifa xodimi (telefon / ism).
 *   3. Har bir manba hodisasining "kerakli" jurnal yozuvi quriladi va
 *      `ledger.syncSource` orqali hozirgi holat bilan tenglashtiriladi.
 *   4. "Tekshirish kerak" ro'yxati yangilanadi.
 *
 * Takroriy ishga tushirish xavfsiz: o'zgarmagan hodisa uchun hech narsa
 * yozilmaydi (hash bir xil), o'zgargani esa teskari yozuv + yangi versiya.
 */
import './env.js';
import { pool, q, one, V, tx } from './db.js';
import { getDb } from './mongo.js';
import { getSettings } from './settings.js';
import { closedPeriods, syncSource } from './ledger.js';
import {
  SRC, saleDesired, shipmentDesired, paymentDesired, courierDesired,
  expenseDesired, accrualDesired, salaryPaymentDesired, orderAmounts,
} from './postings.js';
import { serviceOf, expectedDelivery, int } from './rules.js';
import { dayOf, period as periodNow, shiftPeriod } from './time.js';

/** Date → Toshkent "YYYY-MM-DD HH:mm:ss" (DATETIME ustunlari uchun) */
const localDT = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.APP_TZ || 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}`;
};

const sid = (v) => (v ? String(v) : null);
const digits = (s) => String(s || '').replace(/\D/g, '').slice(-9);
const clip = (s, n) => (s === null || s === undefined ? null : String(s).slice(0, n));

/* ═════════════════════ 1. Mongo → nusxa ═════════════════════ */

async function pullMongo() {
  const db = await getDb();
  const orders = await db.collection('orders').find({}, {
    projection: {
      orderNumber: 1, status: 1, deliveryType: 1, pickupType: 1, paymentMethod: 1, paymentStatus: 1,
      totalAmount: 1, discountAmount: 1, deliveryFee: 1, finalAmount: 1, products: 1,
      shipmentCost: 1, shipmentCostSource: 1, shipmentCostRef: 1, shipmentCostCheckedAt: 1,
      shipmentStatusName: 1, shipmentBarcode: 1, externalShipmentId: 1, courierId: 1,
      recipientName: 1, recipientPhone: 1, pickupOffice: 1, pickupPoint: 1, promoCode: 1,
      cancelReason: 1, handedOffAt: 1, createdAt: 1, updatedAt: 1,
    },
  }).toArray();
  const payments = await db.collection('payments').find({}, {
    projection: { orderId: 1, provider: 1, state: 1, amount: 1, providerTransId: 1, performTime: 1, createdAt: 1 },
  }).toArray();

  // Topshirilgan vaqt: Mongo'da alohida maydon YO'Q. Eng ishonchli manbalar —
  // holat o'zgarishi bildirishnomasi va admin jurnali; ular bo'lmasa naqd
  // to'lov vaqti. Hech biri bo'lmasa buyurtmaning oxirgi o'zgarishi.
  const notif = await db.collection('notifications').aggregate([
    { $match: { 'data.event': 'order_status_changed', 'data.status': 'delivered' } },
    { $group: { _id: '$data.orderId', at: { $min: '$createdAt' } } },
  ]).toArray();
  const audit = await db.collection('audit_logs').aggregate([
    { $match: { entity_type: 'order', 'new_values.status': 'delivered' } },
    { $group: { _id: '$entity_id', at: { $min: '$createdAt' } } },
  ]).toArray();

  const productIds = [...new Set(orders.flatMap((o) => (o.products || []).map((p) => sid(p.productId))).filter(Boolean))];
  const { ObjectId } = await import('mongodb');
  const products = productIds.length ? await db.collection('products').find(
    { _id: { $in: productIds.map((x) => new ObjectId(x)) } },
    { projection: { title: 1, variants: 1 } }).toArray() : [];
  const couriers = await db.collection('users').find(
    { role: 'courier' }, { projection: { firstName: 1, lastName: 1, phoneNumber: 1 } }).toArray();

  return { orders, payments, notif, audit, products, couriers };
}

function deliveredAtMap({ notif, audit, payments }) {
  const m = new Map();
  const put = (id, at) => {
    if (!id || !at) return;
    const t = new Date(at);
    if (Number.isNaN(t.getTime())) return;
    const cur = m.get(String(id));
    if (!cur || t < cur) m.set(String(id), t);
  };
  for (const n of notif) put(n._id, n.at);
  for (const a of audit) put(a._id, a.at);
  // Naqd to'lov — topshirilgan paytda yoziladi (COD); faqat boshqa manba bo'lmasa
  const cash = new Map();
  for (const p of payments) {
    if (p.provider === 'cash' && p.state === 'paid' && p.performTime) {
      const id = sid(p.orderId);
      if (!cash.has(id)) cash.set(id, new Date(Number(p.performTime)));
    }
  }
  return { m, cash };
}

/** Variant: rang + model bo'yicha, topilmasa birinchisi */
const variantOf = (prod, color, model) => {
  const vs = prod?.variants || [];
  return vs.find((v) => (v.colorLabel ?? null) === (color ?? null) && (v.modelLabel ?? null) === (model ?? null))
    || vs.find((v) => (v.colorLabel ?? null) === (color ?? null))
    || vs[0] || null;
};

/**
 * Katalog tannarxi faqat so'mda ishonchli. Bazada ko'p variantlarda
 * `costPrice` dollarda (11.7) yoki bo'sh — bunday qiymat tannarx emas.
 */
const catalogCost = (v) => {
  const c = Number(v?.costPrice);
  return Number.isFinite(c) && c >= 1000 ? Math.round(c) : null;
};

async function storeMongo(data) {
  const { orders, payments, products, couriers } = data;
  const prodMap = new Map(products.map((p) => [String(p._id), p]));
  const { m: delMap, cash: cashMap } = deliveredAtMap(data);

  const existing = new Map((await q('SELECT order_id, delivered_at, shipment_cost, shipment_cost_ref FROM src_orders'))
    .map((r) => [r.order_id, r]));
  const haveCosts = new Set((await q('SELECT DISTINCT order_id FROM order_costs')).map((r) => r.order_id));

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const o of orders) {
      const id = String(o._id);
      const prev = existing.get(id);
      const office = o.pickupOffice?.name || o.pickupPoint?.name || null;
      let deliveredAt = prev?.delivered_at || null;
      if (!deliveredAt && o.status === 'delivered') {
        deliveredAt = localDT(delMap.get(id) || cashMap.get(id) || o.updatedAt);
      }
      const cost = o.shipmentCost === null || o.shipmentCost === undefined ? null : Math.round(Number(o.shipmentCost));
      if (!prev || Number(prev.shipment_cost ?? -1) !== Number(cost ?? -1)) {
        if (cost !== null || prev) {
          await conn.query('INSERT INTO shipment_cost_history (order_id, cost, ref) VALUES (?,?,?)',
            [id, cost, clip(o.shipmentCostRef, 40)]);
        }
      }
      await conn.query(
        `INSERT INTO src_orders (order_id, order_number, status, delivery_type, pickup_type, service, payment_method,
           payment_status, total_amount, discount_amount, delivery_fee, final_amount, shipment_cost, shipment_cost_source,
           shipment_cost_ref, shipment_cost_at, shipment_status, shipment_barcode, external_shipment_id, courier_mongo_id,
           recipient_name, recipient_phone, pickup_name, promo_code, cancel_reason, handed_off_at, created_at, created_day,
           delivered_at, delivered_day, src_updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE order_number=VALUES(order_number), status=VALUES(status), delivery_type=VALUES(delivery_type),
           pickup_type=VALUES(pickup_type), service=VALUES(service), payment_method=VALUES(payment_method),
           payment_status=VALUES(payment_status), total_amount=VALUES(total_amount), discount_amount=VALUES(discount_amount),
           delivery_fee=VALUES(delivery_fee), final_amount=VALUES(final_amount), shipment_cost=VALUES(shipment_cost),
           shipment_cost_source=VALUES(shipment_cost_source), shipment_cost_ref=VALUES(shipment_cost_ref),
           shipment_cost_at=VALUES(shipment_cost_at), shipment_status=VALUES(shipment_status),
           shipment_barcode=VALUES(shipment_barcode), external_shipment_id=VALUES(external_shipment_id),
           courier_mongo_id=VALUES(courier_mongo_id), recipient_name=VALUES(recipient_name),
           recipient_phone=VALUES(recipient_phone), pickup_name=VALUES(pickup_name), promo_code=VALUES(promo_code),
           cancel_reason=VALUES(cancel_reason), handed_off_at=VALUES(handed_off_at), delivered_at=VALUES(delivered_at),
           delivered_day=VALUES(delivered_day), src_updated_at=VALUES(src_updated_at)`,
        [id, clip(o.orderNumber, 32) || id, clip(o.status, 20) || '', clip(o.deliveryType, 20) || '', clip(o.pickupType, 20),
          serviceOf(o.deliveryType, o.pickupType), clip(o.paymentMethod, 20) || '', clip(o.paymentStatus, 20) || '',
          int(o.totalAmount), int(o.discountAmount), int(o.deliveryFee), int(o.finalAmount), cost,
          clip(o.shipmentCostSource, 20), clip(o.shipmentCostRef, 40), localDT(o.shipmentCostCheckedAt),
          clip(o.shipmentStatusName, 80), clip(o.shipmentBarcode, 64), clip(o.externalShipmentId, 64), sid(o.courierId),
          clip(o.recipientName, 120), clip(o.recipientPhone, 40), clip(office, 200), clip(o.promoCode, 40),
          clip(o.cancelReason, 200), localDT(o.handedOffAt), localDT(o.createdAt), dayOf(o.createdAt),
          deliveredAt, deliveredAt ? String(deliveredAt).slice(0, 10) : null, localDT(o.updatedAt)]);

      // Mahsulot qatorlari — nom va katalog narxi (ulush uchun) nusxasi
      const items = (o.products || []).map((p, idx) => {
        const prod = prodMap.get(sid(p.productId));
        const v = variantOf(prod, p.colorLabel, p.modelLabel);
        return {
          idx, product_id: sid(p.productId), title: prod?.title || '(o‘chirilgan mahsulot)',
          color: p.colorLabel ?? null, model: p.modelLabel ?? null, qty: Math.max(1, int(p.count) || 1),
          price: v ? int(v.price) : null, cost: catalogCost(v),
        };
      });
      await conn.query('DELETE FROM src_order_items WHERE order_id = ?', [id]);
      if (items.length) {
        await conn.query('INSERT INTO src_order_items (order_id, idx, product_id, title, color, model, qty, catalog_price) VALUES ?',
          [items.map((i) => [id, i.idx, i.product_id, clip(i.title, 255), clip(i.color, 80), clip(i.model, 120), i.qty, i.price])]);
      }
      // TANNARX SNAPSHOT — faqat bir marta (bekor qilinganlar bundan mustasno)
      if (!haveCosts.has(id) && o.status !== 'canceled' && items.length) {
        await conn.query(
          'INSERT IGNORE INTO order_costs (order_id, idx, product_id, qty, unit_cost, source, confirmed) VALUES ?',
          [items.map((i) => [id, i.idx, i.product_id, i.qty, i.cost, 'katalog', 0])]);
      }
    }

    for (const p of payments) {
      const paidAt = p.performTime ? new Date(Number(p.performTime)) : null;
      await conn.query(
        `INSERT INTO src_payments (payment_id, order_id, provider, state, amount, provider_trans_id, paid_at, paid_day, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE order_id=VALUES(order_id), provider=VALUES(provider), state=VALUES(state), amount=VALUES(amount),
           provider_trans_id=VALUES(provider_trans_id), paid_at=VALUES(paid_at), paid_day=VALUES(paid_day)`,
        [String(p._id), sid(p.orderId) || '', clip(p.provider, 20) || '', clip(p.state, 20) || '', int(p.amount),
          clip(p.providerTransId, 80), paidAt ? localDT(paidAt) : null, paidAt ? dayOf(paidAt) : null, localDT(p.createdAt)]);
    }

    for (const c of couriers) {
      await conn.query(
        `INSERT INTO courier_links (mongo_user_id, name, phone) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), phone = VALUES(phone)`,
        [String(c._id), clip(`${c.firstName || ''} ${c.lastName || ''}`.trim(), 120) || '', clip(c.phoneNumber, 40) || '']);
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  return { orders: orders.length, payments: payments.length, couriers: couriers.length };
}

/* ═════════════════════ 2. Kuryer bog'lanishi ═════════════════════ */

async function autoLinkCouriers() {
  const links = await q('SELECT * FROM courier_links WHERE auto = 1');
  if (!links.length) return;
  const users = await q(`SELECT id, full_name, phone FROM ${V('users')} WHERE status <> 'nofaol'`);
  for (const l of links) {
    let match = users.filter((u) => digits(u.phone) && digits(u.phone) === digits(l.phone));
    if (match.length !== 1) {
      const first = String(l.name).split(/\s+/)[0].toLowerCase();
      match = first ? users.filter((u) => String(u.full_name).split(/\s+/)[0].toLowerCase() === first) : [];
    }
    const vid = match.length === 1 ? match[0].id : null;
    if (vid !== l.vazifa_user_id) await q('UPDATE courier_links SET vazifa_user_id = ? WHERE mongo_user_id = ?', [vid, l.mongo_user_id]);
  }
}

export async function courierKeyMap() {
  const rows = await q('SELECT mongo_user_id, vazifa_user_id FROM courier_links');
  return new Map(rows.map((r) => [r.mongo_user_id, r.vazifa_user_id ? String(r.vazifa_user_id) : `m${r.mongo_user_id}`]));
}

/* ═════════════════════ 3. Jamoa bo'limi (xodim uchun) ═════════════════════ */

export async function userCcMap() {
  const over = await q('SELECT vazifa_user_id, cc_id FROM user_cc');
  const byDept = await q(`SELECT ud.user_id, m.cc_id FROM ${V('user_departments')} ud
    JOIN cc_vazifa_map m ON m.vazifa_department_id = ud.department_id ORDER BY ud.user_id, ud.department_id`);
  const out = new Map();
  for (const r of byDept) if (!out.has(r.user_id)) out.set(r.user_id, r.cc_id);
  for (const r of over) out.set(r.vazifa_user_id, r.cc_id);
  return out;
}

export async function logisticsCcId() {
  return (await one("SELECT id FROM cost_centers WHERE name LIKE 'Logistika%' LIMIT 1"))?.id || null;
}

/* ═════════════════════ 4. Kerakli yozuvlar ═════════════════════ */

export async function orderCosts(orderIds = null) {
  const rows = orderIds
    ? (orderIds.length ? await q(`SELECT * FROM order_costs WHERE order_id IN (${orderIds.map(() => '?').join(',')}) ORDER BY idx`, orderIds) : [])
    : await q('SELECT * FROM order_costs ORDER BY order_id, idx');
  const m = new Map();
  for (const r of rows) { if (!m.has(r.order_id)) m.set(r.order_id, []); m.get(r.order_id).push(r); }
  return m;
}

/**
 * Oylik hisoblash — vazifa `lib/payroll.js` bilan bir xil qoida:
 * hisob tizimdagi birinchi maosh yozuvi oyidan (yoki xodim kelgan oydan)
 * boshlanadi, `nofaol` xodimga oylik yozilmaydi (bonus/jarima — yoziladi),
 * ishdan bo'shatilganga `dismissed_period` dan keyin yozilmaydi.
 */
async function payrollDesired(ccMap) {
  const first = (await one(`SELECT MIN(period) p FROM ${V('salary_entries')}`))?.p;
  if (!first) return [];
  const users = await q(`SELECT id, full_name, role, status, salary, start_date, dismissed_period FROM ${V('users')} WHERE role = 'xodim'`);
  const sums = await q(`SELECT user_id, period,
      COALESCE(SUM(CASE WHEN kind='bonus' THEN amount END),0) bonus,
      COALESCE(SUM(CASE WHEN kind='jarima' THEN amount END),0) jarima
    FROM ${V('salary_entries')} GROUP BY user_id, period`);
  const sm = new Map(sums.map((r) => [`${r.user_id}:${r.period}`, r]));
  const now = periodNow();
  const out = [];
  for (const u of users) {
    const joined = u.start_date ? String(u.start_date).slice(0, 7) : null;
    const start = joined && joined > first ? joined : first;
    const end = u.dismissed_period && u.dismissed_period < now ? u.dismissed_period : now;
    const cc = ccMap.get(u.id) || null;
    const active = u.status !== 'nofaol';
    for (let p = start; p <= end; p = shiftPeriod(p, 1)) {
      const s = sm.get(`${u.id}:${p}`);
      const accrued = (active ? int(u.salary) : 0) + int(s?.bonus) - int(s?.jarima);
      const d = accrualDesired(u, p, accrued, cc);
      if (d) out.push(d);
    }
    // Boshlanishdan oldingi bonus/jarima ham yo'qolmasin
    for (const r of sums) {
      if (r.user_id !== u.id || (r.period >= start && r.period <= end)) continue;
      const d = accrualDesired(u, r.period, int(r.bonus) - int(r.jarima), cc);
      if (d) out.push(d);
    }
  }
  return out;
}

/* ═════════════════════ 5. Tekshirish kerak ═════════════════════ */

async function writeIssues(list) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const keys = list.map((i) => i.k);
    if (keys.length) {
      await conn.query(
        `INSERT INTO sync_issues (k, kind, ref, message, data) VALUES ?
         ON DUPLICATE KEY UPDATE kind = VALUES(kind), ref = VALUES(ref), message = VALUES(message), data = VALUES(data), last_seen = CURRENT_TIMESTAMP`,
        [list.map((i) => [i.k, i.kind, String(i.ref || '').slice(0, 64), String(i.message).slice(0, 500), JSON.stringify(i.data || null)])]);
      await conn.query(`DELETE FROM sync_issues WHERE k NOT IN (${keys.map(() => '?').join(',')})`, keys);
    } else {
      await conn.query('DELETE FROM sync_issues');
    }
    await conn.commit();
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}

/* ═════════════════════ Asosiy sikl ═════════════════════ */

let running = null;

export async function runSync({ mongo = true, reason = 'avtomatik' } = {}) {
  if (running) return running;
  running = (async () => {
    const started = Date.now();
    const stats = { reason };
    const lock = await one("SELECT GET_LOCK('bugalter_sync', 30) l");
    if (!lock?.l) throw new Error('Sinxronlash boshqa jarayonda ketmoqda');
    try {
      await q(`INSERT INTO sync_state (name, last_run) VALUES ('main', NOW()) ON DUPLICATE KEY UPDATE last_run = NOW()`);
      if (mongo) {
        try {
          stats.mongo = await storeMongo(await pullMongo());
        } catch (e) {
          stats.mongo_error = e.message;
          await q(`INSERT INTO sync_state (name, last_run, last_error) VALUES ('mongo', NOW(), ?)
                   ON DUPLICATE KEY UPDATE last_run = NOW(), last_error = VALUES(last_error)`, [String(e.message).slice(0, 500)]);
        }
        if (!stats.mongo_error) {
          await q(`INSERT INTO sync_state (name, last_run, last_ok, last_error) VALUES ('mongo', NOW(), NOW(), NULL)
                   ON DUPLICATE KEY UPDATE last_run = NOW(), last_ok = NOW(), last_error = NULL`);
        }
      }
      await autoLinkCouriers();
      stats.post = await postAll();
      stats.issues = await refreshIssues(stats.post.blocked);
      stats.ms = Date.now() - started;
      await q(`UPDATE sync_state SET last_ok = NOW(), last_error = ?, stats = ? WHERE name = 'main'`,
        [stats.mongo_error ? `Mongo: ${stats.mongo_error}`.slice(0, 500) : null, JSON.stringify(stats)]);
      return stats;
    } catch (e) {
      await q(`UPDATE sync_state SET last_error = ? WHERE name = 'main'`, [String(e.message).slice(0, 500)]).catch(() => {});
      throw e;
    } finally {
      await q("SELECT RELEASE_LOCK('bugalter_sync')").catch(() => {});
    }
  })();
  try { return await running; } finally { running = null; }
}

/** Barcha manbalar bo'yicha kerakli yozuvlarni qurib, jurnalga tenglashtiradi */
export async function postAll() {
  const s = await getSettings();
  const ccMap = await userCcMap();
  const logCc = await logisticsCcId();
  const ckeys = await courierKeyMap();

  const orders = await q('SELECT * FROM src_orders');
  const costs = await orderCosts();
  const byId = new Map(orders.map((o) => [o.order_id, o]));
  const payments = await q("SELECT * FROM src_payments WHERE state = 'paid'");

  const orderList = [];
  for (const o of orders) {
    const sale = saleDesired(o, costs.get(o.order_id) || [], s);
    if (sale) orderList.push(sale);
    const sh = shipmentDesired(o, s);
    if (sh) orderList.push(sh);
  }
  const payList = [];
  for (const p of payments) {
    const o = byId.get(p.order_id);
    const d = paymentDesired(p, o, s, o?.courier_mongo_id ? ckeys.get(o.courier_mongo_id) : null);
    if (d) payList.push(d);
  }

  const cEntries = await q(`SELECT e.*, m.account_id, m.order_id AS m_order_id, m.classify
    FROM ${V('courier_entries')} e LEFT JOIN courier_meta m ON m.courier_entry_id = e.id`);
  const courierList = cEntries.map((e) => courierDesired(e,
    { account_id: e.account_id, order_id: e.m_order_id, classify: e.classify }, s, { logisticsCc: logCc })).filter(Boolean);

  const exps = await q(`SELECT x.*, m.department_id, m.account_id, m.accounting_period, m.paid_amount
    FROM ${V('expenses')} x LEFT JOIN expense_meta m ON m.expense_id = x.id`);
  const expList = exps.map((x) => expenseDesired(x, x, s)).filter(Boolean);

  const sal = await q(`SELECT e.*, m.account_id, u.full_name FROM ${V('salary_entries')} e
    LEFT JOIN salary_meta m ON m.salary_entry_id = e.id LEFT JOIN ${V('users')} u ON u.id = e.user_id`);
  const salList = [
    ...(await payrollDesired(ccMap)),
    ...sal.map((e) => salaryPaymentDesired(e, e, s, ccMap.get(e.user_id) || null, e.full_name)).filter(Boolean),
  ];

  const out = { blocked: [] };
  const run = async (name, list) => tx(async (conn) => {
    const ctx = { closed: await closedPeriods(conn), blocked: out.blocked };
    out[name] = await syncSource(conn, SRC[name], list, ctx);
  });
  await run('order', orderList);
  await run('payment', payList);
  await run('courier', courierList);
  await run('expense', expList);
  await run('salary', salList);
  return out;
}

/** "Tekshirish kerak" ro'yxati — har sinxronda qaytadan quriladi */
export async function refreshIssues(blocked = []) {
  const s = await getSettings();
  const list = [];
  const orders = await q("SELECT * FROM src_orders WHERE status <> 'canceled' OR handed_off_at IS NOT NULL");
  const costs = await orderCosts();
  for (const o of orders) {
    const c = costs.get(o.order_id) || [];
    const am = orderAmounts(o, c);
    if (o.status === 'delivered') {
      if (am.T === null) {
        list.push({ k: `tannarx:${o.order_id}`, kind: 'tannarx_yoq', ref: o.order_id,
          message: `${o.order_number}: ${am.costs_total - am.costs_known} ta mahsulot tannarxi yo‘q`,
          data: { order_number: o.order_number, day: o.delivered_day } });
      } else if (am.costs_confirmed < am.costs_total) {
        list.push({ k: `taxminiy:${o.order_id}`, kind: 'tannarx_taxminiy', ref: o.order_id,
          message: `${o.order_number}: tannarx katalogdan (taxminiy) — xarid narxi bilan tasdiqlang`,
          data: { order_number: o.order_number, day: o.delivered_day } });
      }
    }
    const post = o.delivery_type === 'uzpost' || o.delivery_type === 'bts';
    if (post && (o.handed_off_at || o.status === 'delivered') && (o.shipment_cost === null || o.shipment_cost === undefined)) {
      list.push({ k: `api:${o.order_id}`, kind: 'dostavka_kutilmoqda', ref: o.order_id,
        message: `${o.order_number}: API dostavka xarajati kutilmoqda (${o.delivery_type})`,
        data: { order_number: o.order_number, day: o.delivered_day || o.created_day } });
    }
    const base = s.free_threshold_base === 'after_discount' ? int(o.total_amount) - int(o.discount_amount) : int(o.total_amount);
    const exp = expectedDelivery(o.service, base, s.tariffs);
    if (exp !== null && exp !== int(o.delivery_fee) && o.status !== 'canceled') {
      list.push({ k: `tarif:${o.order_id}`, kind: 'dostavka_tarif', ref: o.order_id,
        message: `${o.order_number}: bazadagi dostavka ${int(o.delivery_fee).toLocaleString('ru')} so‘m, tarif bo‘yicha ${exp.toLocaleString('ru')}`,
        data: { order_number: o.order_number, expected: exp, actual: int(o.delivery_fee) } });
    }
  }
  // To'lov bor, buyurtmasi yo'q
  const orphan = await q(`SELECT p.payment_id, p.order_id, p.amount FROM src_payments p
    LEFT JOIN src_orders o ON o.order_id = p.order_id WHERE p.state = 'paid' AND o.order_id IS NULL`);
  for (const p of orphan) {
    list.push({ k: `orphan:${p.payment_id}`, kind: 'tolov_buyurtmasiz', ref: p.payment_id,
      message: `To‘lov ${p.payment_id} (${int(p.amount).toLocaleString('ru')}) — buyurtmasi topilmadi`, data: p });
  }
  // Bekor qilingan, lekin to'langan — mijozga qaytarish kerak bo'lishi mumkin
  const adv = await q(`SELECT o.order_id, o.order_number, SUM(p.amount) amt FROM src_orders o
    JOIN src_payments p ON p.order_id = o.order_id AND p.state = 'paid'
    WHERE o.status = 'canceled' GROUP BY o.order_id, o.order_number`);
  for (const a of adv) {
    list.push({ k: `refund:${a.order_id}`, kind: 'mijoz_qaytarish', ref: a.order_id,
      message: `${a.order_number}: bekor qilingan, lekin ${int(a.amt).toLocaleString('ru')} so‘m to‘langan — mijozga qaytarilganini tekshiring`,
      data: a });
  }
  // Bog'lanmagan kuryer
  const unl = await q(`SELECT l.mongo_user_id, l.name, COUNT(o.order_id) n FROM courier_links l
    LEFT JOIN src_orders o ON o.courier_mongo_id = l.mongo_user_id AND o.delivery_type = 'tezkor'
    WHERE l.vazifa_user_id IS NULL GROUP BY l.mongo_user_id, l.name`);
  for (const u of unl) {
    list.push({ k: `courier:${u.mongo_user_id}`, kind: 'kuryer_boglanmagan', ref: u.mongo_user_id,
      message: `Do‘kondagi kuryer "${u.name}" vazifa xodimiga bog‘lanmagan (${u.n} ta tezkor buyurtma)`, data: u });
  }
  // Manbasi aniqlanmagan pul (suspense)
  const sus = await q(`SELECT e.source_system, e.source_id, e.event_type, e.memo, e.accounting_date, l.amount
    FROM postings p JOIN ledger_entries e ON e.id = p.entry_id
    JOIN ledger_lines l ON l.entry_id = e.id AND l.account = 'suspense'`);
  for (const r of sus) {
    list.push({ k: `suspense:${r.source_system}:${r.source_id}:${r.event_type}`, kind: 'hisob_korsatilmagan', ref: `${r.source_system}:${r.source_id}`,
      message: `${r.memo} (${r.accounting_date}) — qaysi kompaniya hisobidan ekani ko‘rsatilmagan`,
      data: { source_system: r.source_system, source_id: r.source_id, event_type: r.event_type, amount: r.amount, day: String(r.accounting_date).slice(0, 10) } });
  }
  for (const b of blocked) {
    list.push({ k: `closed:${b.source_system}:${b.source_id}:${b.event_type}`, kind: 'yopiq_davr', ref: `${b.source_system}:${b.source_id}`,
      message: b.reason, data: b });
  }
  await writeIssues(list);
  return list.length;
}

/* ═════════════════════ Fon rejimi ═════════════════════ */

export function startSyncLoop() {
  const every = Math.max(60, Number(process.env.SYNC_INTERVAL_SEC || 180)) * 1000;
  const tick = () => runSync().then((s) => {
    const p = s.post || {};
    const changed = ['order', 'payment', 'courier', 'expense', 'salary']
      .map((k) => (p[k] ? p[k].new + p[k].changed + p[k].removed : 0)).reduce((a, b) => a + b, 0);
    if (changed || s.mongo_error) console.log(`[sync] ${changed} ta o‘zgarish, ${s.issues} ta tekshiruv${s.mongo_error ? `, Mongo: ${s.mongo_error}` : ''} (${s.ms} ms)`);
  }).catch((e) => console.error('[sync] xato:', e.message));
  setTimeout(tick, 3000);
  setInterval(tick, every).unref?.();
}

// `npm run sync` — bir martalik qo'lda ishga tushirish
if (process.argv[1] && process.argv[1].endsWith('sync.js') && process.argv.includes('--once')) {
  runSync({ reason: 'qo‘lda (CLI)' })
    .then((s) => { console.log(JSON.stringify(s, null, 2)); process.exit(0); })
    .catch((e) => { console.error(e); process.exit(1); });
}

/** Bitta buyurtmani darhol qayta yozish (tannarx tasdiqlanganda) — sinxronni kutmasdan */
export async function repostOrder(orderId, user) {
  const s = await getSettings();
  const o = await one('SELECT * FROM src_orders WHERE order_id = ?', [orderId]);
  if (!o) return null;
  const costs = (await orderCosts([orderId])).get(orderId) || [];
  return tx(async (conn) => {
    const ctx = { closed: await closedPeriods(conn), blocked: [], reason: `Tannarx yangilandi — ${user?.full_name || ''}` };
    const { applyDesired } = await import('./ledger.js');
    const d = saleDesired(o, costs, s);
    const r = await applyDesired(conn, { source_system: SRC.order, source_id: orderId, event_type: 'sale' },
      d ? { ...d, source_system: SRC.order, created_by: user?.id, created_by_name: user?.full_name } : null, ctx);
    return { result: r, blocked: ctx.blocked };
  });
}
