// Backend bilan aloqa. Manzil prefiksi Vite'ning `base` qiymatidan olinadi,
// shuning uchun ilova `/search/` ostida ham, ildizda ham ishlaydi.

export const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
export const apiUrl = (path, params) => {
  const url = `${BASE}/api/${path}`;
  if (!params) return url;
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ).toString();
  return qs ? `${url}?${qs}` : url;
};

/**
 * Seans tugaganda xabar beriladigan tinglovchilar.
 *
 * Har bir chaqiruvda «kirish kerakmi» deb tekshirish o'rniga, 401 javobi
 * BIR JOYDA ushlanadi va butun ilovaga aytiladi. Shu sababli seans
 * muddati tugaganda foydalanuvchi qaysi sahifada bo'lishidan qat'i nazar
 * kirish oynasiga qaytadi — «yuklanmadi» degan tushunarsiz xato o'rniga.
 */
const authListeners = new Set();
export const onAuthLost = (fn) => { authListeners.add(fn); return () => authListeners.delete(fn); };

async function parse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    // Seans tugagan/yo'q — bu oddiy xato emas: butun ilova kirish
    // oynasiga qaytishi kerak.
    if (res.status === 401 && data.code === 'auth') {
      for (const fn of authListeners) fn();
    }
    // Xato KODI ham saqlanadi. Ba'zi xatolar boshqacha muomala talab qiladi:
    // masalan "bu mijoz bu mahsulotga allaqachon sharh yozgan" (409) —
    // bu to'siq emas, tasdiqlash so'rovi.
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.code = data.code || null;
    err.status = res.status;
    throw err;
  }
  return data;
}

export const getJson  = (path, params) => fetch(apiUrl(path, params)).then(parse);
export const postJson = (path, body) => fetch(apiUrl(path), {
  method: 'POST',
  headers: body ? { 'Content-Type': 'application/json' } : undefined,
  body: body ? JSON.stringify(body) : undefined,
}).then(parse);

export const getSettings   = () => getJson('settings').then((d) => d.settings);
export const saveSettings  = (patch) => postJson('settings', patch).then((d) => d.settings);
export const resetSettings = () => postJson('settings/reset').then((d) => d.settings);
export const getHealth     = () => getJson('health');
export const clearCache    = () => postJson('cache/clear');

export const exportUrl = (params) => apiUrl('export', params);

// ── Analitika (do'kon bazasi) ─────────────────────────────────────
// Baza SSH tunnel orqali ochiladi va vaqtincha yo'q bo'lishi mumkin —
// shuning uchun bu chaqiruvlar 503 qaytarishi normal holat.
export const getAnalytics   = () => getJson('analytics');
export const getReport      = (id, params) => getJson(`analytics/report/${id}`, params);
export const getProduct     = (id) => getJson(`analytics/product/${id}`).then((d) => d.product);
export const getDbSchema    = (fresh) => getJson('analytics/schema', fresh ? { fresh: 1 } : null);
export const refreshAnalytics = () => postJson('analytics/refresh');
export const analyticsExportUrl = (params) => apiUrl('analytics/export', params);

// ── Afzalliklar (products.description) ────────────────────────────
//
// `description` NOMI CHALG'ITMASIN: bu uzun tavsif emas (u `about` da),
// balki mahsulot kartasidagi afzalliklar ro'yxati — har qatori bitta
// afzallik. `saveBenefits` — mavjud hujjatni o'zgartiradigan chaqiruv.
export const getBenefits     = (params) => getJson('benefits', params);
export const getBenefitItem  = (id) => getJson(`benefits/${id}`).then((d) => d.product);
export const saveBenefits    = (id, benefits) => postJson(`benefits/${id}`, { benefits });
export const revertBenefits  = (id) => postJson(`benefits/${id}/revert`);
export const refreshBenefits = () => postJson('benefits/refresh');

