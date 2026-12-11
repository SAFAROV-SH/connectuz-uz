// Tashqi API — `products` kolleksiyasining TO'LIQ nusxasi, JSON'da.
//
// Bu bo'lim panelning O'ZIGA kerak emas: u boshqa dastur (do'kon ilovasi,
// bot, hisobot skripti) mahsulotlar ro'yxatini bir so'rovda olishi uchun
// qo'shilgan. Shuning uchun u mavjud kodga ATAYLAB tegmaydi:
//
//   · `src/mongo.js` dagi qulfga ham, eshiklarga ham qo'l urilmagan —
//     bu modul faqat `getDb()` dan o'qiydi, ya'ni yozuv baribir taqiqlangan;
//   · umumiy kesh (`src/cache.js`) ishlatilmaydi. U qidiruv uchun va
//     hajmi cheklangan (300 yozuv): bu yerga 4 MB lik suratni qo'ysak,
//     u qidiruv natijalarini siqib chiqarardi. Shuning uchun surat SHU
//     modulda, alohida o'zgaruvchida turadi;
//   · hech qanday mavjud marshrut o'zgarmagan — `server.js` ga faqat
//     bitta yangi qator qo'shiladi.
//
// ── NEGA KIRISH TOKENI ───────────────────────────────────────────
//
// Panelning qolgan API'si seans cookie'si bilan yopilgan (`requireAuth`).
// Tashqi dastur cookie ololmaydi — u brauzer emas. Shuning uchun bu
// marshrut `requireAuth` dan OLDIN turadi va o'z qorovuli bor: token.
//
// Token `PRODUCTS_API_KEY` env'da. U BERILMAGAN bo'lsa marshrut umuman
// ishlamaydi va 503 qaytaradi — ya'ni "ochiq qolib ketish" holati
// bo'lishi mumkin emas. Yoqish — ongli qaror.
//
// Taqqoslash `timingSafeEqual` bilan: oddiy `===` javob berish VAQTI
// bo'yicha tokenni belgima-belgi topish imkonini berardi.
//
// ── NEGA SURAT (KESH) ────────────────────────────────────────────
//
// 853 ta mahsulot — 2.3 MB. Har so'rovda butun kolleksiyani o'qish
// jonli do'kon bazasiga ortiqcha yuk, ayniqsa chaqiruvchi tsiklda
// so'rasa. Shuning uchun natija xotirada `PRODUCTS_API_TTL_MS`
// (sukut bo'yicha 5 daqiqa) ushlab turiladi. `?fresh=1` — surat
// e'tiborsiz qoldiriladi va baza qaytadan o'qiladi.
//
// Bir vaqtda kelgan so'rovlar BITTA qurilishni kutadi (`building`):
// aks holda o'nta so'rov o'nta to'liq skanni boshlab yuborardi.
import crypto from 'node:crypto';
import { CONFIG } from './config.js';
import { getDb } from './mongo.js';

const P = CONFIG.productsApi;

// ── Qorovul ──────────────────────────────────────────────────────

