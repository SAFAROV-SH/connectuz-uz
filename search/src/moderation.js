// Izohlar bo'limi — do'kon adminkasidagi izoh moderatsiyasining nusxasi.
//
// ── Do'kon buni qanday qiladi (jonli bazadan o'lchab olingan) ─────
//
// Adminka kodi qo'limizda yo'q, lekin do'kon backend'i har amalni
// `audit_logs` ga yozadi va mijozga `notifications` qo'shadi. Shu izlardan:
//
//   PATCH /api/products/comments/:id/verify   {status:'checked'}   — 52 marta
//     → comments: is_verified 'wait' → 'checked', updatedAt
//     → notifications: «Izohingiz tasdiqlandi» (event: comment_approved)
//
//   PATCH /api/products/comments/:id/reply    {reply}              — 5 marta
//     → comments: reply, repliedAt (Date), repliedBy (ObjectId), updatedAt
//     → notifications: «Sotuvchi izohingizga javob berdi» (comment_replied),
//       body = "ConnectAdmin: " + javobning birinchi 120 belgisi
//
//   DELETE /api/products/comments/:id                               — 21 marta
//     → hujjat o'chadi; bildirishnoma yo'q
//
// Do'konda «rad etildi» degan holat YO'Q: `is_verified` faqat 'wait' yoki
// 'checked'. Adminka tasdiqlamagan izohni O'CHIRADI — biz ham shunday
// qilamiz, lekin bir farq bilan: o'chirishdan OLDIN hujjat to'liq (turlari
// bilan, EJSON) `.state/comments-removed.jsonl` ga yoziladi va uni bir
// tugma bilan asl `_id` si bilan qaytarib qo'yish mumkin.
//
// ── Reyting ──────────────────────────────────────────────────────
//
// Vitrina izohlar sonini `products.rating_count` dan oladi. Har amaldan
// keyin `syncProductRating()` uni `checked` izohlardan QAYTA HISOBLAYDI.
// Bu kerak: 2026-09-28 da do'kon adminkasi JBL Tune izohini tasdiqlagach
// hisoblagich 8 ta tasdiqlangan izoh turib 0 ga tushib qolgan.
import { appendFileSync, readFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObjectId, BSON } from 'mongodb';
import { getDb, commentModerator, commentRemover, notificationsWriter, commentsWriter } from './mongo.js';
import { CONFIG } from './config.js';
import { listReviews, reviewRows, syncProductRating, clearReviewsCache } from './reviews.js';

const M = CONFIG.moderation;
const { EJSON } = BSON;

const CHECKED = 'checked';
const WAIT = 'wait';

const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');
const LOG_FILE = path.join(STATE_DIR, 'moderation.jsonl');
const REMOVED_FILE = path.join(STATE_DIR, 'comments-removed.jsonl');

const oid = (s) => (ObjectId.isValid(String(s)) && String(s).length === 24 ? new ObjectId(String(s)) : null);
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Javobda qator tashlash saqlanadi (mavjud javoblarda ham bor), faqat
// ortiqcha bo'sh qatorlar va chetdagi bo'shliqlar olinadi.
const cleanReply = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n').trim();

const userName = (u) => clean([u?.firstName, u?.lastName].filter(Boolean).join(' '))
  || clean(u?.phoneNumber) || '(nomsiz mijoz)';

/** Xato + HTTP holati — server.js shu kod bo'yicha javob beradi. */
const fail = (msg, status = 400, code = null) => Object.assign(new Error(msg), { status, code });

// ── Jurnal ───────────────────────────────────────────────────────
//
// Do'kon hujjatida «kim bosdi» ma'lumoti yo'q (repliedBy — do'kon hisobi).
// Panelda aynan kim nima qilgani shu yerda qoladi. Fayl faqat oxiriga
// qo'shiladi; xato yutiladi — amal allaqachon bazada bajarilgan.
function log(entry) {
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    appendFileSync(LOG_FILE, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
  } catch (e) {
    console.warn(`[izoh] jurnalga yozilmadi: ${e.message}`);
  }
}

function readLines(file) {
  try {
    return readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => {
      try { return [JSON.parse(l)]; } catch { return []; }
    });
  } catch { return []; }
}

export function moderationLog(limit = 50) {
  return readLines(LOG_FILE).slice(-limit).reverse();
}

