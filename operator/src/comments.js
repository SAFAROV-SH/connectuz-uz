/**
 * Izohlar — mahsulot sahifasidagi mijoz izohlarini moderatsiya qilish.
 *
 * ── DO'KON BUNI QANDAY QILADI (jonli bazadan o'lchab olingan) ─────
 *
 * Do'kon adminkasining kodi qo'limizda yo'q (repo yopiq), lekin do'kon
 * backend'i har amalni `audit_logs` ga, mijozga ketgan xabarni esa
 * `notifications` ga yozadi. Shu izlardan:
 *
 *   PATCH /api/products/comments/:id/verify {status:'checked'}  — 52 marta
 *     → comments: is_verified 'wait' → 'checked', updatedAt
 *     → notifications: «Izohingiz tasdiqlandi» (comment_approved)
 *
 *   PATCH /api/products/comments/:id/reply {reply}              — 5 marta
 *     → comments: reply, repliedAt (Date), repliedBy (ObjectId), updatedAt
 *     → notifications: «Sotuvchi izohingizga javob berdi» (comment_replied),
 *       body = "ConnectAdmin: " + javobning birinchi 120 belgisi
 *
 *   DELETE /api/products/comments/:id                            — 21 marta
 *     → hujjat o'chadi, xabar yo'q
 *
 * Mijoz yozgan izoh `wait` bo'lib tushadi va saytda KO'RINMAYDI —
 * tasdiqlanmaguncha.
 *
 * ── «RAD ETISH» = O'CHIRISH ──────────────────────────────────────
 *
 * `is_verified` faqat 'wait' yoki 'checked' — do'konda «rad etildi»
 * holati yo'q, adminka ham keraksiz izohni o'chiradi. Biz ham o'chiramiz,
 * lekin OLDIN hujjat to'liq (turlari bilan, EJSON) `data/comments-removed.jsonl`
 * ga yoziladi va uni asl `_id` si bilan qaytarish mumkin. Nusxa diskka
 * yozilmasa o'chirish boshlanmaydi.
 *
 * ── REYTING ──────────────────────────────────────────────────────
 *
 * Vitrina izohlar sonini `comments` dan SANAMAYDI — `products.rating_count`
 * va `rating_average` dan oladi. Har tasdiq/o'chirish/qaytarishdan keyin
 * ular `checked` izohlardan QAYTA HISOBLANADI (`$inc` emas — takror
 * chaqirish xavfsiz). Bu kerak: 2026-09-28 da adminka JBL Tune izohini
 * tasdiqlagach hisoblagich 8 ta tasdiqlangan izoh turib 0 ga tushib qolgan.
 * O'rtacha — bitta kasr xonasi, do'kon yozgan qiymatlardan o'lchangan
 * (4.889 → 4.9, 4.75 → 4.8, 4.625 → 4.6).
 *
 * ── MAYDON TURLARI ───────────────────────────────────────────────
 *
 * `comments.user_id` va `product_id` — MATN (ObjectId emas); `_id` va
 * `repliedBy` — ObjectId; sanalar — Date. Bildirishnomada `recipientIds`,
 * `commentId`, `productId` — MATN. Adashilsa Mongo xato bermaydi, lekin
 * do'kon ilovasi hujjatni topolmay qoladi.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BSON, ObjectId } from 'mongodb';
import { getDb, notificationsCol } from './mongo.js';
import { ApiError } from './orders.js';

const { EJSON } = BSON;

const CHECKED = 'checked';
const WAIT = 'wait';

/**
 * Javob kim nomidan yoziladi.
 *
 * Operatorlar vazifa tizimidan kiradi — ular do'kon `users` ida yo'q.
 * `repliedBy` esa do'kon foydalanuvchisining ObjectId'si bo'lishi shart,
 * shuning uchun javob adminka ishlatadigan hisob nomidan yoziladi
 * (bazadagi barcha javob va tasdiqlar shu hisobdan: «Super Admin»).
 * Aynan qaysi operator bosgani `data/comments.log.jsonl` da qoladi.
 */
const ACTOR_ID = process.env.COMMENTS_ACTOR_ID || '6a54b2d07eb766e1af835199';
const SELLER_NAME = process.env.COMMENTS_SELLER_NAME || 'ConnectAdmin';
const NOTIFY = process.env.COMMENTS_NOTIFY !== 'false';
const MAX_REPLY = 1000;

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const LOG_FILE = path.join(DATA_DIR, 'comments.log.jsonl');
const REMOVED_FILE = path.join(DATA_DIR, 'comments-removed.jsonl');

