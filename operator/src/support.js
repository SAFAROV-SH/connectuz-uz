/**
 * Support — ilovadagi «Jonli chat»: AI yordamchi + operator.
 *
 * ── QAYSI KOLLEKSIYALAR ──────────────────────────────────────────
 *
 * 2026-10-02 dan mijoz ilovada AI bilan yozishadi, eski `supportmessages`
 * (Telegram bilan bog'langan chat) to'xtagan: oxirgi mijoz xabari
 * 2026-10-07. Panel endi do'kon backendining `ai-assistant` modulini
 * o'qiydi:
 *
 *   ai_conversations — suhbat: userId, title (birinchi savol),
 *                      messageCount, lastMessageAt, handoffSuggested,
 *                      closedAt, lastOperatorAt
 *   ai_messages      — xabar: conversationId, userId, role
 *                      ('user' | 'assistant' | 'operator'), text,
 *                      authorName, products (AI tavsiya qilgan kartalar),
 *                      handoff, failed
 *
 * ── BAZADAN O'LCHANGAN XATTI-HARAKAT (2026-10-13) ────────────────
 *
 *   · `closedAt` ni MIJOZ qo'yadi — ilovada «yangi suhbat» bosganda:
 *     14/14 yopilgan suhbatdan keyin 1–30 soniyada yangisi ochilgan,
 *     yopilgandan keyin hech birida xabar yo'q. Ya'ni har mijozda eng
 *     ko'pi BITTA ochiq suhbat bo'ladi (tekshirildi) va javob faqat
 *     unga yoziladi.
 *   · AI operator yozgandan keyin ham javob berishda DAVOM ETADI
 *     (operator «hi» yozgan suhbatda mijoz «Ha» deydi, AI javob beradi).
 *     Interfeys buni operatorga ochiq aytadi.
 *   · `handoff: true` — AI «buni operator hal qiladi» degan xabari.
 *     `handoffSuggested` suhbatda bir marta yoqiladi va o'chmaydi, shuning
 *     uchun navbat bayroqdan emas, xabarlar VAQTIDAN hisoblanadi.
 *
 * ── SUHBAT MIJOZ BO'YICHA ────────────────────────────────────────
 *
 * Panelda bitta qator = bitta mijoz, uning barcha AI suhbatlari bitta
 * yozishmada (ajratgich bilan). Mijoz «yangi suhbat» bosgani operator
 * uchun yangi odam degani emas — oldingi savoli ko'rinib tursin.
 */
import { ObjectId } from 'mongodb';
import { getDb } from './mongo.js';
import { ApiError } from './orders.js';

const convCol = async () => (await getDb()).collection('ai_conversations');
const msgCol = async () => (await getDb()).collection('ai_messages');

/**
 * Panel tomonidagi «yakunlandi» belgisi — `_id` = `users._id`.
 *
 * Eski Support bilan BIR XIL kolleksiya va ma'no: operator shu vaqtgacha
 * bo'lgan hamma narsani ko'rib chiqdi. Undan keyin yangi signal kelsa,
 * suhbat navbatga o'zi qaytadi. Bu kolleksiyani faqat shu panel yozadi,
 * do'kon backendi u haqda bilmaydi.
 */
const threadStateCol = async () => (await getDb()).collection('supportthreadstates');

const MAX_LIMIT = 100;

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const toUserId = (userId) => {
  if (!ObjectId.isValid(String(userId))) {
    throw new ApiError(400, 'Mijoz raqami yaroqsiz — suhbatni qaytadan oching');
  }
  return new ObjectId(String(userId));
};

/**
 * Suhbatlar ro'yxati — mijoz bo'yicha.
 *
 * ── «OPERATOR KUTMOQDA» QANDAY HISOBLANADI ───────────────────────
 *
 * Faqat mijozning OCHIQ suhbatida va «chegara» vaqtidan keyin:
 * chegara = max(oxirgi operator javobi, panelda yakunlangan vaqt).
 * Shu chegaradan keyin quyidagilardan biri bo'lsa — navbatda:
 *
 *   · AI operatorni chaqirdi (`handoff: true`);
 *   · AI javob bera olmadi (`failed: true`);
 *   · operator suhbatga aralashgan, mijoz esa yana yozdi — u endi
 *     odam bilan gaplashyapti, AI javobi bilan qoldirib bo'lmaydi.
 *
 * Oddiy savol-javob (mijoz so'radi, AI javob berdi) navbatga KIRMAYDI —
 * aks holda har bir «salom» operatorni chaqirardi.
 */
