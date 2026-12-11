/**
 * Operator CRM — HTTP xizmati.
 *
 * Panel nginx orqali `/operator` prefiksi ostida turadi, shuning uchun
 * barcha yo'llar `CONFIG.basePath` ga bog'langan. Prefiks bitta joyda
 * (`config.js`) o'zgartiriladi — frontend uni sahifadagi `<base>` dan
 * o'qiydi, ya'ni ikkala tomonda qo'lda yozilgan `/operator` yo'q.
 */
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CONFIG, isLiveDb } from './src/config.js';
import { ensureIndexes, getDb } from './src/mongo.js';
import {
  loginHandler, logoutHandler, meHandler, requireAuth,
  authSelfCheck, authStatus,
} from './src/auth.js';
import {
  getCrmBoard, getOrderItems, getCustomerOrders, setCrmStage, noAnswer, addNote,
  confirmOrder, cancelOrder, unconfirmOrder, reopenOrder, outOfStockOrder, ApiError,
} from './src/orders.js';
import {
  createOrder, quote as orderQuote, checkPromo,
  searchProducts, searchCustomers, pickupOffices,
} from './src/new-order.js';
import { streamHandler, signalBoardChanged, publishSignal, sseStatus } from './src/sse.js';
import {
  listThreads, getThread, reply as supportReply, setThreadClosed, setAiPaused,
} from './src/support.js';
import { UPLOAD_DIR } from './src/upload.js';
import * as tracking from './src/tracking.js';
import { hiddenList, hide as hideShipments, unhide as unhideShipments } from './src/tracking-hidden.js';
import {
  listComments, approveComment, replyComment, removeReply, rejectComment, restoreComment, waitingCount,
} from './src/comments.js';
import { listFeedback, todayCount, exportCsv } from './src/feedback.js';
import { listTemplates, addTemplate, updateTemplate, removeTemplate } from './src/reply-templates.js';
import { suggestReply } from './src/ai-reply.js';
import {
  noteOperator, listOperators, listReminders, badgeCount, createReminder, updateReminder,
  snoozeReminder, setDone, removeReminder, findOrder, orderDetails,
} from './src/reminders.js';
import {
  listPartners, addPartner, updatePartner, removePartner, addNote as addPartnerNote,
  updateNote as updatePartnerNote, removeNote as removePartnerNote, productPartners,
} from './src/partners.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
// Nginx orqasida turibmiz — mijozning haqiqiy IP'si `X-Forwarded-For` da.
// Usiz vazifa tomonidagi urinishlar chegarasi hamma uchun bitta bo'lib
// qolardi (so'rov doim 127.0.0.1 dan kelgandek ko'rinardi).
app.set('trust proxy', true);
app.use(express.json({ limit: '100kb' }));

const api = express.Router();

// ── Kirish ───────────────────────────────────────────────────────
api.post('/auth/login', loginHandler);
api.post('/auth/logout', logoutHandler);
api.get('/auth/me', meHandler);

// Shu qatordan pastdagi hamma narsa seans talab qiladi.
api.use(requireAuth);
// Eslatmalardagi «Mas'ul» ro'yxati uchun — kim panelda ishlayotganini eslab qoladi.
api.use(noteOperator);

// ── Taxta ────────────────────────────────────────────────────────
/**
 * Xatoni ushlab, tushunarli javobga aylantiradigan o'ram.
 *
 * Usiz `async` ishlovchidagi har bir `throw` Express'da ushlanmagan
 * va'da bo'lib qolardi: mijoz javob kutib qotib turardi, jurnalda esa
 * faqat quruq stack chiqardi.
 */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

api.get('/orders/crm', wrap(async (req, res) => {
  const out = await getCrmBoard(req.query);
  res.json({ message: 'Taxta ma\'lumoti', ...out });
}));

/**
 * Buyurtmaning TARKIBI — Pochtalar bo'limidagi jo'natma oynasi uchun.
 *
 * Kuzatuv API'si mahsulotlarni bermaydi (faqat summa), shuning uchun
 * ular bazadan o'qiladi. FAQAT O'QIYDI — shu sababli `GET`.
 */
api.get('/orders/:id/items', wrap(async (req, res) => {
  res.json({ message: 'Buyurtma tarkibi', data: await getOrderItems(req.params.id) });
}));