const actorOf = (session) => ({
  name: session?.name || 'nomaʼlum',
  login: session?.login || null,
});

// ── Yordamchilar ─────────────────────────────────────────────────

async function loadComment(id) {
  const _id = oid(id);
  if (!_id) throw fail('Izoh identifikatori xato');
  const db = await getDb();
  const c = await db.collection('comments').findOne({ _id });
  if (!c) throw fail("Bu izoh bazada yo'q — ehtimol allaqachon o'chirilgan", 404, 'gone');
  const [product, user] = await Promise.all([
    oid(c.product_id) ? db.collection('products').findOne({ _id: oid(c.product_id) }, { projection: { title: 1 } }) : null,
    oid(c.user_id) ? db.collection('users').findOne({ _id: oid(c.user_id) }, { projection: { firstName: 1, lastName: 1, phoneNumber: 1 } }) : null,
  ]);
  return { _id, c, product, user };
}

/** Reytingni moslash — xato amalni buzmaydi, javobda ko'rinadi. */
async function syncRating(productId) {
  try {
    return await syncProductRating(productId);
  } catch (e) {
    console.error(`[izoh] reyting moslanmadi ${productId}: ${e.message}`);
    return { error: e.message };
  }
}

/**
 * Bildirishnoma hujjati — do'kon backend'i yozadiganining aynan shakli
 * (maydonlar va turlar mavjud hujjatlar bilan solishtirilgan, test/moderation.js).
 * `recipientIds`, `commentId`, `productId` — MATN.
 */
export function buildNotificationDoc(kind, { comment, productTitle, reply, at = new Date() }) {
  const base = {
    senderId: null,
    readBy: [],
    hiddenBy: [],
    isBroadcast: false,
    recipientIds: [String(comment.user_id)],
    createdAt: at,
    updatedAt: at,
  };
  const title = productTitle || '';
  if (kind === 'approved') {
    return {
      title: 'Izohingiz tasdiqlandi',
      body: `"${title}" mahsulotiga qoldirgan izohingiz endi ko'rinmoqda.`,
      type: 'success',
      ...base,
      data: {
        event: 'comment_approved',
        commentId: String(comment._id),
        productId: String(comment.product_id),
        productTitle: title,
        status: CHECKED,
        verifiedBy: String(M.actorId),
      },
    };
  }
  if (kind === 'replied') {
    return {
      title: 'Sotuvchi izohingizga javob berdi',
      body: `${M.sellerName}: ${reply.slice(0, 120)}`,
      type: 'info',
      ...base,
      data: {
        event: 'comment_replied',
        commentId: String(comment._id),
        productId: String(comment.product_id),
        productTitle: title,
        sellerName: M.sellerName,
        reply,
      },
    };
  }
  throw new Error(`Bildirishnoma turi noma'lum: ${kind}`);
}

/** Bildirishnoma — xato amalni buzmaydi (izoh allaqachon o'zgargan). */
async function notify(kind, args) {
  if (!M.notify) return { skipped: 'sozlamada o\'chirilgan' };
  if (!oid(args.comment.user_id)) return { skipped: 'mijoz identifikatori yo\'q' };
  try {
    const w = await notificationsWriter();
    const res = await w.insertOne(buildNotificationDoc(kind, args));
    return { id: String(res.insertedId) };
  } catch (e) {
    console.error(`[izoh] bildirishnoma yozilmadi: ${e.message}`);
    return { error: e.message };
  }
}

// ── Ro'yxat ──────────────────────────────────────────────────────

/**
 * Izohlar ro'yxati + navbat hisoblagichlari.
 *
 * `tab`:
 *   wait        — tasdiq kutayotganlar (saytda ko'rinmaydi) — asosiy navbat
 *   unanswered  — tasdiqlangan, lekin javobsiz
 *   answered    — javob berilganlar
 *   all         — hammasi
 */
