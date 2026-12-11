// Qidiruv natijalarini so'ralgan mahsulotga mosligi bo'yicha saralaydi.
//
// MUAMMO. Marketplace qidiruvi so'zma-so'z ishlaydi: «telefon uchun cooler»
// so'roviga Asaxiy kitob, Uzum esa noutbuk salqinlatgichini beradi. Bunday
// natijalar narx tahlilini buzadi — o'rtacha narx va tarqoqlik ma'nosiz
// bo'lib qoladi.
//
// YECHIM ikki bosqichli, foydalanuvchi so'ragan mantiq bo'yicha:
//
//   1) AI dan so'raymiz: «bu so'rovda aslida NIMA qidirilyapti?» — mahsulotning
//      kanonik nomi, toifasi va BIR JUMLALIK TA'RIFI. Natija 24 soat keshlanadi.
//
//   2) Har bir mahsulot NOMINI shu ta'rifga solishtiramiz: «bu o'sha mahsulotmi?»
//      Javob har bir nom uchun alohida qator: <raqam>|<1/0>|<sabab>.
//
// ── Nega aynan shunday ──────────────────────────────────────────────
//
// Avvalgi variantda 1-bosqich «mos emas» KALIT SO'ZLAR ro'yxatini qaytarardi
// va 2-bosqich uni qonun sifatida bajarardi. Bu kerakli mahsulotlarni yo'q
// qilardi: «telefon» so'roviga model o'zicha «stol telefoni» ni taqiqlangan
// ro'yxatga yozib qo'ygan va simsiz statsionar telefon olib tashlangan.
// Endi taqiq ro'yxati YO'Q — hukm har safar TA'RIFGA qarab chiqariladi.
//
// Avvalgi javob formati «10110…» — faqat raqamlar qatori edi. Model bitta
// raqamni tushirib qoldirsa, undan keyingi BARCHA qarorlar siljib ketardi va
// mutlaqo tasodifiy mahsulotlar olib tashlanardi. Endi har bir qatorda o'z
// raqami bor, ya'ni javob o'z-o'zini tekislaydi; tushib qolgan qator esa
// faqat o'zini yo'qotadi va o'sha mahsulot QOLDIRILADI.
//
// XAVFSIZLIK QOIDASI: AI ishlamasa, javobi tushunarsiz bo'lsa yoki biror
// nom uchun qaror kelmasa — HECH NARSA olib tashlanmaydi. Kerakli mahsulotni
// yo'qotgandan ko'ra, ortiqchasini qoldirgan afzal.
import { createHash } from 'node:crypto';
import { CONFIG } from './config.js';
import { TtlCache, dedupe } from './cache.js';
import { chat, aiReady, aiStats } from './ai.js';

const AI = CONFIG.ai;

// AI qarorlari uchun alohida kesh — qidiruv natijalari keshini to'ldirmasin.
const aiCache = new TtlCache(AI.verdictTtlMs, AI.verdictMax);

// Kesh kaliti versiyasi. So'rov matni o'zgarganda eski qarorlar YAROQSIZ
// bo'ladi (ular boshqa qoidalar bo'yicha chiqarilgan), shuning uchun versiya
// oshirilsa butun kesh o'z-o'zidan chetlab o'tiladi.
const V = 'v2';

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);

// ══ 1-bosqich: so'rov nima ekanini aniqlash ════════════════════════

const PROFILE_SYS =
  'Siz O\'zbekiston marketplace qidiruvini (Uzum, Yandex Market, Asaxiy) tahlil qilasiz. ' +
  'Foydalanuvchi so\'rovi o\'zbek, rus yoki ingliz tilida bo\'lishi mumkin. ' +
  'Faqat JSON qaytaring — izohsiz, matnsiz.';

const PROFILE_USER = (q, evidence = []) => `Qidiruv so'rovi: "${q}"
${evidence.length ? `
Marketplace shu so'rov bo'yicha quyidagi mahsulot nomlarini qaytardi:
${evidence.map((t, i) => `${i + 1}. ${t}`).join('\n')}

BU RO'YXATDAN QANDAY FOYDALANISH:
- Agar so'rovda notanish BREND yoki MODEL nomi bo'lsa (masalan "hk 5 pro",
  "memo cx 07"), bu nomlar o'sha model aslida nima ekanini ko'rsatadi.
  Ular O'zbekiston bozoridagi haqiqiy nomlar — sizning taxminingizdan
  ishonchliroq. Ro'yxat sizning bilimingizga zid bo'lsa, RO'YXATGA ishoning.
