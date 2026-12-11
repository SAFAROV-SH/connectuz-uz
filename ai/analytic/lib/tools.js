// Agent vositalari: MongoDB'dan o'qish, tayyor hisobotlar, hisoblash va bilim xotirasi.
// MCP server (lib/mcp.js) shularni Claude'ga beradi. Har bir vosita JSON qaytaradi.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getDb, parseJSON, toPlain, assertReadOnly, ROOT } = require('./db');
const knowledge = require('./knowledge');
const tracking = require('./tracking');
const meta = require('./meta');
const youtube = require('./youtube');

const TZ_OFFSET_MS = 5 * 3600 * 1000; // Toshkent: UTC+5, yozgi vaqt yo'q
const MAX_OUT = 60000;

// ── Sana yordamchilari ───────────────────────────────────────────
// "2026-10-01" → Toshkent kun boshi (UTC). to — kun oxiri (kiradi).
function dayStart(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Sana YYYY-MM-DD ko'rinishida bo'lishi kerak: "${s}"`);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - TZ_OFFSET_MS);
}
function period(from, to) {
  const start = from ? dayStart(from) : new Date(0);
  const end = to ? new Date(dayStart(to).getTime() + 864e5 - 1) : new Date();
  if (start > end) throw new Error('Davr boshi oxiridan keyin turibdi');
  return { start, end };
}
const tashkentDay = (d) => new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);

function out(obj) {
  let s = JSON.stringify(toPlain(obj));
  if (s.length > MAX_OUT) {
    s = s.slice(0, MAX_OUT) + `…[QISQARTIRILDI: javob ${s.length} belgi. limit/$project/$group bilan toraytiring]`;
  }
  return s;
}

const COLL_RE = /^[a-zA-Z0-9_.-]{1,64}$/;
async function coll(name) {
  if (!COLL_RE.test(String(name || ''))) throw new Error('Kolleksiya nomi noto\'g\'ri');
  return (await getDb()).collection(name);
}
const clamp = (n, d, max) => Math.max(1, Math.min(Number(n) || d, max));

// ── Moliya (backend FinanceService bilan AYNAN bir xil mantiq) ───
const FIN_KEYS = {
  clickCommissionPercent: 'finance.commission.click',
  uzpostEcomPercent: 'finance.commission.uzpostEcom',
  btsEcomPercent: 'finance.commission.btsEcom',
  taxPercent: 'finance.tax.percent',
  packagingCost: 'finance.packaging.cost',
  uzpostShipmentCost: 'finance.logistics.uzpost',
  btsShipmentCost: 'finance.logistics.bts',
  tezkorShipmentCost: 'finance.logistics.tezkor',
};
const LOGISTICS_KEY = { tezkor: 'tezkorShipmentCost', uzpost: 'uzpostShipmentCost', bts: 'btsShipmentCost' };
const PENDING_PAYMENT_NOR = { $nor: [{ paymentMethod: 'click', paymentStatus: 'unpaid' }] };

async function financeRates(db) {
  const docs = await db.collection('app_settings').find({ key: { $in: Object.values(FIN_KEYS) } }).toArray();
  const byKey = Object.fromEntries(docs.map((d) => [d.key, Number(d.value) || 0]));
  return Object.fromEntries(Object.entries(FIN_KEYS).map(([k, key]) => [k, byKey[key] ?? 0]));
}

async function financeSummary({ from, to }) {
  const db = await getDb();
  const { start, end } = period(from, to);
  const match = { $match: { createdAt: { $gte: start, $lte: end }, status: { $ne: 'canceled' }, ...PENDING_PAYMENT_NOR } };
  const orders = db.collection('orders');
  const [rates, buckets, [cogsRow]] = await Promise.all([
    financeRates(db),
    orders.aggregate([match, { $group: {
      _id: { deliveryType: '$deliveryType', paymentMethod: '$paymentMethod' },
      count: { $sum: 1 },
      revenue: { $sum: { $ifNull: ['$finalAmount', 0] } },
      deliveryRevenue: { $sum: { $ifNull: ['$deliveryFee', 0] } },
      knownCost: { $sum: { $ifNull: ['$shipmentCost', 0] } },
      knownCostCount: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$shipmentCost', null] }, null] }, 0, 1] } },
    } }], { allowDiskUse: true }).toArray(),
    orders.aggregate([match, { $unwind: '$products' },
      { $lookup: { from: 'products', localField: 'products.productId', foreignField: '_id', pipeline: [{ $project: { variants: 1 } }], as: 'product' } },
      { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      { $addFields: { matchedVariant: { $first: { $filter: { input: { $ifNull: ['$product.variants', []] }, as: 'v', cond: { $and: [
        { $eq: [{ $ifNull: ['$$v.colorLabel', null] }, { $ifNull: ['$products.colorLabel', null] }] },
        { $eq: [{ $ifNull: ['$$v.modelLabel', null] }, { $ifNull: ['$products.modelLabel', null] }] },
      ] } } } } } },
      { $addFields: { unitCost: { $ifNull: ['$matchedVariant.costPrice', { $first: { $ifNull: ['$product.variants.costPrice', []] } }] } } },
      { $group: { _id: null,
        cogs: { $sum: { $multiply: [{ $ifNull: ['$unitCost', 0] }, { $ifNull: ['$products.count', 0] }] } },
        missingCostLines: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$unitCost', null] }, null] }, 1, 0] } },
        lines: { $sum: 1 } } },
    ], { allowDiskUse: true }).toArray(),
  ]);

  const pct = (a, p) => Math.round((a * p) / 100);
  const byDelivery = { tezkor: 0, uzpost: 0, bts: 0 };
  const logistics = { tezkor: 0, uzpost: 0, bts: 0, fromApi: 0, manual: 0 };
  let total = 0, online = 0, revenue = 0, deliveryRevenue = 0, onlineRev = 0, uzCod = 0, btsCod = 0;
  for (const b of buckets) {
    const t = b._id.deliveryType, isOnline = b._id.paymentMethod === 'click';
    total += b.count; revenue += b.revenue; deliveryRevenue += b.deliveryRevenue;
    if (isOnline) { online += b.count; onlineRev += b.revenue; }
    else if (t === 'uzpost') uzCod += b.revenue;
    else if (t === 'bts') btsCod += b.revenue;
    if (byDelivery[t] === undefined) continue;
    byDelivery[t] += b.count;
    const unknown = b.count - b.knownCostCount;
    logistics[t] += b.knownCost + unknown * rates[LOGISTICS_KEY[t]];
    logistics.fromApi += b.knownCostCount; logistics.manual += unknown;
  }
  for (const k of ['tezkor', 'uzpost', 'bts']) logistics[k] = Math.round(logistics[k]);
  logistics.total = logistics.tezkor + logistics.uzpost + logistics.bts;
  const commissions = { click: pct(onlineRev, rates.clickCommissionPercent), uzpostEcom: pct(uzCod, rates.uzpostEcomPercent), btsEcom: pct(btsCod, rates.btsEcomPercent) };
  commissions.total = commissions.click + commissions.uzpostEcom + commissions.btsEcom;
  const cogs = Math.round(cogsRow?.cogs ?? 0);
  const tax = pct(revenue, rates.taxPercent);
  const packaging = Math.round(total * rates.packagingCost);
  const costsTotal = cogs + logistics.total + commissions.total + tax + packaging;
  const profit = revenue - costsTotal;

  const warnings = [];
  const unset = [['clickCommissionPercent', 'Click komissiyasi'], ['uzpostEcomPercent', 'UzPost e-com'], ['btsEcomPercent', 'BTS e-com'], ['taxPercent', 'Soliq'], ['packagingCost', 'Qadoqlash']]
    .filter(([k]) => !rates[k]).map(([, l]) => l);
  if (unset.length) warnings.push(`Stavkasi kiritilmagan (0 deb hisoblandi): ${unset.join(', ')}`);
  if (logistics.manual) warnings.push(`${logistics.manual} ta jo'natma narxi tashuvchi API'sidan kelmagan — sozlamadagi zaxira narx (${['uzpost', 'bts', 'tezkor'].map((k) => `${k}: ${rates[LOGISTICS_KEY[k]]}`).join(', ')}) ishlatildi`);
  if (cogsRow?.missingCostLines) warnings.push(`${cogsRow.missingCostLines} ta buyurtma qatorida tannarx (costPrice) yo'q — foyda haqiqiydan YUQORI ko'rinadi`);
  warnings.push("costPrice ba'zi mahsulotlarda dollarda kiritilgan bo'lishi mumkin (masalan 11.7) — tannarx past ko'rinsa shuni tekshiring");

  return {
    period: { from: tashkentDay(start), to: tashkentDay(end), note: "Davrda YARATILGAN, bekor qilinmagan, 'to'lov kutilmoqda' bo'lmagan buyurtmalar (admin paneldagi 'Foyda hisobi' bilan bir xil)" },
    rates,
    orders: { total, cod: total - online, online, byDelivery },
    revenue: { total: revenue, goods: revenue - deliveryRevenue, delivery: deliveryRevenue },
    costs: { cogs, logistics, commissions, tax, packaging, total: costsTotal },
    profit: { amount: profit, marginPercent: revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : null },
    warnings,
  };
}

// ── Tezkor umumiy ko'rinish (bitta chaqiruvda asosiy KPI'lar) ────
async function kpiSnapshot({ from, to }) {
  const db = await getDb();
  const { start, end } = period(from, to);
  const len = end - start;
  const prev = { start: new Date(start - len - 1), end: new Date(start - 1) };
  const ordersAgg = (s, e) => db.collection('orders').aggregate([
    { $match: { createdAt: { $gte: s, $lte: e } } },
    { $facet: {
      byStatus: [{ $group: { _id: '$status', n: { $sum: 1 }, sum: { $sum: '$finalAmount' } } }],
      byDelivery: [{ $match: { status: { $ne: 'canceled' } } }, { $group: { _id: '$deliveryType', n: { $sum: 1 }, sum: { $sum: '$finalAmount' } } }],
      byPayment: [{ $match: { status: { $ne: 'canceled' } } }, { $group: { _id: { m: '$paymentMethod', s: '$paymentStatus' }, n: { $sum: 1 }, sum: { $sum: '$finalAmount' } } }],
      confirmation: [{ $group: { _id: '$confirmationStatus', n: { $sum: 1 } } }],
      active: [{ $match: { status: { $ne: 'canceled' }, ...PENDING_PAYMENT_NOR } },
        { $group: { _id: null, n: { $sum: 1 }, gmv: { $sum: '$finalAmount' }, avg: { $avg: '$finalAmount' }, discount: { $sum: '$discountAmount' }, buyers: { $addToSet: '$userId' } } },
        { $project: { _id: 0, n: 1, gmv: 1, avg: { $round: ['$avg', 0] }, discount: 1, buyers: { $size: '$buyers' } } }],
      cancelReasons: [{ $match: { status: 'canceled' } }, { $group: { _id: { $ifNull: ['$cancelReason', "(sabab yo'q)"] }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }],
    } },
  ]).toArray().then((r) => r[0]);
  const [cur, before, newUsers, newUsersPrev, top] = await Promise.all([
    ordersAgg(start, end), ordersAgg(prev.start, prev.end),
    db.collection('users').countDocuments({ createdAt: { $gte: start, $lte: end }, role: 'user', deletedAt: null }),
    db.collection('users').countDocuments({ createdAt: { $gte: prev.start, $lte: prev.end }, role: 'user', deletedAt: null }),
    db.collection('orders').aggregate([
      { $match: { createdAt: { $gte: start, $lte: end }, status: { $ne: 'canceled' } } }, { $unwind: '$products' },
      { $group: { _id: '$products.productId', qty: { $sum: '$products.count' }, orders: { $sum: 1 } } }, { $sort: { qty: -1 } }, { $limit: 10 },
      { $lookup: { from: 'products', localField: '_id', foreignField: '_id', pipeline: [{ $project: { title: 1, price: { $min: '$variants.price' } } }], as: 'p' } },
      { $project: { qty: 1, orders: 1, title: { $first: '$p.title' }, price: { $first: '$p.price' } } },
    ]).toArray(),
  ]);
  return {
    period: { from: tashkentDay(start), to: tashkentDay(end) },
    previousPeriod: { from: tashkentDay(prev.start), to: tashkentDay(prev.end), note: 'Taqqoslash uchun teng uzunlikdagi oldingi davr' },
    current: cur, previous: { byStatus: before.byStatus, active: before.active },
    newUsers: { current: newUsers, previous: newUsersPrev },
    topProducts: top,
    notes: "active = bekor qilinmagan va to'lov kutilmayotgan buyurtmalar; GMV = finalAmount yig'indisi (yetkazish haqi bilan). Tushum (dashboard ma'nosida) = faqat delivered.",
  };
}

// ── Sxema: namunadan maydonlar, tiplar, uchrash foizi ────────────
async function schema({ collection, sample = 300 }) {
  const c = await coll(collection);
  const n = clamp(sample, 300, 1000);
  const docs = await c.aggregate([{ $sample: { size: n } }]).toArray();
  const fields = {};
  const walk = (v, p, seen) => {
    const t = v === null ? 'null' : Array.isArray(v) ? 'array' : v instanceof Date ? 'date' : v?._bsontype ? v._bsontype : typeof v;
    const f = (fields[p] ||= { types: {}, docs: 0, examples: [] });
    f.types[t] = (f.types[t] || 0) + 1;
    if (!seen.has(p)) { seen.add(p); f.docs++; }
    if (['string', 'number', 'boolean'].includes(t) && f.examples.length < 3 && !f.examples.includes(v)) f.examples.push(typeof v === 'string' ? v.slice(0, 60) : v);
    if (t === 'array') v.slice(0, 20).forEach((x) => walk(x, p + '[]', seen));
    else if (t === 'object' && p.split('.').length < 4) for (const k of Object.keys(v)) walk(v[k], p ? `${p}.${k}` : k, seen);
  };
  for (const d of docs) walk(d, '', new Set());
  delete fields[''];
  const total = await c.estimatedDocumentCount();
  const indexes = (await c.indexes()).map((i) => Object.keys(i.key).map((k) => `${k}:${i.key[k]}`).join(',') + (i.unique ? ' UNIQUE' : ''));
  return {
    collection, totalDocs: total, sampled: docs.length, indexes,
    fields: Object.fromEntries(Object.entries(fields).map(([p, f]) => [p, { types: f.types, presence: Math.round((f.docs / Math.max(docs.length, 1)) * 100) + '%', examples: f.examples }])),
  };
}

// ── Vositalar ro'yxati (MCP uchun) ───────────────────────────────
const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const jsonish = (desc) => ({ description: desc, anyOf: [{ type: 'object' }, { type: 'array' }, { type: 'string' }] });

const TOOLS = [
  {
    name: 'kpi_snapshot',
    description: "Tezkor umumiy ko'rinish: davr bo'yicha buyurtmalar (holat, yetkazish, to'lov kesimida), GMV, o'rtacha chek, xaridorlar, bekor qilish sabablari, yangi foydalanuvchilar, TOP-10 mahsulot va oldingi teng davr bilan taqqoslash. Umumiy hisobot so'ralsa BIRINCHI shu.",
    inputSchema: S({ from: { type: 'string', description: 'YYYY-MM-DD (Toshkent), kiradi' }, to: { type: 'string', description: 'YYYY-MM-DD, kiradi. Bo\'sh = hozir' } }, ['from']),
    run: kpiSnapshot,
  },
  {
    name: 'finance_summary',
    description: "Foyda hisobi — admin paneldagi 'Foyda hisobi' bilan AYNAN bir xil formula: tushum, tannarx (COGS), logistika, komissiyalar (Click/UzPost/BTS e-com), soliq, qadoqlash, sof foyda va marja, ogohlantirishlar. Foyda/xarajat/marja so'ralsa shuni ishlat.",
    inputSchema: S({ from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD (bo\'sh = bugun)' } }, ['from']),
    run: financeSummary,
  },
  {
    name: 'aggregate',
    description: "MongoDB aggregation pipeline (FAQAT O'QISH). Murakkab tahlilning asosiy vositasi: $match/$group/$lookup/$facet/$bucket/$dateTrunc va h.k. ObjectId: {\"$oid\":\"...\"}, sana: {\"$date\":\"2026-10-01T00:00:00+05:00\"}. Natijani $group/$project/$limit bilan ixcham qil — xom hujjatlarni ko'p tortma.",
    inputSchema: S({ collection: { type: 'string' }, pipeline: jsonish('Pipeline massivi (EJSON)'), limit: { type: 'integer', description: 'Maks qatorlar (default 200, maks 1000)' } }, ['collection', 'pipeline']),
    async run({ collection, pipeline, limit }) {
      const p = parseJSON(pipeline);
      if (!Array.isArray(p)) throw new Error('pipeline massiv bo\'lishi kerak');
      assertReadOnly(p);
      const t = Date.now();
      const rows = await (await coll(collection)).aggregate([...p, { $limit: clamp(limit, 200, 1000) }], { allowDiskUse: true, maxTimeMS: 45000 }).toArray();
      return { rows: rows.length, ms: Date.now() - t, result: rows };
    },
  },
  {
    name: 'find',
    description: "Hujjatlarni topish (FAQAT O'QISH). Aniq yozuvlarni ko'rish uchun (masalan buyurtma raqami bo'yicha). projection bilan faqat kerakli maydonlarni ol.",
    inputSchema: S({ collection: { type: 'string' }, filter: jsonish('Filtr (EJSON)'), projection: jsonish('Projection'), sort: jsonish('Sort'), limit: { type: 'integer', description: 'default 20, maks 200' }, skip: { type: 'integer' } }, ['collection']),
    async run({ collection, filter, projection, sort, limit, skip }) {
      const f = parseJSON(filter) || {};
      assertReadOnly(f);
      const cur = (await coll(collection)).find(f, { projection: parseJSON(projection) || undefined, maxTimeMS: 30000 })
        .sort(parseJSON(sort) || { _id: -1 }).skip(Math.max(0, Number(skip) || 0)).limit(clamp(limit, 20, 200));
      const docs = await cur.toArray();
      return { count: docs.length, docs };
    },
  },
  {
    name: 'count',
    description: 'Filtr bo\'yicha hujjatlar soni.',
    inputSchema: S({ collection: { type: 'string' }, filter: jsonish('Filtr (EJSON)') }, ['collection']),
    async run({ collection, filter }) {
      const f = parseJSON(filter) || {};
      assertReadOnly(f);
      return { count: await (await coll(collection)).countDocuments(f, { maxTimeMS: 30000 }) };
    },
  },
  {
    name: 'distinct',
    description: 'Maydonning takrorlanmas qiymatlari (enum qiymatlarni bilish uchun qulay).',
    inputSchema: S({ collection: { type: 'string' }, field: { type: 'string' }, filter: jsonish('Filtr (EJSON)') }, ['collection', 'field']),
    async run({ collection, field, filter }) {
      const f = parseJSON(filter) || {};
      assertReadOnly(f);
      const v = await (await coll(collection)).distinct(String(field), f, { maxTimeMS: 30000 });
      return { count: v.length, values: v.slice(0, 500) };
    },
  },
  {
    name: 'schema',
    description: "Kolleksiyaning HAQIQIY tuzilishi: tasodifiy namunadan maydonlar, tiplar, uchrash foizi, misollar va indekslar. Bilim bazasida yo'q kolleksiya/maydon uchun yoki shubha bo'lsa ishlat.",
    inputSchema: S({ collection: { type: 'string' }, sample: { type: 'integer', description: 'default 300' } }, ['collection']),
    run: schema,
  },
  {
    name: 'collections',
    description: "Bazadagi barcha kolleksiyalar va ulardagi hujjatlar soni (jonli).",
    inputSchema: S({}),
    async run() {
      const db = await getDb();
      const list = await db.listCollections({}, { nameOnly: true }).toArray();
      const rows = await Promise.all(list.map(async (c) => ({ name: c.name, docs: await db.collection(c.name).estimatedDocumentCount() })));
      return rows.sort((a, b) => b.docs - a.docs);
    },
  },
  {
    name: 'calculate',
    description: "Aniq arifmetika: foiz, ulush, o'sish, farq. Ichingdan hisoblama — shu vositani ishlat. Bir nechta ifodani bir chaqiruvda ber. Ruxsat: sonlar, + - * / % ** ( ), round/min/max/abs/sqrt/floor/ceil.",
    inputSchema: S({ expressions: { type: 'object', description: '{"nom": "ifoda"} — masalan {"osish_foiz": "(1250-1000)/1000*100"}', additionalProperties: { type: 'string' } } }, ['expressions']),
    async run({ expressions }) {
      const res = {};
      for (const [k, e] of Object.entries(expressions || {})) {
        const expr = String(e);
        if (!/^[\d\s+\-*/%().,eE]*$/.test(expr.replace(/\b(round|min|max|abs|sqrt|floor|ceil)\b/g, ''))) { res[k] = 'XATO: ruxsat etilmagan belgi'; continue; }
        try {
          const v = Function('round', 'min', 'max', 'abs', 'sqrt', 'floor', 'ceil', `"use strict"; return (${expr});`)(
            (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, Math.min, Math.max, Math.abs, Math.sqrt, Math.floor, Math.ceil);
          res[k] = Number.isFinite(v) ? v : String(v);
        } catch (err) { res[k] = 'XATO: ' + err.message; }
      }
      return res;
    },
  },
  {
    name: 'set_weight',
    description: "YAGONA YOZUV: mahsulot og'irligini (products.weight, KILOGRAMM, 3 xona kasr: 0.2 = 200 g) o'zgartiradi. Boshqa maydonlarga tegmaydi. FAQAT foydalanuvchi aniq og'irlik kiritishni/tuzatishni so'raganda ishlat; avval find bilan to'g'ri mahsulot _id sini aniqla, gramm berilsa kg ga aylantir. null — og'irlikni tozalash. Bir chaqiruvda 50 tagacha. Javobda eski va yangi qiymat bor — foydalanuvchiga ko'rsat.",
    inputSchema: S({
      items: { type: 'array', description: '[{product_id, weight}]', items: S({
        product_id: { type: 'string', description: 'products._id (24 belgili hex)' },
        weight: { type: ['number', 'null'], description: "kg, 0 < w ≤ 100, yoki null" },
      }, ['product_id', 'weight']) },
    }, ['items']),
    async run({ items }) {
      if (!Array.isArray(items) || !items.length || items.length > 50) throw new Error('items: 1–50 ta');
      const { setProductWeight } = require('./db');
      const results = [];
      for (const it of items) {
        try { results.push({ ok: true, ...(await setProductWeight(it.product_id, it.weight)) }); }
        catch (e) { results.push({ ok: false, product_id: it.product_id, error: e.message }); }
      }
      return { results };
    },
  },
  {
    name: 'tracking_check',
    description: "JONLI: aniq jo'natma(lar)ni BTS/UzPost API'sidan HOZIR tekshiradi (OperatorCRM 'Pochtalar' bilan bir xil manba). FAQAT foydalanuvchi 'API dan tekshir', 'pochtadan/tashuvchidan tekshir', 'jonli holat' desa ishlat. Kalit: buyurtma raqami (ORD-...), barkod, externalShipmentId yoki order _id. Ko'pi bilan 60 ta. Bazadagi va API'dagi holatni yonma-yon qaytaradi.",
    inputSchema: S({ ids: { type: 'array', items: { type: 'string' }, description: 'ORD-..., barkod yoki jo\'natma raqamlari' } }, ['ids']),
    run: tracking.trackingCheck,
  },
  {
    name: 'tracking_scan',
    description: "JONLI: filtr bo'yicha jo'natmalar ro'yxatini olib, har birini BTS/UzPost API'sidan tekshiradi va farqlarni chiqaradi (masalan 'yo'ldagi barcha BTS posilkalarni API dan tekshir'). FAQAT foydalanuvchi API/jonli tekshiruvni so'raganda. Sekinroq (~0.3–0.7 s / dona).",
    inputSchema: S({
      carrier: { type: 'string', enum: ['bts', 'uzpost'], description: "Bo'sh = ikkalasi" },
      state: { type: 'string', enum: ['not_created', 'created', 'in_transit', 'delivered', 'canceled', 'failed', 'returned', 'unknown'], description: 'Bazadagi holat bo\'yicha filtr (default in_transit)' },
      days: { type: 'integer', description: 'Oxirgi necha kun (default 30)' },
      limit: { type: 'integer', description: 'Maks jo\'natma (default 40, maks 60)' },
    }),
    run: tracking.trackingScan,
  },
  {
    name: 'tracking_stats',
    description: "Kuzatuv API'sidan BTS/UzPost jo'natmalar sanog'i holat va tashuvchi kesimida (bazada saqlangan holat, jonli emas).",
    inputSchema: S({ days: { type: 'integer', description: 'default 30, maks 365' } }),
    run: tracking.trackingStats,
  },
  {
    name: 'tracking_list',
    description: "Kuzatuv API'sidan jo'natmalar ro'yxati (saqlangan holat, jonli emas): tashuvchi, holat, qidiruv (q: raqam/ism/telefon), davr bo'yicha.",
    inputSchema: S({
      carrier: { type: 'string', enum: ['bts', 'uzpost'] },
      state: { type: 'string', enum: ['not_created', 'created', 'in_transit', 'delivered', 'canceled', 'failed', 'returned', 'unknown'] },
      q: { type: 'string' }, from: { type: 'string', description: 'ISO sana' }, to: { type: 'string', description: 'ISO sana' },
      limit: { type: 'integer' }, offset: { type: 'integer' },
    }),
    run: tracking.trackingList,
  },
  // ── Instagram (connectmobile_uz) va Meta reklama (Connect kabineti) — FAQAT O'QISH ──
  {
    name: 'ig_overview',
    description: "Instagram connectmobile_uz profili: obunachilar, bio, davr bo'yicha akkaunt ko'rsatkichlari (reach, views, accounts_engaged, total_interactions, likes, comments, shares, saves, replies, follows_and_unfollows, profile_links_taps) va kunlik reach + yangi obunachilar. Instagram tahlilini shundan boshla.",
    inputSchema: S({ from: { type: 'string', description: 'YYYY-MM-DD (default: 28 kun oldin)' }, to: { type: 'string', description: 'YYYY-MM-DD (default: bugun)' } }),
    run: meta.igOverview,
  },
  {
    name: 'ig_media',
    description: "connectmobile_uz postlari/reelslari ro'yxati + har birining insights'i (reach, views, saved, shares, likes, comments, total_interactions, reels uchun o'rtacha ko'rish vaqti, post uchun profile_visits/follows) va ER (reach bo'yicha). Kontent tahlili, eng yaxshi/yomon postlar uchun.",
    inputSchema: S({
      from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' },
      limit: { type: 'integer', description: 'default 30, maks 100' },
      type: { type: 'string', description: 'REELS | FEED | IMAGE | VIDEO | CAROUSEL_ALBUM' },
      with_insights: { type: 'boolean', description: 'default true' },
    }),
    run: meta.igMedia,
  },
  {
    name: 'ig_audience',
    description: "Auditoriya demografiyasi: yosh, jins, shahar, mamlakat kesimida (obunachilar / o'zaro ta'sir qilganlar / ko'rganlar).",
    inputSchema: S({
      metric: { type: 'string', enum: ['follower_demographics', 'engaged_audience_demographics', 'reached_audience_demographics'] },
      breakdown: { type: 'string', enum: ['age', 'gender', 'city', 'country'] },
      timeframe: { type: 'string', enum: ['this_week', 'this_month'], description: 'engaged/reached uchun; default this_month' },
    }),
    run: meta.igAudience,
  },
  {
    name: 'ig_comments',
    description: "connectmobile_uz postlaridagi izohlar matni (oxirgi 15 post yoki aniq media_id) — mijozlar fikri, savollar, kayfiyat tahlili uchun.",
    inputSchema: S({ media_id: { type: 'string' }, limit: { type: 'integer', description: 'default 50, maks 300' } }),
    run: meta.igComments,
  },
  {
    name: 'ads_insights',
    description: "Meta reklama (Connect kabineti, USD): sarf, ko'rishlar, reach, frequency, kliklar, CTR, CPC, CPM, actions (link_click, messaging_conversation_started, ...) va cost_per_action. level: account|campaign|adset|ad. breakdowns: age,gender | publisher_platform,platform_position | region. time_increment: 1 (kunlik) yoki 7.",
    inputSchema: S({
      from: { type: 'string', description: 'YYYY-MM-DD' }, to: { type: 'string', description: 'YYYY-MM-DD' },
      level: { type: 'string', enum: ['account', 'campaign', 'adset', 'ad'] },
      breakdowns: { type: 'string' }, time_increment: { type: 'string' }, fields: { type: 'string', description: 'ixtiyoriy, vergul bilan' },
    }),
    run: meta.adsInsights,
  },
  {
    name: 'ig_competitor',
    description: "Raqobatchi/boshqa BIZNES Instagram akkauntining ommaviy ma'lumoti (business_discovery): obunachilar, postlar soni, bio, oxirgi postlarning like/izohlari va o'rtachalari. Taqqoslash uchun.",
    inputSchema: S({ username: { type: 'string' }, media_limit: { type: 'integer', description: 'default 12, maks 50' } }, ['username']),
    run: meta.igCompetitor,
  },
  {
    name: 'meta_graph',
    description: "Erkin Graph API GET so'rovi (v23) — tayyor vositalar yetmaganda O'ZING so'rov tuz. path: '<id>' yoki '<id>/<edge>'; id faqat doirada: IG profil (IG_ID), FB sahifa (PAGE_ID), reklama kabineti (AD_ID), yoki ularning post/izoh/kampaniya/adset/e'lonlari. params: {fields, metric, period, since, until, breakdown, metric_type, timeframe, limit, after, ...}. Misollar: {path:'IG_ID/insights', params:{metric:'reach', period:'day', breakdown:'media_product_type', metric_type:'total_value', since:..., until:...}}; {path:'AD_ID/campaigns', params:{fields:'name,status,objective,daily_budget'}}.",
    inputSchema: S({ path: { type: 'string' }, params: { type: 'object' } }, ['path']),
    run: meta.metaGraph,
  },
  // ── YouTube (kanal egasi OAuth ruxsati bilan) — FAQAT O'QISH ──
  {
    name: 'yt_overview',
    description: "YouTube kanal: obunachilar, jami ko'rishlar, videolar soni + davr bo'yicha views, tomosha daqiqalari, o'rtacha ko'rish davomiyligi/foizi, obuna +/−, like/izoh/ulashish, Shorts vs oddiy video kesimi va kunlik dinamika. YouTube tahlilini shundan boshla.",
    inputSchema: S({ from: { type: 'string', description: 'YYYY-MM-DD (default 28 kun oldin)' }, to: { type: 'string', description: 'YYYY-MM-DD (default bugun)' } }),
    run: youtube.ytOverview,
  },
  {
    name: 'yt_videos',
    description: "Davr bo'yicha TOP videolar: views, tomosha daqiqalari, o'rtacha ko'rish (s va %), obuna olib kelgani, like/izoh/ulashish + sarlavha, sana, davomiylik (Shorts ≤ 180 s).",
    inputSchema: S({ from: { type: 'string' }, to: { type: 'string' }, limit: { type: 'integer', description: 'default 25, maks 200' },
      sort: { type: 'string', description: 'views | estimatedMinutesWatched | subscribersGained | likes | shares | averageViewPercentage' } }),
    run: youtube.ytVideos,
  },
  {
    name: 'yt_report',
    description: "Erkin YouTube Analytics API v2 hisoboti (ids=channel==MINE) — kerakli so'rovni O'ZING tuz. Misollar: trafik manbalari {metrics:'views,estimatedMinutesWatched', dimensions:'insightTrafficSourceType'}; demografiya {metrics:'viewerPercentage', dimensions:'ageGroup,gender'}; mamlakat {dimensions:'country'}; qurilma {dimensions:'deviceType'}; ushlanish {metrics:'audienceWatchRatio,relativeRetentionPerformance', dimensions:'elapsedVideoTimeRatio', filters:'video==ID'}; qidiruv so'zlari {dimensions:'insightTrafficSourceDetail', filters:'insightTrafficSourceType==YT_SEARCH', sort:'-views', maxResults:25}; obunachi/obunasizlar {dimensions:'subscribedStatus'}.",
    inputSchema: S({ from: { type: 'string' }, to: { type: 'string' }, metrics: { type: 'string' }, dimensions: { type: 'string' },
      filters: { type: 'string' }, sort: { type: 'string' }, maxResults: { type: 'integer' } }, ['metrics']),
    run: youtube.ytReport,
  },
  {
    name: 'yt_data',
    description: "Erkin YouTube Data API v3 GET: resource = channels | videos | playlistItems | playlists | search | commentThreads | comments | activities. Misollar: izohlar {resource:'commentThreads', params:{part:'snippet', allThreadsRelatedToChannelId:'<kanal_id>', maxResults:50, order:'time'}}; raqobatchi kanal {resource:'channels', params:{part:'snippet,statistics', forHandle:'@nom'}}; qidiruv {resource:'search', params:{part:'snippet', q:'...', type:'video', regionCode:'UZ'}} (search qimmat — kvota 100).",
    inputSchema: S({ resource: { type: 'string' }, params: { type: 'object' } }, ['resource']),
    run: youtube.ytData,
  },
  {
    name: 'remember',
    description: "Bilimni DOIMIY xotiraga yozish — keyingi barcha suhbatlarda tizim ko'rsatmasiga qo'shiladi. Ishlat: foydalanuvchi tuzatsa yoki o'rgatsa (atama ma'nosi, hisoblash qoidasi, afzal ko'rgan hisobot formati), yoki bazada izohlanmagan muhim fakt topsang. Qisqa, aniq, mustaqil tushunarli yoz. Vaqtinchalik raqamlarni (bugungi savdo) YOZMA.",
    inputSchema: S({
      fact: { type: 'string', description: 'Bitta aniq fakt yoki qoida (1-3 gap)' },
      topic: { type: 'string', description: "Mavzu: atama | hisoblash | format | ma'lumot | biznes | boshqa" },
      scope: { type: 'string', enum: ['shared', 'agent'], description: "shared — barcha agentlarga (ma'lumot/biznes faktlari), agent — faqat shu agentga (uslub, format)" },
    }, ['fact']),
    async run({ fact, topic, scope }) {
      const agent = process.env.AN_AGENT || 'hisobotchi';
      const item = knowledge.add({ agent, scope: scope === 'agent' ? 'agent' : 'shared', fact, topic, chatId: process.env.AN_CHAT_ID });
      return { saved: true, id: item.id, note: "Keyingi suhbatlardan boshlab bilim bazasida bo'ladi" };
    },
  },
  {
    name: 'forget',
    description: "Xotiradagi eskirgan yoki noto'g'ri bilimni o'chirish (id — bilim ro'yxatidagi [#id]).",
    inputSchema: S({ id: { type: 'string' } }, ['id']),
    async run({ id }) { return { removed: knowledge.remove(String(id)) }; },
  },
];

TOOLS.push(...require('./pdtools').PD_TOOLS(S));

async function callTool(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`Noma'lum vosita: ${name}`);
  const r = await tool.run(args || {});
  // Rasm qaytaradigan vositalar: { __images: [{data: base64, mime}], ...qolgani }
  if (r && Array.isArray(r.__images)) {
    const { __images, ...rest } = r;
    return { text: out(rest), images: __images };
  }
  return out(r);
}

module.exports = { TOOLS, callTool, financeSummary, kpiSnapshot, period, tashkentDay };