export async function listThreads({ filter, q, limit, offset } = {}) {
  const C = await convCol();
  const lim = Math.min(Math.max(Number(limit) || 30, 1), MAX_LIMIT);
  const off = Math.max(Number(offset) || 0, 0);

  const pipeline = [
    { $sort: { lastMessageAt: -1 } },
    {
      $group: {
        _id: '$userId',
        // Eng oxirgi faol suhbat — ro'yxatdagi «oxirgi xabar» shundan.
        latest: { $first: '$$ROOT' },
        convCount: { $sum: 1 },
        ochiqlar: {
          $push: { $cond: [{ $eq: [{ $ifNull: ['$closedAt', null] }, null] }, '$$ROOT', '$$REMOVE'] },
        },
      },
    },
    { $addFields: { open: { $first: '$ochiqlar' } } },
    { $project: { ochiqlar: 0 } },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
        pipeline: [{ $project: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1 } }],
      },
    },
    { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'supportthreadstates', localField: '_id', foreignField: '_id', as: 'holat' } },
    { $unwind: { path: '$holat', preserveNullAndEmptyArrays: true } },
    // Oxirgi xabar — eng oxirgi faol suhbatdan, indeks bo'yicha bitta.
    {
      $lookup: {
        from: 'ai_messages',
        let: { cid: '$latest._id' },
        pipeline: [
          { $match: { $expr: { $eq: ['$conversationId', '$$cid'] } } },
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { role: 1, text: 1, authorName: 1, handoff: 1, failed: 1, createdAt: 1 } },
        ],
        as: 'last',
      },
    },
    { $unwind: { path: '$last', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        chegara: {
          $max: [
            { $ifNull: ['$open.lastOperatorAt', new Date(0)] },
            { $ifNull: ['$holat.closedAt', new Date(0)] },
          ],
        },
      },
    },
    // Ochiq suhbatda chegaradan keyingi signallar.
    {
      $lookup: {
        from: 'ai_messages',
        // `op` — operator suhbatga aralashganmi: javob yozgan YOKI AI'ni
        // to'xtatgan. Ikkalasida ham mijozning keyingi xabari operatorni kutadi.
        let: {
          cid: '$open._id',
          chegara: '$chegara',
          op: { $ifNull: ['$open.lastOperatorAt', { $ifNull: ['$holat.aiPausedAt', null] }] },
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$conversationId', '$$cid'] },
                  { $gt: ['$createdAt', '$$chegara'] },
                ],
              },
            },
          },
          {
            $group: {
              _id: null,
              signal: {
                $max: {
                  $cond: [
                    {
                      $or: [
                        { $and: [{ $eq: ['$role', 'assistant'] }, { $or: ['$handoff', '$failed'] }] },
                        { $and: [{ $eq: ['$role', 'user'] }, { $ne: ['$$op', null] }] },
                      ],
                    },
                    '$createdAt',
                    null,
                  ],
                },
              },
              handoff: { $max: { $and: [{ $eq: ['$role', 'assistant'] }, '$handoff'] } },
              mijoz: { $sum: { $cond: [{ $eq: ['$role', 'user'] }, 1, 0] } },
            },
          },
        ],
        as: 'yangi',
      },
    },
    { $unwind: { path: '$yangi', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        ochirilgan: { $eq: [{ $ifNull: ['$user', null] }, null] },
        javobsiz: {
          $and: [
            { $ne: [{ $ifNull: ['$open', null] }, null] },
            { $ne: [{ $ifNull: ['$user', null] }, null] },
            { $ne: [{ $ifNull: ['$yangi.signal', null] }, null] },
          ],
        },
      },
    },
  ];

  if (filter === 'unanswered') pipeline.push({ $match: { javobsiz: true } });

  if (q && String(q).trim()) {
    const re = new RegExp(escapeRe(String(q).trim()), 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'user.firstName': re },
          { 'user.lastName': re },
          { 'user.phoneNumber': re },
          { 'latest.title': re },
          { 'last.text': re },
        ],
      },
    });
  }

  pipeline.push(
    // Oxirgi harakat tepada — Telegramdagidek (eski Support bilan bir xil).
    { $sort: { 'latest.lastMessageAt': -1 } },
    {
      $facet: {
        data: [{ $skip: off }, { $limit: lim }],
        total: [{ $count: 'n' }],
        javobsizJami: [{ $match: { javobsiz: true } }, { $count: 'n' }],
      },
    },
  );

  const [page] = await C.aggregate(pipeline).toArray();
  const total = page?.total?.[0]?.n || 0;

  return {
    data: (page?.data || []).map(shapeThread),
    meta: {
      total,
      limit: lim,
      offset: off,
      hasNextPage: off + (page?.data?.length || 0) < total,
      unanswered: page?.javobsizJami?.[0]?.n || 0,
    },
  };
}

