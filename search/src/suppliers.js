// «Yetkazib beruvchilar» bo'limi — hamkorlar tahlili va ularning kartasi.
//
// ── HAMKOR = `locations` HUJJATI ─────────────────────────────────
//
// Do'kon bazasida «yetkazib beruvchi» degan kolleksiya yo'q. Uning o'rnini
// `locations` bosadi: har bir mahsulotda `products.location` bor va u
// mahsulot QAYSI hamkorning rastasida turganini bildiradi ("Bravo Mobile",
// "Malika A32", "SP Phone"). Kuryer ham buyurtmani shu nuqtalardan yig'adi
// (`orders.collectedLocations`).
//
// ── BAZAGA YOZILMAYDI ────────────────────────────────────────────
//
// `locations` da telefon, mas'ul shaxs, ish vaqti degan maydonlar umuman
// yo'q, bori ham chala (koordinata 12 tadan 3 tasida). Lekin bu hujjatlarni
// do'kon ilovasi va admin paneli ishlatadi — ularni o'zgartirish jonli
// do'konga tegish degani. Shuning uchun panel qo'shgan har bir ma'lumot
// ALOHIDA, shu serverdagi faylda turadi (`.state/suppliers.json`) va
// o'qishda bazadagi ma'lumot ustiga qo'yiladi. Bazaga bironta yozuv
// eshigi ochilmagan — `src/mongo.js` dagi qulf o'zgarmagan.
//
// Har bir tahrir jurnalga yoziladi (`.state/suppliers-history.jsonl`):
// kim, qachon, nima edi, nima bo'ldi.
//
// ── BIRLASHTIRISH ────────────────────────────────────────────────
//
// Bazada bitta hamkor ikki marta kiritilgan holatlar bor ("Mega Star" va
// "Mega star" — ikkinchisi boshqa manzil bilan). `mergeInto` bilan
// nuqta boshqa hamkorga BIRIKTIRILADI: tahlil bitta qatorda yig'iladi,
// bazadagi yozuvlar esa joyida qoladi. Faqat bir daraja — biriktirilgan
// nuqtaga boshqasini biriktirib bo'lmaydi (zanjir va aylana bo'lmasin).
import { readFileSync, writeFileSync, renameSync, appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './mongo.js';
import { CONFIG } from './config.js';

// `SUPPLIERS_STATE_DIR` — faqat testlar uchun: ular haqiqiy kartalarga tegmasin.
const STATE_DIR = process.env.SUPPLIERS_STATE_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');
const FILE = path.join(STATE_DIR, 'suppliers.json');
const HISTORY = path.join(STATE_DIR, 'suppliers-history.jsonl');

const CACHE_TTL = CONFIG.mongo.cacheTtlMs;
const isId = (s) => /^[0-9a-f]{24}$/i.test(String(s));
const sid = (v) => (v == null ? null : String(v));

// ── Kartadagi maydonlar ──────────────────────────────────────────
//
// Ro'yxat QAT'IY: shu yerda yo'q maydon faylga tushmaydi. `max` — satr
// uzunligi chegarasi (buzuq yoki juda katta tana faylni shishirmasin).
export const STATUSES = ['active', 'paused', 'archived'];
const TEXT_FIELDS = {
  displayName: 80,     // panelda ko'rinadigan nom (bazadagi nom joyida qoladi)
  contactName: 80,     // mas'ul shaxs
  address: 200,        // to'liq manzil
  landmark: 160,       // mo'ljal: "Malika bozori, 2-qator, A32"
  workHours: 80,       // "09:00–19:00, dushanba dam"
  terms: 300,          // hamkorlik shartlari: to'lov, qaytarish, konsignatsiya
  note: 1000,          // erkin izoh
};
const MAX_PHONES = 5;

// ── Kiritmani tozalash ───────────────────────────────────────────

/**
 * Telefonni bitta ko'rinishga keltiradi: `+998 90 123 45 67`.
 * O'zbek raqami 9 xonali (kodsiz) yoki 998 bilan 12 xonali yoziladi;
 * xorijiy raqam `+` bilan 8…15 xona. Boshqasi — xato, jimgina tashlanmaydi.
 */
export function normalizePhone(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const digits = s.replace(/\D/g, '');
  let d = digits;
  if (d.length === 9) d = `998${d}`;
  if (d.length === 12 && d.startsWith('998')) {
    return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  }
  if (s.startsWith('+') && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  throw new Error(`Telefon raqami noto'g'ri: "${s.slice(0, 30)}"`);
}

/** `@user`, `user` yoki `t.me/user` — hammasi `@user` bo'ladi. */
export function normalizeTelegram(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return null;
  s = s.replace(/^https?:\/\//i, '').replace(/^(t|telegram)\.me\//i, '').replace(/^@/, '').replace(/\/+$/, '');
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(s)) throw new Error(`Telegram nomi noto'g'ri: "${String(raw).slice(0, 40)}"`);
  return `@${s}`;
}

function coord(v, lim, name) {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || Math.abs(n) > lim) throw new Error(`${name} noto'g'ri: ${String(v).slice(0, 20)}`);
  return Math.round(n * 1e7) / 1e7;
}

/**
 * Interfeysdan kelgan kartani tekshiradi va toza nusxasini qaytaradi.
 * Faqat ma'lum maydonlar olinadi; bo'sh qiymat `null` bo'ladi (ya'ni
 * «bazadagisi ko'rinsin»).
 */
export function cleanCard(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Karta ma\'lumoti kutilgan');
  const out = {};
  for (const [k, max] of Object.entries(TEXT_FIELDS)) {
    const v = String(body[k] ?? '').replace(/\r\n?/g, '\n').trim();
    if (v.length > max) throw new Error(`«${k}» juda uzun (${v.length} / ${max})`);
    out[k] = v || null;
  }
  const phones = Array.isArray(body.phones) ? body.phones : String(body.phones ?? '').split(/[,;\n]/);
  out.phones = [...new Set(phones.map(normalizePhone).filter(Boolean))];
  if (out.phones.length > MAX_PHONES) throw new Error(`Telefon ko'pi bilan ${MAX_PHONES} ta`);
  out.telegram = normalizeTelegram(body.telegram);
  out.lat = coord(body.lat, 90, 'Kenglik');
  out.long = coord(body.long, 180, 'Uzunlik');
  if ((out.lat == null) !== (out.long == null)) throw new Error('Koordinatada kenglik ham, uzunlik ham bo\'lishi kerak');
  out.status = STATUSES.includes(body.status) ? body.status : 'active';
  out.mergeInto = body.mergeInto ? String(body.mergeInto) : null;
  if (out.mergeInto && !isId(out.mergeInto)) throw new Error('Biriktiriladigan hamkor identifikatori noto\'g\'ri');
  return out;
}

