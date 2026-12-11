// Afzalliklar bo'limi — `products.description`.
//
// ── MAYDON NOMI CHALG'ITMASIN ────────────────────────────────────
//
// Bazada mahsulot matni IKKI joyda va ular boshqa vazifani bajaradi:
//
//   `about`       — uzun, erkin tavsif (paragraflar, texnik xususiyatlar).
//                   Bu bo'lim unga TEGMAYDI, u qulfda qoladi.
//   `description` — mahsulot kartasidagi AFZALLIKLAR ro'yxati: har qatori
//                   bitta afzallik, odatda emoji bilan boshlanadi.
//
// Ya'ni "description" nomi eski, mazmuni esa — afzalliklar ro'yxati.
//
// ── Bazadagi konvensiya (853 mahsulotda o'lchab olingan) ─────────
//
//   852/853 da maydon bor, 1 tasida umuman yo'q
//   ajratgich: `\n` (601 ta) va `\r\n` (40 ta) — ikkalasi ham uchraydi
//   qatorlarning 96% i emoji bilan boshlanadi (eng ko'pi ✅ 🛡️ ⚡ 🔌 🔋)
//   ko'p qatorlilarda: qator uzunligi 13…209 belgi, o'rtacha 52
//   qator soni: 5 ta (233 mahsulot) va 6 ta (383) — eng keng tarqalgani
//
// Yozishda hammasi `\n` ga keltiriladi: bitta maydonda ikki xil ajratgich
// turishi keyin qatorlarni sanashda chalkashlik beradi.
//
// ── MUAMMO: 211 ta mahsulotda ro'yxat emas, MATN turibdi ─────────
//
// Ularning `description` i bitta uzun paragraf (eng uzuni 1627 belgi) —
// ya'ni afzalliklar ro'yxati o'rniga tavsif nusxasi. Faqat 7 tasida
// emoji bor (ro'yxat yopishib qolgan, qator ajratgichi yo'qolgan), qolgan
// 204 tasi haqiqiy matn. Ular kartada bitta uzun blok bo'lib ko'rinadi va
// xaridor mahsulotning afzalligini bir qarashda ololmaydi.
//
// Shuning uchun ro'yxat SUKUT BO'YICHA qatori eng kam mahsulotdan
// boshlanadi — ish navbati shu.
//
// ── Yozuv ────────────────────────────────────────────────────────
//
// Yozuv eshigi (`benefitsWriter`) generik `updateOne` ni bermaydi — faqat
// `setBenefits(id, text)`, ya'ni filtr ham, maydon ham qat'iy.
//
// Har bir tahrirning OLDINGI qiymati jurnalga yoziladi (`benefits` turi
// bilan), shuning uchun noto'g'ri o'zgartirishni qaytarib olish mumkin.
import { ObjectId } from 'mongodb';
import { getDb, benefitsWriter } from './mongo.js';
import { CONFIG } from './config.js';
import { appendJournal, journalEntries, lastEdit } from './journal.js';
import { skipSet } from './benefitSkip.js';

const B = CONFIG.benefits;

const oid = (s) => (ObjectId.isValid(String(s)) ? new ObjectId(String(s)) : null);

/**
 * Matnni qatorlarga ajratadi.
 *
 * `\r\n` ham, `\n` ham qabul qilinadi (bazada ikkalasi ham bor), bo'sh
 * qatorlar tashlab yuboriladi.
 */
export function parseBenefits(text) {
  if (typeof text !== 'string') return [];
  return text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}

/** Qatorlarni bazadagi ko'rinishga birlashtiradi — DOIM `\n`. */
export const joinBenefits = (lines) => lines.join('\n');

/**
 * Bitta afzallik qatorini tozalaydi.
 * Bo'sh bo'lsa `null` qaytadi va u tashlab yuboriladi.
 */
export function normalizeBenefit(raw) {
  // Qator ICHIDAGI bo'shliqlar bittaga keltiriladi: ko'chirib qo'yilgan
  // matnda ikki probel va tab tez-tez uchraydi, kartada esa ular
  // ko'rinmaydigan, lekin taqqoslashni buzadigan farq beradi.
  const line = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return line || null;
}

/**
 * Ro'yxatni tozalaydi: normalizatsiya, bo'shlarni olib tashlash,
 * takrorlarni yo'qotish (BIRINCHI uchragani qoladi — foydalanuvchi
 * kiritgan tartib saqlanadi).
 */