function shapeThread(t) {
  return {
    userId: String(t._id),
    user: t.user
      ? {
        firstName: t.user.firstName || '',
        lastName: t.user.lastName || '',
        phoneNumber: t.user.phoneNumber || '',
        photo: t.user.photo || null,
      }
      : null,
    title: t.latest?.title || null,
    convCount: t.convCount,
    hasOpen: Boolean(t.open),
    unanswered: Boolean(t.javobsiz),
    // Navbatga nima sabab bo'ldi — ro'yxatda belgi shundan.
    handoff: Boolean(t.javobsiz && t.yangi?.handoff),
    newCount: t.javobsiz ? (t.yangi?.mijoz || 0) : 0,
    // Operator yakunlagan va undan keyin yangi signal kelmagan.
    closed: Boolean(t.holat?.closedAt) && !t.javobsiz,
    closedAt: t.holat?.closedAt || null,
    closedByName: t.holat?.closedByName || null,
    aiPaused: Boolean(t.holat?.aiPausedAt),
    deletedUser: Boolean(t.ochirilgan),
    last: t.last
      ? {
        role: t.last.role,
        text: t.last.text || null,
        authorName: t.last.authorName || null,
        handoff: Boolean(t.last.handoff),
        failed: Boolean(t.last.failed),
        createdAt: t.last.createdAt,
      }
      : { role: null, text: null, createdAt: t.latest?.lastMessageAt || null },
  };
}

/**
 * Mijozning butun yozishmasi — barcha AI suhbatlari, eng eskisi tepada.
 *
 * Xabarlar `userId` bo'yicha olinadi (`userId_1_createdAt_-1` indeksi):
 * oxirgi `lim` tasi, keyin o'qish tartibiga o'giriladi.
 */