// ── Fayl ─────────────────────────────────────────────────────────

let cards = null;
function readCards() {
  if (cards) return cards;
  try {
    const disk = JSON.parse(readFileSync(FILE, 'utf8'));
    cards = disk && typeof disk.cards === 'object' ? disk.cards : {};
  } catch { cards = {}; }        // fayl yo'q — hali hech narsa kiritilmagan
  return cards;
}

// Avval vaqtinchalik faylga, keyin `rename` — yozish o'rtasida jarayon
// uzilsa ham eski fayl butun qoladi (yarim yozilgan JSON bo'lmaydi).
function writeCards(next) {
  mkdirSync(STATE_DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify({ cards: next, updatedAt: new Date().toISOString() }, null, 2));
  renameSync(tmp, FILE);
  cards = next;
}

function readHistory(ids, limit = 30) {
  try {
    return readFileSync(HISTORY, 'utf8').split('\n').filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((e) => e && ids.has(e.id)).slice(-limit).reverse();
  } catch { return []; }
}

// ── Bazadan o'qish (surat) ───────────────────────────────────────
//
// Hamkorlar 12 ta, mahsulot 853 ta — hisob xotirada arzon. Bazaga esa har
// so'rovda bormaslik uchun xom ma'lumot 5 daqiqa ushlanadi. Karta (fayl)
// har so'rovda qaytadan qo'shiladi, shuning uchun tahrir DARHOL ko'rinadi.