const bad = (m) => new ApiError(400, m);
const toOid = (s) => (/^[a-f\d]{24}$/i.test(String(s ?? '')) ? new ObjectId(String(s)) : null);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Javobda qator tashlash saqlanadi (mavjud javoblarda ham bor) — faqat
// ortiqcha bo'sh qatorlar va chetdagi bo'shliqlar olinadi.
const cleanReply = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n').trim();

const userName = (u) => clean([u?.firstName, u?.lastName].filter(Boolean).join(' '))
  || clean(u?.phoneNumber) || 'Ism ko‘rsatilmagan';
const operatorOf = (s) => ({ name: s?.name || s?.login || 'Operator', login: s?.login || null });

// ── Diskdagi jurnal ──────────────────────────────────────────────
function appendLine(file, entry) {
  mkdirSync(DATA_DIR, { recursive: true });
  appendFileSync(file, JSON.stringify(entry) + '\n');
}

/** Amal jurnali — xato yutiladi: amal allaqachon bazada bajarilgan. */
function log(entry) {
  try { appendLine(LOG_FILE, { at: new Date().toISOString(), ...entry }); }
  catch (e) { console.error(`[izoh] jurnalga yozilmadi: ${e.message}`); }
}

function readLines(file) {
  try {
    return readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => {
      try { return [JSON.parse(l)]; } catch { return []; }
    });
  } catch { return []; }
}

/** O'chirilgan va hali qaytarilmagan izohlar — eng yangisi tepada. */
function removedEntries() {
  const seen = new Set();
  const out = [];
  const lines = readLines(REMOVED_FILE);
  for (let i = lines.length - 1; i >= 0; i--) {
    const e = lines[i];
    if (seen.has(e.id)) continue;
    seen.add(e.id);                     // eng oxirgi yozuv — hozirgi holat
    if (e.kind === 'removed') out.push(e);
  }
  return out;
}

// ── Bog'liq hujjatlar ────────────────────────────────────────────

async function withRefs(db, comments) {
  const userIds = [...new Set(comments.map((c) => String(c.user_id || '')))].map(toOid).filter(Boolean);
  const productIds = [...new Set(comments.map((c) => String(c.product_id || '')))].map(toOid).filter(Boolean);
  const [users, products] = await Promise.all([
    db.collection('users').find({ _id: { $in: userIds } },
      { projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1 } }).toArray(),
    db.collection('products').find({ _id: { $in: productIds } },
      { projection: { title: 1, images: 1, rating_count: 1, rating_average: 1 } }).toArray(),
  ]);
  const uMap = new Map(users.map((u) => [String(u._id), u]));
  const pMap = new Map(products.map((p) => [String(p._id), p]));
  return { uMap, pMap };
}

function toRow(c, { uMap, pMap }) {
  const u = uMap.get(String(c.user_id));
  const p = pMap.get(String(c.product_id));
  return {
    _id: String(c._id),
    rating: Number(c.rating) || 0,
    content: c.content || '',
    photo: c.photo || null,
    status: c.is_verified === CHECKED ? CHECKED : WAIT,
    reply: c.reply || null,
    repliedAt: c.repliedAt || null,
    createdAt: c.createdAt || null,
    user: {
      id: String(c.user_id || ''),
      name: u ? userName(u) : 'Hisob o‘chirilgan',
      phone: u?.phoneNumber || null,
      photo: u?.photo || null,
      missing: !u,
    },
    product: {
      id: String(c.product_id || ''),
      title: p?.title || 'Mahsulot o‘chirilgan',
      image: p?.images?.[0] || null,
      ratingCount: p?.rating_count ?? null,
      ratingAverage: p?.rating_average ?? null,
      missing: !p,
    },
  };
}

// ── Ro'yxat ──────────────────────────────────────────────────────

const FILTERS = {
  wait: { is_verified: WAIT },
  unanswered: { is_verified: CHECKED, $or: [{ reply: null }, { reply: '' }] },
  answered: { reply: { $nin: [null, ''] } },
  all: {},
};

const rx = (q) => new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