- Agar so'rov oddiy so'zlar bilan yozilgan bo'lsa (masalan "telefon uchun
  kuler", "konditsioner"), so'rovning O'ZIGA ishoning: qidiruv so'zma-so'z
  ishlagani uchun ro'yxatda begona mahsulotlar bo'lishi mumkin.
- Ro'yxat mahsulotni ANIQLASH uchun, uni kengaytirish uchun emas.
` : ''}
Bu so'rovda qanday mahsulot qidirilayotganini aniqlang va faqat shu JSON'ni qaytaring:
{
  "item": "mahsulotning kanonik nomi, o'zbekcha",
  "category": "mahsulot toifasi",
  "definition": "bir jumla: bu nima va qanday belgilar uni aynan shu mahsulot qiladi",
  "brand": "so'rovda aniq ko'rsatilgan brend nomi, bo'lmasa bo'sh satr",
  "kind": "mahsulot | aksessuar | ehtiyot qism | sarflanuvchi",
  "scope": "model | toifa",
  "aliases": ["o'zbek/rus/ingliz nomlari, 6 tagacha"],
  "signals": ["mahsulot nomida uchraydigan belgilar, 5 tagacha"]
}

Ikkita maydonga alohida e'tibor bering:

"kind" — foydalanuvchi AYNAN NIMANI so'rayapti.
  "telefon g'ilofi", "usb kabel", "konditsioner puliti" -> "aksessuar"
  "konditsioner", "telefon", "noutbuk" -> "mahsulot"

"scope" — so'rovda ANIQ MODEL BELGISI bormi. Bu eng muhim maydon: u butun
tekshiruv qat'iyligini belgilaydi, shuning uchun quyidagi qoidaga qat'iy amal qiling.

  "model" — faqat so'rovda mahsulotni bir qatordan ajratib turadigan MODEL
  BELGISI (raqam-harf kodi yoki avlod raqami) bo'lsa:
    "iphone 15", "samsung galaxy s24", "artel te60", "hk 5 pro",
    "memo cx 07", "airpods pro 2", "baseus gan5 pro"

  "toifa" — qolgan HAMMA holatda, jumladan:
    · faqat toifa nomi: "konditsioner", "telefon", "kir yuvish mashinasi"
    · toifa + tavsif: "telefon uchun himoya oynasi", "simsiz quloqchin"
    · BREND + TOIFA (model kodi yo'q): "apple type-c kabel", "baseus quvvatlagich",
      "samsung g'ilof" — foydalanuvchi shu brendning O'SHA TOIFADAGI mahsulotini
      qidiryapti, aniq bitta modelni emas
    · o'lchov yoki xususiyat: "1m", "65W", "10000 mah", "silikon", "1 metr"
      MODEL BELGISI EMAS — ular shunchaki tavsif. Ular bor deb "model" qo'ymang.

  Shubha bo'lsa "toifa" qo'ying: u kamroq mahsulotni olib tashlaydi.`;

// ── Dalil: marketplace nomlarining o'zi ────────────────────────────
//
// «hk 5 pro» — bu telefon uchun magnitli kuler. Model buni BILMAYDI: uning
// bilimida «HK5 Pro» aqlli soat modeli ham bor va u ishonch bilan «aqlli
// soat» deb javob berardi. Natijada barcha kullerlar «boshqa toifa» deb
// olib tashlanardi — so'rovning aynan o'zi yo'qolardi.
//
// Javob esa qo'limizda edi: marketplace qaytargan nomlar («HK-5 Pro Kuler
// telefon uchun sovutgich») mahsulot nimaligini ochiq aytadi. Shuning uchun
// profil endi shu nomlarni DALIL sifatida ko'radi.
//
// Lekin hamma nom ham dalil emas: «hk 5 pro» so'roviga marketplace «Smart
// Watch HK 11 Pro Max» ni ham qaytaradi (qidiruv so'zma-so'z ishlaydi).
// Agar shovqin ham dalilga kirsa, profil yana soatga og'ib ketardi.
// Shuning uchun avval DETERMINISTIK saralash: so'rovdagi tokenlarning
// qanchasi nomda uchrashiga qarab tartiblanadi. «hk 5 pro» uchun
// «HK 5Pro sovutgich» uchala tokenni ham oladi (3 ball), «HK 11 Pro Max»
// esa faqat ikkitasini (2 ball) — kullerlar tepaga chiqadi.

