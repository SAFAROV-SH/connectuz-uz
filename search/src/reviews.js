// Sharhlar bo'limi — do'kon bazasidagi `comments` kolleksiyasi.
//
// ── Bazaning haqiqiy tuzilishi (jonli o'rganilgan) ────────────────
//
//   comments   { user_id, product_id, rating, content, photo, is_verified,
//                reply, repliedAt, repliedBy, createdAt, updatedAt, __v }
//
// Ikkita tuzoq bor va ikkalasi ham jimgina noto'g'ri ishlashga olib keladi:
//
//  • `user_id` va `product_id` — ObjectId EMAS, MATN. `_id` va `repliedBy`
//    esa ObjectId. Ya'ni `users` va `products` bilan bog'lash uchun matn
//    ObjectId'ga o'giriladi, sharh yozishda esa aksincha — MATN yoziladi.
//    Adashilsa do'kon ilovasi sharhni topolmay qoladi (xato ham bermaydi).
//
//  • Sharh hujjatida muallif ismi ham, rasmi ham YO'Q — faqat `user_id`.
//    Ism va rasm har safar `users` dan olinadi. Shuning uchun «muallifni
//    belgilash» = mijoz yozuvini tanlash. Hisobi yo'q mijoz uchun yozuv
//    `src/customers.js` orqali yaratiladi — sharhni erkin matnli ismga
//    biriktirib bo'lmaydi, bu tuzilishda bunday joy yo'q.
//
// ── Reyting haqida ───────────────────────────────────────────────
//
// `products.rating_average` va `rating_count` `comments` dan
// HISOBLANMAYDI — ular `products` hujjatida alohida yotadi va do'kon
// vitrinasi sharhlar sonini AYNAN shu maydondan oladi.
//
// Do'konning o'z oqimida sharh `wait` bo'lib tushadi, admin tasdiqlaganda
// hisoblagich oshadi. Panel esa sharhni to'g'ridan-to'g'ri `checked` qilib
// yozadi, ya'ni tasdiqlash qadami bajarilmaydi va hisoblagich joyida
// qolardi: sharh bazada bor, do'konda "yo'q". Aynan shu sabab «Memo CX 20»
// da 5 ta sharh turib, do'kon 2 ta deb ko'rsatardi.
//
// Endi sharh yozilgandan keyin `syncProductRating()` hisoblagichni
// `checked` sharhlardan QAYTA HISOBLAB tenglashtiradi (`ratingWriter` —
// src/mongo.js). Panel baribir ikkala raqamni ham ko'rsatadi: sharhlardan
// hisoblangani va bazada turgani — farq qolsa ko'rinib tursin.
import { ObjectId } from 'mongodb';
import { getDb, commentsWriter, ratingWriter } from './mongo.js';
import { CONFIG } from './config.js';
import { saveReviewImage, removeImage } from './uploads.js';
import { appendJournal, journalIds } from './journal.js';

const R = CONFIG.reviews;

const CHECKED = 'checked';
const WAIT = 'wait';

const oid = (s) => (ObjectId.isValid(String(s)) ? new ObjectId(String(s)) : null);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Mijoz ismi: `firstName lastName`, bo'sh bo'lsa telefon raqami. */
const userName = (u) => clean([u?.firstName, u?.lastName].filter(Boolean).join(' '))
  || clean(u?.phoneNumber) || '(nomsiz mijoz)';

// ── Snapshot ─────────────────────────────────────────────────────
//
// Sharhlar kam (hozir 9 ta), shuning uchun ular bir marta o'qilib, `users`
// va `products` bilan XOTIRADA birlashtiriladi; filtr, saralash va
// sahifalash keshdan bajariladi. Yangi sharh yozilganda kesh darhol
// tozalanadi — foydalanuvchi o'zi qo'shgan sharhni ko'rmay qolmasin.
let snapshot = null;

export function clearReviewsCache() { snapshot = null; }

