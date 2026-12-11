/**
 * Sozlamalar — bitta joyda.
 *
 * Qiymatlar `ecosystem.config.cjs` dagi `env` dan keladi. Bu yerdagilar —
 * zaxira: ishlab chiqish paytida PM2'siz `node server.js` deb ishga
 * tushirganda ham panel ko'tarilsin.
 *
 * ── BAZA TANLOVI — ENG MUHIM SOZLAMA ─────────────────────────────
 *
 * `MONGO_DB` sukut bo'yicha SINOV nusxasini ko'rsatadi, jonli bazani emas.
 * Sabab: bu panel jonli do'kon bazasiga YOZADI (bosqich, tasdiqlash, bekor
 * qilish + ombor qoldig'i). Sukut jonli baza bo'lganda, kimdir sozlamani
 * unutib `node server.js` deb qo'yishi bilan sinov kartalari haqiqiy
 * mijozlarga push yuborardi. Shuning uchun jonli bazaga o'tish ATAYLAB
 * qilinadigan harakat: `MONGO_DB=connect-store`.
 */

const bool = (v, def) => (v == null || v === '' ? def : v !== 'false');
const num = (v, def) => (Number(v) || def);

export const CONFIG = {
  port: num(process.env.PORT, 3500),

  // Nginx panelni shu prefiks ostida uzatadi. Frontend ham, cookie ham
  // shundan kelib chiqadi — prefiksni bitta joyda o'zgartirsa yetadi.
  basePath: (process.env.BASE_PATH || '/operator').replace(/\/+$/, ''),

  mongo: {
    uri: process.env.MONGO_URI
      || 'mongodb://admin:adm!nPaSS@204.168.251.7:27090/?authSource=admin',
    // Sukut — SINOV nusxasi. Yuqoridagi izohga qarang.
    db: process.env.MONGO_DB || 'connect-store-crm-test',
    // Jonli bazaning nomi: xizmat ishga tushganda qaysi bazada
    // ishlayotganini ekranga yozishi va ogohlantirishi uchun kerak.
    liveDbName: process.env.MONGO_LIVE_DB || 'connect-store',
  },

  /**
   * Tashqaridan ko'rinadigan MUTLAQ manzil.
   *
   * Support suhbatiga yuborilgan rasmning havolasi jonli do'kon bazasiga
   * yoziladi va uni MIJOZNING ILOVASI yuklaydi — ya'ni u nisbiy
   * (`/operator/uploads/...`) bo'lsa ishlamaydi. Shuning uchun havola shu
   * qiymat bilan mutlaq qilib yoziladi.
   */
  publicUrl: (process.env.PUBLIC_URL || 'https://connectuz.uz').replace(/\/+$/, ''),

  /**
   * Kuzatuv (Pochtalar) API'si.
   *
   * ── NEGA PROKSI ORQALI ────────────────────────────────────────
   *
   * Bu API JWT talab qilmaydi — uning o'rniga IP oq ro'yxati ostida
   * turadi va faqat SHU serverning manzilidan (46.62.164.207) javob
   * beradi. Ya'ni brauzer uni to'g'ridan-to'g'ri chaqira olmaydi:
   * operatorning IP'si boshqa va u 403 olardi.
   *
   * Shuning uchun panel so'rovni o'z backendiga yuboradi, backend esa
   * uni kuzatuv API'siga uzatadi.
   */
  tracking: {
    url: (process.env.TRACKING_URL || 'https://gateway.connectmobile.uz/api/tracking').replace(/\/+$/, ''),
    // Ixtiyoriy: API tomonida `TRACKING_API_KEY` yoqilgan bo'lsa,
    // `X-Api-Key` sarlavhasi ham talab qilinadi.
    apiKey: process.env.TRACKING_API_KEY || '',
    // Tashuvchi API'si sekin bo'lishi mumkin (`?live=true`), shuning
    // uchun muddat saxiy. Undan oshsa — aniq xato, cheksiz kutish emas.
    timeoutMs: num(process.env.TRACKING_TIMEOUT_MS, 25000),
  },

  /**
   * Mijozlar fikri — `client-feedback` so'rovnomasining MySQL bazasi.
   * Panel uni FAQAT O'QIYDI (`src/feedback.js`). `user` bo'sh bo'lsa
   * bo'lim "sozlanmagan" deb ko'rsatadi, xizmatning qolgani ishlayveradi.
   */
  feedback: {
    host: process.env.CF_DB_HOST || '127.0.0.1',
    port: num(process.env.CF_DB_PORT, 3306),
    database: process.env.CF_DB_NAME || 'client_feedback',
    user: process.env.CF_DB_USER || '',
    password: process.env.CF_DB_PASS || '',
    // `CF_DB_USER` bo'sh bo'lsa login/parol shu fayldan olinadi.
    phpConfig: process.env.CF_PHP_CONFIG || '/var/www/connectuz.uz/client-feedback/inc/config.php',
  },

  /**
   * «Izohga mos javob» — OpenRouter orqali AI qoralama (`src/ai-reply.js`).
   * Kalit FAQAT serverda: brauzerga, javobga va jurnalga chiqmaydi.
   */
  ai: {
    key: process.env.OPENROUTER_API_KEY || '',
    model: process.env.AI_MODEL || 'anthropic/claude-sonnet-5.5',
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 45000),
  },

  crm: {
    // Yakuniy ustunlar sukut bo'yicha shuncha soatlik oynani ko'rsatadi.
    // Sana filtri berilganda bu oyna ishlatilmaydi.
    finalWindowHours: num(process.env.CRM_FINAL_WINDOW_HOURS, 24),
    defaultLimit: num(process.env.CRM_DEFAULT_LIMIT, 50),
    maxLimit: num(process.env.CRM_MAX_LIMIT, 100),
  },

  // ── Panelga kirish ────────────────────────────────────────────
  // Parol bu yerda saqlanmaydi: `vazifa` ichki tizimi tekshiradi
  // (`src/auth.js`). Naqsh `search` paneli bilan bir xil — bir xodim
  // bitta login bilan ikkala panelga ham kiradi.
  auth: {
    enabled: bool(process.env.AUTH_ENABLED, true),
    secret: process.env.AUTH_SECRET || '',
    cookie: process.env.AUTH_COOKIE || 'oper_sid',
    // Cookie faqat shu prefiksga yuboriladi — domendagi boshqa ilovalar
    // (`/search`, `/vazifa`) uni umuman ko'rmaydi.
    cookiePath: process.env.AUTH_COOKIE_PATH || process.env.BASE_PATH || '/operator',
    secure: bool(process.env.AUTH_SECURE, true),
    ttlMs: num(process.env.AUTH_TTL_MS, 7 * 24 * 60 * 60 * 1000),
    vazifa: {
      url: (process.env.VAZIFA_URL || 'http://127.0.0.1:3400').replace(/\/+$/, ''),
      // AYNAN vazifa `.env` dagi `PORTAL_SECRET` bilan bir xil bo'lishi shart.
      secret: process.env.VAZIFA_PORTAL_SECRET || '',
      timeoutMs: num(process.env.VAZIFA_TIMEOUT_MS, 8000),
    },
  },
};

/** Jonli bazada ishlayapmizmi? Yozuvlar oldidan ogohlantirish uchun. */
export const isLiveDb = () => CONFIG.mongo.db === CONFIG.mongo.liveDbName;