const STOP = new Set(['uchun', 'va', 'bilan', 'ta', 'the', 'for', 'and', 'dlya', 'для', 'с']);

/** So'rovni ma'noli tokenlarga ajratadi (raqamlar ham muhim: "5", "07"). */
const tokenize = (q) => norm(q)
  .split(/[^\p{L}\p{N}]+/u)
  .filter((t) => t && t.length > 1 && !STOP.has(t));

/**
 * Profil uchun eng ishonchli dalil nomlarini tanlaydi.
 *
 * Ball = nomda uchragan so'rov tokenlari soni. Teng bo'lsa qisqarog'i
 * afzal — uzun nomlar ko'pincha bir nechta mahsulotni sanab ketadi.
 */
function pickEvidence(query, titles, limit = 12) {
  const toks = tokenize(query);
  if (!toks.length) return titles.slice(0, limit);

  const seen = new Set();
  const scored = [];
  for (const t of titles) {
    const key = norm(t).slice(0, 90);
    if (!key || seen.has(key)) continue;      // takroriy nomlar dalilni og'irlashtirmasin
    seen.add(key);
    const flat = norm(t).replace(/[^\p{L}\p{N}]+/gu, '');
    const hits = toks.filter((tk) => flat.includes(tk)).length;
    scored.push({ title: t.slice(0, 90), hits, len: t.length });
  }
  scored.sort((a, b) => b.hits - a.hits || a.len - b.len);

  // Umuman mos kelmaydigan nomlar dalil emas — ular shunchaki shovqin
  const best = scored[0]?.hits || 0;
  return scored.filter((x) => x.hits > 0 && x.hits >= Math.min(best, 2)).slice(0, limit).map((x) => x.title);
}

/** Bo'sh yoki buzuq javobga chidamli JSON o'qish. */
function parseJson(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

const str = (v, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const arr = (v, n) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, n) : []);
const oneOf = (v, allowed, fallback) => (allowed.includes(norm(v)) ? norm(v) : fallback);

/** So'rov -> mahsulot profili (keshlanadi, parallel so'rovlar birlashtiriladi). */
export async function productProfile(query, titles = []) {
  const q = norm(query);
  const key = `${V}:profile:${sha(q)}`;
  const hit = aiCache.get(key);
  if (hit) return { ...hit, cached: true };

  const evidence = pickEvidence(query, titles);

  return dedupe(key, async () => {
    const { text } = await chat(
      [{ role: 'system', content: PROFILE_SYS },
       { role: 'user', content: PROFILE_USER(query, evidence) }],
      { maxTokens: 400, webSearch: AI.webSearch },
    );
    const j = parseJson(text) || {};
    const profile = {
      item: str(j.item, query),
      category: str(j.category),
      definition: str(j.definition),
      brand: str(j.brand),
      // Noma'lum qiymat kelsa eng XAVFSIZ variantga tushamiz: "mahsulot" +
      // "toifa" birgalikda eng kam narsani olib tashlaydi.
      kind: oneOf(j.kind, ['mahsulot', 'aksessuar', 'ehtiyot qism', 'sarflanuvchi'], 'mahsulot'),
      scope: oneOf(j.scope, ['model', 'toifa'], 'toifa'),
      aliases: arr(j.aliases, 6),
      signals: arr(j.signals, 5),
      evidence: evidence.length,      // profil nechta haqiqiy nomga tayandi
      key: sha(q),
    };
    aiCache.set(key, profile, AI.profileTtlMs);
    return { ...profile, cached: false };
  });
}

// ══ 2-bosqich: har bir nomni ta'rifga solishtirish ═════════════════

const JUDGE_SYS =
  'Siz marketplace qidiruv natijalarini tekshirasiz. Har bir mahsulot nomi uchun ' +
  '«bu so\'ralgan mahsulotmi?» degan savolga javob berasiz. Har bir nom uchun ANIQ BITTA ' +
  'qator qaytaring va boshqa hech narsa yozmang — sarlavha ham, izoh ham, bo\'sh qator ham kerak emas.';

// Sabablar ro'yxati qat'iy: javobni mashina o'qiydi va foydalanuvchiga
// tushunarli matnga aylantiradi.
export const REASONS = {
  shu:       'so\'ralgan mahsulot',
  boshqa:    'boshqa toifa mahsuloti',
  aksessuar: 'shu mahsulot uchun aksessuar yoki ehtiyot qism',
  model:     'toifasi to\'g\'ri, lekin so\'ralgan model emas',
};

