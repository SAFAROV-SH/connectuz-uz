/**
 * Server bilan aloqa.
 *
 * ── PREFIKS QO'LDA YOZILMAGAN ────────────────────────────────────
 *
 * Manzil `import.meta.env.BASE_URL` dan olinadi — uni Vite
 * `vite.config.js` dagi `base` qiymatidan qo'yadi. Ya'ni panelni boshqa
 * prefiksga ko'chirish uchun bitta sozlamani o'zgartirish yetadi;
 * bu yerda `/operator` deb yozilgan bo'lsa, u sozlama bilan mos kelmay
 * qolishi mumkin edi.
 */
const BASE = `${import.meta.env.BASE_URL.replace(/\/+$/, '')}/api`;

/**
 * Bitta so'rov.
 *
 * Xato javobini SERVER MATNI bilan tashlaydi: backend xabarlari o'zbekcha
 * va nima qilish kerakligini aytadi ("buyurtmani boshqa operator
 * tasdiqlagan"). Ularni "Xatolik yuz berdi" bilan almashtirish operatordan
 * aynan kerakli ma'lumotni yashirardi.
 */
async function request(path, options = {}, { authRedirect = true } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      // Seans cookie'si HttpOnly — uni JS qo'sha olmaydi, shuning uchun
      // brauzerga o'zi qo'shishini aytamiz.
      credentials: 'same-origin',
      // `FormData` uchun sarlavha QO'YILMAYDI: uni brauzer o'zi yozadi va
      // `multipart` chegarasini ham qo'shadi. Bu yerda `application/json`
      // deb yozilsa, server faylni umuman ko'rmasdi.
      headers: options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : undefined,
      ...options,
    });
  } catch {
    // Tarmoq uzilgan — bu serverning xatosi emas. Matn ham boshqacha
    // bo'lishi kerak: operator internetini tekshirsin, administratorni
    // bezovta qilmasin.
    throw new Error('Serverga ulanib bo‘lmadi — internetni tekshiring');
  }

  // 401 odatda "seansingiz tugagan" degani. Lekin KIRISH so'rovining
  // o'zida u boshqa ma'noni beradi — parol noto'g'ri. U yerda ham
  // "seans tugagan" deyilsa, hali kirmagan odam nima qilishini
  // tushunmasdi, serverning aniq xabari esa yo'qolardi.
  if (res.status === 401 && authRedirect) {
    const e = new Error('Seans tugagan — qaytadan kiring');
    e.code = 'auth';
    throw e;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Server xatosi (${res.status})`);
  return data;
}

// ── Kirish ───────────────────────────────────────────────────────
export const getMe = () => request('/auth/me');

export const login = (username, password) =>
  request(
    '/auth/login',
    { method: 'POST', body: JSON.stringify({ username, password }) },
    // Bu yerdagi 401 — "parol noto'g'ri", "seans tugagan" emas.
    { authRedirect: false },
  );

export const logout = () => request('/auth/logout', { method: 'POST' });

// ── Taxta ────────────────────────────────────────────────────────
/**
 * Taxtaning oltala ustuni — bitta so'rovdan.
 *
 * Sanalar ISO ko'rinishida yuboriladi: `Date` obyektining `toISOString()`
 * mahalliy vaqtni UTC ga to'g'ri o'giradi, ya'ni server va brauzer bir xil
 * lahzani tushunadi.
 */
export function fetchBoard({ from, to, deliveryType, limit = 100 } = {}) {
  const q = new URLSearchParams();
  if (from) q.set('from', new Date(from).toISOString());
  if (to) q.set('to', new Date(to).toISOString());
  if (deliveryType) q.set('deliveryType', deliveryType);
  q.set('limit', String(limit));
  return request(`/orders/crm?${q}`);
}

export const moveStage = (id, stage, note) =>
  request(`/orders/${id}/crm-stage`, { method: 'PATCH', body: JSON.stringify({ stage, note }) });

/**
 * Mijoz javob bermadi.
 *
 * Bosqich YUBORILMAYDI — uni server rejadan o'zi hisoblaydi. Shu
 * sababli brauzer "keyingi ustun qaysi" degan savolga javob berishi
 * shart emas va reja bitta joyda turadi.
 */
export const markNoAnswer = (id, note) =>
  request(`/orders/${id}/no-answer`, { method: 'PATCH', body: JSON.stringify({ note }) });

/** Holatni o'zgartirmasdan tarixga izoh qo'shish. */
export const addOrderNote = (id, note) =>
  request(`/orders/${id}/note`, { method: 'POST', body: JSON.stringify({ note }) });

/** Tasdiqlash. `sources[i]` — `products[i]` qaysi hamkordan olinadi (location id). */
export const confirmOrder = (id, sources, note) =>
  request(`/orders/${id}/confirm`, { method: 'PATCH', body: JSON.stringify({ sources, note }) });

/** Mahsulot tugagan — bekor qiladi, tugagan variant qoldig'i 0 (`rows` — qator o'rinlari). */
export const outOfStockOrder = (id, rows) =>
  request(`/orders/${id}/out-of-stock`, { method: 'PATCH', body: JSON.stringify({ rows }) });

/**
 * Buyurtma tarkibi — Pochtalar bo'limidagi jo'natma oynasi uchun.
 *
 * Kuzatuv API'si mahsulotlarni bermaydi, shuning uchun ular bizning
 * bazamizdan alohida so'raladi (`orderId` ni gateway javobi beradi).
 */
export const fetchOrderItems = (id) => request(`/orders/${id}/items`);

/** Mijozning buyurtmalar tarixi — eng yangisi tepada, bo'lak-bo'lak. */
export const fetchCustomerOrders = (userId, { limit = 4, offset = 0 } = {}) =>
  request(`/customers/${userId}/orders?limit=${limit}&offset=${offset}`);

/** Tasdiqni qaytarish — "Tasdiqlandi" dan navbatga (`stage`: null yoki callback1-3). */
export const unconfirmOrder = (id, stage, note) =>
  request(`/orders/${id}/unconfirm`, { method: 'PATCH', body: JSON.stringify({ stage, note }) });

/** Bekor qilinganni tiklash (`target`: 'confirmed', null yoki callback1-3). Qoldiq qayta band qilinadi. */
export const reopenOrder = (id, target, note) =>
  request(`/orders/${id}/reopen`, { method: 'PATCH', body: JSON.stringify({ target, note }) });

export const cancelOrder = (id, cancelReason) =>
  request(`/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'canceled', cancelReason }),
  });

