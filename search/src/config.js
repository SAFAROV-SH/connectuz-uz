// Markaziy sozlamalar. Hammasi ENV orqali override qilinadi.
export const CONFIG = {
  port: Number(process.env.PORT || 3300),
  basePath: process.env.BASE_PATH || '/search',

  // Brauzer
  headless: process.env.HEADLESS === 'true',      // Uzum uchun MAJBURIY false (xvfb ostida)
  navTimeout: Number(process.env.NAV_TIMEOUT || 60000),
  // Brauzer ishlatilmasa yopiladi. Qayta ochish qimmat: Uzum captcha'ni
  // boshidan o'tkazadi (~13 s), shuning uchun oyna uzunroq ushlab turiladi.
  browserIdleMs: Number(process.env.BROWSER_IDLE_MS || 30 * 60 * 1000),
  // Saqlangan captcha cookie'larining amal qilish muddati
  stateTtlMs: Number(process.env.STATE_TTL_MS || 12 * 60 * 60 * 1000),
  maxPagesParallel: Number(process.env.MAX_PAGES || 2),   // RAM cheklangan — 2 dan oshirmaymiz

  // Rasmlarni yuklamaslik sahifani sezilarli tezlashtiradi. Rasm MANZILLARI
  // baribir HTML/GraphQL ichida qoladi, faqat fayllar yuklab olinmaydi.
  blockImages: (process.env.BLOCK_IMAGES ?? 'uzum,yandex').split(',').map((s) => s.trim()).filter(Boolean),

  // Kesh
  cacheTtlMs: Number(process.env.CACHE_TTL_MS || 15 * 60 * 1000),  // 15 daqiqa
  cacheMax: Number(process.env.CACHE_MAX || 300),

  // Har bir manba uchun so'rovlar orasidagi minimal interval (rate-limit himoyasi)
  throttleMs: Number(process.env.THROTTLE_MS || 1500),

  // Natijalar
  limitPerSource: Number(process.env.LIMIT_PER_SOURCE || 24),

  // Sotuv soni. Uzum uni faqat mahsulot sahifasida ko'rsatadi, shuning uchun
  // qidiruvdan keyin qo'shimcha bosqich kerak (brauzer kontekstidan fetch —
  // 24 ta mahsulot ~2 soniya). Sekinlashtirsa ENRICH_SOLD=false bilan o'chiriladi.
  enrichSold: process.env.ENRICH_SOLD !== 'false',
  soldConcurrency: Number(process.env.SOLD_CONCURRENCY || 12),

  // Asaxiy geo-blok chetlab o'tish (server IP'si Cloudflare tomonidan bloklangan)
  jinaKey: process.env.JINA_API_KEY || '',        // ixtiyoriy: limitni oshiradi
  httpProxy: process.env.SCRAPE_PROXY || '',      // ixtiyoriy: o'z proxy'ingiz (eng ishonchli yo'l)

  // ── AI mos kelish filtri (kie.ai) ───────────────────────────────
  // Marketplace qidiruvlari so'rovga aloqasiz mahsulot qaytaradi ("telefon
  // uchun cooler" -> kitoblar). Natijalar avval BARCHASI ko'rsatiladi, keyin
  // AI har bir nomni so'ralgan mahsulotga tegishlimi deb baholaydi va
  // tegishli bo'lmaganlari olib tashlanadi.
  ai: {
    enabled: process.env.AI_FILTER !== 'false',
    key: process.env.KIE_API_KEY || '3fb935db58eaee5ae3175df8e8b3c9b4',
    base: process.env.KIE_BASE_URL || 'https://api.kie.ai',
    // kie.ai manzili model nomini o'z ichiga oladi:
    //   https://api.kie.ai/<model>/v1/chat/completions
    // Model tanlovi: gemini-3-flash — ko'p tilli (o'zbek/rus/ingliz nomlarni
    // biladi), mahsulot toifalarini yaxshi ajratadi, arzon va tez.
    // Modellar navbati: birinchisi ishlamasa (limit, nosozlik, kechikish)
    // ikkinchisiga o'tiladi. 401 esa kalit xatosi — unda zaxira yordam bermaydi.
    models: (process.env.KIE_MODELS || process.env.KIE_MODEL || 'gemini-3-flash,gpt-5-2')
      .split(',').map((m) => m.trim()).filter(Boolean),
    modelId: process.env.KIE_MODEL_ID || '',      // so'rov tanasidagi `model` (bo'sh bo'lsa = model nomi)
    url: process.env.KIE_URL || '',               // to'liq manzilni qo'lda berish (ixtiyoriy)
    // Google Search grounding — faqat "mahsulot profili" so'rovida (har bir
    // qidiruv uchun 1 marta, 24 soat keshlanadi). Sukut bo'yicha o'chirilgan:
    // token sarfini oshiradi, model bilimining o'zi odatda yetarli.
    webSearch: process.env.KIE_WEB_SEARCH === 'true',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 25000),
    // Bitta so'rovdagi mahsulot nomi soni. 40 da model uzun ro'yxatda chalg'ib,
    // ba'zi qatorlarni tushirib qoldirardi; 20 da javob barqaror va har bir
    // batch alohida parallel ketgani uchun tezlik deyarli o'zgarmaydi.
    batchSize: Number(process.env.AI_BATCH || 20),
    // Olib tashlash qarorini ikkinchi so'rov bilan tasdiqlash. Model javobi
    // har safar bir xil emas; kerakli mahsulotni yo'qotish esa ortiqchasini
    // qoldirishdan og'irroq xato. `false` — bitta so'rov tejaladi, lekin
    // tasodifiy yo'qotish xavfi ortadi.
    confirmDrops: process.env.AI_CONFIRM !== 'false',
    // Nomni qisqartirish (token tejash). 80 belgi ba'zi uzun nomlarda aynan
    // farqlovchi qismni (model raqami, "uchun" so'zi) kesib tashlardi.
    titleChars: Number(process.env.AI_TITLE_CHARS || 110),
    profileTtlMs: Number(process.env.AI_PROFILE_TTL_MS || 24 * 60 * 60 * 1000),
    verdictTtlMs: Number(process.env.AI_VERDICT_TTL_MS || 12 * 60 * 60 * 1000),
    verdictMax: Number(process.env.AI_VERDICT_MAX || 5000),

    // ── Kalit so'z yaratish — ALOHIDA, chuqurroq modellar ─────────
    //
    // Mos kelish filtri tez va arzon model bilan ishlaydi: u faqat "ha/yo'q"
    // deydi. Kalit so'z yozish esa boshqa vazifa — xaridor qanday so'z bilan
    // qidirishini o'ylab topish kerak, ya'ni model mahsulotni TUSHUNISHI
    // shart. Shuning uchun bu yerda eng kuchli modellar turadi.
    //
    // kie.ai da mavjudligi tekshirilgan: gpt-5-2, gemini-3-pro,
    // gemini-3-flash. Claude modellari qo'llab-quvvatlanmaydi (422).
    keywordModels: (process.env.KIE_KEYWORD_MODELS || 'gpt-5-2,gemini-3-pro')
      .split(',').map((m) => m.trim()).filter(Boolean),
    // Bitta so'rovdagi mahsulotlar soni. 10 da javob barqaror va token sarfi
    // o'rtacha: ~1700 token (kirish ~1150 + chiqish ~550). Kattaroq partiyada
    // model oxirgi mahsulotlarga yuzaki yondashadi.
    keywordBatch: Number(process.env.AI_KEYWORD_BATCH || 10),
    keywordMaxTokens: Number(process.env.AI_KEYWORD_MAX_TOKENS || 1800),
    // Tavsifdan olinadigan belgilar. Aynan tavsifda model raqami, material
    // va ulagich turi bo'ladi — kalit so'z uchun eng qimmatli ma'lumot.
    keywordDescChars: Number(process.env.AI_KEYWORD_DESC || 220),
    // Chuqur modellar sekin: "ok" so'roviga ham ~9 s. Partiya uchun keng oyna.
    keywordTimeoutMs: Number(process.env.AI_KEYWORD_TIMEOUT_MS || 120000),
    // Bitta mahsulotga nechta kalit so'z so'raladi
    keywordMin: Number(process.env.AI_KEYWORD_MIN || 8),
    keywordMax: Number(process.env.AI_KEYWORD_MAX || 16),

    // ── Afzallik yozish — ALOHIDA sozlamalar ─────────────────────
    //
    // Kalit so'z qisqa va texnik, afzallik esa MIJOZGA ko'rinadigan
    // jumla. Model mahsulot nima qila olishini tushunishi kerak,
    // shuning uchun:
    //
    //   · tavsifdan ancha ko'proq belgi yuboriladi (220 -> 700);
    //   · partiya kichikroq (10 -> 6), chunki javob uzunroq;
    //   · chiqish chegarasi kengroq.
    //
    // Bitta so'rov ~2600 token (kirish ~1700 + chiqish ~900),
    // ya'ni mahsulotiga ~430 token.
    benefitModels: (process.env.KIE_BENEFIT_MODELS || 'gpt-5-2,gemini-3-pro')
      .split(',').map((m) => m.trim()).filter(Boolean),
    benefitBatch: Number(process.env.AI_BENEFIT_BATCH || 6),
    benefitMaxTokens: Number(process.env.AI_BENEFIT_MAX_TOKENS || 2600),
    // Manba `about` (to'liq tavsif). Afzallik uchun material, quvvat va
    // moslik kerak — ular tavsifning o'rtasida ham uchraydi, shuning
    // uchun oyna keng.
    benefitDescChars: Number(process.env.AI_BENEFIT_DESC || 700),
    benefitTimeoutMs: Number(process.env.AI_BENEFIT_TIMEOUT_MS || 120000),
    // Bitta mahsulotga nechta afzallik so'raladi. Bazadagi eng keng
    // tarqalgani 5 va 6 ta (616 mahsulot) — shundan olingan.
    benefitMin: Number(process.env.AI_BENEFIT_MIN || 5),
    benefitMax: Number(process.env.AI_BENEFIT_MAX || 6),

    // ── Namuna: NOMDAN karta matnini yozish ──────────────────────
    //
    // Afzallik va kalit so'z bazadagi mahsulot ustida ishlaydi — ularda
    // `about` bor, ya'ni modelga ishonchli manba beriladi. Bu yerda esa
    // KIRISH faqat nom: «Hk-5 Pro» dan boshqa hech narsa yo'q.
    //
    // Shuning uchun uchta farq bor va uchalasi ham qimmatroq:
    //
    //   · Google Search grounding YOQILGAN (tizimda yagona joy). Modelning
    //     o'z bilimi bilan yozilgan xususiyat vitrinaga chiqib ketardi —
    //     bu yerda so'rov bittayu-bitta, aniqlik esa hammasidan muhim.
    //   · chiqish chegarasi keng: bitta so'rovda nom + 6 ta afzallik +
    //     ~1400 belgilik tavsif so'raladi (~3 500 token).
    //   · oyna uzun: qidiruv bilan javob 60 soniyagacha cho'ziladi.
    sampleModels: (process.env.KIE_SAMPLE_MODELS || 'gpt-5-2,gemini-3-pro')
      .split(',').map((m) => m.trim()).filter(Boolean),
    sampleMaxTokens: Number(process.env.AI_SAMPLE_MAX_TOKENS || 3500),
    sampleTimeoutMs: Number(process.env.AI_SAMPLE_TIMEOUT_MS || 180000),
    // Internetdan tekshirish. `false` — model faqat o'z bilimidan yozadi:
    // tezroq va arzonroq, lekin xususiyatlar taxminiy bo'lib qoladi.
    sampleWebSearch: process.env.AI_SAMPLE_WEB_SEARCH !== 'false',
    // Kiritiladigan nom uzunligi. Nom — bir necha so'z; undan uzuni
    // tavsif nusxasi degani va so'rovni behuda qimmatlashtiradi.
    sampleQueryMax: Number(process.env.AI_SAMPLE_QUERY_MAX || 200),
    // Natija chegaralari — 599 ta sifatli mahsulotdan o'lchangan:
    // nom p10 40, median 62, p90 84 belgi; tavsif median 1411 belgi.
    sampleTitleMin: Number(process.env.AI_SAMPLE_TITLE_MIN || 30),
    sampleTitleMax: Number(process.env.AI_SAMPLE_TITLE_MAX || 110),
    sampleAboutMin: Number(process.env.AI_SAMPLE_ABOUT_MIN || 600),
  },

  // ── Do'kon bazasi (MongoDB) — analitika bo'limi uchun ───────────
  // Baza BOSHQA serverda va faqat o'sha serverning localhost'iga ochiq,
  // shuning uchun unga SSH tunnel orqali kiriladi:
  //   ssh -f -N -L 27090:127.0.0.1:27090 <user>@<server>
  //
  // Ulanish satri ATAYLAB shu faylda emas — u parol saqlaydi va ecosystem
  // config'da (MONGO_URI) turadi. Bo'sh bo'lsa analitika bo'limi o'chadi,
  // qolgan tizim odatdagidek ishlaydi.
  mongo: {
    uri: process.env.MONGO_URI || '',
    db: process.env.MONGO_DB || 'connect-store',
    timeoutMs: Number(process.env.MONGO_TIMEOUT_MS || 8000),
    socketTimeoutMs: Number(process.env.MONGO_SOCKET_TIMEOUT_MS || 45000),
    poolSize: Number(process.env.MONGO_POOL || 5),
    // Analitika sahifasidagi bir sahifadagi qatorlar soni
    pageSize: Number(process.env.ANALYTICS_PAGE_SIZE || 25),
    // Og'ir agregatsiyalar keshi (jonli bazani bo'shatmaslik uchun)
    cacheTtlMs: Number(process.env.ANALYTICS_CACHE_TTL_MS || 5 * 60 * 1000),
  },

  // ── Linklar bo'limi: kuzatuv havolalari (MySQL `getter`) ────────
  //
  // `getter` bazasidagi `refs` jadvali — har bir kuzatuv havolasi va unga
  // necha marta kirilgani. Jadvalni PHP hisoblagichi to'ldiradi
  // (`/var/www/connectuz.uz/getter/index.php`), panel esa FAQAT O'QIYDI:
  // `soni` da tarix yo'q, ya'ni buzilgan hisoblagichni tiklab bo'lmaydi.
  //
  // Baza SHU serverda (127.0.0.1:3306), shuning uchun kesh yo'q —
  // `src/links.js` dagi izohga qarang.
  //
  // Login/parol ATAYLAB shu faylda emas: ular `ecosystem.config.cjs` da
  // (MONGO_URI kabi). Bo'sh bo'lsa bo'lim 503 qaytaradi, qolgan tizim
  // odatdagidek ishlayveradi.
  getter: {
    host: process.env.GETTER_MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.GETTER_MYSQL_PORT || 3306),
    db: process.env.GETTER_MYSQL_DB || 'getter',
    user: process.env.GETTER_MYSQL_USER || '',
    password: process.env.GETTER_MYSQL_PASSWORD || '',
    table: 'refs',
    poolSize: Number(process.env.GETTER_MYSQL_POOL || 3),
    connectTimeoutMs: Number(process.env.GETTER_MYSQL_TIMEOUT_MS || 8000),
    // Bir sahifadagi havolalar. Qator kichik (nom + son + ikkita sana),
    // shuning uchun analitikadagidan (25) kengroq.
    pageSize: Number(process.env.LINKS_PAGE_SIZE || 50),
    // Kuzatuv havolasining tashqi ko'rinishi — jadvaldagi «nusxa olish»
    // tugmasi shu manzilni beradi. Pastda `publicUrl` dan to'ldiriladi.
    linkBase: process.env.GETTER_LINK_BASE || '',
  },

  // ── Sharhlar bo'limi ────────────────────────────────────────────
  // Do'kon bazasidagi `comments` kolleksiyasi. Bu YAGONA joy, unga tizim
  // yozadi (qulfning nuqtali istisnosi — src/mongo.js ga qarang).
  reviews: {
    pageSize: Number(process.env.REVIEWS_PAGE_SIZE || 20),
    cacheTtlMs: Number(process.env.REVIEWS_CACHE_TTL_MS || 60 * 1000),
    // Xotiraga olinadigan sharhlar chegarasi. Hozir bazada 9 ta; filtr va
    // saralash xotirada bajarilgani uchun chegara qo'yilgan.
    maxLoad: Number(process.env.REVIEWS_MAX_LOAD || 5000),
    maxContent: Number(process.env.REVIEWS_MAX_CONTENT || 2000),

    // ── Reyting hisoblagichi (`products.rating_count`/`rating_average`) ──
    //
    // Do'kon sharhlar sonini `comments` dan emas, `products` hujjatidagi
    // shu maydonlardan oladi. Panel sharh qo'shgandan keyin ularni qayta
    // hisoblab qo'yadi (src/mongo.js dagi `ratingWriter`).
    //
    // `false` — hisoblagichga umuman tegilmaydi. U holda paneldan
    // qo'shilgan sharhlar do'konda ko'rinmasligiga qaytadi.
    syncRating: process.env.REVIEWS_SYNC_RATING !== 'false',
    // O'rtacha reytingdagi kasr xonalari. Bazadagi mavjud qiymatlar butun
    // (0, 2, 3, 4, 5), lekin ular hammasi bir xil bahodan hosil bo'lgan —
    // ya'ni do'kon yaxlitlaydimi yoki yo'qmi, ma'lumot bermaydi. 1 xona
    // haqiqiy o'rtachani saqlaydi (4.8); vitrinada muammo chiqsa `0`.
    ratingDecimals: Number(process.env.REVIEWS_RATING_DECIMALS ?? 1),
  },

  // ── Izohlar moderatsiyasi (src/moderation.js) ────────────────────
  //
  // Panel foydalanuvchilari vazifa tizimidan kiradi — ular do'kon
  // bazasidagi `users` da yo'q. `repliedBy` esa do'kon foydalanuvchisining
  // ObjectId'si bo'lishi shart, shuning uchun javoblar do'kon adminkasi
  // ishlatadigan hisob nomidan yoziladi (bazadagi barcha 4 ta javob va
  // 52 ta tasdiq shu hisobdan: «Super Admin», super_admin). Panelda kim
  // bosgani esa `.state/moderation.jsonl` da qoladi.
  moderation: {
    actorId: process.env.MODERATION_ACTOR_ID || '6a54b2d07eb766e1af835199',
    // Bildirishnomadagi sotuvchi nomi: «ConnectAdmin: <javob>» —
    // do'kon backend'i yozgan hujjatlardan o'lchab olingan.
    sellerName: process.env.MODERATION_SELLER_NAME || 'ConnectAdmin',
    // `false` — mijozga ilova ichidagi bildirishnoma yozilmaydi.
    notify: process.env.MODERATION_NOTIFY !== 'false',
    maxReply: Number(process.env.MODERATION_MAX_REPLY || 1000),
  },

  // ── Kalit so'zlar bo'limi ───────────────────────────────────────
  // `products.searchKeywords` — do'kon qidiruvi shu maydondan foydalanadi
  // (unda indeks bor). Bu tizimda mavjud hujjatni o'zgartiradigan yagona joy.
  keywords: {
    pageSize: Number(process.env.KEYWORDS_PAGE_SIZE || 20),
    cacheTtlMs: Number(process.env.KEYWORDS_CACHE_TTL_MS || 60 * 1000),
    // Bazadagi eng uzun kalit so'z 17 belgi; 40 — bemalol zaxira bilan.
    maxWordLength: Number(process.env.KEYWORDS_MAX_WORD || 40),
    // Hozirgi eng ko'pi 87 ta (avtomatik yaratilgan, sifatsiz). Qo'lda
    // yozilganda bunchasi kerak emas, lekin chegara keng qo'yilgan.
    maxCount: Number(process.env.KEYWORDS_MAX_COUNT || 60),
    // «Kam» va «ko'p» chegaralari — ish navbatini shakllantirish uchun
    fewThreshold: Number(process.env.KEYWORDS_FEW || 5),
    manyThreshold: Number(process.env.KEYWORDS_MANY || 20),
  },

  // ── Afzalliklar bo'limi ─────────────────────────────────────────
  //
  // `products.description` — mahsulot kartasidagi afzalliklar ro'yxati
  // (har qatori bitta afzallik). Uzun tavsif esa `about` da va unga
  // TEGILMAYDI. Batafsil: `src/benefits.js`.
  //
  // Chegaralar 853 mahsulotda o'lchab olingan:
  //   qator soni  — 1 ta (211 mahsulot), 5 ta (233), 6 ta (383), eng ko'pi 10
  //   qator uzunligi — 13…209 belgi, o'rtacha 52 (ko'p qatorlilarda)
  benefits: {
    pageSize: Number(process.env.BENEFITS_PAGE_SIZE || 20),
    cacheTtlMs: Number(process.env.BENEFITS_CACHE_TTL_MS || 60 * 1000),
    // Qattiq chegara. Bazadagi eng uzun HAQIQIY afzallik qatori 209 belgi,
    // shuning uchun 300 — bemalol zaxira bilan. Undan uzun matn afzallik
    // emas, tavsif nusxasi degani.
    maxLineLength: Number(process.env.BENEFITS_MAX_LINE || 300),
    // Yumshoq chegara — faqat ogohlantirish uchun (interfeysda sariq
    // belgi). Kartada bir qatorga sig'adigan uzunlik shu atrofda.
    softLineLength: Number(process.env.BENEFITS_SOFT_LINE || 120),
    // Bazadagi eng ko'pi 10 ta; chegara keng qo'yilgan.
    maxCount: Number(process.env.BENEFITS_MAX_COUNT || 20),
    // «Kam» va «ko'p» chegaralari — ish navbatini shakllantirish uchun.
    // 1 ta qator alohida guruh («matn»): u ro'yxat emas, paragraf.
    fewThreshold: Number(process.env.BENEFITS_FEW || 5),
    manyThreshold: Number(process.env.BENEFITS_MANY || 8),
  },

  // ── Yuklamalar ──────────────────────────────────────────────────
  // Rasmlar shu serverda saqlanadi va bazaga TO'LIQ manzil yoziladi —
  // ularni do'kon ilovasi boshqa domendan ochadi.
  uploads: {
    root: process.env.UPLOAD_ROOT_DIR || 'uploads',
    // Papka nomlari KODDA — chaqiruvchidan kelmaydi, aks holda `../` bilan
    // boshqa joyga yozib yuborish mumkin bo'lardi.
    folders: { comments: 'comments', users: 'users' },
    maxImageBytes: Number(process.env.UPLOAD_MAX_IMAGE || process.env.REVIEWS_MAX_IMAGE || 5 * 1024 * 1024),
  },

  // ── Panelga kirish (login/parol) ────────────────────────────────
  //
  // Kim kira olishini `vazifa` ichki tizimi hal qiladi — panel parollarni
  // saqlamaydi, faqat so'rab tekshiradi (`src/auth.js`). Ruxsat bo'limga
  // beriladi: «Product Management» bo'limining umumiy hisobi bilan ham,
  // o'sha bo'lim a'zosining shaxsiy hisobi bilan ham kiriladi.
  auth: {
    // `false` — kirish butunlay o'chadi va panel ochiq qoladi. Faqat
    // ishlab chiqish uchun; jonli serverda HECH QACHON o'chirilmasin.
    enabled: process.env.AUTH_ENABLED !== 'false',
    // Seans cookie'si imzolanadigan sir. O'zgartirilsa hamma qaytadan
    // kiradi (imzo mos kelmay qoladi) — ya'ni seanslarni bekor qilish yo'li.
    secret: process.env.AUTH_SECRET || '',
    cookie: process.env.AUTH_COOKIE || 'narx_sid',
    // Cookie faqat shu prefiksga yuboriladi — domendagi boshqa ilovalar
    // (`/vazifa`, `/umra`) uni umuman ko'rmaydi.
    cookiePath: process.env.AUTH_COOKIE_PATH || process.env.BASE_PATH || '/search',
    // `Secure` bayrog'i: sayt HTTPS'da. Localhost'da sinash uchun `false`.
    secure: process.env.AUTH_SECURE !== 'false',
    // Seans muddati. Muddatning yarmi o'tgach har so'rov uni uzaytiradi,
    // ya'ni kun bo'yi ishlagan odam ish o'rtasida chiqib qolmaydi.
    ttlMs: Number(process.env.AUTH_TTL_MS || 7 * 24 * 60 * 60 * 1000),   // 7 kun
    vazifa: {
      url: (process.env.VAZIFA_URL || 'http://127.0.0.1:3400').replace(/\/+$/, ''),
      // AYNAN vazifa `.env` dagi `PORTAL_SECRET` bilan bir xil bo'lishi shart.
      secret: process.env.VAZIFA_PORTAL_SECRET || '',
      timeoutMs: Number(process.env.VAZIFA_TIMEOUT_MS || 8000),
    },
  },

  // ── Tashqi API: mahsulotlar ro'yxati (FAQAT O'QISH) ─────────────
  //
  // Panelning qolgan API'si seans cookie'si bilan yopilgan, tashqi dastur
  // esa cookie ololmaydi. Shuning uchun `/api/public/products` uchun
  // alohida kalit ishlatiladi (`src/productsApi.js`).
  //
  // Kalit BO'SH bo'lsa marshrut ishlamaydi va 503 qaytaradi — ya'ni
  // tasodifan ochiq qolib ketmaydi. Yoqish uchun `PRODUCTS_API_KEY` ni
  // `ecosystem.config.cjs` ga yozing va `pm2 restart NarxRadar` qiling.
  productsApi: {
    key: process.env.PRODUCTS_API_KEY || '',
    // Butun kolleksiya xotirada shuncha vaqt ushlanadi. Mahsulot ma'lumoti
    // tez-tez o'zgarmaydi, chaqiruvchi esa tsiklda so'rashi mumkin —
    // jonli bazani har so'rovda to'liq skanlamaslik uchun.
    ttlMs: Number(process.env.PRODUCTS_API_TTL_MS || 5 * 60 * 1000),   // 5 daqiqa
  },

  // Tashqi (brauzerdan ko'rinadigan) manzil. Sharh rasmining havolasi jonli
  // do'kon bazasiga yoziladi, shuning uchun u MUTLAQ va ochiq bo'lishi shart:
  // nisbiy manzil do'kon ilovasida ochilmaydi.
  publicUrl: (process.env.PUBLIC_URL || 'https://connectuz.uz').replace(/\/+$/, ''),

  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

// Ulanish satridan FAQAT host:port ni ajratadi — holat va xato matnlarida
// parol hech qachon ko'rinmasligi kerak.
CONFIG.mongo.host = (() => {
  try { const u = new URL(CONFIG.mongo.uri); return `${u.hostname}:${u.port || 27017}`; }
  catch { return '—'; }
})();

// Kuzatuv havolasi PHP hisoblagichiga ishora qiladi va u boshqa ilova —
// shuning uchun manzil MUTLAQ bo'lishi shart (nusxa olib boshqa joyda
// ishlatiladi). `publicUrl` shu yerda tayyor bo'lgani uchun to'ldirish
// pastda.
CONFIG.getter.linkBase ||= `${CONFIG.publicUrl}/getter/index.php`;

export const SOURCES = {
  uzum:   { id: 'uzum',   name: 'Uzum Market',   color: '#7000ff', site: 'https://uzum.uz' },
  yandex: { id: 'yandex', name: 'Yandex Market', color: '#fc3f1d', site: 'https://market.yandex.uz' },
  asaxiy: { id: 'asaxiy', name: 'Asaxiy',        color: '#f39200', site: 'https://asaxiy.uz' },
};