let snapshot = null;
let loading = null;

async function loadSnapshot() {
  const db = await getDb();
  const [locations, brands, categories, products, orders, views] = await Promise.all([
    db.collection('locations').find({}).toArray(),
    db.collection('brands').find({}, { projection: { title: 1 } }).toArray(),
    db.collection('categories').find({}, { projection: { name: 1 } }).toArray(),
    db.collection('products').find({}, { projection: {
      title: 1, brand: 1, category: 1, location: 1, status: 1, images: { $slice: 1 },
      variants: 1, rating_average: 1, rating_count: 1, createdAt: 1,
    } }).toArray(),
    db.collection('orders').find({}, { projection: {
      products: 1, status: 1, collectedLocations: 1, createdAt: 1,
    } }).toArray(),
    db.collection('product_views').aggregate([
      { $group: { _id: '$productId', n: { $sum: '$viewCount' } } },
    ]).toArray(),
  ]);
  return { at: Date.now(), locations, brands, categories, products, orders, views };
}

async function getSnapshot(fresh = false) {
  if (snapshot && !fresh && Date.now() - snapshot.at < CACHE_TTL) return snapshot;
  if (!loading) loading = loadSnapshot().then((s) => (snapshot = s)).finally(() => { loading = null; });
  return loading;
}

export const refreshSuppliers = () => { snapshot = null; };

// ── Hisob ────────────────────────────────────────────────────────

const minPrice = (p) => {
  const prices = (p.variants || []).map((v) => Number(v.price)).filter((n) => n > 0);
  return prices.length ? Math.min(...prices) : 0;
};
const stockOf = (p) => (p.variants || []).reduce((s, v) => s + Math.max(0, Number(v.stock) || 0), 0);
const stockValue = (p) => (p.variants || []).reduce((s, v) => s + Math.max(0, Number(v.stock) || 0) * (Number(v.price) || 0), 0);

/** Buyurtmadagi qator narxi: tanlangan variant topilsa o'shaniki, bo'lmasa eng arzoni. */
function linePrice(p, line) {
  const v = (p.variants || []).find((x) =>
    (x.colorLabel ?? null) === (line.colorLabel ?? null) && (x.modelLabel ?? null) === (line.modelLabel ?? null));
  return Number(v?.price) || minPrice(p);
}

const IN_PROGRESS = new Set(['in_transit', 'collecting']);
// Brend nomi bo'yicha kalit — bazada bir xil nomli ikki brend hujjati bor
// (masalan "Xiaomi"), tahlilda ular bitta brend.
const brandKey = (t) => String(t || '').trim().toLowerCase();

/**
 * Bazadagi xom ma'lumot + kartalar -> hamkorlar ro'yxati va tahlil.
 * Toza funksiya (bazaga ham, faylga ham murojaat qilmaydi) — testda
 * to'g'ridan-to'g'ri sinaladi.
 */