/**
 * Mijozning buyurtmalar tarixi — CRM buyurtma oynasi uchun, 4 tadan.
 * FAQAT O'QIYDI.
 */
api.get('/customers/:userId/orders', wrap(async (req, res) => {
  const out = await getCustomerOrders(req.params.userId, req.query);
  res.json({ message: 'Mijoz buyurtmalari', ...out });
}));

api.patch('/orders/:id/crm-stage', wrap(async (req, res) => {
  // `stage` maydoni BO'LISHI shart, lekin qiymati `null` bo'lishi mumkin
  // (karta "Yangi buyurtma"ga qaytariladi). Shuning uchun `!stage`
  // tekshiruvi mos kelmaydi — u `null` ni ham rad etardi.
  if (!('stage' in (req.body || {}))) {
    throw new ApiError(400, 'Bosqich ko‘rsatilmagan — qaysi ustunga ko‘chirilayotganini yuboring');
  }
  const order = await setCrmStage(req.params.id, req.body.stage ?? null, req.session, req.body.note);
  signalBoardChanged(order._id, 'crm_stage');
  res.json({ message: 'Bosqich o‘zgartirildi', data: order._id });
}));

/**
 * Mijoz telefonni ko'tarmadi.
 *
 * Bosqich BU YERDA tanlanmaydi — uni server rejadan hisoblaydi
 * (`CALLBACK_PLAN`). Aks holda brauzer "keyingi ustun qaysi" degan
 * savolga o'zi javob berardi va reja ikki joyda yozilgan bo'lardi:
 * bittasi o'zgartirilganda ular bir-biriga mos kelmay qolardi.
 */
api.patch('/orders/:id/no-answer', wrap(async (req, res) => {
  const order = await noAnswer(req.params.id, req.session, req.body?.note);
  signalBoardChanged(order._id, 'no_answer');
  res.json({
    message: 'Urinish yozildi',
    data: {
      _id: order._id,
      crmStage: order.crmStage,
      crmAttempts: order.crmAttempts,
      crmNextCallAt: order.crmNextCallAt ?? null,
    },
  });
}));

/** Holatni o'zgartirmasdan tarixga izoh qo'shish. */
api.post('/orders/:id/note', wrap(async (req, res) => {
  const order = await addNote(req.params.id, req.body?.note, req.session);
  signalBoardChanged(order._id, 'note');
  res.json({ message: 'Izoh qo‘shildi', data: order._id });
}));

api.patch('/orders/:id/confirm', wrap(async (req, res) => {
  const order = await confirmOrder(req.params.id, req.session, req.body?.note, req.body?.sources);
  signalBoardChanged(order._id, 'confirmed');
  res.json({ message: 'Buyurtma tasdiqlandi', data: order._id });
}));

/**
 * Mahsulot tugagan — buyurtma bekor qilinadi, tugagan variant qoldig'i 0.
 * `rows`: tugagan qatorlarning `products` dagi o'rni.
 */
api.patch('/orders/:id/out-of-stock', wrap(async (req, res) => {
  const order = await outOfStockOrder(req.params.id, req.body?.rows, req.session);
  signalBoardChanged(order._id, 'canceled');
  res.json({ message: 'Buyurtma bekor qilindi — mahsulot tugagan', data: order._id });
}));

/**
 * Tasdiqni qaytarish — "Tasdiqlandi" dan navbat ustuniga.
 * `stage`: null ("Yangi") yoki callback1-3. Faqat yig'ilmagan buyurtma.
 */
api.patch('/orders/:id/unconfirm', wrap(async (req, res) => {
  if (!('stage' in (req.body || {}))) throw new ApiError(400, 'Qaysi ustunga qaytarilishini yuboring');
  const order = await unconfirmOrder(req.params.id, req.body.stage ?? null, req.session, req.body.note);
  signalBoardChanged(order._id, 'unconfirmed');
  res.json({ message: 'Tasdiq qaytarildi', data: order._id });
}));

/**
 * Bekor qilinganni tiklash. `target`: 'confirmed', null ("Yangi") yoki
 * callback1-3. Qoldiq va promokod qayta band qilinadi.
 */