export function normalizeBenefits(list) {
  if (!Array.isArray(list)) throw new Error('Afzalliklar ro\'yxat ko\'rinishida bo\'lishi kerak');
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const line = normalizeBenefit(raw);
    if (!line) continue;
    // Takrorni aniqlashda registr va emoji hisobga olinmaydi: "⚡ Tez
    // quvvatlash" va "✅ tez quvvatlash" — bitta gap, ikki marta yozilishi
    // kartada xato bo'lib ko'rinadi.
    const key = line.toLowerCase().replace(/[\p{Extended_Pictographic}️\s]/gu, '');
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    if (line.length > B.maxLineLength) {
      throw new Error(
        `Afzallik juda uzun: ${line.length} belgi — ruxsat ${B.maxLineLength} ta. `
        + 'Bu bitta qatorga sig\'adigan qisqa jumla bo\'lishi kerak.',
      );
    }
    out.push(line);
  }
  if (out.length > B.maxCount) {
    throw new Error(`Juda ko'p afzallik: ${out.length} ta — ruxsat ${B.maxCount} ta`);
  }
  return out;
}

// ── Snapshot ─────────────────────────────────────────────────────
//
// 853 ta mahsulot bir marta o'qiladi; filtr, saralash va sahifalash
// xotirada bajariladi (kalit so'zlar bo'limidagi kabi).
//
// Kalit so'zlardan bitta farqi bor: bu yerda `description` ning O'ZI
// snapshot'ga tushadi. U og'irroq (o'rtacha ~330 belgi, jami ~280 KB),
// lekin ro'yxatda afzalliklar KO'RINIB turishi kerak — aynan shuni o'qib
// qaysi mahsulotni tuzatishni hal qilasiz.
let snapshot = null;

export function clearBenefitsCache() { snapshot = null; }