// So'ralgan mahsulotning VARIANTI nima — ikkala bosqich uchun yagona ta'rif.
const VARIANT_RULES = [
  '  VARIANT deganda: Pro, Max, Plus, Ultra, FE; turli xotira, rang, hajm;',
  '  aksessuarlarda esa — uzunlik (1m/2m), quvvat (20W/60W), sig\'im (mAh),',
  '  ULAGICH TURI (Type-C, Lightning, USB-A) va qadoq. Bular boshqa mahsulot EMAS.',
];

/**
 * So'rovda brend ko'rsatilgan bo'lsa — u MAJBURIY.
 *
 * Ilgari prompt faqat model va avlod haqida gapirardi, brend haqida bir og'iz
 * ham yo'q edi. Natijada model o'zi qaror qilardi va bir xil so'rov turlicha
 * javob berardi: «Apple ... kabel» so'roviga Samsung va Redmi kabellari
 * ba'zan qolib, ba'zan olib tashlanardi (o'lchovda 32/32 va 24/32).
 *
 * Nomda brend YOZILMAGAN holat alohida ko'rsatilgan: marketplace'da haqiqiy
 * Apple kabeli ko'pincha faqat artikul bilan yoziladi («A2795 MQKJ3ZM/A»),
 * uni brend yo'qligi uchun olib tashlash xato bo'lardi.
 */
const brandRules = (brand) => !brand ? [] : [
  `- So'rovda BREND ko'rsatilgan: ${brand}. Nomda BOSHQA brend aniq yozilgan`,
  '  bo\'lsa (masalan Samsung, Xiaomi, Baseus) — 0, sabab: model.',
  `- DIQQAT: brendning to'g'ri kelishi O'ZI YETARLI EMAS. "${brand}" so'zi nomda`,
  '  bo\'lsa ham, mahsulot TURI va MODELI mos kelmasa — 0. Bir xil brend turli',
  '  mahsulotlar chiqaradi; yuqoridagi qoidalar baribir bajarilishi shart.',
  '- Nomda brend UMUMAN yozilmagan bo\'lsa (faqat artikul yoki umumiy tavsif)',
  '  va qolgan jihatlari mos kelsa — 1. Brend yo\'qligi rad etish sababi emas.',
];

function judgePrompt(profile, titles) {
  const L = [];
  L.push(`So'ralgan mahsulot: ${profile.item}${profile.category ? ` (${profile.category})` : ''}`);
  if (profile.definition) L.push(`Ta'rifi: ${profile.definition}`);
  if (profile.aliases.length) L.push(`Boshqa nomlari: ${profile.aliases.join(', ')}`);
  if (profile.signals.length) L.push(`Belgilari: ${profile.signals.join(', ')}`);
  L.push('');
  L.push(`Quyidagi ${titles.length} ta nomning HAR BIRI uchun bitta qator yozing:`);
  L.push('<raqam>|<1 yoki 0>|<sabab>');
  L.push('');
  L.push('1 = bu aynan so\'ralgan mahsulot');
  L.push('0 = emas');
  L.push('');
  L.push('Sabab faqat quyidagilardan biri bo\'lsin:');
  L.push('  shu        - aynan so\'ralgan mahsulot');
  L.push('  boshqa     - butunlay boshqa toifa mahsuloti');
  L.push('  aksessuar  - so\'ralgan mahsulot UCHUN mo\'ljallangan qo\'shimcha yoki ehtiyot qism');
  if (profile.scope === 'model') L.push('  model      - toifasi to\'g\'ri, lekin so\'ralgan model emas');
  L.push('');
  L.push('Qoidalar:');

  if (profile.scope === 'model') {
    L.push('- So\'rovda ANIQ MODEL ko\'rsatilgan. Shu modelning barcha variantlari — 1, sabab: shu.');
    L.push(...VARIANT_RULES);
    L.push(...brandRules(profile.brand));
    L.push('- Boshqa avlod yoki boshqa mahsulot liniyasi (S24 so\'ralganda S23) — 0, sabab: model.');
    L.push('- "boshqa" sababini faqat HAQIQATAN boshqa toifadagi mahsulotga qo\'ying');
    L.push('  (kabel so\'ralganda quloqchin). Bir xil toifadagi boshqa variant — "model".');
  } else {
    L.push('- So\'rovda UMUMIY TOIFA so\'ralgan. Shu toifaga kiruvchi har qanday brend,');
    L.push('  model, rang va hajm — 1, sabab: shu.');
    L.push('- "model" sababini ishlatmang: bu so\'rovda model muhim emas.');
  }

  if (profile.kind === 'mahsulot') {
    L.push('- So\'ralgan mahsulot UCHUN mo\'ljallangan qo\'shimcha (g\'ilof, himoya oynasi,');
    L.push('  kabel, pult, filtr, kukun, kronshteyn, ehtiyot qism, kitob, xizmat) — 0,');
    L.push('  sabab: aksessuar. Mahsulotning o\'zi bilan aralashtirmang.');
  } else {
    L.push(`- DIQQAT: so'ralgan narsaning o'zi — ${profile.kind}. Shuning uchun uni`);
    L.push('  "aksessuar" deb rad ETMANG. "aksessuar" sababini faqat BOSHQA mahsulot uchun');
    L.push('  mo\'ljallangan qo\'shimchalarga ishlating.');
  }

  L.push('- Nom boshqa tilda (rus, ingliz) bo\'lsa ham, mahsulot o\'sha bo\'lsa — 1.');
  L.push('- SHUBHA BO\'LSA 1 QO\'YING. Kerakli mahsulotni yo\'qotgandan ko\'ra, ortiqchasini');
  L.push('  qoldirgan afzal.');
  L.push('');
  L.push('Nomlar:');
  titles.forEach((t, i) => L.push(`${i + 1}. ${t}`));
  return L.join('\n');
}