api.patch('/orders/:id/reopen', wrap(async (req, res) => {
  if (!('target' in (req.body || {}))) throw new ApiError(400, 'Qaysi ustunga tiklanishini yuboring');
  const order = await reopenOrder(req.params.id, req.body.target ?? null, req.session, req.body.note);
  signalBoardChanged(order._id, 'reopened');
  res.json({ message: 'Buyurtma tiklandi', data: order._id });
}));

api.patch('/orders/:id/status', wrap(async (req, res) => {
  const { status, cancelReason } = req.body || {};
  if (status !== 'canceled') {
    throw new ApiError(400, 'Bu yerdan faqat bekor qilish mumkin — status "canceled" bo‘lishi kerak');
  }
  const order = await cancelOrder(req.params.id, cancelReason, req.session);
  signalBoardChanged(order._id, 'canceled');
  res.json({ message: 'Buyurtma bekor qilindi', data: order._id });
}));

// ── Buyurtma yaratish ──────────────────────────────
// Bu yerdagi GET'lar — shaklni to'ldirish uchun o'qish. Yozadigan
// bitta endpoint bor: `POST /orders`.

/** Mahsulot qidiruvi — tanlash oynasi uchun. */
api.get('/catalog/products', wrap(async (req, res) => {
  res.json({ message: 'Mahsulotlar', data: await searchProducts(req.query) });
}));

/** Mijoz qidiruvi — telefon yoki ism bo'yicha. */
api.get('/customers', wrap(async (req, res) => {
  res.json({ message: 'Mijozlar', data: await searchCustomers(req.query) });
}));

/** Pochta bo'limlari — o'z buyurtmalarimizda uchraganlari. */
api.get('/pickup-offices', wrap(async (req, res) => {
  res.json({ message: 'Bo\u2018limlar', data: await pickupOffices(req.query) });
}));

/**
 * Hisob-kitob — HECH NARSA YOZMAYDI.
 *
 * Shakl har o'zgarishda shu endpointni chaqiradi va ekrandagi summani
 * o'shandan oladi. Narxni brauzerda hisoblash mumkin emas: qoida
 * serverda, mahsulot narxi esa bazada — ikkalasi ham o'zgarishi
 * mumkin va ekrandagi son yoziladigan sondan farq qilib qolardi.
 */
api.post('/orders/quote', wrap(async (req, res) => {
  res.json({ message: 'Hisob', data: await orderQuote(req.body || {}) });
}));

/** Promokodni baholash — yoqmaydi, faqat tekshiradi. */
api.post('/orders/promo-check', wrap(async (req, res) => {
  const { code, userId, totalAmount } = req.body || {};
  res.json({ message: 'Promokod', data: await checkPromo({ code, userId, totalAmount }) });
}));

/**
 * BUYURTMA YARATISH — jonli do'konga yozadi.
 *
 * Ombor qoldig'i kamayadi, promokod yonadi, mijozga bildirishnoma
 * ketadi. Summalar tanadan OLINMAYDI: server ularni mahsulot
 * hujjatidan qayta hisoblaydi (`src/new-order.js`).
 */
api.post('/orders', wrap(async (req, res) => {
  const out = await createOrder(req.body || {}, req.session);
  // Buyurtma tasdiqlangan holda tug'iladi, ya'ni taxtaning
  // "Tasdiqlandi" ustunida darhol paydo bo'lishi kerak.
  signalBoardChanged(out._id, 'created');
  res.json({ message: 'Buyurtma yaratildi', data: out });
}));

// ── Support ──────────────────────────────────────────────────────
api.get('/support/threads', wrap(async (req, res) => {
  const out = await listThreads(req.query);
  res.json({ message: 'Suhbatlar', ...out });
}));

api.get('/support/threads/:userId', wrap(async (req, res) => {
  const out = await getThread(req.params.userId, req.query);
  res.json({ message: 'Suhbat', data: out });
}));

/**
 * Operator javobi — mijozning ochiq AI suhbatiga (faqat matn: `ai_messages`
 * sxemasida rasm maydoni yo'q, ilova uni ko'rsatmasdi).
 */
api.post('/support/threads/:userId/reply', wrap(async (req, res) => {
  const msg = await supportReply(req.params.userId, req.body?.text, req.session);
  // Boshqa operatorlarning ekrani darhol yangilansin — aks holda ikki
  // kishi bitta mijozga javob yozib yuborardi.
  publishSignal({ event: 'support_changed', userId: msg.userId, reason: 'reply' });
  res.json({ message: 'Javob yuborildi', data: msg });
}));