/**
 * Izohlar ro'yxati + navbat sanoqlari.
 *
 * `filter`: wait (sukut) | unanswered | answered | all | removed
 *
 * «Kutmoqda» navbatida ESKISI tepada — kim uzoqroq kutgan bo'lsa, o'sha
 * birinchi. Qolganlarida yangisi tepada.
 *
 * Qidiruv mahsulot nomi va mijoz ismini ham qamraydi, ular esa boshqa
 * kolleksiyada — shuning uchun avval o'sha hujjatlarning id'lari topiladi.
 */
export async function listComments(query = {}) {
  const db = await getDb();
  const C = db.collection('comments');
  const filter = FILTERS[query.filter] ? query.filter : (query.filter === 'removed' ? 'removed' : 'wait');
  const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 500);
  const offset = Math.max(Number(query.offset) || 0, 0);

  const [wait, unanswered, answered, all] = await Promise.all(
    ['wait', 'unanswered', 'answered', 'all'].map((k) => C.countDocuments(FILTERS[k])),
  );
  const removed = removedEntries();
  const meta = { wait, unanswered, answered, all, removed: removed.length };

  const oldest = await C.findOne({ is_verified: WAIT }, { sort: { createdAt: 1 }, projection: { createdAt: 1 } });
  meta.oldestWaitAt = oldest?.createdAt || null;

  if (filter === 'removed') {
    return { filter, meta, total: removed.length, data: removed.slice(offset, offset + limit).map(removedRow) };
  }

  const where = { ...FILTERS[filter] };
  const q = clean(query.q);
  if (q) {
    const r = rx(q);
    const [us, ps] = await Promise.all([
      db.collection('users').find({ $or: [{ firstName: r }, { lastName: r }, { phoneNumber: r }] },
        { projection: { _id: 1 }, limit: 500 }).toArray(),
      db.collection('products').find({ title: r }, { projection: { _id: 1 }, limit: 500 }).toArray(),
    ]);
    const or = [
      { content: r },
      { user_id: { $in: us.map((u) => String(u._id)) } },
      { product_id: { $in: ps.map((p) => String(p._id)) } },
    ];
    // `unanswered` filtrida allaqachon `$or` bor — ikkalasi `$and` bilan.
    if (where.$or) { where.$and = [{ $or: where.$or }, { $or: or }]; delete where.$or; }
    else where.$or = or;
  }
  const rating = Number(query.rating);
  if (Number.isInteger(rating) && rating >= 1 && rating <= 5) where.rating = rating;

  const sort = { createdAt: filter === 'wait' ? 1 : -1, _id: filter === 'wait' ? 1 : -1 };
  const [total, docs] = await Promise.all([
    C.countDocuments(where),
    C.find(where, { sort, skip: offset, limit }).toArray(),
  ]);
  const refs = await withRefs(db, docs);
  return { filter, meta, total, data: docs.map((c) => toRow(c, refs)) };
}

function removedRow(e) {
  let doc = null;
  try { doc = EJSON.parse(e.doc, { relaxed: false }); } catch { /* buzuq nusxa */ }
  return {
    _id: e.id,
    removed: true,
    removedAt: e.at,
    removedBy: e.by?.name || null,
    reason: e.reason || null,
    rating: Number(doc?.rating) || 0,
    content: doc?.content || '',
    photo: doc?.photo || null,
    status: doc?.is_verified === CHECKED ? CHECKED : WAIT,
    reply: doc?.reply || null,
    repliedAt: doc?.repliedAt || null,
    createdAt: doc?.createdAt || null,
    user: { id: String(doc?.user_id || ''), name: e.user || '—', phone: null, photo: null, missing: false },
    product: { id: String(doc?.product_id || ''), title: e.product || '—', image: null, missing: false },
  };
}

// ── Yordamchilar ─────────────────────────────────────────────────

async function load(id) {
  const _id = toOid(id);
  if (!_id) throw bad('Izoh identifikatori noto‘g‘ri');
  const db = await getDb();
  const c = await db.collection('comments').findOne({ _id });
  if (!c) throw new ApiError(404, 'Bu izoh bazada yo‘q — ehtimol boshqa operator o‘chirgan. Ro‘yxat yangilanadi.');
  const [product, user] = await Promise.all([
    toOid(c.product_id) ? db.collection('products').findOne({ _id: toOid(c.product_id) }, { projection: { title: 1 } }) : null,
    toOid(c.user_id) ? db.collection('users').findOne({ _id: toOid(c.user_id) }, { projection: { firstName: 1, lastName: 1, phoneNumber: 1 } }) : null,
  ]);
  return { db, _id, c, product, user };
}