async function buildSnapshot() {
  const db = await getDb();

  const comments = await db.collection('comments')
    .find({}, { sort: { createdAt: -1 }, limit: R.maxLoad })
    .toArray();

  // Faqat KERAKLI hujjatlar olinadi: 626 ta mijozning hammasini tortish
  // shart emas, sharh yozgani bir nechtasi.
  const userIds = [...new Set(comments.flatMap((c) => [c.user_id, c.repliedBy].filter(Boolean).map(String)))];
  const productIds = [...new Set(comments.map((c) => String(c.product_id || '')).filter(Boolean))];

  const [users, products] = await Promise.all([
    db.collection('users').find(
      { _id: { $in: userIds.map(oid).filter(Boolean) } },
      { projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1, role: 1 } },
    ).toArray(),
    db.collection('products').find(
      { _id: { $in: productIds.map(oid).filter(Boolean) } },
      { projection: { title: 1, images: 1, rating_average: 1, rating_count: 1 } },
    ).toArray(),
  ]);

  const uMap = new Map(users.map((u) => [String(u._id), u]));
  const pMap = new Map(products.map((p) => [String(p._id), p]));
  const viaPanel = journalIds();       // qaysilarini shu panel qo'shgan

  const rows = comments.map((c) => {
    const u = uMap.get(String(c.user_id));
    const p = pMap.get(String(c.product_id));
    const by = c.repliedBy ? uMap.get(String(c.repliedBy)) : null;
    return {
      _id: String(c._id),
      rating: Number(c.rating) || 0,
      content: c.content || '',
      photo: c.photo || null,
      status: c.is_verified === CHECKED ? CHECKED : WAIT,
      verified: c.is_verified === CHECKED,
      createdAt: c.createdAt || null,
      updatedAt: c.updatedAt || null,
      reply: c.reply || null,
      repliedAt: c.repliedAt || null,
      repliedBy: by ? userName(by) : null,
      viaPanel: viaPanel.has(String(c._id)),
      user: {
        id: String(c.user_id || ''),
        name: u ? userName(u) : "(o'chirilgan mijoz)",
        photo: u?.photo || null,
        phone: u?.phoneNumber || null,
        missing: !u,
      },
      product: {
        id: String(c.product_id || ''),
        title: p?.title || "(o'chirilgan mahsulot)",
        image: p?.images?.[0] || null,
        // Do'kon backend'i hisoblab qo'ygan reyting — bizniki bilan solishtirish uchun
        storeRating: p?.rating_average ?? null,
        storeCount: p?.rating_count ?? null,
        missing: !p,
      },
    };
  });

  return { at: Date.now(), rows };
}

async function getSnapshot() {
  if (snapshot && Date.now() - snapshot.at < R.cacheTtlMs) return snapshot;
  snapshot = await buildSnapshot();
  return snapshot;
}

/** Barcha qatorlar (sahifalashsiz) — Izohlar navbati hisoblagichlari uchun. */
export async function reviewRows() {
  return (await getSnapshot()).rows;
}

// ── Filtr va saralash ────────────────────────────────────────────
const SORTS = {
  createdAt: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  rating:    (a, b) => b.rating - a.rating,
  product:   (a, b) => a.product.title.localeCompare(b.product.title),
  user:      (a, b) => a.user.name.localeCompare(b.user.name),
};

function applyFilters(rows, p) {
  let out = rows;
  if (p.q) {
    const needle = p.q.toLowerCase();
    out = out.filter((r) =>
      r.content.toLowerCase().includes(needle) ||
      r.product.title.toLowerCase().includes(needle) ||
      r.user.name.toLowerCase().includes(needle));
  }
  if (p.product) out = out.filter((r) => r.product.id === p.product);
  if (p.user) out = out.filter((r) => r.user.id === p.user);
  if (p.rating) out = out.filter((r) => r.rating === Number(p.rating));
  if (p.status === CHECKED || p.status === WAIT) out = out.filter((r) => r.status === p.status);
  if (p.photo === '1') out = out.filter((r) => !!r.photo);
  if (p.photo === '0') out = out.filter((r) => !r.photo);
  if (p.reply === '1') out = out.filter((r) => !!r.reply);
  if (p.reply === '0') out = out.filter((r) => !r.reply);
  return out;
}