export async function listModeration(params = {}) {
  const tab = ['wait', 'unanswered', 'answered', 'all'].includes(params.tab) ? params.tab : 'wait';
  const filter = {
    wait: { status: WAIT },
    unanswered: { status: CHECKED, reply: '0' },
    answered: { reply: '1' },
    all: {},
  }[tab];

  // Kutayotganlar navbatida ESKISI tepada — kim uzoqroq kutgan bo'lsa,
  // o'sha birinchi ko'rinsin.
  const sortDir = params.sortDir || (tab === 'wait' ? 'asc' : 'desc');

  const [data, rows] = await Promise.all([
    listReviews({ ...params, ...filter, sortDir }),
    reviewRows(),
  ]);

  const counts = {
    wait: rows.filter((r) => r.status === WAIT).length,
    unanswered: rows.filter((r) => r.status === CHECKED && !r.reply).length,
    answered: rows.filter((r) => r.reply).length,
    all: rows.length,
    removed: removedList().length,
  };
  const oldestWait = rows.filter((r) => r.status === WAIT)
    .reduce((m, r) => (!m || new Date(r.createdAt) < new Date(m) ? r.createdAt : m), null);

  return { tab, data, counts, oldestWait };
}

// ── Tasdiqlash ───────────────────────────────────────────────────

export async function approveComment(id, session) {
  const { _id, c, product, user } = await loadComment(id);
  if (c.is_verified === CHECKED) throw fail('Bu izoh allaqachon tasdiqlangan', 409, 'already');

  const mod = await commentModerator();
  const res = await mod.approve(_id);
  // Filtrda `is_verified: 'wait'` bor — shu orada boshqa admin tasdiqlagan
  // bo'lsa hech narsa o'zgarmaydi va mijozga ikkinchi xabar ketmaydi.
  if (!res.matchedCount) throw fail('Bu izoh shu orada tasdiqlangan', 409, 'already');

  const [rating, notification] = await Promise.all([
    syncRating(c.product_id),
    notify('approved', { comment: c, productTitle: product?.title }),
  ]);
  clearReviewsCache();

  const actor = actorOf(session);
  log({ action: 'approve', id: String(_id), product: product?.title || null, user: userName(user), rating: c.rating, by: actor });
  console.log(`[izoh] tasdiqlandi ${_id} — ${c.rating}★ "${product?.title}" / ${actor.name}`);

  return { id: String(_id), status: CHECKED, rating_sync: rating, notification };
}

// ── Javob ────────────────────────────────────────────────────────

export async function replyComment(id, text, session) {
  const reply = cleanReply(text);
  if (!reply) throw fail("Javob matni bo'sh");
  if (reply.length > M.maxReply) throw fail(`Javob juda uzun (${reply.length} / ${M.maxReply} belgi)`);

  const { _id, c, product, user } = await loadComment(id);
  if (c.reply === reply) throw fail("Javob o'zgarmagan", 409, 'same');

  const actorId = oid(M.actorId);
  if (!actorId) throw fail('MODERATION_ACTOR_ID sozlamasi xato', 500);

  const mod = await commentModerator();
  const at = new Date();
  const res = await mod.setReply(_id, { reply, repliedAt: at, repliedBy: actorId });
  if (!res.matchedCount) throw fail("Bu izoh shu orada o'chirilgan", 404, 'gone');

  const notification = await notify('replied', { comment: c, productTitle: product?.title, reply, at });
  clearReviewsCache();

  const actor = actorOf(session);
  log({ action: c.reply ? 'reply-edit' : 'reply', id: String(_id), product: product?.title || null,
        user: userName(user), before: c.reply || null, reply, by: actor });
  console.log(`[izoh] javob ${c.reply ? 'tahrirlandi' : 'yozildi'} ${_id} — "${product?.title}" / ${actor.name}`);

  return { id: String(_id), reply, repliedAt: at.toISOString(), notification };
}

export async function removeReply(id, session) {
  const { _id, c, product } = await loadComment(id);
  if (!c.reply) throw fail("Bu izohda javob yo'q", 409, 'same');

  const mod = await commentModerator();
  await mod.setReply(_id, { reply: null, repliedAt: null, repliedBy: null });
  clearReviewsCache();

  const actor = actorOf(session);
  log({ action: 'reply-remove', id: String(_id), product: product?.title || null, before: c.reply, by: actor });
  console.log(`[izoh] javob olib tashlandi ${_id} / ${actor.name}`);
  return { id: String(_id), reply: null };
}

// ── Rad etish (o'chirish) va qaytarish ───────────────────────────