/** Ikki matnni vaqt sizdirmasdan solishtiradi. */
function sameSecret(a, b) {
  // Uzunliklar har xil bo'lsa `timingSafeEqual` xato tashlaydi, shuning
  // uchun avval sha256 ga o'tkazamiz — natija doim 32 bayt.
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * So'rovdagi tokenni oladi. Uch joydan qabul qilinadi, chunki chaqiruvchi
 * har xil bo'ladi: `curl` uchun sarlavha qulay, brauzer manzil qatoridan
 * sinab ko'rish uchun esa `?key=`.
 */
function tokenOf(req) {
  const bearer = String(req.get('authorization') || '');
  const fromBearer = /^Bearer\s+(.+)$/i.exec(bearer)?.[1];
  return String(req.get('x-api-key') || fromBearer || req.query.key || '').trim();
}

/**
 * Express middleware: tokenni tekshiradi.
 *
 * Token sozlanmagan bo'lsa marshrut YOPIQ (503) — bu "xavfsiz sukut".
 */
export function requireApiKey(req, res, next) {
  if (!P.key) {
    return res.status(503).json({
      ok: false,
      code: 'not_configured',
      error: "Tashqi API yoqilmagan — PRODUCTS_API_KEY o'rnatilmagan",
    });
  }
  const given = tokenOf(req);
  if (!given || !sameSecret(given, P.key)) {
    return res.status(401).json({
      ok: false,
      code: 'unauthorized',
      error: "Kalit noto'g'ri yoki berilmagan (X-API-Key sarlavhasi yoki ?key=)",
    });
  }
  return next();
}

// ── BSON -> JSON ─────────────────────────────────────────────────

/**
 * Bazadan kelgan qiymatni JSON tushunadigan ko'rinishga o'giradi.
 *
 * `res.json()` ning o'zi ham ObjectId'ni matnga aylantiradi, lekin
 * natijasi `{"$oid":"…"}` emas, xom hex bo'lishiga KAFOLAT yo'q —
 * u drayver versiyasiga bog'liq. Chaqiruvchi dastur uchun bu shartnoma,
 * shuning uchun o'girish shu yerda, aniq qilib bajariladi:
 *
 *   ObjectId -> "6a9edc30fe2a7442852a5a2c"   (oddiy matn)
 *   Date     -> "2026-09-16T08:12:44.000Z"   (ISO-8601, UTC)
 *
 * Qolgan BSON turlari (Decimal128, Long, Binary) `products` da
 * uchramaydi, lekin baza o'zgarsa javob buzilmasligi uchun ular ham
 * matnga o'giriladi — `_bsontype` borligi bo'yicha aniqlanadi.
 */
function plain(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (Array.isArray(v)) return v.map(plain);

  const t = typeof v;
  if (t === 'string' || t === 'boolean') return v;
  if (t === 'number') return Number.isFinite(v) ? v : null;   // NaN/Infinity JSON'da yo'q
  if (t !== 'object') return null;                             // function, symbol, bigint

  if (v._bsontype) {
    // ObjectId'da `toHexString`, qolganlarida `toString` — ikkalasi ham matn beradi.
    return typeof v.toHexString === 'function' ? v.toHexString() : String(v);
  }

  const out = {};
  for (const [k, val] of Object.entries(v)) out[k] = plain(val);
  return out;
}

// ── Surat ────────────────────────────────────────────────────────

let snap = null;        // { at, products, refs }
let building = null;    // parallel so'rovlar shu va'dani kutadi

/**
 * Havola qilingan kolleksiyalarning NOMLARINI oladi.
 *
 * `products` da `category`, `brand` va `location` faqat ObjectId bo'lib
 * yotadi — chaqiruvchi uchun bu o'z-o'zicha foydasiz. Uchala kolleksiya
 * kichik (59 + 47 + 12 = 118 hujjat), ya'ni ularni har suratda to'liq
 * o'qish arzon.
 *
 * DIQQAT: brendda maydon `name` EMAS, `title` (db.txt, 8-bo'lim).
 */
async function loadRefs(db) {
  const [cats, brands, locs] = await Promise.all([
    db.collection('categories').find({}, { projection: { name: 1 } }).toArray(),
    db.collection('brands').find({}, { projection: { title: 1 } }).toArray(),
    db.collection('locations').find({}, { projection: { name: 1, address: 1 } }).toArray(),
  ]);
  return {
    category: new Map(cats.map((c) => [String(c._id), c.name || null])),
    brand: new Map(brands.map((b) => [String(b._id), b.title || null])),
    location: new Map(locs.map((l) => [String(l._id), {
      name: l.name || null,
      address: l.address || null,
    }])),
  };
}

/**
 * Butun kolleksiyani o'qiydi va suratga oladi.
 *
 * Projeksiya ATAYLAB YO'Q: talab — "hamma maydon". Baza kelajakda yangi
 * maydon qo'shsa, u avtomatik javobga tushadi va bu yerni tahrirlash
 * kerak bo'lmaydi.
 *
 * `_id` bo'yicha saralanadi — ya'ni tartib har so'rovda BIR XIL. Bu
 * `skip`/`limit` bilan sahifalab o'qiyotgan chaqiruvchi uchun shart:
 * saralanmagan `find()` tartibi kafolatlanmaydi va sahifalar orasida
 * mahsulot takrorlanib yoki tushib qolishi mumkin edi.
 */
async function build() {
  const db = await getDb();
  const [docs, refs] = await Promise.all([
    db.collection('products').find({}).sort({ _id: 1 }).toArray(),
    loadRefs(db),
  ]);
  return { at: Date.now(), products: docs.map(plain), refs };
}

/** Suratni beradi: yaroqli bo'lsa xotiradan, aks holda bazadan. */
async function snapshot(fresh = false) {
  if (!fresh && snap && Date.now() - snap.at < P.ttlMs) return snap;
  if (building) return building;                 // qurilish ketyapti — kutamiz

  building = build();
  try {
    snap = await building;
    return snap;
  } finally {
    building = null;
  }
}

/** Panel keshini tozalaganda surat ham tashlanadi. */
export function clearProductsApiCache() {
  snap = null;
}

// ── Javob ────────────────────────────────────────────────────────

/** `?status=` filtri. Sukut bo'yicha filtr YO'Q — hammasi qaytadi. */
function statusFilter(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'active') return (p) => p.status === true;
  if (s === 'false' || s === '0' || s === 'hidden') return (p) => p.status !== true;
  return null;
}