/** Sahifalangan sharhlar ro'yxati. */
export async function listReviews(params = {}) {
  const snap = await getSnapshot();
  const pageSize = Math.min(Math.max(Number(params.pageSize) || R.pageSize, 5), 100);
  const page = Math.max(Number(params.page) || 1, 1);

  const rows = applyFilters(snap.rows, params);
  const sortKey = SORTS[params.sortKey] ? params.sortKey : 'createdAt';
  const dir = params.sortDir === 'asc' ? -1 : 1;
  const sorted = [...rows].sort((a, b) => SORTS[sortKey](a, b) * dir);

  return {
    rows: sorted.slice((page - 1) * pageSize, page * pageSize),
    total: sorted.length,
    page, pageSize,
    pages: Math.max(Math.ceil(sorted.length / pageSize), 1),
    sortKey, sortDir: dir === 1 ? 'desc' : 'asc',
    cachedAt: new Date(snap.at).toISOString(),
  };
}

/** KPI va yulduzcha taqsimoti — butun baza bo'yicha (filtrdan mustaqil). */
export async function reviewOverview() {
  const { rows, at } = await getSnapshot();
  const n = rows.length;
  const rated = rows.filter((r) => r.rating > 0);

  const distribution = {};
  for (let s = 5; s >= 1; s--) distribution[s] = rated.filter((r) => r.rating === s).length;

  const weekAgo = Date.now() - 7 * 86400_000;

  return {
    total: n,
    avg: rated.length ? Math.round((rated.reduce((a, r) => a + r.rating, 0) / rated.length) * 100) / 100 : null,
    distribution,
    checked: rows.filter((r) => r.verified).length,
    wait: rows.filter((r) => !r.verified).length,
    withPhoto: rows.filter((r) => r.photo).length,
    withReply: rows.filter((r) => r.reply).length,
    products: new Set(rows.map((r) => r.product.id)).size,
    users: new Set(rows.map((r) => r.user.id)).size,
    lastWeek: rows.filter((r) => r.createdAt && new Date(r.createdAt).getTime() > weekAgo).length,
    lastAt: rows[0]?.createdAt || null,
    cachedAt: new Date(at).toISOString(),
  };
}

/** Filtr ro'yxatlari: sharhi bor mahsulotlar. */
export async function reviewFacets() {
  const { rows } = await getSnapshot();
  const map = new Map();
  for (const r of rows) {
    const g = map.get(r.product.id) || { value: r.product.id, label: r.product.title, count: 0 };
    g.count++;
    map.set(r.product.id, g);
  }
  return { products: [...map.values()].sort((a, b) => b.count - a.count) };
}

// ── Tanlagichlar (mahsulot va mijoz qidiruvi) ────────────────────
//
// 851 ta mahsulot va 626 ta mijozni brauzerga tashib yurish shart emas —
// yozilayotgan matn bo'yicha serverda qidiriladi va 20 tagacha qaytariladi.

const rx = (q) => new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

export async function searchProducts(q, limit = 20) {
  const db = await getDb();
  const query = clean(q);
  const docs = await db.collection('products').find(
    query ? { title: rx(query) } : {},
    { projection: { title: 1, images: 1, rating_average: 1, rating_count: 1, status: 1 },
      sort: { createdAt: -1 }, limit: Math.min(limit, 50) },
  ).toArray();

  return docs.map((p) => ({
    id: String(p._id),
    title: p.title || '(nomsiz)',
    image: p.images?.[0] || null,
    rating: p.rating_average ?? null,
    reviews: p.rating_count ?? null,
    active: p.status === true,
  }));
}

export async function searchUsers(q, limit = 20) {
  const db = await getDb();
  const query = clean(q);
  // Ism ikki maydonda (firstName/lastName), qidiruv esa bitta satr —
  // shuning uchun uchala maydon bo'yicha $or.
  const filter = query
    ? { $or: [{ firstName: rx(query) }, { lastName: rx(query) }, { phoneNumber: rx(query) }] }
    : {};
  const docs = await db.collection('users').find(filter, {
    projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1, role: 1, createdAt: 1 },
    // Rasmi borlar tepada: sharh kartasi ular bilan chiroyli ko'rinadi
    sort: { photo: -1, createdAt: -1 },
    limit: Math.min(limit, 50),
  }).toArray();

  return docs.map((u) => ({
    id: String(u._id),
    name: userName(u),
    photo: u.photo || null,
    phone: u.phoneNumber || null,
    role: u.role || 'user',
  }));
}