// ── Buyurtma yaratish ──────────────────────────────
const qs = (obj) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(obj || {})) {
    if (v != null && String(v).trim() !== '') q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
};

/** Mahsulot qidiruvi — tanlash oynasi uchun. */
export const searchProducts = (q, limit = 24) =>
  request(`/catalog/products${qs({ q, limit })}`);

/** Mijoz qidiruvi — telefon yoki ism bo'yicha. */
export const searchCustomers = (q) => request(`/customers${qs({ q })}`);

/** Pochta bo'limlari — o'z buyurtmalarimizda uchraganlari. */
export const fetchPickupOffices = (carrier, q) =>
  request(`/pickup-offices${qs({ carrier, q })}`);

/**
 * Hisob-kitob.
 *
 * SUMMA BRAUZERDA HISOBLANMAYDI. Ekrandagi son ham, yoziladigan son
 * ham shu javobdan chiqadi — aks holda narx o'zgarganda operator
 * ekranda bir summani ko'rib, bazaga boshqasi yozilardi.
 */
export const quoteOrder = (payload) =>
  request('/orders/quote', { method: 'POST', body: JSON.stringify(payload) });

/** Promokodni tekshirish — yoqmaydi. */
export const checkPromo = (code, userId, totalAmount) =>
  request('/orders/promo-check', {
    method: 'POST',
    body: JSON.stringify({ code, userId, totalAmount }),
  });

/** BUYURTMA YARATISH — jonli do'konga yozadi. */
export const createOrder = (payload) =>
  request('/orders', { method: 'POST', body: JSON.stringify(payload) });

// ── Support ──────────────────────────────────────────────────────
export function fetchThreads({ filter, q, limit = 60 } = {}) {
  const p = new URLSearchParams();
  if (filter && filter !== 'all') p.set('filter', filter);
  if (q) p.set('q', q);
  p.set('limit', String(limit));
  return request(`/support/threads?${p}`);
}

export const fetchThread = (userId) => request(`/support/threads/${userId}`);

