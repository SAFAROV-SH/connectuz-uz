// Kalit so'zlar bo'limi — `products.searchKeywords`.
//
// ── Muammo ───────────────────────────────────────────────────────
//
// Bu maydonni do'kon ilovasi avtomatik to'ldirgan (`generatedBy: "GPT-5.2"`)
// va natija ko'pincha shunchaki mahsulot nomining so'zlarga bo'lingani:
//
//   "Anker Zolo Compact 25W PD 3.0 USB-C"
//     -> ["zaryadlovchi","qurilma","anker","zolo","compact","25w","pd","3","0","usb","c"]
//
// Ko'rinib turibdiki, "3.0" ikkita ma'nosiz raqamga ("3", "0"), "usb-c" esa
// ikkita bo'lakka ("usb", "c") bo'linib ketgan; "va", "uchun" kabi so'zlar
// esa qidiruvda hech narsa bermaydi. Bitta mahsulotda butun tavsif so'zlarga
// ajratilgani uchun 87 ta kalit so'z bor.
//
// `searchKeywords` da INDEKS turibdi, ya'ni bu maydon do'kon qidiruviga
// bevosita ta'sir qiladi — shuning uchun uni qo'lda tuzatish mantiqiy.
//
// ── Bazadagi konvensiya (o'lchab olingan) ────────────────────────
//
//   851/851 mahsulotda maydon bor va u DOIM massiv
//   1694 ta noyob kalit so'z
//   0 ta katta harfli · 0 ta takror · 0 ta probelli · eng uzuni 17 belgi
//
// Yangi qiymatlar ham shu konvensiyaga keltiriladi: kichik harf, chetki
// probelsiz, takrorsiz. Aks holda bir xil so'z ikki xil yozilib, qidiruvda
// biri ishlab, ikkinchisi ishlamay qolardi.
//
// ── Yozuv ────────────────────────────────────────────────────────
//
// Bu tizimda mavjud hujjatni O'ZGARTIRADIGAN yagona joy. Yozuv eshigi
// (`keywordsWriter`) generik `updateOne` ni bermaydi — faqat
// `setKeywords(id, words)`, ya'ni filtr ham, maydon ham qat'iy.
//
// Har bir tahrirning OLDINGI qiymati jurnalga yoziladi, shuning uchun
// noto'g'ri o'zgartirishni qaytarib olish mumkin.
import { ObjectId } from 'mongodb';
import { getDb, keywordsWriter } from './mongo.js';
import { CONFIG } from './config.js';
import { appendJournal, journalEntries, lastKeywordEdit } from './journal.js';
import { skipSet } from './keywordSkip.js';

const K = CONFIG.keywords;

const oid = (s) => (ObjectId.isValid(String(s)) ? new ObjectId(String(s)) : null);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Bitta kalit so'zni bazadagi ko'rinishga keltiradi.
 * Bo'sh yoki yaroqsiz bo'lsa `null` qaytadi va u tashlab yuboriladi.
 */
export function normalizeKeyword(raw) {
  const w = clean(raw).toLowerCase();
  if (!w || w.length > K.maxWordLength) return null;
  return w;
}

/**
 * Ro'yxatni tozalaydi: normalizatsiya, bo'shlarni olib tashlash, takrorlarni
 * yo'qotish (BIRINCHI uchragani qoladi — foydalanuvchi kiritgan tartib
 * saqlanadi).
 */