export async function getThread(userId, { limit } = {}) {
  const _id = toUserId(userId);
  const db = await getDb();
  const lim = Math.min(Math.max(Number(limit) || 300, 1), 1000);

  const [convs, rows, user, holat] = await Promise.all([
    db.collection('ai_conversations').find({ userId: _id }).sort({ createdAt: 1 }).toArray(),
    db.collection('ai_messages').find({ userId: _id }).sort({ createdAt: -1 }).limit(lim).toArray(),
    db.collection('users').findOne(
      { _id },
      { projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1, createdAt: 1 } },
    ),
    db.collection('supportthreadstates').findOne({ _id }),
  ]);
  rows.reverse();

  const open = convs.filter((c) => !c.closedAt).at(-1) || null;
  const aiPausedAt = holat?.aiPausedAt || null;
  // Do'kon backendi to'xtatishni hurmat qilyaptimi: to'xtatilgandan keyin
  // AI javobi paydo bo'lsa — yo'q (backend hali yangilanmagan).
  const aiIgnored = Boolean(aiPausedAt)
    && rows.some((m) => m.role === 'assistant' && m.createdAt > aiPausedAt);
  const oxirgi = rows.at(-1)?.createdAt || null;
  const yopilgan = Boolean(holat?.closedAt) && (!oxirgi || holat.closedAt >= oxirgi);

  const orders = await db.collection('orders')
    .find({ userId: _id }, {
      projection: {
        orderNumber: 1, status: 1, confirmationStatus: 1, finalAmount: 1,
        deliveryType: 1, createdAt: 1,
      },
    })
    .sort({ createdAt: -1 }).limit(5).toArray();

  return {
    userId: String(_id),
    openConversationId: open ? String(open._id) : null,
    closed: yopilgan,
    closedAt: holat?.closedAt || null,
    closedByName: holat?.closedByName || null,
    aiPaused: Boolean(aiPausedAt),
    aiPausedAt,
    aiPausedByName: holat?.aiPausedByName || null,
    aiIgnored,
    user: user ? {
      firstName: user.firstName || '',
      lastName: user.lastName || '',
      phoneNumber: user.phoneNumber || '',
      photo: user.photo || null,
      createdAt: user.createdAt || null,
    } : null,
    conversations: convs.map((c) => ({
      _id: String(c._id),
      title: c.title || null,
      createdAt: c.createdAt,
      closedAt: c.closedAt || null,
      messageCount: c.messageCount ?? 0,
    })),
    messages: rows.map((m) => ({
      _id: String(m._id),
      conversationId: String(m.conversationId),
      role: m.role,
      text: m.text || '',
      authorName: m.authorName || null,
      handoff: Boolean(m.handoff),
      failed: Boolean(m.failed),
      // AI tavsiya qilgan mahsulot kartalari — mijoz ilovada aynan
      // shularni ko'rgan, operator ham ko'rsin.
      products: (m.products || []).map((p) => ({
        _id: p._id ? String(p._id) : null,
        title: p.title || '',
        image: p.image || null,
        price: p.finalPrice ?? p.price ?? null,
        inStock: p.inStock !== false,
      })),
      createdAt: m.createdAt,
    })),
    orders: orders.map((o) => ({
      _id: String(o._id),
      orderNumber: o.orderNumber,
      status: o.status,
      confirmationStatus: o.confirmationStatus,
      finalAmount: o.finalAmount ?? 0,
      deliveryType: o.deliveryType,
      createdAt: o.createdAt,
    })),
  };
}

/**
 * Operator javobi — mijozning OCHIQ suhbatiga.
 *
 * ── HUJJAT SHAKLI ADMIN PANELNIKI BILAN AYNAN BIR XIL ────────────
 *
 * `POST /api/ai-assistant/conversations/:id/messages` yozgan hujjatlar
 * bazadan o'lchandi: `role: 'operator'`, model va token maydonlari nol,
 * `products: []`. Ilova shu kolleksiyani o'qiydi, shuning uchun biror
 * maydon tushib qolmasin va ortiqchasi qo'shilmasin.
 *
 * `authorId: null` — panelga `vazifa` orqali kiriladi, u yerdagi hisob
 * `users` hujjati emas. Yolg'on ObjectId yozgandan ko'ra `null` (CRM'dagi
 * `crmStageBy` bilan bir xil qaror); ism `authorName` da.
 *
 * ── TARTIB: AVVAL SUHBAT, KEYIN XABAR ────────────────────────────
 *
 * Suhbat shartli yangilanadi (`closedAt: null`) — mijoz shu lahzada
 * «yangi suhbat» bossa, javob yopiq suhbatga tushib qolmaydi, aniq xato
 * qaytadi. Xabar yozilmasa, sanoq qaytariladi.
 */