export function buildModel(snap, cardMap) {
  const brandTitle = new Map(snap.brands.map((b) => [sid(b._id), String(b.title || '').trim()]));
  const catName = new Map(snap.categories.map((c) => [sid(c._id), c.name]));
  const viewsOf = new Map(snap.views.map((v) => [sid(v._id), v.n]));
  const locIds = new Set(snap.locations.map((l) => sid(l._id)));

  // Birlashtirish: biriktirilgan nuqta -> asosiy hamkor. Karta faylida
  // eskirgan havola bo'lsa (nuqta bazadan o'chgan) — e'tiborsiz qoladi.
  const rootOf = (id) => {
    const m = cardMap[id]?.mergeInto;
    return m && locIds.has(m) && m !== id && !cardMap[m]?.mergeInto ? m : id;
  };

  // Mahsulot bo'yicha sotuv
  const sales = new Map();       // productId -> {sold, soldSum, transit, canceled, orders:Set}
  const pickups = new Map();     // locationId -> kuryer necha marta yig'ib olgan
  const prodById = new Map(snap.products.map((p) => [sid(p._id), p]));
  for (const o of snap.orders) {
    for (const l of o.collectedLocations || []) pickups.set(sid(l), (pickups.get(sid(l)) || 0) + 1);
    for (const line of o.products || []) {
      const pid = sid(line.productId);
      const p = prodById.get(pid);
      if (!p) continue;
      const s = sales.get(pid) || { sold: 0, soldSum: 0, transit: 0, canceled: 0, orders: 0 };
      const n = Math.max(0, Number(line.count) || 0);
      s.orders++;
      if (o.status === 'delivered') { s.sold += n; s.soldSum += n * linePrice(p, line); }
      else if (IN_PROGRESS.has(o.status)) s.transit += n;
      else if (o.status === 'canceled') s.canceled += n;
      sales.set(pid, s);
    }
  }

  // Har bir asosiy hamkorga bo'sh hisob
  const acc = new Map();
  for (const l of snap.locations) {
    const id = sid(l._id);
    if (rootOf(id) !== id) continue;
    acc.set(id, {
      products: 0, active: 0, outOfStock: 0, stock: 0, stockValue: 0, prices: [],
      sold: 0, soldSum: 0, transit: 0, canceled: 0, orderLines: 0, views: 0,
      ratingSum: 0, ratingCount: 0, noBrand: 0, firstAt: null, lastAt: null,
      brands: new Map(), cats: new Map(),
    });
  }

  const brandAll = new Map();    // brandKey -> {title, total, by: Map(rootId -> n)}
  let unassigned = 0;
  for (const p of snap.products) {
    const lid = sid(p.location);
    if (!lid || !locIds.has(lid)) { unassigned++; continue; }
    const root = rootOf(lid);
    const a = acc.get(root);
    const pid = sid(p._id);
    const s = sales.get(pid);
    const stock = stockOf(p);
    a.products++;
    if (p.status) a.active++;
    if (stock === 0) a.outOfStock++;
    a.stock += stock;
    a.stockValue += stockValue(p);
    const price = minPrice(p);
    if (price) a.prices.push(price);
    if (s) { a.sold += s.sold; a.soldSum += s.soldSum; a.transit += s.transit; a.canceled += s.canceled; a.orderLines += s.orders; }
    a.views += viewsOf.get(pid) || 0;
    if (p.rating_count > 0) { a.ratingSum += (Number(p.rating_average) || 0) * p.rating_count; a.ratingCount += p.rating_count; }
    const at = p.createdAt ? new Date(p.createdAt).toISOString() : null;
    if (at && (!a.firstAt || at < a.firstAt)) a.firstAt = at;
    if (at && (!a.lastAt || at > a.lastAt)) a.lastAt = at;

    const title = brandTitle.get(sid(p.brand));
    if (title) {
      const k = brandKey(title);
      const b = a.brands.get(k) || { title, count: 0, active: 0, sold: 0 };
      b.count++; if (p.status) b.active++; b.sold += s?.sold || 0;
      a.brands.set(k, b);
      const all = brandAll.get(k) || { title, total: 0, by: new Map() };
      all.total++;
      all.by.set(root, (all.by.get(root) || 0) + 1);
      brandAll.set(k, all);
    } else a.noBrand++;
    const cn = catName.get(sid(p.category));
    if (cn) a.cats.set(cn, (a.cats.get(cn) || 0) + 1);
  }

  // Qatorlar
  const locById = new Map(snap.locations.map((l) => [sid(l._id), l]));
  const nameCount = new Map();
  for (const l of snap.locations) nameCount.set(brandKey(l.name), (nameCount.get(brandKey(l.name)) || 0) + 1);

  const rows = [];
  for (const [id, a] of acc) {
    const loc = locById.get(id);
    const card = cardMap[id] || {};
    const members = snap.locations.filter((l) => rootOf(sid(l._id)) === id && sid(l._id) !== id);
    const lat = card.lat ?? loc.lat ?? members.find((m) => m.lat != null)?.lat ?? null;
    const long = card.long ?? loc.long ?? members.find((m) => m.long != null)?.long ?? null;
    const brands = [...a.brands.values()].sort((x, y) => y.count - x.count);
    const phones = card.phones || [];

    // Karta to'liqligi — hamkor bilan bog'lanish uchun kerakli minimum
    const checks = [
      ['phone', phones.length > 0], ['contact', !!card.contactName],
      ['address', !!(card.address || card.landmark)], ['coords', lat != null],
      ['hours', !!card.workHours],
    ];
    const issues = [];
    if (!phones.length) issues.push({ level: 'bad', code: 'phone', text: 'Telefon raqami kiritilmagan' });
    if (lat == null) issues.push({ level: 'warn', code: 'coords', text: 'Xaritadagi joylashuvi yo\'q' });
    if (!a.products && card.status !== 'archived') issues.push({ level: 'warn', code: 'empty', text: 'Bazada birorta mahsuloti yo\'q' });
    if (a.products && a.active < a.products / 2) {
      issues.push({ level: 'warn', code: 'hidden', text: `${a.products - a.active} / ${a.products} mahsuloti yashirilgan` });
    }
    if (a.noBrand) issues.push({ level: 'warn', code: 'nobrand', text: `${a.noBrand} ta mahsulotda brend belgilanmagan` });
    if (a.products && a.outOfStock === a.products) issues.push({ level: 'warn', code: 'stock', text: 'Hamma mahsulotining qoldig\'i 0' });
    if (nameCount.get(brandKey(loc.name)) > 1 && !members.length) {
      issues.push({ level: 'warn', code: 'dup', text: `Bazada «${loc.name}» nomli boshqa nuqta ham bor — bitta hamkor bo'lsa biriktiring` });
    }
    if (/^[^aeiouаеиоуяю\s]{6,}$/i.test(String(loc.address || '').trim()) && !card.address) {
      issues.push({ level: 'warn', code: 'junkaddr', text: `Bazadagi manzil ma'nosiz: «${loc.address}»` });
    }

    const sortedPrices = a.prices.sort((x, y) => x - y);
    rows.push({
      id,
      name: card.displayName || loc.name,
      dbName: loc.name,
      dbAddress: loc.address || null,
      isActiveInDb: loc.isActive !== false,
      carrier: loc.carrier || null,
      status: card.status || 'active',
      card: {
        displayName: card.displayName || null, contactName: card.contactName || null, phones,
        telegram: card.telegram || null, address: card.address || null, landmark: card.landmark || null,
        workHours: card.workHours || null, terms: card.terms || null, note: card.note || null,
        lat: card.lat ?? null, long: card.long ?? null, updatedAt: card.updatedAt || null, updatedBy: card.updatedBy || null,
      },
      address: card.address || loc.address || null,
      lat, long,
      members: members.map((m) => ({ id: sid(m._id), name: m.name, address: m.address || null })),
      products: a.products, active: a.active, hidden: a.products - a.active, outOfStock: a.outOfStock,
      stock: a.stock, stockValue: a.stockValue,
      avgPrice: sortedPrices.length ? Math.round(sortedPrices.reduce((s, n) => s + n, 0) / sortedPrices.length) : 0,
      minPrice: sortedPrices[0] || 0, maxPrice: sortedPrices.at(-1) || 0,
      sold: a.sold, soldSum: a.soldSum, transit: a.transit, canceled: a.canceled,
      views: a.views, pickups: [id, ...members.map((m) => sid(m._id))].reduce((s, x) => s + (pickups.get(x) || 0), 0),
      rating: a.ratingCount ? Math.round((a.ratingSum / a.ratingCount) * 10) / 10 : null, ratingCount: a.ratingCount,
      noBrand: a.noBrand,
      brands, brandCount: brands.length,
      categories: [...a.cats].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([name, count]) => ({ name, count })),
      firstAt: a.firstAt, lastAt: a.lastAt,
      completeness: Math.round((checks.filter(([, v]) => v).length / checks.length) * 100),
      issues,
    });
  }
  rows.sort((x, y) => y.products - x.products || x.name.localeCompare(y.name));

  // Brendlar kesimi: har brend qaysi hamkorlardan keladi
  const nameOf = new Map(rows.map((r) => [r.id, r.name]));
  const brands = [...brandAll.values()].map((b) => ({
    title: b.title,
    total: b.total,
    suppliers: [...b.by].sort((x, y) => y[1] - x[1])
      .map(([id, count]) => ({ id, name: nameOf.get(id), count, share: Math.round((count / b.total) * 100) })),
  })).sort((x, y) => y.total - x.total || x.title.localeCompare(y.title));

  // Bir xil nomli brend hujjatlari — bazadagi takror
  const dupBrands = [];
  const seen = new Map();
  for (const b of snap.brands) {
    const k = brandKey(b.title);
    if (!k) continue;
    if (seen.has(k)) dupBrands.push(String(b.title).trim()); else seen.set(k, true);
  }

  const working = rows.filter((r) => r.status !== 'archived');
  const totalProducts = rows.reduce((s, r) => s + r.products, 0);
  const overview = {
    suppliers: working.length,
    active: working.filter((r) => r.status === 'active' && r.active > 0).length,
    paused: rows.filter((r) => r.status === 'paused').length,
    archived: rows.filter((r) => r.status === 'archived').length,
    locations: snap.locations.length,
    products: totalProducts,
    unassigned,
    brands: brands.length,
    exclusiveBrands: brands.filter((b) => b.suppliers.length === 1).length,
    sharedBrands: brands.filter((b) => b.suppliers.length > 1).length,
    stockValue: rows.reduce((s, r) => s + r.stockValue, 0),
    stock: rows.reduce((s, r) => s + r.stock, 0),
    sold: rows.reduce((s, r) => s + r.sold, 0),
    soldSum: rows.reduce((s, r) => s + r.soldSum, 0),
    withPhone: working.filter((r) => r.card.phones.length).length,
    completeness: working.length ? Math.round(working.reduce((s, r) => s + r.completeness, 0) / working.length) : 0,
    top: rows[0] ? { id: rows[0].id, name: rows[0].name, products: rows[0].products, share: totalProducts ? Math.round((rows[0].products / totalProducts) * 100) : 0 } : null,
    dupBrands: [...new Set(dupBrands)],
  };

  return { rows, brands, overview, rootOf };
}