// ── Reyting hisoblagichini moslash ───────────────────────────────
//
// `products.rating_count` / `rating_average` — do'kon vitrinasi o'qiydigan
// yagona manba. Ular bu yerda OSHIRILMAYDI, balki `comments` dagi haqiqiy
// holatdan QAYTA HISOBLANADI. Shu sabab:
//
//   · funksiyani ikki marta chaqirish xavfsiz (idempotent);
//   · sharh o'chirilgan bo'lsa hisoblagich ham kamayadi — bazada 6 ta
//     mahsulotda `rating_count > 0` turibdi, lekin bironta sharh yo'q;
//   · panelning o'z jurnaliga bog'liq emas: kim yozganidan qat'i nazar
//     natija bir xil.
//
// Faqat `checked` sharhlar sanaladi — `wait` hali tasdiqlanmagan va
// do'kon oqimida ham sanalmaydi.

/** `comments` hujjatlaridan hisoblagichni chiqaradi. */
function computeRating(comments) {
  const rated = comments.filter((c) => c.is_verified === CHECKED && Number(c.rating) > 0);
  if (!rated.length) return { count: 0, average: 0 };

  const sum = rated.reduce((a, c) => a + Number(c.rating), 0);
  const p = 10 ** Math.max(0, Math.min(Number(R.ratingDecimals) || 0, 3));
  // Yaxlitlash 5 dan oshib ketmasin (5.0000000001 kabi suzuvchi nuqta xatosi)
  const average = Math.min(Math.round((sum / rated.length) * p) / p, 5);
  return { count: rated.length, average };
}

/**
 * Bitta mahsulotning hisoblagichini `comments` ga tenglashtiradi.
 *
 * Qiymat allaqachon to'g'ri bo'lsa bazaga UMUMAN yozilmaydi — jonli
 * hujjatga behuda tegmaslik uchun (`updatedAt` ham o'zgarmaydi).
 *
 * @returns {{count, average, before, changed, skipped?}}
 */
export async function syncProductRating(productId) {
  const id = oid(productId);
  if (!id) throw new Error('Reyting moslash: mahsulot identifikatori xato');

  const db = await getDb();
  const [comments, product] = await Promise.all([
    db.collection('comments').find(
      { product_id: String(productId) }, { projection: { rating: 1, is_verified: 1 } },
    ).toArray(),
    db.collection('products').findOne(
      { _id: id }, { projection: { title: 1, rating_count: 1, rating_average: 1 } },
    ),
  ]);
  if (!product) throw new Error("Reyting moslash: bunday mahsulot bazada yo'q");

  const next = computeRating(comments);
  const before = {
    count: Number(product.rating_count) || 0,
    average: Number(product.rating_average) || 0,
  };
  const changed = before.count !== next.count || before.average !== next.average;

  const row = {
    productId: String(productId),
    title: product.title || '',
    before, ...next, changed,
  };

  if (!R.syncRating) return { ...row, changed: false, skipped: 'sozlamada o\'chirilgan' };
  if (!changed) return row;

  const writer = await ratingWriter();
  await writer.setRating(id, next);
  console.log(`[reyting] ${productId} — ${before.count}/${before.average} → ${next.count}/${next.average} "${product.title}"`);
  return row;
}

/**
 * BUTUN bazani moslaydi.
 *
 * Og'ish IKKI TOMONGA ketadi va ular bir xil emas:
 *
 *  1. SANALMAY QOLGAN — mahsulotda `checked` sharh bor, lekin hisoblagich
 *     kichik yoki 0. Bu bizning panel keltirib chiqargan kamchilik va uni
 *     tuzatish faqat qo'shadi: do'konda mavjud sharhlar ko'rinadi.
 *
 *  2. QOLDIQ — hisoblagich > 0, lekin bironta sharh yo'q (o'chirilgan
 *     sharhdan qolgan; do'kon backend'i kamaytirmaydi). Buni tuzatish esa
 *     OLIB TASHLAYDI: vitrinada turgan «5★» yo'qoladi.
 *
 * Ikkinchisi bizning aybimiz emas va do'kon ko'rinishini o'zgartiradi,
 * shuning uchun u ALOHIDA ruxsat bilan (`prune`) bajariladi. Sukut
 * bo'yicha faqat birinchisi tuzatiladi.
 *
 * Butun amal ataylab AVTOMATIK emas: ko'p hujjatga tegadi, shuning uchun
 * uni foydalanuvchi tugma bilan boshlaydi (`POST /api/reviews/rating-sync`).
 */
