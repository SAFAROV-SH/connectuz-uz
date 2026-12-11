import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, SOURCES } from './src/config.js';
import { searchAll, searchSource, analyze, toCsv } from './src/aggregator.js';
import { cache } from './src/cache.js';
import { browserStatus, closeBrowser } from './src/browser.js';
import { filterRelevant, filterSummary } from './src/relevance.js';
import { aiStatus } from './src/ai.js';
import { getSettings, saveSettings, resetSettings } from './src/settings.js';
import { mongoStatus, closeMongo } from './src/mongo.js';
import { discover, resetSchema } from './src/schema.js';
import { REPORTS, runReport, overview, facets, reportCsv, productDetail, clearAnalyticsCache } from './src/analytics.js';
import { listModeration, approveComment, replyComment, removeReply, rejectComment, restoreComment, removedRows, moderationLog } from './src/moderation.js';
import { reviewRows, listReviews, reviewOverview, reviewFacets, searchProducts, searchUsers, createReview, clearReviewsCache, syncAllRatings } from './src/reviews.js';
import { createCustomer } from './src/customers.js';
import { listKeywords, keywordOverview, keywordFacets, keywordCloud, keywordDetail, saveKeywords, revertKeywords, clearKeywordsCache, keywordCandidates, skippedProducts } from './src/keywords.js';
import { getSkip, saveSkip, skipMeta } from './src/keywordSkip.js';
import { generateKeywords } from './src/keywordAi.js';
import { getPrompt, savePrompt, promptedCategories, SAMPLE_PROMPT } from './src/keywordPrompts.js';
import { listBenefits, benefitOverview, benefitFacets, benefitIcons, benefitDetail, saveBenefits, revertBenefits, clearBenefitsCache, benefitCandidates, skippedBenefitProducts } from './src/benefits.js';
import { getSkip as getBenefitSkip, saveSkip as saveBenefitSkip, skipMeta as benefitSkipMeta } from './src/benefitSkip.js';
import { generateBenefits } from './src/benefitAi.js';
import { generateSample } from './src/sampleAi.js';
import { getPrompt as getBenefitPrompt, savePrompt as saveBenefitPrompt, promptedCategories as benefitPromptedCategories, SAMPLE_PROMPT as BENEFIT_SAMPLE_PROMPT } from './src/benefitPrompts.js';
import { linkStats } from './src/links.js';
import { supplierStats, supplierDetail, saveSupplier, unmergeSupplier, refreshSuppliers } from './src/suppliers.js';
import { getterStatus, closeGetter } from './src/getterDb.js';
import { UPLOAD_ROOT } from './src/uploads.js';
import { loginHandler, logoutHandler, meHandler, requireAuth, authSelfCheck, authStatus } from './src/auth.js';
import { requireApiKey, productsHandler, productsApiStatus, clearProductsApiCache } from './src/productsApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

const router = express.Router();

// ── Statik fayllar: React (Vite) build chiqishi ───────────────────
//
// Vite fayl nomlariga mazmun hash'ini yozadi (`index-Bk7IM7m1.js`), shuning
// uchun `assets/` ni Cloudflare ham, brauzer ham bemalol uzoq keshlashi
// mumkin: kod o'zgarsa nom o'zgaradi va yangi fayl so'raladi.
// `index.html` esa HECH QACHON keshlanmaydi — u yangi hash'larga yagona
// ishora, keshlansa foydalanuvchi eski bundle'da qolib ketardi.
const PUBLIC = path.join(__dirname, 'public');
const INDEX = path.join(PUBLIC, 'index.html');

const noStore = (res) => res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

router.use(express.static(PUBLIC, {
  index: false,
  maxAge: '1y',
  immutable: true,
  setHeaders(res, filePath) {
    if (filePath === INDEX) noStore(res);
  },
}));

// ── Yuklamalar: sharh va mijoz rasmlari ──────────────────────────
//
// Bu fayllar boshqa statikadan FARQ QILADI: ularning manzili jonli do'kon
// bazasiga yozilgan va do'kon ilovasi ularni BOSHQA domendan ochadi.
// Shuning uchun:
//   · fayl nomida UUID bor va mazmun o'zgarmaydi — uzoq kesh xavfsiz;
//   · CORS ochiq — `<img>` uchun shart emas, lekin canvas/fetch bilan
//     ochilganda ham ishlashi uchun.
// Yo'q fayl HTML emas, halol 404 qaytaradi (pastdagi SKIP_SPA ga qarang).
router.use(`/${CONFIG.uploads.root}`, express.static(UPLOAD_ROOT, {
  index: false,
  maxAge: '1y',
  immutable: true,
  setHeaders(res) { res.set('Access-Control-Allow-Origin', '*'); },
}));

// SPA: marshrutlash brauzer tomonida. `/search/kalkulyator` kabi manzilga
// to'g'ridan kirilganda ham (yoki sahifa yangilanganda) index.html beriladi,
// keyin React kerakli sahifani chizadi.
function sendApp(_req, res) {
  noStore(res);
  res.type('html').sendFile(INDEX);
}

// ── API javoblari hech qachon keshlanmasin ────────────────────────
// Cloudflare `.csv` / `.json` kengaytmali yo'llarni sukut bo'yicha 4 soatga
// keshlaydi — narx tahlili uchun bu eskirgan ma'lumot degani. Kesh bizning
// ilova ichimizda boshqariladi (TTL 15 daqiqa), tashqarida emas.
router.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Pragma', 'no-cache');
  next();
});

// ── Kirish ───────────────────────────────────────────────────────
//
// Bu uchtasi HIMOYADAN OLDIN turadi — aks holda kirish uchun kirish
// talab qilinardi. Ular `router.use('/api', requireAuth)` dan oldin
// yozilgani uchun so'rov ularga birinchi tushadi.
router.post('/api/auth/login', express.json({ limit: '4kb' }), loginHandler);
router.post('/api/auth/logout', logoutHandler);
router.get('/api/auth/me', meHandler);

// ── Tashqi API: mahsulotlar ro'yxati ─────────────────────────────
//
// Bu ham HIMOYADAN OLDIN turadi, lekin ochiq emas: o'z qorovuli bor
// (`requireApiKey` — `PRODUCTS_API_KEY`). Sababi — chaqiruvchi brauzer
// emas, ya'ni seans cookie'sini ola bilmaydi.
//
// Kalit sozlanmagan bo'lsa marshrut 503 qaytaradi, ya'ni sukut bo'yicha
// YOPIQ. Baza qulfi shu yerda ham kuchda: modul `getDb()` dan faqat
// o'qiydi (`src/mongo.js`).
router.get('/api/public/products', requireApiKey, productsHandler);