/** Operator javobi — mijozning ochiq AI suhbatiga (faqat matn). */
export const sendReply = (userId, text) =>
  request(`/support/threads/${userId}/reply`, { method: 'POST', body: JSON.stringify({ text }) });

/**
 * Suhbatni yakunlash / qaytadan ochish.
 *
 * Yakunlangan suhbat "Javob kutmoqda" ro'yxatidan va yon menyudagi
 * belgidan chiqadi. Mijoz yana yozsa — o'zi qaytadi, buning uchun hech
 * narsa qilish shart emas.
 */
export const setThreadClosed = (userId, closed) =>
  request(`/support/threads/${userId}/closed`, {
    method: 'PATCH',
    body: JSON.stringify({ closed }),
  });

/** AI'ni shu mijoz uchun to'xtatish (`true`) / qayta yoqish (`false`). */
export const setAiPaused = (userId, paused) =>
  request(`/support/threads/${userId}/ai`, {
    method: 'PATCH',
    body: JSON.stringify({ paused }),
  });

// ── Pochtalar (kuzatuv) ──────────────────────────────────────────
// So'rovlar bizning backend orqali o'tadi: kuzatuv API'si IP oq ro'yxati
// ostida va brauzerdan to'g'ridan chaqirilmaydi.
export const fetchDictionary = () => request('/tracking/dictionary');

export const fetchTrackingStats = (days = 30) => request(`/tracking/stats?days=${days}`);

export function fetchShipments({ carrier, state, q, from, to, sort, limit = 100, offset = 0 } = {}) {
  const p = new URLSearchParams();
  if (carrier) p.set('carrier', carrier);
  if (state) p.set('state', state);
  if (q) p.set('q', q);
  if (from) p.set('from', new Date(from).toISOString());
  if (to) p.set('to', new Date(to).toISOString());
  if (sort) p.set('sort', sort);
  p.set('limit', String(limit));
  p.set('offset', String(offset));
  return request(`/tracking/shipments?${p}`);
}

/** `live` — tashuvchi API'siga qo'shimcha so'rov. Faqat qo'lda chaqiriladi. */
export const fetchShipment = (key, live = false) =>
  request(`/tracking/shipments/${encodeURIComponent(key)}${live ? '?live=true' : ''}`);

export const checkShipments = (ids) =>
  request('/tracking/shipments/batch', { method: 'POST', body: JSON.stringify({ ids }) });

/**
 * Jo'natmalarni tashuvchidan JONLI tekshirish.
 *
 * Ro'yxat saqlangan holatni beradi; bu esa tashuvchining hozirgi
 * javobini qaytaradi va qatorlar ustiga yoziladi.
 */
export const refreshLive = (ids) =>
  request('/tracking/live-refresh', { method: 'POST', body: JSON.stringify({ ids }) });

/** SSE oqimining manzili (`EventSource` uchun). */
export const streamUrl = () => `${BASE}/stream`;

// ── Izohlar (mahsulot sahifasidagi mijoz izohlari) ────────────────
/**
 * Ro'yxat. `filter`: wait | unanswered | answered | all | removed.
 * Javobda `meta` — har navbatning sanog'i (tugmalardagi sonlar uchun).
 */
export const fetchComments = ({ filter, q, rating, limit = 50, offset = 0 } = {}) =>
  request(`/comments${qs({ filter, q, rating, limit, offset })}`);

export const fetchCommentsWaiting = () => request('/comments/waiting-count');

/** Tasdiqlash — izoh saytda ko'rinadi, mijozga bildirishnoma ketadi. */
export const approveComment = (id) => request(`/comments/${id}/approve`, { method: 'PATCH' });

/** Javob yozish/tahrirlash — mijozga bildirishnoma ketadi. */
export const replyComment = (id, reply) =>
  request(`/comments/${id}/reply`, { method: 'PATCH', body: JSON.stringify({ reply }) });

export const removeCommentReply = (id) => request(`/comments/${id}/reply`, { method: 'DELETE' });