export function normalizeKeywords(list) {
  if (!Array.isArray(list)) throw new Error("Kalit so'zlar ro'yxat ko'rinishida bo'lishi kerak");
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const w = normalizeKeyword(raw);
    if (!w || seen.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  if (out.length > K.maxCount) {
    throw new Error(`Juda ko'p kalit so'z: ${out.length} ta — ruxsat ${K.maxCount} ta`);
  }
  return out;
}

// ── Snapshot ─────────────────────────────────────────────────────
//
// 851 ta mahsulot yengil maydonlar bilan bir marta o'qiladi; filtr,
// saralash va sahifalash xotirada bajariladi (analitika bo'limidagi kabi).
// Tahrirdan keyin kesh darhol tozalanadi.
let snapshot = null;

export function clearKeywordsCache() { snapshot = null; }

async function buildSnapshot() {
  const db = await getDb();

  const [products, cats, brands] = await Promise.all([
    db.collection('products').find({}, {
      projection: {
        title: 1, searchKeywords: 1, category: 1, brand: 1, status: 1,
        images: 1, updatedAt: 1, createdAt: 1, generatedBy: 1,
      },
    }).toArray(),
    db.collection('categories').find({}, { projection: { name: 1 } }).toArray(),
    db.collection('brands').find({}, { projection: { title: 1 } }).toArray(),
  ]);

  const catName = new Map(cats.map((c) => [String(c._id), c.name || '(nomsiz)']));
  const brandName = new Map(brands.map((b) => [String(b._id), b.title || '(nomsiz)']));

  // Panel orqali tahrirlanganlar — ro'yxatda belgilanadi
  const edited = new Map();
  for (const e of journalEntries('keywords')) edited.set(String(e.id), e.at);

  const rows = products.map((p) => {
    const id = String(p._id);
    const kw = Array.isArray(p.searchKeywords) ? p.searchKeywords.filter((w) => typeof w === 'string') : [];
    return {
      _id: id,
      title: p.title || '(nomsiz)',
      image: p.images?.[0] || null,
      category: p.category ? catName.get(String(p.category)) || "(o'chirilgan)" : '(kategoriyasiz)',
      categoryId: p.category ? String(p.category) : '',
      brand: p.brand ? brandName.get(String(p.brand)) || "(o'chirilgan)" : '(brendsiz)',
      brandId: p.brand ? String(p.brand) : '',
      status: p.status === true,
      keywords: kw,
      count: kw.length,
      generatedBy: p.generatedBy || null,
      editedAt: edited.get(id) || null,
      updatedAt: p.updatedAt || null,
      createdAt: p.createdAt || null,
    };
  });

  return { at: Date.now(), rows };
}

async function getSnapshot() {
  if (snapshot && Date.now() - snapshot.at < K.cacheTtlMs) return snapshot;
  snapshot = await buildSnapshot();
  return snapshot;
}

// ── Filtr va saralash ────────────────────────────────────────────
const SORTS = {
  count:   (a, b) => a.count - b.count,             // eng kam — birinchi (ish navbati)
  title:   (a, b) => a.title.localeCompare(b.title),
  updated: (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
};

function applyFilters(rows, p) {
  let out = rows;
  if (p.q) {
    const needle = p.q.toLowerCase();
    // Mahsulot nomi BO'YICHA ham, kalit so'zlar ichidan ham qidiriladi:
    // "bu so'z qaysi mahsulotlarda bor?" — eng kerakli savol.
    out = out.filter((r) =>
      r.title.toLowerCase().includes(needle) ||
      r.keywords.some((w) => w.includes(needle)));
  }
  if (p.category) out = out.filter((r) => r.categoryId === p.category);
  if (p.brand) out = out.filter((r) => r.brandId === p.brand);
  if (p.status === 'active') out = out.filter((r) => r.status);
  if (p.status === 'inactive') out = out.filter((r) => !r.status);
  if (p.edited === '1') out = out.filter((r) => r.editedAt);
  if (p.edited === '0') out = out.filter((r) => !r.editedAt);
  // Sifat bo'yicha: ish navbatini shakllantirish uchun
  if (p.quality === 'empty') out = out.filter((r) => r.count === 0);
  if (p.quality === 'few') out = out.filter((r) => r.count > 0 && r.count < K.fewThreshold);
  if (p.quality === 'many') out = out.filter((r) => r.count > K.manyThreshold);
  return out;
}

export async function listKeywords(params = {}) {
  const snap = await getSnapshot();
  const pageSize = Math.min(Math.max(Number(params.pageSize) || K.pageSize, 5), 100);
  const page = Math.max(Number(params.page) || 1, 1);

  const rows = applyFilters(snap.rows, params);
  const sortKey = SORTS[params.sortKey] ? params.sortKey : 'count';
  const dir = params.sortDir === 'desc' ? -1 : 1;
  const sorted = [...rows].sort((a, b) => SORTS[sortKey](a, b) * dir || a.title.localeCompare(b.title));

  return {
    rows: sorted.slice((page - 1) * pageSize, page * pageSize),
    total: sorted.length,
    page, pageSize,
    pages: Math.max(Math.ceil(sorted.length / pageSize), 1),
    sortKey, sortDir: dir === 1 ? 'asc' : 'desc',
    cachedAt: new Date(snap.at).toISOString(),
  };
}

/** KPI — butun katalog bo'yicha (filtrdan mustaqil). */
export async function keywordOverview() {
  const { rows, at } = await getSnapshot();
  const counts = rows.map((r) => r.count);
  const total = counts.reduce((a, n) => a + n, 0);
  const unique = new Set(rows.flatMap((r) => r.keywords));

  return {
    products: rows.length,
    totalKeywords: total,
    uniqueKeywords: unique.size,
    avg: rows.length ? Math.round((total / rows.length) * 10) / 10 : 0,
    empty: rows.filter((r) => r.count === 0).length,
    few: rows.filter((r) => r.count > 0 && r.count < K.fewThreshold).length,
    many: rows.filter((r) => r.count > K.manyThreshold).length,
    edited: rows.filter((r) => r.editedAt).length,
    fewThreshold: K.fewThreshold,
    manyThreshold: K.manyThreshold,
    cachedAt: new Date(at).toISOString(),
  };
}

export async function keywordFacets() {
  const { rows } = await getSnapshot();
  const group = (key, label) => {
    const m = new Map();
    for (const r of rows) {
      const g = m.get(r[key]) || { value: r[key], label: r[label], count: 0 };
      g.count++; m.set(r[key], g);
    }
    return [...m.values()].filter((g) => g.value).sort((a, b) => b.count - a.count);
  };
  return { categories: group('categoryId', 'category'), brands: group('brandId', 'brand') };
}

/**
 * Eng ko'p uchraydigan kalit so'zlar — tahrirlashda yordam beradi:
 * katalogda qanday so'zlar allaqachon ishlatilganini ko'rsatadi.
 */
export async function keywordCloud(limit = 60) {
  const { rows } = await getSnapshot();
  const m = new Map();
  for (const r of rows) for (const w of r.keywords) m.set(w, (m.get(w) || 0) + 1);
  return [...m.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit);
}

// ── Bitta mahsulot: tahrirlash oynasi uchun ──────────────────────
//
// Kalit so'z yozish uchun mahsulotning O'ZI ko'rinib turishi kerak: nomi,
// tavsifi, rasmi. Ular jadvalda yo'q, shuning uchun modal ochilganda
// alohida so'raladi.
export async function keywordDetail(id) {
  if (!oid(id)) throw new Error("Mahsulot identifikatori noto'g'ri");
  const db = await getDb();

  const doc = await db.collection('products').findOne(
    { _id: oid(id) },
    { projection: { title: 1, description: 1, about: 1, images: 1, searchKeywords: 1,
                    category: 1, brand: 1, status: 1, generatedBy: 1, updatedAt: 1 } },
  );
  if (!doc) throw new Error('Mahsulot topilmadi');

  const snap = await getSnapshot();
  const row = snap.rows.find((r) => r._id === String(id));
  const edit = lastKeywordEdit(id);

  return {
    id: String(doc._id),
    title: doc.title || '(nomsiz)',
    description: doc.description || null,
    about: doc.about || null,
    images: (doc.images || []).filter(Boolean),
    category: row?.category || null,
    brand: row?.brand || null,
    status: doc.status === true,
    generatedBy: doc.generatedBy || null,
    updatedAt: doc.updatedAt || null,
    keywords: Array.isArray(doc.searchKeywords)
      ? doc.searchKeywords.filter((w) => typeof w === 'string') : [],
    // Qaytarib olish faqat panel orqali tahrirlangan bo'lsa mumkin —
    // bizda undan oldingi qiymat bor.
    revert: edit ? { at: edit.at, before: edit.before, count: edit.before?.length ?? 0 } : null,
  };
}

/**
 * AI uchun nomzod mahsulotlar — tavsifi bilan.
 *
 * Ro'yxatdagi qatorlarda tavsif YO'Q (851 ta tavsifni xotirada saqlash
 * keraksiz), AI uchun esa u eng qimmatli manba: model raqami, material va
 * ulagich turi aynan tavsifda yoziladi. Shuning uchun ular faqat shu yerda,
 * faqat tanlangan mahsulotlar uchun o'qiladi.
 *
 * CHETLANGAN KATEGORIYALAR shu yerda olib tashlanadi — AI ga umuman
 * yuborilmaydi, ya'ni ular uchun token ham sarflanmaydi. Ro'yxat diskda
 * turadi (`src/keywordSkip.js`), chaqiruvchidan kelmaydi: himoya
 * so'rov parametriga bog'liq bo'lsa, uni tushirib qoldirish yetarli
 * bo'lardi. `skipped` — nechta mahsulot chetlab o'tilgani, interfeys
 * shuni ochiq ko'rsatadi.
 *
 * @param {object} p  { category, only: 'all'|'empty'|'few'|'untouched', limit }
 * @returns {Promise<Array>} `items.skipped` — chetlangan mahsulotlar soni
 */
export async function keywordCandidates({ category = '', only = 'all', limit = 0 } = {}) {
  const snap = await getSnapshot();

  let rows = snap.rows;
  if (category) rows = rows.filter((r) => r.categoryId === category);

  // Chetlash filtri BOSHQA filtrlardan oldin va ulardan mustaqil: aniq
  // kategoriya tanlangan bo'lsa ham ishlaydi. Ya'ni chetlangan
  // kategoriyani ro'yxatdan tanlab yugurtirib ham bo'lmaydi.
  const skip = skipSet();
  let skipped = 0;
  if (skip.size) {
    const before = rows.length;
    rows = rows.filter((r) => !skip.has(r.categoryId));
    skipped = before - rows.length;
  }

  if (only === 'empty') rows = rows.filter((r) => r.count === 0);
  if (only === 'few') rows = rows.filter((r) => r.count < K.fewThreshold);
  if (only === 'untouched') rows = rows.filter((r) => !r.editedAt);

  // Eng kam kalit so'zli birinchi — AI ham ish navbati tartibida ishlaydi
  rows = [...rows].sort((a, b) => a.count - b.count || a.title.localeCompare(b.title));
  if (limit > 0) rows = rows.slice(0, limit);
  if (!rows.length) return { items: [], skipped };

  const db = await getDb();
  const docs = await db.collection('products').find(
    { _id: { $in: rows.map((r) => oid(r._id)).filter(Boolean) } },
    { projection: { description: 1 } },
  ).toArray();
  const desc = new Map(docs.map((d) => [String(d._id), d.description || '']));

  const items = rows.map((r) => ({
    _id: r._id,
    title: r.title,
    brand: r.brand,
    category: r.category,
    keywords: r.keywords,
    count: r.count,
    description: desc.get(r._id) || '',
  }));

  return { items, skipped };
}

/**
 * Berilgan mahsulotlardan qaysilari CHETLANGAN kategoriyada — saqlashdan
 * oldingi oxirgi to'siq (`POST /api/keywords/ai/apply`).
 *
 * Nega alohida tekshiruv kerak: natijalar ekranda turadi. Foydalanuvchi
 * ro'yxatni yugurtirgandan KEYIN kategoriyani chetlashi mumkin, yoki eski
 * natijali varaq brauzerda ochiq qolishi mumkin. Filtr faqat yuborishda
 * bo'lsa, bunday holatda himoya ishlamas edi.
 *
 * @returns {Promise<Map<string, string>>} mahsulot id -> kategoriya nomi
 */
export async function skippedProducts(ids = []) {
  const skip = skipSet();
  const out = new Map();
  if (!skip.size || !ids.length) return out;

  const { rows } = await getSnapshot();
  const byId = new Map(rows.map((r) => [r._id, r]));
  for (const id of ids) {
    const row = byId.get(String(id));
    if (row && skip.has(row.categoryId)) out.set(String(id), row.category);
  }
  return out;
}

// ── Yozish ───────────────────────────────────────────────────────

/**
 * Kalit so'zlarni saqlaydi.
 * @returns {{id, keywords, count, before, changed}}
 */
export async function saveKeywords(id, list) {
  const productId = oid(id);
  if (!productId) throw new Error("Mahsulot identifikatori noto'g'ri");

  const keywords = normalizeKeywords(list);

  const db = await getDb();
  const doc = await db.collection('products').findOne(
    { _id: productId },
    { projection: { title: 1, searchKeywords: 1 } },
  );
  if (!doc) throw new Error('Mahsulot topilmadi');

  const before = Array.isArray(doc.searchKeywords)
    ? doc.searchKeywords.filter((w) => typeof w === 'string') : [];

  // Hech narsa o'zgarmagan bo'lsa bazaga tegmaymiz: keraksiz yozuv ham,
  // keraksiz `updatedAt` yangilanishi ham bo'lmasin.
  const same = before.length === keywords.length && before.every((w, i) => w === keywords[i]);
  if (same) return { id: String(productId), keywords, count: keywords.length, before, changed: false };

  const writer = await keywordsWriter();
  const res = await writer.setKeywords(productId, keywords);
  if (!res.matchedCount) throw new Error('Mahsulot topilmadi (yozuv paytida)');

  console.log(`[kalit] ${productId} — ${before.length} -> ${keywords.length} ta · "${String(doc.title).slice(0, 40)}"`);

  // OLDINGI qiymat jurnalga tushadi — qaytarib olish uchun
  appendJournal({
    kind: 'keywords',
    at: new Date().toISOString(),
    id: String(productId),
    product: doc.title || null,
    before,
    after: keywords,
  });

  clearKeywordsCache();
  return { id: String(productId), keywords, count: keywords.length, before, changed: true };
}

/**
 * Oxirgi tahrirni bekor qiladi — jurnaldagi `before` qiymatini qaytaradi.
 *
 * Bu ham oddiy yozuv, shuning uchun u ham jurnalga tushadi: qaytarishni
 * ham qaytarib olish mumkin.
 */
export async function revertKeywords(id) {
  const edit = lastKeywordEdit(id);
  if (!edit) throw new Error("Bu mahsulot panel orqali tahrirlanmagan — qaytariladigan holat yo'q");
  return saveKeywords(id, edit.before || []);
}