// ── Qolgan BARCHA API kirish talab qiladi ────────────────────────
//
// Diqqat: bu faqat `/api` ga qo'yilgan. Ikkita narsa ATAYLAB ochiq qoladi:
//
//   · `/uploads/…` — sharh va mijoz rasmlari. Ularning manzili jonli
//     do'kon bazasiga yozilgan va do'kon ilovasi ularni BOSHQA domendan,
//     hech qanday seanssiz ochadi. Yopilsa saytdagi sharh rasmlari sinadi.
//   · `index.html` va `assets/…` — interfeys bundle'i. Kirish sahifasining
//     o'zi shu bundle ichida, ya'ni u yuklanmasa kirish oynasi ham chiqmaydi.
//     Bundle'da maxfiy ma'lumot yo'q — hamma ma'lumot API orqali keladi.
router.use('/api', requireAuth);

// ── Yordamchi: so'rov parametrlarini o'qish ───────────────────────
function readQuery(req) {
  const q = String(req.query.q || req.query.query || '').trim();
  const requested = String(req.query.sources || '').split(',').map((s) => s.trim()).filter(Boolean);
  const valid = requested.filter((s) => SOURCES[s]);
  return {
    q,
    sources: valid.length ? valid : Object.keys(SOURCES),
    limit: Math.min(Math.max(Number(req.query.limit) || CONFIG.limitPerSource, 1), 60),
    fresh: req.query.fresh === '1' || req.query.fresh === 'true',
    // `ai=0` — AI mos kelish filtrisiz, marketplace bergan xom natijalar
    ai: CONFIG.ai.enabled && req.query.ai !== '0' && req.query.ai !== 'false',
  };
}

// ── Oddiy qidiruv (hammasi tayyor bo'lganda javob) ────────────────
router.get('/api/search', async (req, res) => {
  const { q, sources, limit, fresh, ai } = readQuery(req);
  if (!q) return res.status(400).json({ error: "Qidiruv so'zi kiritilmadi (?q=)" });
  try {
    res.json(await searchAll(q, { sources, limit, fresh, ai }));
  } catch (e) {
    console.error('[api/search]', e);
    res.status(500).json({ error: e.message });
  }
});

// ── Oqimli qidiruv: har bir marketplace tayyor bo'lishi bilan yuboriladi ──
router.get('/api/stream', async (req, res) => {
  const { q, sources, limit, fresh, ai } = readQuery(req);
  if (!q) return res.status(400).json({ error: "Qidiruv so'zi kiritilmadi (?q=)" });

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',          // nginx buferlashini o'chirish
  });

  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 15000);
  let closed = false;
  req.on('close', () => { closed = true; clearInterval(ping); });

  send('start', { query: q, sources: sources.map((s) => SOURCES[s]), ai });

  // Mahsulot profili ATAYLAB oldindan so'ralmaydi.
  //
  // Ilgari u marketplace'lar bilan parallel ketardi (filtr tezroq tugasin
  // uchun), lekin o'sha paytda natijalar hali yo'q edi — profil faqat
  // so'rov matniga tayanardi. «hk 5 pro» kabi noaniq model nomlarida bu
  // xatoga olib kelardi: model uni aqlli soat deb biladi, bozorda esa u
  // telefon kuleri. Endi profil BIRINCHI natijalar bilan birga quriladi va
  // ularni dalil sifatida ishlatadi. Filtr bir necha soniya kechroq tugaydi,
  // ammo mahsulotlar baribir ekranda turadi — kutish ko'rinmaydi.

  // Har bir marketplace ALOHIDA qayta ishlanadi: natijalari kelishi bilan
  // darhol ekranga chiqadi va o'sha zahoti AI tekshiruviga yuboriladi —
  // sekin manbani (Uzum) kutib turish shart emas.
  const all = [];
  const droppedIds = new Set();

  // Mahsulotlarni ekranga chiqarish + o'sha zahoti AI tekshiruviga yuborish.
  // AI javobi manba tugagandan keyin ham kelishi mumkin, shuning uchun
  // `done` dan oldin hammasi kutiladi (aks holda oxirgi filtr yo'qoladi).
  const pending = [];
  const emit = async (src, products, meta) => {
    if (closed) return;
    all.push(...products);
    send('source', meta);
    if (!ai || !products.length) return;
    const rel = await filterRelevant(q, products);
    if (closed) return;
    for (const d of rel.dropped) droppedIds.add(d.uid);
    send('filter', { ...filterSummary(rel, products.length), source: src });
  };

  await Promise.all(sources.map(async (src) => {
    let early = false;
    const t0 = Date.now();
    const r = await searchSource(src, q, {
      limit, fresh,
      // Uzum sotuv sonini yig'ish ~4 s oladi — mahsulotlarni kutdirmaymiz.
      onEarly: (products) => {
        early = true;
        pending.push(emit(src, products, {
          source: src, name: SOURCES[src].name, ok: true, error: null,
          products, count: products.length, ms: Date.now() - t0, cached: false,
          pending: 'sold',                   // sotuv soni keyinroq keladi
        }));
      },
    });
    if (closed) return;

    if (!early) return emit(src, r.products, r);

    // Sotuv soni tayyor bo'ldi — faqat o'zgargan qiymatlarni yuboramiz
    const sold = r.products.filter((p) => p.sold != null).map((p) => ({ uid: p.uid, sold: p.sold, soldPeriod: p.soldPeriod }));
    send('update', { source: src, ms: r.ms, sold });
  }));
  await Promise.all(pending);
  if (closed) return;

  // Analitika faqat mos kelgan mahsulotlar bo'yicha hisoblanadi (aks holda
  // begona mahsulotlar o'rtacha narx va tarqoqlikni buzadi).
  const kept = all.filter((p) => !droppedIds.has(p.uid));

  send('done', { total: kept.length, analytics: analyze(kept), at: new Date().toISOString() });
  clearInterval(ping);
  res.end();
});