export async function syncAllRatings({ dryRun = false, prune = false } = {}) {
  const db = await getDb();

  const withComments = await db.collection('comments').distinct('product_id');
  const withCounter = await db.collection('products')
    .find({ rating_count: { $gt: 0 } }, { projection: { _id: 1 } }).toArray();

  const ids = [...new Set([
    ...withComments.map(String),
    ...withCounter.map((p) => String(p._id)),
  ])].filter((s) => ObjectId.isValid(s));

  const rows = [];
  const skipped = [];
  const failed = [];
  for (const id of ids) {
    try {
      // Avval FARQNI hisoblaymiz — yozish kerakmi yoki yo'qmi shundan bilinadi.
      const preview = await previewRating(db, id);

      // Qoldiq: sharh yo'q, hisoblagich bor. `prune` bo'lmasa tegilmaydi,
      // lekin javobda ko'rinib turadi — jimgina o'tkazib yuborilmaydi.
      if (preview.changed && preview.count === 0 && preview.before.count > 0 && !prune) {
        skipped.push({ ...preview, reason: "sharhsiz qoldiq — `prune` kerak" });
        continue;
      }

      rows.push(dryRun ? preview : await syncProductRating(id));
    } catch (e) {
      failed.push({ productId: id, error: e.message });
    }
  }

  const changed = rows.filter((r) => r.changed);
  if (changed.length && !dryRun) clearReviewsCache();

  return {
    dryRun, prune,
    scanned: ids.length,
    changed: changed.length,
    rows: changed,
    skipped,
    failed,
    totals: {
      countBefore: rows.reduce((a, r) => a + r.before.count, 0),
      countAfter: rows.reduce((a, r) => a + r.count, 0),
    },
  };
}

/** `dryRun` uchun: hisoblaydi, lekin yozmaydi. */
async function previewRating(db, productId) {
  const [comments, product] = await Promise.all([
    db.collection('comments').find(
      { product_id: String(productId) }, { projection: { rating: 1, is_verified: 1 } },
    ).toArray(),
    db.collection('products').findOne(
      { _id: oid(productId) }, { projection: { title: 1, rating_count: 1, rating_average: 1 } },
    ),
  ]);
  if (!product) throw new Error("mahsulot bazada yo'q");

  const next = computeRating(comments);
  const before = {
    count: Number(product.rating_count) || 0,
    average: Number(product.rating_average) || 0,
  };
  return {
    productId: String(productId),
    title: product.title || '',
    before, ...next,
    changed: before.count !== next.count || before.average !== next.average,
  };
}

// ── Sharh yaratish ───────────────────────────────────────────────
//
// Bu tizimda bazaga YOZADIGAN YAGONA funksiya. Yozuv eshigi
// `commentsWriter()` — faqat `comments`, faqat `insertOne`.
//
// `is_verified` = "checked". Sabab: sharhni panel orqali do'kon egasi
// qo'shadi, ya'ni u allaqachon ko'rib chiqilgan. "wait" qo'yilsa sharh
// saytda ko'rinmay qolardi va uni tasdiqlash uchun do'konning o'z
// adminkasiga o'tish kerak bo'lardi.
//
// Hujjat tuzilishi mavjud sharhlarga AYNAN mos: qo'shimcha maydon
// kiritilmaydi (do'kon ilovasi kutmagan maydon chalkashlik tug'dirmasin).
// Kim qo'shgani esa bizning tomonimizda — `.state/reviews.jsonl` jurnalida
// qoladi.

/**
 * Yoziladigan hujjatni quradi.
 *
 * ALOHIDA funksiya, chunki bu yerdagi eng jimgina xato — MAYDON TURI.
 * `user_id` ni ObjectId qilib yozsak yoki `createdAt` ni satr qilsak,
 * baza xato bermaydi: sharh tushadi, lekin do'kon ilovasi uni topolmaydi.
 * Alohida funksiya bo'lgani uchun uni bazaga tegmasdan test qilib,
 * mavjud hujjatlar bilan maydonma-maydon solishtirish mumkin
 * (`test/reviews.js` shuni qiladi).
 */