/** Rad etish = o'chirish. Nusxa serverda qoladi — `restoreComment` qaytaradi. */
export const rejectComment = (id, reason) =>
  request(`/comments/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) });

export const restoreComment = (id) => request(`/comments/${id}/restore`, { method: 'POST' });

// ── Pochtalar: yashirilgan jo'natmalar ────────────────────────────
// Tashuvchidan ham, bazadan ham hech narsa o'chmaydi — faqat panel
// ro'yxatidan chiqariladi (umumiy, barcha operatorlar uchun).
export const fetchHiddenShipments = () => request('/tracking/hidden');

/** `items` — [{orderId, orderNumber, carrierLabel, name, barcode, status}] */
export const hideShipments = (items) =>
  request('/tracking/hidden', { method: 'POST', body: JSON.stringify({ items }) });

export const restoreShipments = (ids) =>
  request('/tracking/hidden/restore', { method: 'POST', body: JSON.stringify({ ids }) });

// ── Mijozlar fikri (client-feedback so'rovnomasi) ─────────────────
/**
 * Ro'yxat + statistika. Filtr: quality, time, pickup, text, q, from, to
 * (ISO). Statistika ham shu filtr bo'yicha hisoblanadi.
 */
export const fetchFeedback = (f = {}) => request(`/feedback${qs(f)}`);

export const fetchFeedbackToday = () => request('/feedback/today-count');

/** CSV yuklab olish manzili — oddiy havola, cookie brauzerning o'zi qo'shadi. */
export const feedbackCsvUrl = (f = {}) => `${BASE}/feedback/export.csv${qs(f)}`;

// ── Izohlar: tayyor javoblar va AI ────────────────────────────────
/** Tayyor javoblar — umumiy ro'yxat (barcha operatorlar uchun). */
export const fetchReplyTemplates = () => request('/comments/templates');

/** `t` — {kind: 'mamnun'|'etiroz', title, text} */
export const addReplyTemplate = (t) =>
  request('/comments/templates', { method: 'POST', body: JSON.stringify(t) });

export const updateReplyTemplate = (id, t) =>
  request(`/comments/templates/${id}`, { method: 'PATCH', body: JSON.stringify(t) });

export const deleteReplyTemplate = (id) =>
  request(`/comments/templates/${id}`, { method: 'DELETE' });

/**
 * «Izohga mos javob» — AI qoralama. Hech narsa yubormaydi: matn javob
 * maydoniga tushadi. Kalit serverda, bu yerga kelmaydi.
 */
export const aiReplyDraft = (id) => request(`/comments/${id}/ai-reply`, { method: 'POST' });

// ── Eslatmalar ───────────────────────────────────────────────────
/** `status`: open | done; `assignee`: all | me | none | login. */
export const fetchReminders = ({ status, q, assignee } = {}) =>
  request(`/reminders${qs({ status, q, assignee })}`);

export const fetchRemindersBadge = () => request('/reminders/badge');

export const fetchReminderOperators = () => request('/reminders/operators');

export const lookupReminderOrder = (q) => request(`/reminders/order-lookup${qs({ q })}`);

export const fetchReminderOrder = (key) => request(`/reminders/order/${encodeURIComponent(key)}`);

export const createReminder = (data) =>
  request('/reminders', { method: 'POST', body: JSON.stringify(data) });

export const updateReminder = (id, data) =>
  request(`/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(data) });

export const snoozeReminder = (id, dueAt) =>
  request(`/reminders/${id}/snooze`, { method: 'PATCH', body: JSON.stringify({ dueAt }) });

export const setReminderDone = (id, done, comment) =>
  request(`/reminders/${id}/done`, { method: 'PATCH', body: JSON.stringify({ done, comment }) });

export const deleteReminder = (id) => request(`/reminders/${id}`, { method: 'DELETE' });

// ── Hamkorlar ────────────────────────────────────────────────────
export const fetchPartners = () => request('/partners');
export const fetchProductPartners = (fresh) => request(`/partners/products${fresh ? '?fresh=1' : ''}`);
export const addPartner = (d) => request('/partners', { method: 'POST', body: JSON.stringify(d) });
export const updatePartner = (id, d) => request(`/partners/${id}`, { method: 'PATCH', body: JSON.stringify(d) });
export const deletePartner = (id) => request(`/partners/${id}`, { method: 'DELETE' });
export const addPartnerNote = (d) => request('/partners/notes', { method: 'POST', body: JSON.stringify(d) });
export const updatePartnerNote = (id, d) => request(`/partners/notes/${id}`, { method: 'PATCH', body: JSON.stringify(d) });
export const deletePartnerNote = (id) => request(`/partners/notes/${id}`, { method: 'DELETE' });