/**
 * Suhbatni yakunlash / qaytadan ochish.
 *
 * Bitta yo'l, ikkita yo'nalish (`{closed: true|false}`): ikkita alohida
 * endpoint bo'lsa, biriga qo'shilgan tekshiruv ikkinchisida esdan
 * chiqardi.
 */
api.patch('/support/threads/:userId/closed', wrap(async (req, res) => {
  const out = await setThreadClosed(req.params.userId, req.body?.closed !== false, req.session);
  publishSignal({ event: 'support_changed', userId: out.userId, reason: 'closed' });
  res.json({ message: out.closed ? 'Suhbat yakunlandi' : 'Suhbat qaytadan ochildi', data: out });
}));

/**
 * AI'ni to'xtatish / qayta yoqish — `{paused: true|false}`.
 * Operator suhbatni o'z qo'liga oladi; «Yakunlash» AI'ni qayta yoqadi.
 */
api.patch('/support/threads/:userId/ai', wrap(async (req, res) => {
  const out = await setAiPaused(req.params.userId, req.body?.paused !== false, req.session);
  publishSignal({ event: 'support_changed', userId: out.userId, reason: out.aiPaused ? 'ai_paused' : 'ai_resumed' });
  console.log(`[support] AI ${out.aiPaused ? 'to\'xtatildi' : 'yoqildi'} ${out.userId} · ${req.session?.name || req.session?.login || '?'}`);
  res.json({ message: out.aiPaused ? 'AI to‘xtatildi' : 'AI qayta yoqildi', data: out });
}));

// ── Izohlar (mahsulot sahifasidagi mijoz izohlari) ────────────────
// Tasdiqlash, javob, rad etish — do'kon adminkasidagi amallarning
// nusxasi (`src/comments.js`). Har amaldan keyin boshqa operatorlarning
// ro'yxati SSE orqali yangilanadi: aks holda ikki kishi bitta izohga
// javob yozib yuborardi.
const commentsChanged = (id, reason) => publishSignal({ event: 'comments_changed', id, reason });

// Tayyor javoblar — `/comments/:id` yo'llaridan OLDIN: aks holda
// `templates` so'zi izoh identifikatori deb o'qilardi.
const templatesChanged = (reason) => publishSignal({ event: 'reply_templates_changed', reason });

api.get('/comments/templates', (_req, res) => {
  res.json({ message: 'Tayyor javoblar', data: listTemplates() });
});

api.post('/comments/templates', wrap(async (req, res) => {
  const out = addTemplate(req.body, req.session);
  templatesChanged('added');
  res.json({ message: 'Shablon qo‘shildi', data: out });
}));

api.patch('/comments/templates/:tid', wrap(async (req, res) => {
  const out = updateTemplate(req.params.tid, req.body, req.session);
  templatesChanged('updated');
  res.json({ message: 'Shablon saqlandi', data: out });
}));

api.delete('/comments/templates/:tid', wrap(async (req, res) => {
  const out = removeTemplate(req.params.tid, req.session);
  templatesChanged('removed');
  res.json({ message: 'Shablon o‘chirildi', data: out });
}));

/**
 * «Izohga mos javob» — AI qoralama. HECH NARSA YOZMAYDI va mijozga
 * yubormaydi: matn operatorning javob maydoniga tushadi.
 */
api.post('/comments/:id/ai-reply', wrap(async (req, res) => {
  res.json({ message: 'Javob qoralamasi', data: await suggestReply(req.params.id, req.session) });
}));

api.get('/comments', wrap(async (req, res) => {
  res.json({ message: 'Izohlar', ...(await listComments(req.query)) });
}));

api.get('/comments/waiting-count', wrap(async (_req, res) => {
  res.json({ message: 'Kutayotganlar', data: await waitingCount() });
}));

api.patch('/comments/:id/approve', wrap(async (req, res) => {
  const out = await approveComment(req.params.id, req.session);
  commentsChanged(out._id, 'approved');
  res.json({ message: 'Izoh tasdiqlandi', data: out });
}));