export function buildCommentDoc({ userId, productId, rating, content, photo = null, at = new Date() }) {
  return {
    user_id: String(userId),          // MATN — ObjectId emas
    product_id: String(productId),    // MATN — ObjectId emas
    rating: Number(rating),
    content: String(content),
    photo: photo || null,
    is_verified: CHECKED,
    reply: null,
    repliedAt: null,
    repliedBy: null,
    createdAt: at,                    // Date — satr emas
    updatedAt: at,
    __v: 0,
  };
}

export async function createReview(input = {}) {
  const productId = clean(input.productId);
  const userId = clean(input.userId);
  const rating = Number(input.rating);
  const content = clean(input.content);

  // ── Tekshiruv ──
  if (!oid(productId)) throw new Error("Mahsulot tanlanmadi");
  if (!oid(userId)) throw new Error("Mijoz tanlanmadi");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Yulduzcha 1 dan 5 gacha bo'lishi kerak");
  }
  if (!content) throw new Error("Sharh matni bo'sh");
  if (content.length > R.maxContent) {
    throw new Error(`Sharh matni juda uzun (${content.length} / ${R.maxContent} belgi)`);
  }

  const db = await getDb();
  const [product, user] = await Promise.all([
    db.collection('products').findOne({ _id: oid(productId) }, { projection: { title: 1, images: 1 } }),
    db.collection('users').findOne({ _id: oid(userId) }, { projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1 } }),
  ]);
  if (!product) throw new Error('Bunday mahsulot bazada yo\'q');
  if (!user) throw new Error('Bunday mijoz bazada yo\'q');

  // Bir mijoz bir mahsulotga ikki marta sharh yozishi — odatda xato.
  // To'sib qo'yilmaydi, lekin ATAYLAB tasdiqlanishi kerak (`force`).
  if (!input.force) {
    const dup = await db.collection('comments').findOne({ user_id: userId, product_id: productId });
    if (dup) {
      const e = new Error(`${userName(user)} bu mahsulotga allaqachon sharh yozgan`);
      e.code = 'duplicate';
      throw e;
    }
  }

  // ── Rasm ── (bazaga yozishdan OLDIN, chunki hujjatga uning manzili kiradi)
  let image = null;
  if (input.photo) image = saveReviewImage(input.photo);

  const doc = buildCommentDoc({ userId, productId, rating, content, photo: image?.url || null });
  const now = doc.createdAt;

  let res;
  try {
    const writer = await commentsWriter();
    res = await writer.insertOne(doc);
  } catch (e) {
    removeImage(image);                 // egasiz rasm diskda qolmasin
    throw new Error(`Sharh bazaga yozilmadi: ${e.message}`);
  }

  const id = String(res.insertedId);
  console.log(`[sharh] qo'shildi ${id} — ${rating}★ "${product.title}" / ${userName(user)}${image ? ' (rasmli)' : ''}`);

  // Kim, qachon, nima qo'shgani bizning tomonda qoladi — do'kon
  // hujjatiga begona maydon qo'shmasdan.
  appendJournal({
    at: now.toISOString(), id, rating,
    productId, product: product.title,
    userId, user: userName(user),
    photo: image?.url || null,
    chars: content.length,
  });

  // ── Do'kon hisoblagichini moslash ──
  //
  // ATAYLAB sharh yozilgandan KEYIN va alohida `try` ichida: sharh
  // allaqachon bazada, uni qaytarib olib bo'lmaydi. Hisoblagich yozilmasa
  // (huquq yo'q, ulanish uzildi) sharh baribir saqlanadi va xato javobda
  // `rating.error` bo'lib qaytadi — jimgina yo'qolmaydi.
  let ratingInfo = null;
  try {
    ratingInfo = await syncProductRating(productId);
  } catch (e) {
    console.error(`[reyting] moslanmadi ${productId}: ${e.message}`);
    ratingInfo = { error: e.message };
  }

  clearReviewsCache();

  return {
    id,
    rating,
    content,
    photo: image?.url || null,
    createdAt: now.toISOString(),
    product: { id: productId, title: product.title, image: product.images?.[0] || null },
    user: { id: userId, name: userName(user), photo: user.photo || null },
    rating_sync: ratingInfo,
  };
}

// Bazaga tegmasdan tekshirish uchun (test/reviews.js)
export const __test = { computeRating };