// ── Eksport ──────────────────────────────────────────────────────
//
// Manzilda ataylab `.csv` kengaytmasi YO'Q: Cloudflare kengaytmasi statik
// bo'lgan yo'llarni avtomatik keshlaydi (buni `cf-cache-status: HIT` orqali
// aniqladik) va narx ma'lumoti soatlab eskirib qolardi. Yuklanadigan fayl
// nomi Content-Disposition sarlavhasi orqali beriladi.
async function exportHandler(req, res) {
  const { q, sources, limit, fresh, ai } = readQuery(req);
  const format = String(req.query.format || 'csv').toLowerCase();
  if (!q) return res.status(400).json({ error: "Qidiruv so'zi kiritilmadi (?q=)" });

  try {
    const data = await searchAll(q, { sources, limit, fresh, ai });
    const slug = q.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'narx';
    const name = `narx-${slug}-${new Date().toISOString().slice(0, 10)}`;

    if (format === 'json') {
      res.setHeader('Content-Disposition', `attachment; filename="${name}.json"`);
      return res.type('application/json').send(JSON.stringify(data, null, 2));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
    res.send(toCsv(data.products));
  } catch (e) {
    console.error('[api/export]', e);
    res.status(500).json({ error: e.message });
  }
}

router.get('/api/export', exportHandler);
// Eski manzillar — mos kelish uchun
router.get('/api/export.csv',  (req, res) => { req.query.format = 'csv';  exportHandler(req, res); });
router.get('/api/export.json', (req, res) => { req.query.format = 'json'; exportHandler(req, res); });

// ── Holat / diagnostika ───────────────────────────────────────────
router.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    browser: browserStatus(),
    cache: cache.stats(),
    ai: aiStatus(),
    mongo: mongoStatus(),
    getter: getterStatus(),
    auth: authStatus(),
    productsApi: productsApiStatus(),
    settings: getSettings(),
    sources: SOURCES,
    config: { limitPerSource: CONFIG.limitPerSource, cacheTtlMin: CONFIG.cacheTtlMs / 60000 },
  });
});

// ── Sozlamalar (admin panel) ──────────────────────────────────────
// USD kursi va sukutdagi komissiyalar. Kalkulyator shu qiymatlardan
// boshlanadi, shuning uchun ular serverda — barcha foydalanuvchida bir xil.
router.get('/api/settings', (_req, res) => res.json({ ok: true, settings: getSettings() }));