async function buildSnapshot() {
  const db = await getDb();

  const [products, cats, brands] = await Promise.all([
    db.collection('products').find({}, {
      projection: {
        title: 1, description: 1, category: 1, brand: 1, status: 1,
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
  for (const e of journalEntries('benefits')) edited.set(String(e.id), e.at);

  const rows = products.map((p) => {
    const id = String(p._id);
    const lines = parseBenefits(p.description);
    return {
      _id: id,
      title: p.title || '(nomsiz)',
      image: p.images?.[0] || null,
      category: p.category ? catName.get(String(p.category)) || "(o'chirilgan)" : '(kategoriyasiz)',
      categoryId: p.category ? String(p.category) : '',
      brand: p.brand ? brandName.get(String(p.brand)) || "(o'chirilgan)" : '(brendsiz)',
      brandId: p.brand ? String(p.brand) : '',
      status: p.status === true,
      benefits: lines,
      count: lines.length,
      // Eng uzun qator — «bu ro'yxat emas, matn» belgisining o'lchovi.
      longest: lines.reduce((m, l) => Math.max(m, l.length), 0),
      generatedBy: p.generatedBy || null,
      editedAt: edited.get(id) || null,
      updatedAt: p.updatedAt || null,
      createdAt: p.createdAt || null,
    };
  });

  return { at: Date.now(), rows };
}

async function getSnapshot() {
  if (snapshot && Date.now() - snapshot.at < B.cacheTtlMs) return snapshot;
  snapshot = await buildSnapshot();
  return snapshot;
}

// ── Filtr va saralash ────────────────────────────────────────────
const SORTS = {
  count:   (a, b) => a.count - b.count,             // eng kam — birinchi (ish navbati)
  longest: (a, b) => a.longest - b.longest,
  title:   (a, b) => a.title.localeCompare(b.title),
  updated: (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
};

/**
 * Sifat guruhlari. Ular BIR-BIRINI QOPLAMAYDI (`many` dan tashqari), ya'ni
 * har bir mahsulot aniq bitta ish turiga tushadi:
 *
 *   empty — umuman yo'q                      (1 ta)
 *   text  — bitta qator, ya'ni RO'YXAT EMAS  (211 ta) ← asosiy ish
 *   few   — 2 tadan `fewThreshold` gacha     (11 ta)
 *   many  — `manyThreshold` dan ko'p         (10 ta)
 */
function applyFilters(rows, p) {
  let out = rows;
  if (p.q) {
    const needle = p.q.toLowerCase();
    // Mahsulot nomi BO'YICHA ham, afzalliklar matni ichidan ham qidiriladi:
    // «bu jumla qaysi mahsulotlarda yozilgan?» — takrorni topish uchun kerak.
    out = out.filter((r) =>
      r.title.toLowerCase().includes(needle) ||
      r.benefits.some((l) => l.toLowerCase().includes(needle)));
  }
  if (p.category) out = out.filter((r) => r.categoryId === p.category);
  if (p.brand) out = out.filter((r) => r.brandId === p.brand);
  if (p.status === 'active') out = out.filter((r) => r.status);
  if (p.status === 'inactive') out = out.filter((r) => !r.status);
  if (p.edited === '1') out = out.filter((r) => r.editedAt);
  if (p.edited === '0') out = out.filter((r) => !r.editedAt);
  if (p.quality === 'empty') out = out.filter((r) => r.count === 0);
  if (p.quality === 'text') out = out.filter((r) => r.count === 1);
  if (p.quality === 'few') out = out.filter((r) => r.count > 1 && r.count < B.fewThreshold);
  if (p.quality === 'many') out = out.filter((r) => r.count > B.manyThreshold);
  return out;
}

export async function listBenefits(params = {}) {
  const snap = await getSnapshot();
  const pageSize = Math.min(Math.max(Number(params.pageSize) || B.pageSize, 5), 100);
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
export async function benefitOverview() {
  const { rows, at } = await getSnapshot();
  const total = rows.reduce((a, r) => a + r.count, 0);
  const withLines = rows.filter((r) => r.count > 0);

  return {
    products: rows.length,
    totalBenefits: total,
    avg: withLines.length ? Math.round((total / withLines.length) * 10) / 10 : 0,
    empty: rows.filter((r) => r.count === 0).length,
    text: rows.filter((r) => r.count === 1).length,
    few: rows.filter((r) => r.count > 1 && r.count < B.fewThreshold).length,
    many: rows.filter((r) => r.count > B.manyThreshold).length,
    // Uzun qator — ro'yxat emas, jumla yozib yuborilgan belgisi
    long: rows.filter((r) => r.count > 1 && r.longest > B.softLineLength).length,
    edited: rows.filter((r) => r.editedAt).length,
    fewThreshold: B.fewThreshold,
    manyThreshold: B.manyThreshold,
    softLineLength: B.softLineLength,
    cachedAt: new Date(at).toISOString(),
  };
}

export async function benefitFacets() {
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
 * Katalogda eng ko'p ishlatilgan BOSHLANG'ICH belgilar (emoji).
 *
 * Kalit so'zlar bo'limidagi «so'z buluti» ning muqobili: yangi afzallik
 * yozayotganda katalogda qaysi belgilar qabul qilinganini ko'rsatadi, ya'ni
 * har kim o'z emojisini o'ylab topmaydi va kartalar bir xil ko'rinadi.
 */
export async function benefitIcons(limit = 24) {
  const { rows } = await getSnapshot();
  const m = new Map();
  for (const r of rows) {
    for (const line of r.benefits) {
      const hit = line.match(/^(\p{Extended_Pictographic}️?)/u);
      if (hit) m.set(hit[1], (m.get(hit[1]) || 0) + 1);
    }
  }
  return [...m.entries()]
    .map(([icon, count]) => ({ icon, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// ── Bitta mahsulot: tahrirlash oynasi uchun ──────────────────────
//
// Afzallik yozish uchun mahsulotning O'ZI ko'rinib turishi kerak: nomi,
// rasmi va — eng muhimi — `about` dagi to'liq tavsifi. Aynan o'sha yerda
// material, quvvat va moslik yozilgan, ya'ni afzallik matni uchun manba
// shu. U ro'yxatda yo'q, shuning uchun modal ochilganda alohida so'raladi.
export async function benefitDetail(id) {
  if (!oid(id)) throw new Error("Mahsulot identifikatori noto'g'ri");
  const db = await getDb();

  const doc = await db.collection('products').findOne(
    { _id: oid(id) },
    { projection: { title: 1, description: 1, about: 1, images: 1,
                    category: 1, brand: 1, status: 1, generatedBy: 1, updatedAt: 1 } },
  );
  if (!doc) throw new Error('Mahsulot topilmadi');

  const snap = await getSnapshot();
  const row = snap.rows.find((r) => r._id === String(id));
  const edit = lastEdit('benefits', id);

  return {
    id: String(doc._id),
    title: doc.title || '(nomsiz)',
    about: doc.about || null,
    images: (doc.images || []).filter(Boolean),
    category: row?.category || null,
    brand: row?.brand || null,
    status: doc.status === true,
    generatedBy: doc.generatedBy || null,
    updatedAt: doc.updatedAt || null,
    benefits: parseBenefits(doc.description),
    softLineLength: B.softLineLength,
    maxCount: B.maxCount,
    // Qaytarib olish faqat panel orqali tahrirlangan bo'lsa mumkin —
    // bizda undan oldingi qiymat bor.
    revert: edit
      ? { at: edit.at, count: (edit.before || []).length }
      : null,
  };
}

/**
 * AI uchun nomzod mahsulotlar — TO'LIQ tavsifi bilan.
 *
 * Kalit so'zlardan muhim farqi: u yerda tavsifdan 220 belgi yetardi
 * (kerak bo'lgani model raqami va material — ular boshida turadi). Bu
 * yerda esa AI mahsulotning nima qila olishini TUSHUNIB, undan afzallik
 * yozishi kerak, ya'ni tavsif ancha uzunroq yuboriladi (`benefitDescChars`).
 *
 * Manba sifatida `about` OLINADI, `description` emas: aynan `description`
 * tuzatilayotgan maydon, uni modelga qaytarib berish «bor narsani qayta
 * yozib ber» degani bo'lardi va 211 ta matnli mahsulotda hech narsa
 * o'zgarmasdi.
 *
 * CHETLANGAN KATEGORIYALAR shu yerda olib tashlanadi — AI ga umuman
 * yuborilmaydi, ya'ni ular uchun token ham sarflanmaydi.
 *
 * @param {object} p { category, only: 'all'|'empty'|'text'|'few'|'untouched', limit }
 */
export async function benefitCandidates({ category = '', only = 'all', limit = 0 } = {}) {
  const snap = await getSnapshot();

  let rows = snap.rows;
  if (category) rows = rows.filter((r) => r.categoryId === category);

  // Chetlash filtri BOSHQA filtrlardan oldin va ulardan mustaqil: aniq
  // kategoriya tanlangan bo'lsa ham ishlaydi.
  const skip = skipSet();
  let skipped = 0;
  if (skip.size) {
    const before = rows.length;
    rows = rows.filter((r) => !skip.has(r.categoryId));
    skipped = before - rows.length;
  }

  if (only === 'empty') rows = rows.filter((r) => r.count === 0);
  if (only === 'text') rows = rows.filter((r) => r.count <= 1);
  if (only === 'few') rows = rows.filter((r) => r.count < B.fewThreshold);
  if (only === 'untouched') rows = rows.filter((r) => !r.editedAt);

  // Eng kam qatorli birinchi — AI ham ish navbati tartibida ishlaydi
  rows = [...rows].sort((a, b) => a.count - b.count || a.title.localeCompare(b.title));
  if (limit > 0) rows = rows.slice(0, limit);
  if (!rows.length) return { items: [], skipped };

  const db = await getDb();
  const docs = await db.collection('products').find(
    { _id: { $in: rows.map((r) => oid(r._id)).filter(Boolean) } },
    { projection: { about: 1 } },
  ).toArray();
  const about = new Map(docs.map((d) => [String(d._id), d.about || '']));

  const items = rows.map((r) => ({
    _id: r._id,
    title: r.title,
    brand: r.brand,
    category: r.category,
    benefits: r.benefits,
    count: r.count,
    about: about.get(r._id) || '',
  }));

  return { items, skipped };
}

/**
 * Berilgan mahsulotlardan qaysilari CHETLANGAN kategoriyada — saqlashdan
 * oldingi oxirgi to'siq (`POST /api/benefits/ai/apply`).
 *
 * Nega alohida tekshiruv kerak: natijalar ekranda turadi. Foydalanuvchi
 * ro'yxatni yugurtirgandan KEYIN kategoriyani chetlashi mumkin, yoki eski
 * natijali varaq brauzerda ochiq qolishi mumkin.
 */
export async function skippedBenefitProducts(ids = []) {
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
 * Bazaga yozadigan ichki yo'l — TEKSHIRUVDAN KEYIN chaqiriladi.
 *
 * `text` shu yerga tayyor holda keladi. Ikki chaqiruvchisi bor:
 * `saveBenefits` (tozalangan yangi ro'yxat) va `revertBenefits` (bazadan
 * olingan eski matn — u qaytadan tekshirilmaydi, sababi o'sha funksiyada).
 */
async function writeBenefits(productId, text, lines, { exact = false } = {}) {
  const db = await getDb();
  const doc = await db.collection('products').findOne(
    { _id: productId },
    { projection: { title: 1, description: 1 } },
  );
  if (!doc) throw new Error('Mahsulot topilmadi');

  const beforeText = typeof doc.description === 'string' ? doc.description : '';
  const before = parseBenefits(beforeText);

  // ── Hech narsa o'zgarmagan bo'lsa bazaga tegmaymiz ──
  //
  // Taqqoslash MATN bo'yicha emas, QATORLAR bo'yicha. Sabab o'lchab
  // topilgan: bazadagi 40 ta mahsulotda ajratgich `\r\n`, qolganlarida
  // `\n`. Biz esa doim `\n` yozamiz, ya'ni matnni taqqoslasak o'sha 40
  // tasi HAR SAFAR "o'zgardi" bo'lib chiqardi — foydalanuvchi oynani
  // ochib hech narsa tuzatmasdan yopsa ham hujjat qayta yozilib,
  // `updatedAt` behuda yangilanardi. Qatorlar bir xil bo'lsa mahsulot
  // kartasida ko'rinadigan narsa ham bir xil, demak tegishga sabab yo'q.
  //
  // `exact` — faqat QAYTARISH uchun: u eski matnni AYNAN tiklashi kerak,
  // shu jumladan o'sha `\r\n` ajratgichini ham.
  const same = exact
    ? beforeText === text
    : before.length === lines.length && before.every((l, i) => l === lines[i]);
  if (same) {
    return { id: String(productId), benefits: lines, count: lines.length, before, changed: false };
  }

  const writer = await benefitsWriter();
  const res = await writer.setBenefits(productId, text);
  if (!res.matchedCount) throw new Error('Mahsulot topilmadi (yozuv paytida)');

  console.log(`[afzallik] ${productId} — ${before.length} -> ${lines.length} ta qator · "${String(doc.title).slice(0, 40)}"`);

  // OLDINGI qiymat jurnalga tushadi — qaytarib olish uchun.
  // `beforeText` XOM holda saqlanadi: qaytarish aynan o'sha matnni
  // tiklashi kerak, qatorlarga ajratib qayta birlashtirilgani emas.
  appendJournal({
    kind: 'benefits',
    at: new Date().toISOString(),
    id: String(productId),
    product: doc.title || null,
    before,
    beforeText,
    after: lines,
  });

  clearBenefitsCache();
  return { id: String(productId), benefits: lines, count: lines.length, before, changed: true };
}

/**
 * Afzalliklarni saqlaydi.
 * @param {string}   id
 * @param {string[]} list qatorlar ro'yxati
 */
export async function saveBenefits(id, list) {
  const productId = oid(id);
  if (!productId) throw new Error("Mahsulot identifikatori noto'g'ri");

  const lines = normalizeBenefits(list);
  return writeBenefits(productId, joinBenefits(lines), lines);
}

/**
 * Oxirgi tahrirni bekor qiladi — jurnaldagi matnni AYNAN qaytaradi.
 *
 * Bu yerda `normalizeBenefits` ATAYLAB chaqirilmaydi. Eski qiymat
 * bazaning o'zidan olingan, ya'ni u ta'rifi bo'yicha haqiqiy ma'lumot —
 * hatto hozirgi qoidalarga to'g'ri kelmasa ham (masalan 1627 belgilik
 * bitta qator, bazada bunday 4 ta bor). Tekshiruvdan o'tkazilsa aynan
 * eng buzuq holatlarni qaytarib bo'lmay qolardi, ya'ni tuzatishdan
 * qo'rqib qolish kerak bo'lardi.
 */
export async function revertBenefits(id) {
  const productId = oid(id);
  if (!productId) throw new Error("Mahsulot identifikatori noto'g'ri");

  const edit = lastEdit('benefits', id);
  if (!edit) throw new Error("Bu mahsulot panel orqali tahrirlanmagan — qaytariladigan holat yo'q");

  // Eski yozuvlarda `beforeText` bo'lmasligi mumkin — u holda qatorlardan
  // tiklaymiz (natija bir xil, chunki yozishda ham `\n` ishlatilgan).
  const text = typeof edit.beforeText === 'string'
    ? edit.beforeText
    : joinBenefits(edit.before || []);

  return writeBenefits(productId, text, parseBenefits(text), { exact: true });
}