/** `checked` izohlardan reyting — do'kon formatida. */
export function computeRating(comments) {
  const rated = comments.filter((c) => c.is_verified === CHECKED && Number(c.rating) > 0);
  if (!rated.length) return { count: 0, average: 0 };
  const avg = rated.reduce((a, c) => a + Number(c.rating), 0) / rated.length;
  return { count: rated.length, average: Math.min(Math.round(avg * 10) / 10, 5) };
}

/**
 * Mahsulot reytingini `comments` ga tenglashtiradi.
 *
 * Qiymat to'g'ri bo'lsa bazaga UMUMAN yozilmaydi. Yoziladigan maydonlar
 * qat'iy: faqat `rating_count`, `rating_average` va `updatedAt`.
 * Xato amalni buzmaydi — izoh allaqachon o'zgargan; javobda ko'rinadi.
 */
async function syncRating(db, productId) {
  const _id = toOid(productId);
  if (!_id) return { skipped: 'mahsulot identifikatori yo‘q' };
  try {
    const [comments, p] = await Promise.all([
      db.collection('comments').find({ product_id: String(productId) }, { projection: { rating: 1, is_verified: 1 } }).toArray(),
      db.collection('products').findOne({ _id }, { projection: { rating_count: 1, rating_average: 1 } }),
    ]);
    if (!p) return { skipped: 'mahsulot bazada yo‘q' };
    const next = computeRating(comments);
    const before = { count: Number(p.rating_count) || 0, average: Number(p.rating_average) || 0 };
    if (before.count === next.count && before.average === next.average) return { ...next, changed: false };
    await db.collection('products').updateOne(
      { _id },
      { $set: { rating_count: next.count, rating_average: next.average, updatedAt: new Date() } },
    );
    console.log(`[izoh] reyting ${productId}: ${before.count}/${before.average} → ${next.count}/${next.average}`);
    return { ...next, before, changed: true };
  } catch (e) {
    console.error(`[izoh] reyting moslanmadi ${productId}: ${e.message}`);
    return { error: e.message };
  }
}

/**
 * Bildirishnoma hujjati — do'kon backend'i yozadiganining aynan shakli
 * (maydonlar va turlar mavjud hujjatlar bilan solishtirilgan).
 */
export function buildNotification(kind, { comment, productTitle, reply, at = new Date() }) {
  const title = productTitle || '';
  const base = {
    recipientIds: [String(comment.user_id)],
    senderId: null,
    readBy: [],
    hiddenBy: [],
    isBroadcast: false,
  };
  const data = {
    commentId: String(comment._id),
    productId: String(comment.product_id),
    productTitle: title,
  };
  if (kind === 'approved') {
    return {
      title: 'Izohingiz tasdiqlandi',
      body: `"${title}" mahsulotiga qoldirgan izohingiz endi ko'rinmoqda.`,
      type: 'success',
      ...base,
      data: { event: 'comment_approved', ...data, status: CHECKED, verifiedBy: ACTOR_ID },
      createdAt: at,
      updatedAt: at,
    };
  }
  return {
    title: 'Sotuvchi izohingizga javob berdi',
    body: `${SELLER_NAME}: ${reply.slice(0, 120)}`,
    type: 'info',
    ...base,
    data: { event: 'comment_replied', ...data, sellerName: SELLER_NAME, reply },
    createdAt: at,
    updatedAt: at,
  };
}

async function notify(kind, args) {
  if (!NOTIFY) return { skipped: 'sozlamada o‘chirilgan' };
  if (!toOid(args.comment.user_id)) return { skipped: 'mijoz hisobi yo‘q' };
  try {
    const N = await notificationsCol();
    const res = await N.insertOne(buildNotification(kind, args));
    return { id: String(res.insertedId) };
  } catch (e) {
    console.error(`[izoh] bildirishnoma yozilmadi: ${e.message}`);
    return { error: e.message };
  }
}

// ── Amallar ──────────────────────────────────────────────────────

/**
 * Tasdiqlash. Filtrda `is_verified: 'wait'` — ikki operator bir vaqtda
 * bossa faqat bittasi o'tadi, ikkinchisi 409 oladi va mijozga ikkinchi
 * xabar ketmaydi.
 */