// ── Tasdiqlash bosqichi ───────────────────────────────────────────
//
// Model javobi har safar bir xil bo'lavermaydi: bir xil nom bir yugurishda
// qoladi, boshqasida olib tashlanadi. Ikkala xato teng emas — kerakli
// mahsulotni yo'qotish foydalanuvchi uchun og'irroq, chunki u mahsulotni
// umuman ko'rmaydi va buni bilmaydi ham.
//
// Shuning uchun OLIB TASHLASH qarori ikki marta so'raladi: faqat ikkala
// o'tishda ham "bu mahsulot emas" degan nomlar haqiqatan olib tashlanadi.
// Qoldirish qarori tasdiqlanmaydi — u zararsiz.
//
// Narxi: qidiruvda odatda bitta qo'shimcha kichik so'rov (olib tashlanishi
// belgilanganlar soni kam), AI esa fon rejimida ishlagani uchun natijalar
// ko'rsatilishini kechiktirmaydi.

const CONFIRM_SYS =
  'Siz marketplace natijalarini QAYTA tekshirasiz. Quyidagi nomlar avvalgi tekshiruvda ' +
  '"so\'ralgan mahsulot emas" deb belgilangan. Har biri uchun mustaqil qaror chiqaring. ' +
  'Har bir nom uchun ANIQ BITTA qator qaytaring, boshqa hech narsa yozmang.';

function confirmPrompt(profile, titles) {
  const L = [];
  L.push(`So'ralgan mahsulot: ${profile.item}${profile.category ? ` (${profile.category})` : ''}`);
  if (profile.definition) L.push(`Ta'rifi: ${profile.definition}`);
  if (profile.aliases.length) L.push(`Boshqa nomlari: ${profile.aliases.join(', ')}`);
  L.push('');
  L.push('Quyidagi nomlar "so\'ralgan mahsulot EMAS" deb belgilangan.');
  L.push('Bu qaror TO\'G\'RImi? Har biri uchun bitta qator yozing:');
  L.push('<raqam>|<1 yoki 0>|<sabab>');
  L.push('');
  L.push('1 = qaror NOTO\'G\'RI, bu aslida so\'ralgan mahsulotning O\'ZI');
  L.push('0 = qaror to\'g\'ri, bu so\'ralgan mahsulot emas');
  L.push('');
  L.push('Sabab: shu | boshqa | aksessuar' + (profile.scope === 'model' ? ' | model' : ''));
  L.push('');
  if (profile.scope === 'model') {
    L.push('- Shu modelning varianti — 1.');
    L.push(...VARIANT_RULES);
    L.push(...brandRules(profile.brand));
    L.push('- Boshqa avlod yoki butunlay boshqa mahsulot liniyasi — 0.');
  } else {
    L.push('- Shu toifaga kiruvchi har qanday brend va model — 1.');
  }
  if (profile.kind !== 'mahsulot') {
    L.push(`- So'ralgan narsaning o'zi — ${profile.kind}. Uni "aksessuar" deb rad ETMANG.`);
  }
  L.push('- Ozgina shubha bo\'lsa ham 1 qo\'ying: mahsulotni noto\'g\'ri yo\'qotmaslik muhimroq.');
  L.push('');
  L.push('Nomlar:');
  titles.forEach((t, i) => L.push(`${i + 1}. ${t}`));
  return L.join('\n');
}