// ── Tashqi funksiyalar (server.js) ───────────────────────────────

export async function supplierStats({ fresh = false } = {}) {
  const snap = await getSnapshot(fresh);
  const { rows, brands, overview } = buildModel(snap, readCards());
  return { overview, rows, brands, cachedAt: new Date(snap.at).toISOString() };
}

/** Bitta hamkor: karta, tahlil, mahsulotlar va tahrir tarixi. */
export async function supplierDetail(id) {
  if (!isId(id)) throw new Error('Hamkor identifikatori noto\'g\'ri');
  const snap = await getSnapshot();
  const cardMap = readCards();
  const { rows, rootOf } = buildModel(snap, cardMap);
  const root = rootOf(id);
  const row = rows.find((r) => r.id === root);
  if (!row) throw new Error('Bunday hamkor topilmadi');

  const ids = new Set([root, ...row.members.map((m) => m.id)]);
  const brandTitle = new Map(snap.brands.map((b) => [sid(b._id), String(b.title || '').trim()]));
  const catName = new Map(snap.categories.map((c) => [sid(c._id), c.name]));
  const viewsOf = new Map(snap.views.map((v) => [sid(v._id), v.n]));
  const sold = new Map();
  for (const o of snap.orders) {
    if (o.status !== 'delivered') continue;
    for (const l of o.products || []) sold.set(sid(l.productId), (sold.get(sid(l.productId)) || 0) + (Number(l.count) || 0));
  }
  const products = snap.products.filter((p) => ids.has(sid(p.location))).map((p) => ({
    id: sid(p._id), title: p.title, brand: brandTitle.get(sid(p.brand)) || null,
    category: catName.get(sid(p.category)) || null, status: !!p.status,
    price: minPrice(p), stock: stockOf(p), sold: sold.get(sid(p._id)) || 0,
    views: viewsOf.get(sid(p._id)) || 0, image: p.images?.[0] || null,
    location: sid(p.location),
  })).sort((a, b) => b.sold - a.sold || b.views - a.views);

  // Biriktirish uchun nomzodlar: o'zi emas, o'zi ham biriktirilmagan,
  // va bu nuqtaning o'ziga boshqalar biriktirilgan bo'lmasa.
  const mergeTargets = row.members.length ? [] : rows.filter((r) => r.id !== root).map((r) => ({ id: r.id, name: r.name, address: r.address }));

  return {
    supplier: row,
    products,
    mergeTargets,
    mergedInto: root !== id ? root : null,
    history: readHistory(ids),
  };
}