// AI bilan afzallik yozish — kalit so'zlardagi kabi uch qadam, lekin
// ALOHIDA prompt va ALOHIDA chetlash ro'yxati bilan (ikki bo'lim bir xil
// kategoriyani boshqacha baholashi mumkin).
export const getBenefitAiPrompt  = (category) => getJson('benefits/ai/prompt', { category });
export const saveBenefitAiPrompt = (category, prompt) => postJson('benefits/ai/prompt', { category, prompt });
export const getBenefitAiPreview = (params) => getJson('benefits/ai/preview', params);
export const getBenefitAiSkip    = () => getJson('benefits/ai/skip');
export const saveBenefitAiSkip   = (categories) => postJson('benefits/ai/skip', { categories });
export const benefitAiStreamUrl  = (params) => apiUrl('benefits/ai/stream', params);
export const applyAiBenefits     = (items) => postJson('benefits/ai/apply', { items });

// ── Namuna: NOMDAN karta matnini yozdirish ────────────────────────
//
// Yuqoridagilardan farqi — bu chaqiruv BAZAGA UMUMAN TEGMAYDI: mahsulot
// hali mavjud emas, natija esa nusxa olish uchun ekranda qoladi. Shu
// sababli `apply` juftligi ham yo'q.
//
// Oqim (SSE) bitta so'rov uchun ham ishlatiladi: javob 60 soniyagacha
// cho'ziladi (internetdan qidirish + chuqur model), Cloudflare esa
// oddiy so'rovni ~100 soniyada uzib qo'yardi.
export const benefitSampleUrl = (params) => apiUrl('benefits/sample', params);

// ── Linklar (MySQL `getter` bazasidagi `refs`) ────────────────────
// Kuzatuv havolalari statistikasi. Hisoblagichni PHP to'ldiradi, panel
// faqat o'qiydi. Serverda kesh yo'q — har chaqiruv jonli raqamni beradi.
export const getLinks = (params) => getJson('links', params);

// ── Yetkazib beruvchilar ───────────────────────────────────────────
// Tahlil bazadan o'qiladi, karta esa serverdagi faylga yoziladi —
// do'kon bazasiga bironta yozuv yo'q.
export const getSuppliers    = (fresh) => getJson('suppliers', fresh ? { fresh: 1 } : null);
export const getSupplier     = (id) => getJson(`suppliers/${id}`);
export const saveSupplier    = (id, card) => postJson(`suppliers/${id}`, card);
export const unmergeSupplier = (id) => postJson(`suppliers/${id}/unmerge`);

// ── Sharhlar (do'kon bazasidagi `comments`) ───────────────────────
// `createReview` — butun paneldagi YAGONA chaqiruv, u bazaga yozadi.
export const getReviews    = (params) => getJson('reviews', params);
export const findProducts  = (q) => getJson('reviews/products', { q }).then((d) => d.items);
export const findUsers     = (q) => getJson('reviews/users', { q }).then((d) => d.items);
export const createReview  = (body) => postJson('reviews', body).then((d) => d.review);
export const refreshReviews = () => postJson('reviews/refresh');

// Do'kon sharhlar sonini `comments` dan emas, `products.rating_count` dan
// oladi. Yangi sharh qo'shilganda u avtomatik moslanadi; bu chaqiruv esa
// ORQAGA QARAB tuzatadi.
//   dry   — faqat farqni ko'rsatadi, bazaga yozmaydi
//   prune — sharhsiz qolgan hisoblagichni ham nolga tushiradi
export const syncRatings = ({ dry = false, prune = false } = {}) =>
  postJson(`reviews/rating-sync${dry || prune ? '?' : ''}${[
    dry ? 'dry=1' : '', prune ? 'prune=1' : '',
  ].filter(Boolean).join('&')}`).then((d) => d.result);