/**
 * Javobni qarorlar xaritasiga aylantiradi.
 *
 * Har bir qatorda o'z raqami bor, shuning uchun bitta qator tushib qolsa ham
 * qolganlari o'z joyida qoladi (avvalgi «raqamlar qatori» formatida bitta
 * tushib qolgan belgi hamma narsani siljitib yuborardi).
 */
function parseVerdicts(text, n) {
  const out = new Map();
  for (const line of String(text).split(/[\r\n]+/)) {
    const m = line.match(/^\s*#?\s*(\d+)\s*[|:.,\-–]\s*([01])\s*(?:[|:.,\-–]\s*([\p{L}'’-]+))?/u);
    if (!m) continue;
    const i = Number(m[1]);
    if (!Number.isInteger(i) || i < 1 || i > n || out.has(i)) continue;
    out.set(i, { keep: m[2] === '1', reason: norm(m[3] || '') });
  }

  // Zaxira: model formatni e'tiborsiz qoldirib, faqat 0/1 qatorini qaytarsa.
  // FAQAT uzunlik AYNAN to'g'ri kelganda ishlatiladi — to'ldirish yoki kesish
  // qarorlarni siljitib, tasodifiy mahsulotlarni yo'q qilardi.
  if (!out.size) {
    const digits = String(text).replace(/[^01]/g, '');
    if (digits.length === n) {
      for (let i = 0; i < n; i++) out.set(i + 1, { keep: digits[i] === '1', reason: '' });
    }
  }
  return out;
}

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/**
 * Mahsulotlarni saralaydi.
 * @returns {{ok, keep:Set<string>, dropped:Array<{uid,source,title,reason}>, profile, error, calls, cachedTitles, judged, ms}}
 */
export async function filterRelevant(query, products) {
  const t0 = Date.now();
  const all = new Set(products.map((p) => p.uid));
  const fail = (error) => ({
    ok: false, keep: all, dropped: [], profile: null, error,
    calls: 0, cachedTitles: 0, judged: 0, ms: Date.now() - t0,
  });

  if (!AI.enabled) return fail(null);
  if (!aiReady()) {
    return fail(aiStats.lastError
      ? `AI vaqtincha ishlamayapti: ${aiStats.lastError}`   // ketma-ket xatodan keyingi tanaffus
      : 'kie.ai kaliti kiritilmagan');
  }
  if (!products.length) return fail(null);

  try {
    const profile = await productProfile(query, products.map((p) => p.title));

    // Bir xil nomlar (turli marketplace'da uchraydi) bir marta baholanadi.
    const uniq = new Map();
    for (const p of products) {
      const t = norm(p.title).slice(0, AI.titleChars);
      if (!uniq.has(t)) uniq.set(t, { title: p.title.slice(0, AI.titleChars), uids: [] });
      uniq.get(t).uids.push(p.uid);
    }

    const verdict = new Map();          // normTitle -> {keep, reason}
    const todo = [];
    for (const [t, v] of uniq) {
      const cached = aiCache.get(`${V}:${profile.key}:${sha(t)}`);
      if (cached) verdict.set(t, cached);
      else todo.push([t, v.title]);
    }

    let calls = 0;
    if (todo.length) {
      const batches = chunk(todo, AI.batchSize);
      const answers = await Promise.all(batches.map(async (batch) => {
        const { text } = await chat(
          [{ role: 'system', content: JUDGE_SYS },
           { role: 'user', content: judgePrompt(profile, batch.map(([, title]) => title)) }],
          // Har bir qator ~10-14 token. Zaxira bilan beramiz: javob yarmida
          // kesilsa, qolgan nomlar uchun qaror kelmay qoladi (ular qoladi,
          // lekin filtr bekorga ishlagan bo'ladi).
          { maxTokens: batch.length * 28 + 256 },
        );
        calls++;
        return parseVerdicts(text, batch.length);
      }));

      // 1-o'tish natijasi. Hali keshlamaymiz: olib tashlash qarorlari
      // tasdiqlashdan o'tishi kerak.
      const first = new Map();          // normTitle -> {keep, reason}
      batches.forEach((batch, bi) => {
        const got = answers[bi];
        batch.forEach(([t], i) => {
          const v = got.get(i + 1);
          // Qaror kelmadi -> QOLDIRAMIZ (keshlamaymiz: keyingi safar qayta so'raladi)
          if (!v) { verdict.set(t, { keep: true, reason: '' }); return; }

          let { keep, reason } = v;
          // Muvofiqlik tekshiruvi: "model" sababi faqat aniq model so'ralganda
          // o'rinli. Umumiy toifa so'rovida model farqi ahamiyatsiz, shuning
          // uchun bunday qaror bekor qilinadi.
          if (!keep && reason === 'model' && profile.scope !== 'model') {
            keep = true; reason = 'shu';
          }
          first.set(t, { keep, reason });
        });
      });

      // ── 2-o'tish: faqat OLIB TASHLASH qarorlari tasdiqlanadi ──
      const flagged = [...first.entries()].filter(([, v]) => !v.keep).map(([t]) => t);
      const overturned = new Set();
      if (AI.confirmDrops && flagged.length) {
        const titleOf = new Map(todo);
        const cBatches = chunk(flagged, AI.batchSize);
        const cAnswers = await Promise.all(cBatches.map(async (batch) => {
          const { text } = await chat(
            [{ role: 'system', content: CONFIRM_SYS },
             { role: 'user', content: confirmPrompt(profile, batch.map((t) => titleOf.get(t))) }],
            { maxTokens: batch.length * 28 + 256 },
          );
          calls++;
          return parseVerdicts(text, batch.length);
        }));
        cBatches.forEach((batch, bi) => {
          const got = cAnswers[bi];
          batch.forEach((t, i) => {
            const v = got.get(i + 1);
            // Javob kelmadi yoki "aslida shu mahsulot" dedi -> QOLDIRAMIZ.
            // Ikki o'tish kelishmasa, mahsulot foydasiga hal qilinadi.
            if (!v || v.keep) overturned.add(t);
          });
        });
      }

      for (const [t, v] of first) {
        const decision = overturned.has(t) ? { keep: true, reason: 'shu' } : v;
        verdict.set(t, decision);
        aiCache.set(`${V}:${profile.key}:${sha(t)}`, decision, AI.verdictTtlMs);
      }
    }

    const keep = new Set();
    const dropped = [];
    for (const p of products) {
      const t = norm(p.title).slice(0, AI.titleChars);
      const v = verdict.get(t);
      if (v && !v.keep) dropped.push({ uid: p.uid, source: p.source, title: p.title, reason: v.reason || 'boshqa' });
      else keep.add(p.uid);
    }

    return {
      ok: true, keep, dropped, error: null, calls,
      cachedTitles: uniq.size - todo.length,
      judged: uniq.size,
      profile: {
        item: profile.item, category: profile.category, definition: profile.definition,
        kind: profile.kind, scope: profile.scope, aliases: profile.aliases,
        evidence: profile.evidence ?? 0,     // profil nechta haqiqiy nomga tayandi
        cached: profile.cached === true,
      },
      ms: Date.now() - t0,
    };
  } catch (e) {
    console.error('[ai-filter]', e.message);
    return fail(e.message.slice(0, 200));
  }
}

// Birlik testlari uchun ochilgan ichki funksiyalar (test/relevance.js).
export const __test = { parseVerdicts, pickEvidence, clearAiCache: () => aiCache.clear() };

/** Natijadan brauzerga yuboriladigan qisqa xulosa. */
export function filterSummary(r, total) {
  return {
    ok: r.ok,
    error: r.error,
    total,
    kept: r.ok ? total - r.dropped.length : total,
    removed: r.ok ? r.dropped.length : 0,
    // Har bir olib tashlangan mahsulot uchun SABAB ham yuboriladi — interfeys
    // «nima uchun yo'qoldi» degan savolga javob bera olsin.
    dropped: r.dropped.map((d) => ({ uid: d.uid, title: d.title, reason: d.reason })),
    profile: r.profile,
    ms: r.ms,
    calls: r.calls,
    cachedTitles: r.cachedTitles,
  };
}