export async function approveComment(id, session) {
  const { db, _id, c, product, user } = await load(id);
  if (c.is_verified === CHECKED) throw new ApiError(409, 'Bu izoh allaqachon tasdiqlangan');

  const res = await db.collection('comments').updateOne(
    { _id, is_verified: WAIT },
    { $set: { is_verified: CHECKED, updatedAt: new Date() } },
  );
  if (!res.matchedCount) throw new ApiError(409, 'Bu izohni shu orada boshqa operator tasdiqladi');

  const [rating, notification] = await Promise.all([
    syncRating(db, c.product_id),
    notify('approved', { comment: c, productTitle: product?.title }),
  ]);

  const op = operatorOf(session);
  log({ action: 'approve', id: String(_id), product: product?.title || null, user: userName(user), rating: c.rating, by: op });
  console.log(`[izoh] tasdiqlandi ${_id} — ${c.rating}★ "${product?.title}" · ${op.name}`);
  return { _id: String(_id), status: CHECKED, rating, notification };
}

/** Javob yozish yoki tahrirlash. Mijozga har safar bildirishnoma. */
export async function replyComment(id, text, session) {
  const reply = cleanReply(text);
  if (!reply) throw bad('Javob matni bo‘sh');
  if (reply.length > MAX_REPLY) throw bad(`Javob juda uzun: ${reply.length} / ${MAX_REPLY} belgi`);

  const actor = toOid(ACTOR_ID);
  if (!actor) throw new ApiError(500, 'COMMENTS_ACTOR_ID sozlamasi noto‘g‘ri');

  const { db, _id, c, product, user } = await load(id);
  if (c.reply === reply) throw new ApiError(409, 'Javob o‘zgarmagan');

  const at = new Date();
  const res = await db.collection('comments').updateOne(
    { _id },
    { $set: { reply, repliedAt: at, repliedBy: actor, updatedAt: at } },
  );
  if (!res.matchedCount) throw new ApiError(404, 'Bu izohni shu orada boshqa operator o‘chirdi');

  const notification = await notify('replied', { comment: c, productTitle: product?.title, reply, at });

  const op = operatorOf(session);
  log({ action: c.reply ? 'reply-edit' : 'reply', id: String(_id), product: product?.title || null,
        user: userName(user), before: c.reply || null, reply, by: op });
  console.log(`[izoh] javob ${c.reply ? 'tahrirlandi' : 'yozildi'} ${_id} — "${product?.title}" · ${op.name}`);
  return { _id: String(_id), reply, repliedAt: at, notification };
}

/** Javobni olib tashlash — mijozga xabar yo'q. */
export async function removeReply(id, session) {
  const { db, _id, c, product } = await load(id);
  if (!c.reply) throw new ApiError(409, 'Bu izohda javob yo‘q');

  await db.collection('comments').updateOne(
    { _id },
    { $set: { reply: null, repliedAt: null, repliedBy: null, updatedAt: new Date() } },
  );

  const op = operatorOf(session);
  log({ action: 'reply-remove', id: String(_id), product: product?.title || null, before: c.reply, by: op });
  console.log(`[izoh] javob olib tashlandi ${_id} · ${op.name}`);
  return { _id: String(_id), reply: null };
}

/** Rad etish — nusxa AVVAL diskka, keyin o'chirish. */
export async function rejectComment(id, reason, session) {
  const { db, _id, c, product, user } = await load(id);
  const op = operatorOf(session);
  const sabab = clean(reason).slice(0, 300) || null;

  try {
    appendLine(REMOVED_FILE, {
      kind: 'removed',
      at: new Date().toISOString(),
      id: String(_id),
      product: product?.title || null,
      user: userName(user),
      reason: sabab,
      by: op,
      doc: EJSON.stringify(c, { relaxed: false }),
    });
  } catch (e) {
    throw new ApiError(500, `Nusxa saqlanmadi, shuning uchun izoh o‘chirilmadi: ${e.message}`);
  }

  const res = await db.collection('comments').deleteOne({ _id });
  if (!res.deletedCount) throw new ApiError(404, 'Bu izohni shu orada boshqa operator o‘chirdi');

  // Tasdiqlangan izoh vitrinada sanalgan edi — hisoblagich kamayadi.
  // Kutayotgan izohda ham chaqiriladi: son o'zgarmaydi (qiymat to'g'ri
  // bo'lsa yozilmaydi), lekin adminka buzib qo'ygan hisoblagich tuzaladi.
  const rating = await syncRating(db, c.product_id);

  log({ action: 'reject', id: String(_id), product: product?.title || null, user: userName(user),
        wasStatus: c.is_verified, reason: sabab, by: op });
  console.log(`[izoh] o'chirildi ${_id} (${c.is_verified}) — "${product?.title}" · ${op.name}`);
  return { _id: String(_id), removed: true, rating };
}