// ── Kalit so'zlar (products.searchKeywords) ───────────────────────
// `saveKeywords` — mavjud hujjatni O'ZGARTIRADIGAN yagona chaqiruv.
export const getKeywords     = (params) => getJson('keywords', params);
export const getKeywordItem  = (id) => getJson(`keywords/${id}`).then((d) => d.product);
export const saveKeywords    = (id, keywords) => postJson(`keywords/${id}`, { keywords });
export const revertKeywords  = (id) => postJson(`keywords/${id}/revert`);
export const refreshKeywords = () => postJson('keywords/refresh');

// AI bilan kalit so'z yozish. Yaratish OQIM bilan keladi (chuqur model
// sekin), shuning uchun `aiStreamUrl` — EventSource uchun manzil.
export const getAiPrompt   = (category) => getJson('keywords/ai/prompt', { category });
export const saveAiPrompt  = (category, prompt) => postJson('keywords/ai/prompt', { category, prompt });
export const getAiPreview  = (params) => getJson('keywords/ai/preview', params);

// AI TEGMAYDIGAN kategoriyalar. Ro'yxat serverda, diskda saqlanadi —
// brauzerda tursa sahifa yangilanganda yo'qolib, himoya sezilmasdan
// ishlamay qolardi.
export const getAiSkip  = () => getJson('keywords/ai/skip');
export const saveAiSkip = (categories) => postJson('keywords/ai/skip', { categories });
export const aiStreamUrl   = (params) => apiUrl('keywords/ai/stream', params);
export const applyAiKeywords = (items) => postJson('keywords/ai/apply', { items });

// Yangi mijoz. 409 qaytsa xatoda `user` bo'ladi — o'sha raqamli mavjud
// mijoz; panel uni tanlashni taklif qiladi, ikkinchi yozuv yaratmaydi.
export const createCustomer = (body) => fetch(apiUrl('reviews/users'), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}).then(async (res) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.code = data.code || null;
    err.user = data.user || null;
    throw err;
  }
  return data.user;
});

// ── Kirish ────────────────────────────────────────────────────────
// Seans HttpOnly cookie'da — brauzer uni o'zi yuboradi, bu yerda hech
// qanday token saqlanmaydi va JavaScript uni o'qiy olmaydi.

/**
 * Joriy foydalanuvchi. Kirilmagan bo'lsa `user: null` bilan 200 qaytadi —
 * shuning uchun bu chaqiruv «kirilmagan» va «server yiqildi» ni ajratadi.
 */
export const getMe = () => getJson('auth/me');

/** Kirish. Xato bo'lsa `err.status` bilan (401 — parol, 429 — chegara). */
export const login = (username, password) => fetch(apiUrl('auth/login'), {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password }),
}).then(async (res) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.retryAfterSec = data.retryAfterSec || 0;
    throw err;
  }
  return data.user;
});

export const logout = () => postJson('auth/logout');

// ── Izohlar moderatsiyasi (comments: tasdiqlash, javob, rad etish) ──
//
// Har amal jonli do'kon bazasini o'zgartiradi va mijozga ilova ichida
// bildirishnoma yuboradi (tasdiq va javob). Rad etish izohni O'CHIRADI —
// nusxa serverda saqlanadi, `restoreComment` uni qaytaradi.
export const getModeration   = (params) => getJson('moderation', params);
export const getRemoved      = () => getJson('moderation/removed').then((d) => d.rows);
export const approveComment  = (id) => postJson(`moderation/${id}/approve`);
export const replyComment    = (id, reply) => postJson(`moderation/${id}/reply`, { reply });
export const removeReply     = (id) => postJson(`moderation/${id}/reply/remove`);
export const rejectComment   = (id, reason) => postJson(`moderation/${id}/reject`, { reason });
export const restoreComment  = (id) => postJson(`moderation/${id}/restore`);
export const getModerationCount = () => getJson('moderation/count').then((d) => d.wait);

// Yon menyudagi «kutmoqda» belgisini amaldan keyin darhol yangilash uchun.
export const MODERATION_EVENT = 'moderation:changed';
export const moderationChanged = () => window.dispatchEvent(new Event(MODERATION_EVENT));