api.patch('/comments/:id/reply', wrap(async (req, res) => {
  const out = await replyComment(req.params.id, req.body?.reply, req.session);
  commentsChanged(out._id, 'replied');
  res.json({ message: 'Javob yuborildi', data: out });
}));

api.delete('/comments/:id/reply', wrap(async (req, res) => {
  const out = await removeReply(req.params.id, req.session);
  commentsChanged(out._id, 'reply_removed');
  res.json({ message: 'Javob olib tashlandi', data: out });
}));

/** Rad etish = o'chirish (do'konda «rad» holati yo'q). Nusxa saqlanadi. */
api.delete('/comments/:id', wrap(async (req, res) => {
  const out = await rejectComment(req.params.id, req.body?.reason, req.session);
  commentsChanged(out._id, 'removed');
  res.json({ message: 'Izoh o‘chirildi', data: out });
}));

api.post('/comments/:id/restore', wrap(async (req, res) => {
  const out = await restoreComment(req.params.id, req.session);
  commentsChanged(out._id, 'restored');
  res.json({ message: 'Izoh qaytarildi', data: out });
}));

// ── Mijozlar fikri (client-feedback so'rovnomasi, MySQL) ─────────
// Faqat o'qish: eski `client-feedback/admin.php` ning o'rnini bosadi.
api.get('/feedback', wrap(async (req, res) => {
  res.json({ message: 'Mijozlar fikri', ...(await listFeedback(req.query)) });
}));

api.get('/feedback/today-count', wrap(async (_req, res) => {
  res.json({ message: 'Bugungi fikrlar', data: await todayCount() });
}));