router.post('/api/settings', express.json({ limit: '16kb' }), (req, res) => {
  try {
    res.json({ ok: true, settings: saveSettings(req.body || {}) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.post('/api/settings/reset', (_req, res) => res.json({ ok: true, settings: resetSettings() }));

// ── Analitika: do'kon bazasi (MongoDB, faqat o'qish) ──────────────
//
// Baza boshqa serverda va SSH tunnel orqali ochiladi, ya'ni u vaqtincha
// yo'q bo'lishi mumkin. Shuning uchun har bir endpoint xatoni 503 bilan
// TUSHUNARLI matn qilib qaytaradi — panel "nimadir ishlamadi" o'rniga
// "tunnel yopiq" deb ko'rsata olsin.
const analytics = (handler) => async (req, res) => {
  try {
    res.json({ ok: true, ...(await handler(req)) });
  } catch (e) {
    console.error('[analitika]', e.message);
    res.status(503).json({ ok: false, error: e.message.slice(0, 300) });
  }
};

const readParams = (req) => ({
  page: Number(req.query.page) || 1,
  pageSize: Number(req.query.pageSize) || undefined,
  q: String(req.query.q || '').trim(),
  category: String(req.query.category || '').trim(),
  brand: String(req.query.brand || '').trim(),
  minPrice: req.query.minPrice ? Number(req.query.minPrice) : null,
  maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : null,
  stock: String(req.query.stock || ''),
  status: String(req.query.status || ''),
  discount: req.query.discount === '1',
  sortKey: String(req.query.sortKey || ''),
  sortDir: String(req.query.sortDir || ''),
});

const readKeywordParams = (req) => ({
  page: Number(req.query.page) || 1,
  pageSize: Number(req.query.pageSize) || undefined,
  q: String(req.query.q || '').trim(),
  category: String(req.query.category || '').trim(),
  brand: String(req.query.brand || '').trim(),
  status: String(req.query.status || ''),
  quality: String(req.query.quality || ''),
  edited: String(req.query.edited || ''),
  sortKey: String(req.query.sortKey || ''),
  sortDir: String(req.query.sortDir || ''),
});

const readReviewParams = (req) => ({
  page: Number(req.query.page) || 1,
  pageSize: Number(req.query.pageSize) || undefined,
  q: String(req.query.q || '').trim(),
  product: String(req.query.product || '').trim(),
  user: String(req.query.user || '').trim(),
  rating: String(req.query.rating || ''),
  status: String(req.query.status || ''),
  photo: String(req.query.photo || ''),
  reply: String(req.query.reply || ''),
  sortKey: String(req.query.sortKey || ''),
  sortDir: String(req.query.sortDir || ''),
});

const readBenefitParams = (req) => ({
  page: Number(req.query.page) || 1,
  pageSize: Number(req.query.pageSize) || undefined,
  q: String(req.query.q || '').trim(),
  category: String(req.query.category || '').trim(),
  brand: String(req.query.brand || '').trim(),
  status: String(req.query.status || ''),
  quality: String(req.query.quality || ''),
  edited: String(req.query.edited || ''),
  sortKey: String(req.query.sortKey || ''),
  sortDir: String(req.query.sortDir || ''),
});

const readLinkParams = (req) => ({
  page: Number(req.query.page) || 1,
  pageSize: Number(req.query.pageSize) || undefined,
  q: String(req.query.q || '').trim(),
  sortKey: String(req.query.sortKey || ''),
  sortDir: String(req.query.sortDir || ''),
});

// Hisobotlar ro'yxati + umumiy ko'rsatkichlar + filtr qiymatlari.
// Sahifa ochilganda bitta so'rov yetarli bo'lsin uchun birga qaytariladi.
router.get('/api/analytics', analytics(async () => {
  const [schema, kpi, f] = await Promise.all([discover(), overview(), facets()]);
  return {
    // `where` va `sort` — server ichki mantiqi, brauzerga yuborilmaydi
    reports: REPORTS.map(({ where, sort, group, ...r }) => ({ ...r, grouped: !!group })),
    overview: kpi,
    facets: f,
    schema,
  };
}));

// Bitta hisobot — sahifalangan jadval
router.get('/api/analytics/report/:id', analytics(async (req) =>
  ({ data: await runReport(req.params.id, readParams(req)) })));

// Bitta mahsulotning to'liq ma'lumoti — jadval qatoriga bosilganda ochiladigan
// modal uchun. Jadvalda 10 ta ustun sig'adi, bu yerda esa mahsulot hujjatining
// o'zi (tavsif, variantlar, rasmlar) va ko'rsatkichlarning kelib chiqishi
// (buyurtmalar, kunlik sotuv, sharhlar) qaytariladi.
router.get('/api/analytics/product/:id', analytics(async (req) =>
  ({ product: await productDetail(String(req.params.id)) })));

// Baza tuzilishi: kolleksiyalar, maydonlar, to'ldirilganlik foizi
router.get('/api/analytics/schema', analytics(async (req) => {
  if (req.query.fresh === '1') resetSchema();
  return { schema: await discover({ fresh: req.query.fresh === '1' }) };
}));

// CSV eksport — joriy hisobot va filtrlar bo'yicha
router.get('/api/analytics/export', async (req, res) => {
  try {
    const id = String(req.query.report || 'all');
    const csv = await reportCsv(id, readParams(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition',
      `attachment; filename="analitika-${id}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (e) {
    res.status(503).json({ ok: false, error: e.message.slice(0, 300) });
  }
});

router.post('/api/analytics/refresh', (_req, res) => {
  clearAnalyticsCache(); resetSchema();
  res.json({ ok: true });
});

// ── Sharhlar (do'kon bazasidagi `comments`) ───────────────────────
//
// O'qish analitika bilan bir xil: baza yetib bormasa 503 va tushunarli
// sabab. YOZISH esa faqat bitta manzilda — POST /api/reviews.

// Ro'yxat + KPI + filtr qiymatlari. Sahifa ochilganda bitta so'rov yetsin.
router.get('/api/reviews', analytics(async (req) => {
  const [data, overview, facets] = await Promise.all([
    listReviews(readReviewParams(req)),
    reviewOverview(),
    reviewFacets(),
  ]);
  return { data, overview, facets };
}));

// Yangi sharh yozishdagi tanlagichlar. Ro'yxatlar katta (851 mahsulot,
// 626 mijoz), shuning uchun brauzerga tashilmaydi — yozilgan matn
// bo'yicha shu yerda qidiriladi.
router.get('/api/reviews/products', analytics(async (req) =>
  ({ items: await searchProducts(req.query.q, Number(req.query.limit) || 20) })));

router.get('/api/reviews/users', analytics(async (req) =>
  ({ items: await searchUsers(req.query.q, Number(req.query.limit) || 20) })));

// ── Yangi mijoz ──────────────────────────────────────────────────
//
// Sharh muallifi bazada bo'lishi SHART (sharhda faqat `user_id` havolasi
// bor). Telefon yoki Telegram orqali xarid qilgan mijozning ilovada hisobi
// bo'lmasligi mumkin — shu marshrut o'sha yozuvni yaratadi.
//
// Yozuv ATAYLAB kirib bo'lmaydigan: parolsiz, seanssiz, `role` doim "user".
// 409 — raqam band; javobda mavjud mijoz qaytariladi, panel o'shani tanlaydi.
router.post('/api/reviews/users', express.json({ limit: '9mb' }), async (req, res) => {
  try {
    res.json({ ok: true, user: await createCustomer(req.body || {}) });
  } catch (e) {
    const exists = e.code === 'exists';
    console.error('[mijoz] xato:', e.message);
    res.status(exists ? 409 : 400)
      .json({ ok: false, error: e.message, code: e.code || null, user: e.user || null });
  }
});

// ── Sharh qo'shish — tizimdagi YAGONA yozuv nuqtasi ──────────────
//
// Tana chegarasi katta: rasm shu yerda `data:` satri sifatida keladi
// (5 MB rasm base64 da ~6.7 MB bo'ladi).
//
// Xato kodlari ajratilgan, chunki ular BOSHQA narsani bildiradi:
//   400 — kiritilgan ma'lumot noto'g'ri (matn bo'sh, yulduzcha yo'q)
//   409 — bu mijoz bu mahsulotga allaqachon sharh yozgan (`force` bilan o'tadi)
//   503 — bazaga yetib bo'lmadi
router.post('/api/reviews', express.json({ limit: '9mb' }), async (req, res) => {
  try {
    res.json({ ok: true, review: await createReview(req.body || {}) });
  } catch (e) {
    const dup = e.code === 'duplicate';
    const down = /ulan|timed out|ECONNREFUSED|topilmadi.*server/i.test(e.message) && !dup;
    console.error('[sharh] xato:', e.message);
    res.status(dup ? 409 : down ? 503 : 400)
      .json({ ok: false, error: e.message, code: e.code || null });
  }
});

router.post('/api/reviews/refresh', (_req, res) => { clearReviewsCache(); res.json({ ok: true }); });

// ── Reyting hisoblagichini butun baza bo'yicha moslash ───────────
//
// Do'kon sharhlar sonini `products.rating_count` dan oladi, `comments` dan
// emas. Yangi sharh qo'shilganda u avtomatik moslanadi; bu marshrut esa
// ORQAGA QARAB tuzatadi — ilgari qo'shilgan, sanalmay qolgan sharhlarni
// hamda o'chirilgan sharhdan qolgan qoldiqni.
//
// Ko'p hujjatga tegadi, shuning uchun AVTOMATIK emas — foydalanuvchi
// tugma bilan boshlaydi.
//
//   ?dry=1    — faqat farqni ko'rsatadi, bazaga yozmaydi
//   ?prune=1  — sharhsiz qolgan hisoblagichni ham nolga tushiradi
//               (do'kon vitrinasidan reyting yo'qoladi — ataylab alohida)
router.post('/api/reviews/rating-sync', analytics(async (req) =>
  ({ result: await syncAllRatings({
    dryRun: req.query.dry === '1',
    prune: req.query.prune === '1',
  }) })));

// ── Izohlar moderatsiyasi (`comments`: tasdiqlash, javob, rad etish) ──
//
// Do'kon adminkasidagi uchta amalning nusxasi — src/moderation.js ga
// qarang. Xato kodlari:
//   400 — kiritilgan ma'lumot noto'g'ri (javob bo'sh, juda uzun)
//   404 — izoh bazada yo'q (shu orada o'chirilgan)
//   409 — holat allaqachon shunday (ikki kishi bir vaqtda bosdi)
//   503 — bazaga yetib bo'lmadi
const moderation = (handler) => async (req, res) => {
  try {
    res.json({ ok: true, ...(await handler(req)) });
  } catch (e) {
    const down = !e.status && /ulan|timed out|ECONNREFUSED|server selection/i.test(e.message);
    console.error('[izoh] xato:', e.message);
    res.status(e.status || (down ? 503 : 400))
      .json({ ok: false, error: e.message.slice(0, 300), code: e.code || null });
  }
};

router.get('/api/moderation', analytics(async (req) =>
  listModeration({ ...readReviewParams(req), tab: String(req.query.tab || '') })));
// Yon menyudagi belgi uchun — faqat kutayotganlar soni (kesh snapshot'idan).
router.get('/api/moderation/count', analytics(async () => {
  const rows = await reviewRows();
  return { wait: rows.filter((r) => r.status === 'wait').length };
}));
router.get('/api/moderation/removed', (_req, res) => res.json({ ok: true, rows: removedRows() }));
router.get('/api/moderation/log', (req, res) =>
  res.json({ ok: true, rows: moderationLog(Math.min(Number(req.query.limit) || 50, 500)) }));

router.post('/api/moderation/:id/approve', moderation((req) =>
  approveComment(req.params.id, req.session)));
router.post('/api/moderation/:id/reply', express.json({ limit: '32kb' }), moderation((req) =>
  replyComment(req.params.id, req.body?.reply, req.session)));
router.post('/api/moderation/:id/reply/remove', moderation((req) =>
  removeReply(req.params.id, req.session)));
router.post('/api/moderation/:id/reject', express.json({ limit: '8kb' }), moderation((req) =>
  rejectComment(req.params.id, req.body?.reason, req.session)));
router.post('/api/moderation/:id/restore', moderation((req) =>
  restoreComment(req.params.id, req.session)));

// ── Kalit so'zlar (products.searchKeywords) ───────────────────────
//
// Bu tizimda mavjud hujjatni O'ZGARTIRADIGAN yagona bo'lim. Yozuv eshigi
// faqat `searchKeywords` maydoniga va bitta `_id` ga qaratilgan —
// src/mongo.js dagi `keywordsWriter` ga qarang.

router.get('/api/keywords', analytics(async (req) => {
  const [data, overview, facets, cloud] = await Promise.all([
    listKeywords(readKeywordParams(req)),
    keywordOverview(),
    keywordFacets(),
    keywordCloud(60),
  ]);
  return { data, overview, facets, cloud };
}));

// Keshni tozalash. Bu `/:id` dan OLDIN turishi SHART: Express marshrutlarni
// tartib bo'yicha sinaydi va `/api/keywords/refresh` ham `/api/keywords/:id`
// naqshiga tushadi. Pastda tursa, "Yangilash" tugmasi mahsulot saqlashga
// urinib, `id = "refresh"` bilan 400 qaytarardi.
router.post('/api/keywords/refresh', (_req, res) => { clearKeywordsCache(); res.json({ ok: true }); });

// Bitta mahsulot — tahrirlash oynasi uchun (nomi, tavsifi, rasmi, kalit so'zlari)
router.get('/api/keywords/:id', analytics(async (req) =>
  ({ product: await keywordDetail(String(req.params.id)) })));

// Saqlash. 400 — kiritilgan ma'lumot noto'g'ri; 503 — bazaga yetib bo'lmadi.
router.post('/api/keywords/:id', express.json({ limit: '64kb' }), async (req, res) => {
  try {
    const result = await saveKeywords(String(req.params.id), req.body?.keywords);
    res.json({ ok: true, ...result });
  } catch (e) {
    const down = /ulan|timed out|ECONNREFUSED/i.test(e.message);
    console.error('[kalit] xato:', e.message);
    res.status(down ? 503 : 400).json({ ok: false, error: e.message });
  }
});

// Oxirgi tahrirni bekor qilish — jurnaldagi oldingi qiymat qaytariladi
router.post('/api/keywords/:id/revert', async (req, res) => {
  try {
    res.json({ ok: true, ...(await revertKeywords(String(req.params.id))) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});


// ── AI: kalit so'zlarni yozdirish ─────────────────────────────────
//
// Ish tartibi ATAYLAB uch qadamli:
//   1) promptni saqlash        POST /api/keywords/ai/prompt
//   2) natijani OLDIN ko'rish  GET  /api/keywords/ai/stream   (SSE)
//   3) tanlanganini saqlash    POST /api/keywords/ai/apply
//
// Nega darhol saqlanmaydi: prompt sinab-tuzatib yoziladi, yomon prompt esa
// bir yugurishda 124 ta mahsulotni buzib qo'yardi. 2-qadam bazaga tegmaydi.

// Promptni o'qish/saqlash (kategoriya bo'yicha)
router.get('/api/keywords/ai/prompt', (req, res) => {
  const cat = String(req.query.category || '');
  res.json({ ok: true, ...getPrompt(cat), sampleText: SAMPLE_PROMPT, prompted: promptedCategories() });
});

router.post('/api/keywords/ai/prompt', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const cat = String(req.body?.category || '');
    res.json({ ok: true, ...savePrompt(cat, req.body?.prompt) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ── AI TEGMAYDIGAN kategoriyalar ─────────────────────────────────
//
// «Barcha kategoriyalar» yugurtirilganda ba'zi kategoriyalar chetlab
// o'tilishi kerak (kalit so'zlari qo'lda, puxta yozilgan). Ro'yxat DISKDA
// saqlanadi — brauzerda tursa, sahifa yangilanganda yo'qolib, himoya
// sezilmasdan ishlamay qolardi.
router.get('/api/keywords/ai/skip', (_req, res) => res.json({ ok: true, ...skipMeta() }));

router.post('/api/keywords/ai/skip', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const categories = saveSkip(req.body?.categories ?? []);
    console.log(`[kalit-ai] chetlangan kategoriyalar: ${categories.length} ta`);
    res.json({ ok: true, ...skipMeta() });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// Nechta mahsulot qamrab olinadi — yugurishdan OLDIN ko'rsatiladi
router.get('/api/keywords/ai/preview', analytics(async (req) => {
  const { items, skipped } = await keywordCandidates({
    category: String(req.query.category || ''),
    only: String(req.query.only || 'all'),
    limit: Number(req.query.limit) || 0,
  });
  return {
    count: items.length,
    // Nechta mahsulot chetlab o'tilgani ochiq ko'rsatiladi — "kutganimdan
    // kam chiqdi" degan savol paydo bo'lmasin.
    skipped,
    skipCategories: getSkip().length,
    batches: Math.ceil(items.length / CONFIG.ai.keywordBatch) || 0,
    batchSize: CONFIG.ai.keywordBatch,
    models: CONFIG.ai.keywordModels,
    sample: items.slice(0, 5).map((p) => ({ id: p._id, title: p.title, count: p.count })),
  };
}));

// Yaratish — OQIM bilan. Chuqur model sekin (partiyasiga ~20-60 s), shuning
// uchun natija partiyama-partiya keladi va darhol ekranda ko'rinadi.
router.get('/api/keywords/ai/stream', async (req, res) => {
  const category = String(req.query.category || '');
  const only = String(req.query.only || 'all');
  const limit = Number(req.query.limit) || 0;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 15000);

  // Foydalanuvchi oynani yopsa ish TO'XTAYDI — bekorga token sarflanmasin
  const ctrl = new AbortController();
  req.on('close', () => { ctrl.abort(); clearInterval(ping); });

  try {
    const { prompt } = getPrompt(category);
    const { items, skipped } = await keywordCandidates({ category, only, limit });
    if (!items.length) {
      throw new Error(skipped
        ? `Bu shartlarga mos mahsulot yo'q (${skipped} tasi chetlangan kategoriyada)`
        : 'Bu shartlarga mos mahsulot yo\'q');
    }

    send('start', {
      count: items.length,
      skipped,
      batches: Math.ceil(items.length / CONFIG.ai.keywordBatch),
      models: CONFIG.ai.keywordModels,
    });

    const stats = await generateKeywords(items, prompt, {
      signal: ctrl.signal,
      onBatch: (b) => { if (!ctrl.signal.aborted) send('batch', b); },
    });

    if (!ctrl.signal.aborted) send('done', { stats });
  } catch (e) {
    console.error('[kalit-ai]', e.message);
    if (!ctrl.signal.aborted) send('fail', { error: e.message.slice(0, 300) });
  } finally {
    clearInterval(ping);
    res.end();
  }
});

// Tanlangan natijalarni saqlash. Har biri alohida yoziladi va alohida
// hisobot beradi — bittasi yiqilsa qolganlari saqlanadi.
router.post('/api/keywords/ai/apply', express.json({ limit: '2mb' }), async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ ok: false, error: 'Saqlash uchun hech narsa yuborilmadi' });

  // ── Oxirgi to'siq ──
  //
  // Chetlangan kategoriya mahsuloti AI ga umuman yuborilmaydi, ya'ni bu
  // yerga yetib kelmasligi kerak. Tekshiruv baribir TAKRORLANADI: natijalar
  // ekranda turadi va foydalanuvchi yugurtirgandan KEYIN kategoriyani
  // chetlashi yoki eski natijali varaq ochiq qolishi mumkin. Himoya
  // ro'yxatga bog'liq bo'lgani uchun uni serverda, yozuvdan oldin
  // tekshirish shart.
  const blocked = await skippedProducts(items.map((it) => String(it.id)));

  const saved = [];
  const failed = [];
  const skipped = [];
  for (const it of items) {
    const id = String(it.id);
    if (blocked.has(id)) {
      skipped.push({ id, category: blocked.get(id) });
      continue;
    }
    try {
      const r = await saveKeywords(id, it.keywords);
      saved.push({ id: r.id, count: r.count, changed: r.changed });
    } catch (e) {
      failed.push({ id, error: e.message.slice(0, 160) });
    }
  }
  console.log(`[kalit-ai] saqlandi: ${saved.filter((s) => s.changed).length}, o'zgarmadi: ${saved.filter((s) => !s.changed).length}, chetlangan: ${skipped.length}, xato: ${failed.length}`);
  res.json({ ok: true, saved, failed, skipped });
});

// ── Afzalliklar (products.description) ────────────────────────────
//
// `description` NOMI CHALG'ITMASIN: bu uzun tavsif emas (u `about` da),
// balki mahsulot kartasidagi afzalliklar ro'yxati — har qatori bitta
// afzallik. Batafsil: `src/benefits.js`.
//
// Tuzilishi kalit so'zlar bo'limi bilan bir xil, chunki ish ham bir xil:
// jonli katalogdagi bitta matn maydonini qo'lda yoki AI bilan tuzatish.
// Farqi — bu matn MIJOZGA ko'rinadi, shuning uchun har qadamda ko'rib
// chiqish imkoni qoldirilgan.

router.get('/api/benefits', analytics(async (req) => {
  const [data, overview, facets, icons] = await Promise.all([
    listBenefits(readBenefitParams(req)),
    benefitOverview(),
    benefitFacets(),
    benefitIcons(24),
  ]);
  return { data, overview, facets, icons };
}));

// Keshni tozalash — `/:id` dan OLDIN (yuqoridagi kalit so'zlar bo'limidagi
// izohga qarang: naqsh to'qnashuvi).
router.post('/api/benefits/refresh', (_req, res) => { clearBenefitsCache(); res.json({ ok: true }); });

// ── Namuna: NOMDAN karta matnini yozdirish ────────────────────────
//
// Yuqoridagi ikki yo'ldan FARQI: bu yerda mahsulot bazada YO'Q. Kirish —
// faqat nom, chiqish — nom, afzalliklar va batafsil tavsif. Natija hech
// qayerga yozilmaydi: foydalanuvchi uni nusxalab, do'kon admin panelida
// yangi mahsulot yaratishda qo'yadi.
//
// Shu sababli bu yerda na `apply`, na `skip`, na jurnal bor — bazaga
// tegmaydigan yagona AI yo'li.
//
// MANZIL `/:id` DAN OLDIN turishi SHART: `sample` bitta bo'lak, ya'ni
// `/api/benefits/:id` uni mahsulot identifikatori deb ushlab qolardi
// (yuqoridagi `refresh` ham aynan shu sababdan shu yerda).
//
// NEGA OQIM (SSE), axir so'rov bitta-ku:
// javob 60 soniyagacha cho'ziladi (Google Search grounding + chuqur
// model), Cloudflare esa oddiy so'rovni ~100 soniyada uzadi. Oqimda
// har 15 soniyada `: ping` ketadi, ya'ni ulanish jim turmaydi.
router.get('/api/benefits/sample', async (req, res) => {
  const q = String(req.query.q || '').trim();
  // `web=0` — internetdan qidirmasdan, faqat model bilimidan. Tezroq va
  // arzonroq, lekin xususiyatlar taxminiy bo'ladi.
  const webSearch = req.query.web !== '0';

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 15000);

  let gone = false;
  req.on('close', () => { gone = true; clearInterval(ping); });

  try {
    if (!q) throw new Error('Mahsulot nomi yozilmadi');
    send('start', { query: q, webSearch, models: CONFIG.ai.sampleModels });

    const result = await generateSample(q, { webSearch });
    console.log(`[namuna] "${q}" -> ${result.meta.model} · ${result.meta.ms} ms · ${result.meta.tokens} token · ${result.confidence}`);
    if (!gone) send('done', result);
  } catch (e) {
    console.error('[namuna]', e.message);
    if (!gone) send('fail', { error: e.message.slice(0, 300) });
  } finally {
    clearInterval(ping);
    res.end();
  }
});


// Bitta mahsulot — tahrirlash oynasi uchun (nomi, rasmi, TO'LIQ tavsifi)
router.get('/api/benefits/:id', analytics(async (req) =>
  ({ product: await benefitDetail(String(req.params.id)) })));

// Saqlash. 400 — kiritilgan ma'lumot noto'g'ri; 503 — bazaga yetib bo'lmadi.
router.post('/api/benefits/:id', express.json({ limit: '64kb' }), async (req, res) => {
  try {
    const result = await saveBenefits(String(req.params.id), req.body?.benefits);
    res.json({ ok: true, ...result });
  } catch (e) {
    const down = /ulan|timed out|ECONNREFUSED/i.test(e.message);
    console.error('[afzallik] xato:', e.message);
    res.status(down ? 503 : 400).json({ ok: false, error: e.message });
  }
});

// Oxirgi tahrirni bekor qilish — jurnaldagi oldingi MATN aynan qaytariladi
router.post('/api/benefits/:id/revert', async (req, res) => {
  try {
    res.json({ ok: true, ...(await revertBenefits(String(req.params.id))) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});


// ── AI: afzalliklarni yozdirish ───────────────────────────────────
//
// Ish tartibi kalit so'zlardagi kabi ATAYLAB uch qadamli va o'rtadagi
// qadam bazaga tegmaydi:
//   1) promptni saqlash        POST /api/benefits/ai/prompt
//   2) natijani OLDIN ko'rish  GET  /api/benefits/ai/stream   (SSE)
//   3) tanlanganini saqlash    POST /api/benefits/ai/apply
//
// Bu yerda ko'rib chiqish qadami yanada muhim: afzallik matni mahsulot
// kartasida MIJOZGA ko'rinadi, ya'ni yomon prompt darhol vitrinaga
// chiqib ketardi.

router.get('/api/benefits/ai/prompt', (req, res) => {
  const cat = String(req.query.category || '');
  res.json({
    ok: true, ...getBenefitPrompt(cat),
    sampleText: BENEFIT_SAMPLE_PROMPT,
    prompted: benefitPromptedCategories(),
  });
});

router.post('/api/benefits/ai/prompt', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const cat = String(req.body?.category || '');
    res.json({ ok: true, ...saveBenefitPrompt(cat, req.body?.prompt) });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// AI TEGMAYDIGAN kategoriyalar — kalit so'zlarnikidan ALOHIDA ro'yxat
// (`src/benefitSkip.js` dagi izohga qarang).
router.get('/api/benefits/ai/skip', (_req, res) => res.json({ ok: true, ...benefitSkipMeta() }));

router.post('/api/benefits/ai/skip', express.json({ limit: '32kb' }), (req, res) => {
  try {
    const categories = saveBenefitSkip(req.body?.categories ?? []);
    console.log(`[afzallik-ai] chetlangan kategoriyalar: ${categories.length} ta`);
    res.json({ ok: true, ...benefitSkipMeta() });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// Nechta mahsulot qamrab olinadi — yugurishdan OLDIN ko'rsatiladi
router.get('/api/benefits/ai/preview', analytics(async (req) => {
  const { items, skipped } = await benefitCandidates({
    category: String(req.query.category || ''),
    only: String(req.query.only || 'all'),
    limit: Number(req.query.limit) || 0,
  });
  return {
    count: items.length,
    skipped,
    skipCategories: getBenefitSkip().length,
    batches: Math.ceil(items.length / CONFIG.ai.benefitBatch) || 0,
    batchSize: CONFIG.ai.benefitBatch,
    models: CONFIG.ai.benefitModels,
    sample: items.slice(0, 5).map((p) => ({ id: p._id, title: p.title, count: p.count })),
  };
}));

// Yaratish — OQIM bilan. Chuqur model sekin, shuning uchun natija
// partiyama-partiya keladi va darhol ekranda ko'rinadi.
router.get('/api/benefits/ai/stream', async (req, res) => {
  const category = String(req.query.category || '');
  const only = String(req.query.only || 'all');
  const limit = Number(req.query.limit) || 0;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 15000);

  // Foydalanuvchi oynani yopsa ish TO'XTAYDI — bekorga token sarflanmasin
  const ctrl = new AbortController();
  req.on('close', () => { ctrl.abort(); clearInterval(ping); });

  try {
    const { prompt } = getBenefitPrompt(category);
    const { items, skipped } = await benefitCandidates({ category, only, limit });
    if (!items.length) {
      throw new Error(skipped
        ? `Bu shartlarga mos mahsulot yo'q (${skipped} tasi chetlangan kategoriyada)`
        : 'Bu shartlarga mos mahsulot yo\'q');
    }

    send('start', {
      count: items.length,
      skipped,
      batches: Math.ceil(items.length / CONFIG.ai.benefitBatch),
      models: CONFIG.ai.benefitModels,
    });

    const stats = await generateBenefits(items, prompt, {
      signal: ctrl.signal,
      onBatch: (b) => { if (!ctrl.signal.aborted) send('batch', b); },
    });

    if (!ctrl.signal.aborted) send('done', { stats });
  } catch (e) {
    console.error('[afzallik-ai]', e.message);
    if (!ctrl.signal.aborted) send('fail', { error: e.message.slice(0, 300) });
  } finally {
    clearInterval(ping);
    res.end();
  }
});

// Tanlangan natijalarni saqlash. Har biri alohida yoziladi va alohida
// hisobot beradi — bittasi yiqilsa qolganlari saqlanadi.
router.post('/api/benefits/ai/apply', express.json({ limit: '2mb' }), async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (!items.length) return res.status(400).json({ ok: false, error: 'Saqlash uchun hech narsa yuborilmadi' });

  // ── Oxirgi to'siq ──
  //
  // Chetlangan kategoriya mahsuloti AI ga umuman yuborilmaydi, ya'ni bu
  // yerga yetib kelmasligi kerak. Tekshiruv baribir TAKRORLANADI:
  // natijalar ekranda turadi va foydalanuvchi yugurtirgandan KEYIN
  // kategoriyani chetlashi yoki eski natijali varaq ochiq qolishi mumkin.
  const blocked = await skippedBenefitProducts(items.map((it) => String(it.id)));

  const saved = [];
  const failed = [];
  const skipped = [];
  for (const it of items) {
    const id = String(it.id);
    if (blocked.has(id)) {
      skipped.push({ id, category: blocked.get(id) });
      continue;
    }
    try {
      const r = await saveBenefits(id, it.benefits);
      saved.push({ id: r.id, count: r.count, changed: r.changed });
    } catch (e) {
      failed.push({ id, error: e.message.slice(0, 160) });
    }
  }
  console.log(`[afzallik-ai] saqlandi: ${saved.filter((s) => s.changed).length}, o'zgarmadi: ${saved.filter((s) => !s.changed).length}, chetlangan: ${skipped.length}, xato: ${failed.length}`);
  res.json({ ok: true, saved, failed, skipped });
});

// ── Linklar: kuzatuv havolalari statistikasi (MySQL `getter`) ─────
//
// `getter` bazasidagi `refs` jadvali — har bir kuzatuv havolasi va unga
// necha marta kirilgani. Jadvalni shu serverdagi PHP hisoblagichi
// to'ldiradi (`/var/www/connectuz.uz/getter/index.php?r=<nom>`), panel
// esa FAQAT O'QIYDI — qulf `src/getterDb.js` da.
//
// `analytics()` o'ramasi shu yerda ham ishlatiladi: u "bazaga yetib
// bo'lmadi" holatini 503 va TUSHUNARLI sabab qilib qaytaradi, ya'ni
// manba Mongo'mi yoki MySQL'mi — farqi yo'q.
//
// KPI va jadval bitta javobda: sahifa ochilganda bitta so'rov yetsin
// (analitika va sharhlar bo'limlaridagi kabi).
router.get('/api/links', analytics(async (req) => await linkStats(readLinkParams(req))));

// ── Yetkazib beruvchilar: hamkorlar tahlili va kartasi ────────────
//
// Hamkor = `locations` hujjati (mahsulotdagi `location`). Tahlil bazadan
// FAQAT O'QILADI; telefon, mas'ul shaxs kabi karta ma'lumotlari esa
// `.state/suppliers.json` da turadi — bazaga bironta yozuv yo'q
// (batafsil: src/suppliers.js).
router.get('/api/suppliers', analytics(async (req) =>
  await supplierStats({ fresh: req.query.fresh === '1' })));

router.post('/api/suppliers/refresh', (_req, res) => { refreshSuppliers(); res.json({ ok: true }); });

const supplierWrite = (fn) => async (req, res) => {
  try {
    res.json({ ok: true, ...(await fn(req)) });
  } catch (e) {
    const down = /ulan|timed out|ECONNREFUSED/i.test(e.message);
    console.error('[hamkor] xato:', e.message);
    res.status(down ? 503 : 400).json({ ok: false, error: e.message });
  }
};
// Noto'g'ri id — 400, baza yetib bormasa — 503 (`supplierWrite` shunday ajratadi)
router.get('/api/suppliers/:id', supplierWrite((req) => supplierDetail(String(req.params.id))));
router.post('/api/suppliers/:id', express.json({ limit: '32kb' }), supplierWrite((req) =>
  saveSupplier(String(req.params.id), req.body, req.session?.name || req.session?.login)));
router.post('/api/suppliers/:id/unmerge', supplierWrite((req) =>
  unmergeSupplier(String(req.params.id), req.session?.name || req.session?.login)));

// Kesh tozalanganda tashqi API ning surati ham tashlanadi — aks holda
// panelda "yangilandi" deb turib, tashqi API eski ro'yxatni berardi.
router.post('/api/cache/clear', (_req, res) => {
  cache.clear();
  clearProductsApiCache();
  refreshSuppliers();
  res.json({ ok: true });
});

// Qolgan barcha GET so'rovlari — React ilovasiga.
//
// `/api/`, `/assets/` va `/uploads/` ataylab chetlab o'tiladi: mavjud
// bo'lmagan API yo'li, yo'qolgan asset yoki o'chirilgan sharh rasmi HTML
// emas, halol 404 qaytarishi kerak. Sharh rasmini do'kon ilovasi ochadi —
// u yo'q bo'lsa index.html qaytishi eng chalkash natija bo'lardi.
// Tekshiruv `req.path` emas, `req.originalUrl` bo'yicha: router ikki
// manzilga (`/search` va `/`) mount qilingan, shuning uchun router ichidagi
// yo'l bir xil so'rov uchun ikki xil ko'rinadi.
const SKIP_SPA = /\/(?:api|assets|uploads)\//;
router.get(/.*/, (req, res, next) => (SKIP_SPA.test(req.originalUrl) ? next() : sendApp(req, res)));

// Nginx `/search` prefiksi bilan ham, prefiksisiz ham ishlasin
app.use(CONFIG.basePath, router);
app.use('/', router);

app.use((req, res) => res.status(404).json({ error: 'Topilmadi', path: req.path }));

// Kirish sozlamasi ishga tushishda tekshiriladi. Sir yo'q bo'lsa panel
// ATAYLAB ko'tarilmaydi: "kirish yoqilgan" deb turib, aslida hamma seans
// yaroqsiz bo'lgan holat eng yomoni — hech kim kira olmaydi, sabab esa
// noma'lum qoladi. Xato darhol va ochiq aytilsin.
const authCheck = authSelfCheck();
if (!authCheck.ok) {
  console.error('[narx-radar] ishga tushmadi — kirish sozlamasi to‘g‘rilanishi kerak');
  process.exit(1);
}

const server = app.listen(CONFIG.port, '127.0.0.1', () => {
  console.log(`[narx-radar] http://127.0.0.1:${CONFIG.port}${CONFIG.basePath}  (headless=${CONFIG.headless})`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log(`\n[narx-radar] ${sig} — to'xtatilmoqda...`);
    server.close();
    await Promise.all([closeBrowser(sig), closeMongo(), closeGetter()]);
    process.exit(0);
  });
}