/** Butun son parametrini chegara ichida o'qiydi. */
function intOf(raw, { min, max, fallback }) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(Math.trunc(n), min), max);
}

/**
 * Mahsulotga havola nomlarini QO'SHADI.
 *
 * Asl maydonlar (`category`, `brand`, `location`) O'ZGARMAYDI — ular
 * baribir ObjectId matni bo'lib qoladi. Nomlar yonига alohida maydon
 * bo'lib qo'shiladi, ya'ni javob shakli kengayadi, buzilmaydi.
 */
function withNames(p, refs) {
  const loc = p.location ? refs.location.get(p.location) : null;
  return {
    ...p,
    categoryName: p.category ? refs.category.get(p.category) ?? null : null,
    brandName: p.brand ? refs.brand.get(p.brand) ?? null : null,
    locationName: loc?.name ?? null,
    locationAddress: loc?.address ?? null,
  };
}

/**
 * `GET /api/public/products` — mahsulotlar ro'yxati.
 *
 * Parametrlar (hammasi ixtiyoriy):
 *   expand=0        havola nomlarini qo'shmaslik (category/brand/location)
 *   status=true     faqat sotuvdagilar (false — faqat yashirinlar)
 *   limit, skip     sahifalash; sukut bo'yicha HAMMASI qaytadi
 *   fresh=1         keshni chetlab o'tish
 */
export async function productsHandler(req, res) {
  const t0 = Date.now();
  try {
    const fresh = req.query.fresh === '1' || req.query.fresh === 'true';
    const s = await snapshot(fresh);

    const filter = statusFilter(req.query.status);
    const rows = filter ? s.products.filter(filter) : s.products;

    const skip = intOf(req.query.skip, { min: 0, max: 1e6, fallback: 0 });
    // `limit` berilmasa CHEKLOV YO'Q — talab aynan "hammasini" edi.
    const limit = req.query.limit === undefined
      ? rows.length
      : intOf(req.query.limit, { min: 0, max: 100000, fallback: rows.length });

    const page = rows.slice(skip, skip + limit);
    const expand = req.query.expand !== '0' && req.query.expand !== 'false';

    res.json({
      ok: true,
      generatedAt: new Date(s.at).toISOString(),   // surat qachon olingan
      cacheAgeMs: Date.now() - s.at,               // 0 — hozir bazadan o'qildi
      total: s.products.length,                    // bazadagi jami
      matched: rows.length,                        // filtrdan o'tganlari
      count: page.length,                          // shu javobdagilar
      skip,
      limit,
      ms: Date.now() - t0,
      products: expand ? page.map((p) => withNames(p, s.refs)) : page,
    });
  } catch (e) {
    // Baza yetib bormasa butun tizim emas, faqat shu marshrut yiqiladi.
    console.error('[products-api]', e.message);
    res.status(503).json({
      ok: false,
      code: 'unavailable',
      error: `Do'kon bazasi javob bermadi: ${String(e.message).slice(0, 200)}`,
    });
  }
}

/** `/api/health` uchun qisqa holat (kalitning O'ZI ko'rsatilmaydi). */
export function productsApiStatus() {
  return {
    enabled: Boolean(P.key),
    ttlMs: P.ttlMs,
    cached: Boolean(snap),
    cachedAt: snap ? new Date(snap.at).toISOString() : null,
    count: snap ? snap.products.length : 0,
  };
}