/**
 * Kartani saqlaydi (faqat `.state/suppliers.json` — bazaga tegmaydi).
 * @param {string} id  `locations._id`
 * @param {object} body interfeysdan kelgan karta
 * @param {string} by  kim o'zgartirdi (seansdagi ism)
 */
export async function saveSupplier(id, body, by) {
  if (!isId(id)) throw new Error('Hamkor identifikatori noto\'g\'ri');
  const snap = await getSnapshot();
  const locIds = new Set(snap.locations.map((l) => sid(l._id)));
  if (!locIds.has(id)) throw new Error('Bunday hamkor bazada yo\'q');

  const clean = cleanCard(body);
  const all = { ...readCards() };
  if (clean.mergeInto) {
    if (clean.mergeInto === id) throw new Error('Hamkorni o\'ziga biriktirib bo\'lmaydi');
    if (!locIds.has(clean.mergeInto)) throw new Error('Biriktiriladigan hamkor bazada yo\'q');
    if (all[clean.mergeInto]?.mergeInto) throw new Error('U hamkorning o\'zi boshqasiga biriktirilgan — asosiysini tanlang');
    const children = Object.entries(all).filter(([k, c]) => k !== id && c?.mergeInto === id).length;
    if (children) throw new Error('Bu hamkorga boshqa nuqtalar biriktirilgan — avval ularni ajrating');
  }

  const before = all[id] || null;
  const next = { ...clean, updatedAt: new Date().toISOString(), updatedBy: by || null };
  const same = before && JSON.stringify({ ...before, updatedAt: 0, updatedBy: 0 }) === JSON.stringify({ ...next, updatedAt: 0, updatedBy: 0 });
  if (same) return { changed: false };

  all[id] = next;
  writeCards(all);
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    appendFileSync(HISTORY, JSON.stringify({ at: next.updatedAt, by: next.updatedBy, id, before, after: next }) + '\n');
  } catch (e) { console.error('[hamkor] jurnalga yozilmadi:', e.message); }
  return { changed: true };
}

/** Biriktirilgan nuqtani qaytadan alohida hamkor qiladi (kartaning qolgani joyida). */
export async function unmergeSupplier(id, by) {
  const card = readCards()[id];
  if (!card?.mergeInto) throw new Error('Bu nuqta hech kimga biriktirilmagan');
  return saveSupplier(id, { ...card, mergeInto: null }, by);
}

/** Test uchun: fayl joylashuvini almashtirmay, xotiradagi nusxani tashlash. */
export const __resetCardsCache = () => { cards = null; };