/** O'chirilgan izohni asl `_id`, turlar va vaqtlar bilan qaytarish. */
export async function restoreComment(id, session) {
  const entry = removedEntries().find((e) => e.id === String(id));
  if (!entry) throw new ApiError(404, 'O‘chirilganlar ro‘yxatida bunday izoh yo‘q');

  let doc;
  try { doc = EJSON.parse(entry.doc, { relaxed: false }); } catch { doc = null; }
  if (!(doc?._id instanceof ObjectId) || String(doc._id) !== entry.id) {
    throw new ApiError(500, 'Saqlangan nusxa buzilgan — qaytarib bo‘lmaydi');
  }

  const db = await getDb();
  try {
    await db.collection('comments').insertOne(doc);
  } catch (e) {
    if (e?.code === 11000) throw new ApiError(409, 'Bu izoh bazada allaqachon bor');
    throw e;
  }

  const op = operatorOf(session);
  try {
    appendLine(REMOVED_FILE, { kind: 'restored', at: new Date().toISOString(), id: entry.id, by: op });
  } catch (e) {
    console.error(`[izoh] qaytarish belgisi yozilmadi: ${e.message}`);
  }

  const rating = await syncRating(db, doc.product_id);
  log({ action: 'restore', id: entry.id, product: entry.product, user: entry.user, by: op });
  console.log(`[izoh] qaytarildi ${entry.id} — "${entry.product}" · ${op.name}`);
  return { _id: entry.id, restored: true, status: doc.is_verified, rating };
}

/**
 * AI javob uchun kontekst — FAQAT O'QIYDI.
 *
 *   · izohning o'zi, mahsulot va mijoz ismi;
 *   · do'konning OLDINGI javoblari (izoh + javob juftligi) — ohang
 *     namunasi; avval shu mahsulotdagilari, keyin eng yangilari;
 *   · shu mahsulotga yozilgan boshqa izohlar — mijozlar odatda nimani
 *     maqtaydi yoki nimadan shikoyat qiladi.
 */
export async function aiContext(id) {
  const { db, _id, c, product, user } = await load(id);
  const C = db.collection('comments');
  const answered = { _id: { $ne: _id }, reply: { $nin: [null, ''] } };
  const [sameProduct, recent, others] = await Promise.all([
    C.find({ ...answered, product_id: String(c.product_id) }, { sort: { repliedAt: -1 }, limit: 5 }).toArray(),
    C.find(answered, { sort: { repliedAt: -1 }, limit: 15 }).toArray(),
    C.find({ _id: { $ne: _id }, product_id: String(c.product_id), content: { $nin: [null, ''] } },
      { sort: { createdAt: -1 }, limit: 10, projection: { rating: 1, content: 1 } }).toArray(),
  ]);

  const seen = new Set();
  const examples = [...sameProduct, ...recent].filter((x) => {
    const k = String(x._id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 12);

  const pTitles = new Map();
  const pIds = [...new Set(examples.map((x) => String(x.product_id)))].map(toOid).filter(Boolean);
  if (pIds.length) {
    for (const p of await db.collection('products').find({ _id: { $in: pIds } }, { projection: { title: 1 } }).toArray()) {
      pTitles.set(String(p._id), p.title);
    }
  }

  return {
    comment: {
      id: String(_id),
      rating: Number(c.rating) || 0,
      content: c.content || '',
      hasPhoto: !!c.photo,
      reply: c.reply || null,
      userName: user ? userName(user) : null,
      productTitle: product?.title || null,
    },
    examples: examples.map((x) => ({
      rating: Number(x.rating) || 0,
      product: pTitles.get(String(x.product_id)) || null,
      content: x.content || '',
      reply: x.reply,
    })),
    productComments: others.map((x) => ({ rating: Number(x.rating) || 0, content: x.content })),
  };
}

/** Amal jurnaliga yozish — boshqa modullar uchun (AI qoralama). */
export const logCommentAction = log;

/** Yon menyudagi belgi uchun — faqat kutayotganlar soni. */
export async function waitingCount() {
  const db = await getDb();
  return db.collection('comments').countDocuments({ is_verified: WAIT });
}

export const __test = { cleanReply, computeRating, buildNotification };