/** O'chirilgan, hali qaytarilmagan izohlar (eng yangisi tepada). */
export function removedList() {
  const restored = new Set();
  const out = [];
  const lines = readLines(REMOVED_FILE);
  for (let i = lines.length - 1; i >= 0; i--) {
    const e = lines[i];
    if (e.kind === 'restored') { restored.add(e.id); continue; }
    if (e.kind !== 'removed' || restored.has(e.id)) continue;
    restored.add(e.id);                          // bir xil id ikki marta chiqmasin
    out.push(e);
  }
  return out;
}

export function removedRows() {
  return removedList().map((e) => {
    let doc = null;
    try { doc = EJSON.parse(e.doc, { relaxed: false }); } catch {}
    return {
      _id: e.id,
      removedAt: e.at,
      removedBy: e.by?.name || null,
      reason: e.reason || null,
      rating: Number(doc?.rating) || 0,
      content: doc?.content || '',
      photo: doc?.photo || null,
      status: doc?.is_verified === CHECKED ? CHECKED : WAIT,
      reply: doc?.reply || null,
      createdAt: doc?.createdAt || null,
      user: { id: String(doc?.user_id || ''), name: e.user || '(nomaʼlum)' },
      product: { id: String(doc?.product_id || ''), title: e.product || '(nomaʼlum)' },
    };
  });
}

export async function rejectComment(id, reason, session) {
  const { _id, c, product, user } = await loadComment(id);
  const actor = actorOf(session);

  // NUSXA AVVAL. Diskka yozilmasa o'chirish umuman boshlanmaydi —
  // qaytarib bo'lmaydigan yo'qotish bo'lmasin.
  const entry = {
    kind: 'removed',
    at: new Date().toISOString(),
    id: String(_id),
    product: product?.title || null,
    user: userName(user),
    reason: clean(reason).slice(0, 300) || null,
    by: actor,
    doc: EJSON.stringify(c, { relaxed: false }),
  };
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    appendFileSync(REMOVED_FILE, JSON.stringify(entry) + '\n');
  } catch (e) {
    throw fail(`Nusxa saqlanmadi, izoh o'chirilmadi: ${e.message}`, 500);
  }

  const rm = await commentRemover();
  const res = await rm.remove(_id);
  if (!res.deletedCount) throw fail("Bu izoh shu orada o'chirilgan", 404, 'gone');

  // Tasdiqlangan izoh vitrinada sanalgan edi — hisoblagich kamayadi.
  const rating = c.is_verified === CHECKED ? await syncRating(c.product_id) : null;
  clearReviewsCache();

  log({ action: 'reject', id: String(_id), product: product?.title || null, user: userName(user),
        wasStatus: c.is_verified, reason: entry.reason, by: actor });
  console.log(`[izoh] o'chirildi ${_id} (${c.is_verified}) — "${product?.title}" / ${actor.name}`);

  return { id: String(_id), removed: true, rating_sync: rating };
}

export async function restoreComment(id, session) {
  const entry = removedList().find((e) => e.id === String(id));
  if (!entry) throw fail("O'chirilganlar ro'yxatida bunday izoh yo'q", 404);

  const doc = EJSON.parse(entry.doc, { relaxed: false });
  if (!(doc._id instanceof ObjectId) || String(doc._id) !== entry.id) {
    throw fail('Saqlangan nusxa buzilgan', 500);
  }

  const db = await getDb();
  if (await db.collection('comments').findOne({ _id: doc._id }, { projection: { _id: 1 } })) {
    throw fail('Bu izoh bazada allaqachon bor', 409, 'exists');
  }

  const w = await commentsWriter();
  await w.insertOne(doc);                       // asl _id, turlar va vaqtlar bilan

  const actor = actorOf(session);
  try {
    appendFileSync(REMOVED_FILE, JSON.stringify({ kind: 'restored', at: new Date().toISOString(), id: entry.id, by: actor }) + '\n');
  } catch (e) {
    console.warn(`[izoh] qaytarish belgisi yozilmadi: ${e.message}`);
  }

  const rating = doc.is_verified === CHECKED ? await syncRating(doc.product_id) : null;
  clearReviewsCache();

  log({ action: 'restore', id: entry.id, product: entry.product, user: entry.user, by: actor });
  console.log(`[izoh] qaytarildi ${entry.id} — "${entry.product}" / ${actor.name}`);
  return { id: entry.id, restored: true, status: doc.is_verified, rating_sync: rating };
}

// Bazaga tegmasdan tekshirish uchun (test/moderation.js)
export const __test = { cleanReply, buildNotificationDoc };