/** Filtrlangan to'plam — Excel uchun CSV. Filtr ro'yxatdagi bilan bir xil. */
api.get('/feedback/export.csv', wrap(async (req, res) => {
  const csv = await exportCsv(req.query);
  const kun = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="mijozlar-fikri-${kun}.csv"`);
  res.send(csv);
}));

// ── Pochtalar (kuzatuv API'siga proksi) ──────────────────────────
// Bu bo'lim hech narsa yozmaydi — kuzatuv API'sining o'zi ham faqat
// o'qiydi. Shuning uchun bu yerda faqat o'qish so'rovlari bor.
api.get('/tracking/dictionary', wrap(async (_req, res) => res.json(await tracking.dictionary())));
api.get('/tracking/stats', wrap(async (req, res) => res.json(await tracking.stats(req.query.days))));
api.get('/tracking/shipments', wrap(async (req, res) => res.json(await tracking.shipments(req.query))));

api.get('/tracking/shipments/:key', wrap(async (req, res) => {
  res.json(await tracking.shipment(req.params.key, req.query.live === 'true'));
}));

api.post('/tracking/shipments/batch', wrap(async (req, res) => {
  res.json(await tracking.batch(req.body?.ids));
}));

/**
 * Bir nechta jo'natmani TASHUVCHIDAN jonli tekshirish.
 *
 * Ro'yxat gateway saqlagan holatni beradi va u eskirgan bo'lishi
 * mumkin (poller orqada qolsa yoki bekor qilingan buyurtmani
 * kuzatishdan to'xtasa). Panel ochilganda shu endpoint chaqiriladi va
 * qatorlar ustiga tashuvchining hozirgi javobi yoziladi.
 */
api.post('/tracking/live-refresh', wrap(async (req, res) => {
  const out = await tracking.liveRefresh(req.body?.ids);
  res.json({ message: 'Jonli holatlar', ...out });
}));

/**
 * Yashirilgan jo'natmalar — panelning O'Z ro'yxati (`src/tracking-hidden.js`).
 *
 * Tashuvchidan ham, do'kon bazasidan ham hech narsa o'chirilmaydi: bu
 * faqat Pochtalar ro'yxatidan chiqarish. Umumiy — bir operator
 * yashirgani boshqalarda ham yashirinadi (SSE signali bilan darhol).
 */
api.get('/tracking/hidden', (_req, res) => {
  res.json({ message: 'Yashirilganlar', data: hiddenList() });
});

api.post('/tracking/hidden', wrap(async (req, res) => {
  const out = await hideShipments(req.body?.items, req.session);
  publishSignal({ event: 'tracking_hidden_changed', reason: 'hide' });
  res.json({ message: 'Yashirildi', data: out });
}));

/** Qaytarish — `{ids: [...]}` (bitta yoki bir nechta). */
api.post('/tracking/hidden/restore', wrap(async (req, res) => {
  const out = await unhideShipments(req.body?.ids, req.session);
  publishSignal({ event: 'tracking_hidden_changed', reason: 'restore' });
  res.json({ message: 'Qaytarildi', data: out });
}));

// ── Eslatmalar (operatorlarning ichki vazifalari) ────────────────
// Panelning o'z fayli (`data/reminders.json`) — do'kon bazasiga yozmaydi.
// Aniq yo'llar `/reminders/:id` dan OLDIN turadi.
const remindersChanged = (id, reason) => publishSignal({ event: 'reminders_changed', id, reason });

api.get('/reminders', (req, res) => {
  res.json({ message: 'Eslatmalar', ...listReminders(req.query, req.session) });
});

api.get('/reminders/badge', (req, res) => {
  res.json({ message: 'Bugungi eslatmalar', data: badgeCount(req.session) });
});

api.get('/reminders/operators', (req, res) => {
  res.json({ message: 'Xodimlar', data: listOperators(req.session), me: req.session?.login || null });
});

/** Buyurtma raqami bo'yicha qidiruv (forma uchun) — FAQAT O'QIYDI. */
api.get('/reminders/order-lookup', wrap(async (req, res) => {
  res.json({ message: 'Buyurtma', data: await findOrder(req.query.q) });
}));

/** «Buyurtmani ochish» — qisqa ma'lumot va tarkib. FAQAT O'QIYDI. */
api.get('/reminders/order/:key', wrap(async (req, res) => {
  res.json({ message: 'Buyurtma', data: await orderDetails(req.params.key) });
}));

api.post('/reminders', wrap(async (req, res) => {
  const out = await createReminder(req.body, req.session);
  remindersChanged(out.id, 'created');
  res.json({ message: 'Eslatma qo‘shildi', data: out });
}));

api.patch('/reminders/:id', wrap(async (req, res) => {
  const out = await updateReminder(req.params.id, req.body, req.session);
  remindersChanged(out.id, 'edited');
  res.json({ message: 'Eslatma saqlandi', data: out });
}));

api.patch('/reminders/:id/snooze', wrap(async (req, res) => {
  const out = snoozeReminder(req.params.id, req.body?.dueAt, req.session);
  remindersChanged(out.id, 'snoozed');
  res.json({ message: 'Eslatma surildi', data: out });
}));

/** `{done: true|false, comment?}` — bajarildi / qayta ochish. */
api.patch('/reminders/:id/done', wrap(async (req, res) => {
  const out = setDone(req.params.id, req.body?.done !== false, req.body?.comment, req.session);
  remindersChanged(out.id, out.status === 'done' ? 'done' : 'reopened');
  res.json({ message: out.status === 'done' ? 'Bajarildi' : 'Qayta ochildi', data: out });
}));

api.delete('/reminders/:id', wrap(async (req, res) => {
  const out = removeReminder(req.params.id, req.session);
  remindersChanged(out.id, 'removed');
  res.json({ message: 'Eslatma o‘chirildi', data: out });
}));

// ── Hamkorlar (kontaktlar ma'lumotnomasi) ────────────────────────
// Pochta hamkorlari va qoidalar — `data/partners.json` (panelniki).
// Mahsulot hamkorlari — product manager sahifasidan, FAQAT O'QISH.
// Aniq yo'llar (`/notes`, `/products`) `/:id` dan OLDIN.
const partnersChanged = (reason) => publishSignal({ event: 'partners_changed', reason });

api.get('/partners', (_req, res) => {
  res.json({ message: 'Hamkorlar', data: listPartners() });
});

api.get('/partners/products', wrap(async (req, res) => {
  res.json({ message: 'Mahsulot hamkorlari', ...(await productPartners({ fresh: req.query.fresh === '1' })) });
}));

api.post('/partners/notes', (req, res) => {
  const out = addPartnerNote(req.body, req.session);
  partnersChanged('note_added');
  res.json({ message: 'Qoida qo‘shildi', data: out });
});

api.patch('/partners/notes/:nid', (req, res) => {
  const out = updatePartnerNote(req.params.nid, req.body, req.session);
  partnersChanged('note_edited');
  res.json({ message: 'Qoida saqlandi', data: out });
});

api.delete('/partners/notes/:nid', (req, res) => {
  const out = removePartnerNote(req.params.nid, req.session);
  partnersChanged('note_removed');
  res.json({ message: 'Qoida o‘chirildi', data: out });
});

api.post('/partners', (req, res) => {
  const out = addPartner(req.body, req.session);
  partnersChanged('added');
  res.json({ message: 'Hamkor qo‘shildi', data: out });
});

api.patch('/partners/:id', (req, res) => {
  const out = updatePartner(req.params.id, req.body, req.session);
  partnersChanged('edited');
  res.json({ message: 'Hamkor saqlandi', data: out });
});

api.delete('/partners/:id', (req, res) => {
  const out = removePartner(req.params.id, req.session);
  partnersChanged('removed');
  res.json({ message: 'Hamkor o‘chirildi', data: out });
});

// ── Real-time ────────────────────────────────────────────────────
api.get('/stream', streamHandler);

// ── Holat ────────────────────────────────────────────────────────
api.get('/health', wrap(async (_req, res) => {
  await getDb();
  res.json({
    ok: true,
    db: CONFIG.mongo.db,
    live: isLiveDb(),
    auth: authStatus(),
    sse: sseStatus(),
  });
}));

app.use(`${CONFIG.basePath}/api`, api);

// ── Yuklangan rasmlar ────────────────────────────────────────────
/**
 * ATAYLAB SEANSSIZ — `requireAuth` dan tashqarida.
 *
 * Bu rasmlarni MIJOZNING ILOVASI yuklaydi, unda esa bizning cookie yo'q.
 * Himoya boshqacha: fayl nomida 16 baytlik tasodifiy qism bor, ya'ni
 * manzilni taxmin qilib topib bo'lmaydi.
 *
 * `immutable` — fayl nomi bir marta yoziladi va hech qachon
 * o'zgarmaydi, shuning uchun brauzer uni qayta so'ramasligi mumkin.
 */
app.use(`${CONFIG.basePath}/uploads/support`, express.static(UPLOAD_DIR, {
  maxAge: '365d',
  immutable: true,
  index: false,
  // Rasm o'rniga HTML berib yuborilmasin: papkada faqat `.webp` yotadi,
  // lekin bu qoida kelajakda ham kuchda qolsin.
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

// ── Frontend ─────────────────────────────────────────────────────
const dist = path.join(__dirname, 'web', 'dist');
app.use(CONFIG.basePath, express.static(dist, { index: false, maxAge: '1h' }));

// SPA: qolgan hamma yo'l `index.html` ga. Panel bitta sahifadan iborat,
// ya'ni brauzerda sahifa yangilanganda ham shu fayl berilishi kerak.
app.get(`${CONFIG.basePath}{/*path}`, (_req, res) => {
  res.sendFile(path.join(dist, 'index.html'), (err) => {
    if (err) {
      res.status(503).type('text/plain; charset=utf-8').send(
        'Interfeys hali yig\'ilmagan. `npm run web:install && npm run build` ni bajaring.',
      );
    }
  });
});

// ── Xatolar ──────────────────────────────────────────────────────
/**
 * Yagona xato ishlovchisi.
 *
 * Kutilgan xato (`ApiError`) o'z matni bilan chiqadi — u operatorga
 * ko'rsatish uchun yozilgan. Kutilmagani esa jurnalga to'liq yoziladi,
 * ekranga esa umumiy xabar ketadi: ichki xato matni (baza manzili, so'rov
 * tuzilishi) begonaga ko'rinmasligi kerak.
 */
app.use((err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ ok: false, error: err.message });
  }
  console.error('[xato]', err);
  res.status(500).json({ ok: false, error: 'Ichki xato — birozdan keyin qayta urinib ko‘ring' });
});

// ── Ishga tushirish ──────────────────────────────────────────────
const boot = async () => {
  authSelfCheck();
  await getDb();
  await ensureIndexes();

  app.listen(CONFIG.port, '127.0.0.1', () => {
    console.log(`[server] operator CRM tayyor — http://127.0.0.1:${CONFIG.port}${CONFIG.basePath}`);
  });
};

boot().catch((e) => {
  console.error(`[server] ishga tushmadi: ${e.message}`);
  process.exit(1);
});