export async function reply(userId, text, operator) {
  const _id = toUserId(userId);
  const matn = String(text || '').trim();
  if (!matn) throw new ApiError(400, 'Javob matnini yozing');
  if (matn.length > 4000) throw new ApiError(400, 'Javob juda uzun — 4000 belgidan oshmasin');

  const C = await convCol();
  const M = await msgCol();
  const now = new Date();

  const conv = await C.findOneAndUpdate(
    { userId: _id, closedAt: null },
    { $inc: { messageCount: 1 }, $set: { lastMessageAt: now, lastOperatorAt: now, updatedAt: now } },
    { sort: { lastMessageAt: -1 }, returnDocument: 'after' },
  );
  if (!conv) {
    throw new ApiError(409, 'Mijozda ochiq suhbat yo‘q — u ilovada yangi suhbat boshlagach yozish mumkin');
  }

  const doc = {
    conversationId: conv._id,
    userId: _id,
    role: 'operator',
    text: matn,
    authorId: null,
    authorName: operator?.name || operator?.login || 'Operator',
    products: [],
    handoff: false,
    failed: false,
    toolsUsed: [],
    model: null,
    promptTokens: 0,
    completionTokens: 0,
    costUsd: 0,
    latencyMs: 0,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const res = await M.insertOne(doc);
    return { _id: String(res.insertedId), userId: String(_id), conversationId: String(conv._id) };
  } catch (e) {
    await C.updateOne({ _id: conv._id }, { $inc: { messageCount: -1 } }).catch(() => {});
    throw e;
  }
}

/**
 * Suhbatni panelda yakunlash / qaytadan ochish. Mijozga hech narsa
 * ketmaydi — bu faqat navbatdan chiqarish belgisi.
 */
export async function setThreadClosed(userId, closed, operator) {
  const _id = toUserId(userId);
  const T = await threadStateCol();

  if (!closed) {
    await T.deleteOne({ _id });
    return { userId: String(_id), closed: false, closedAt: null, closedByName: null };
  }

  const now = new Date();
  const doc = {
    closedAt: now,
    closedByName: operator?.name || operator?.login || 'Operator',
    closedByLogin: operator?.login || null,
    updatedAt: now,
  };
  // Yakunlash AI'ni QAYTA YOQADI — mijoz keyingi safar yozsa, unga yana AI
  // javob beradi (foydalanuvchi talabi, 2026-11-01).
  await T.updateOne(
    { _id },
    {
      $set: doc,
      $unset: { aiPausedAt: '', aiPausedByName: '', aiPausedByLogin: '' },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );

  return {
    userId: String(_id), closed: true, closedAt: now, closedByName: doc.closedByName,
  };
}

/**
 * AI'ni shu mijoz uchun TO'XTATISH / qayta yoqish.
 *
 * ── QANDAY ISHLAYDI ──────────────────────────────────────────────
 *
 * Belgi `supportthreadstates` da (mijoz bo'yicha, suhbat bo'yicha emas):
 * mijoz ilovada «yangi suhbat» bossa ham operator rejimi saqlanadi.
 * Do'kon backendi (`ai-chat.service.ts` → `send`) mijoz xabarini olganda
 * shu hujjatda `aiPausedAt` bor-yo'qligini tekshiradi: bor bo'lsa xabar
 * saqlanadi, AI chaqirilmaydi.
 *
 * To'xtatish = operator suhbatni o'z qo'liga oldi, shuning uchun panelda
 * «yakunlangan» belgisi ham olib tashlanadi — suhbat ish ro'yxatiga qaytadi.
 * Qayta yoqish — «Yakunlash» tugmasi (yoki shu funksiya `paused: false`).
 */
export async function setAiPaused(userId, paused, operator) {
  const _id = toUserId(userId);
  const T = await threadStateCol();
  const now = new Date();

  if (!paused) {
    await T.updateOne(
      { _id },
      { $unset: { aiPausedAt: '', aiPausedByName: '', aiPausedByLogin: '' }, $set: { updatedAt: now } },
    );
    return { userId: String(_id), aiPaused: false, aiPausedAt: null, aiPausedByName: null };
  }

  const name = operator?.name || operator?.login || 'Operator';
  await T.updateOne(
    { _id },
    {
      $set: { aiPausedAt: now, aiPausedByName: name, aiPausedByLogin: operator?.login || null, updatedAt: now },
      $unset: { closedAt: '', closedByName: '', closedByLogin: '' },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  return { userId: String(_id), aiPaused: true, aiPausedAt: now, aiPausedByName: name };
}
