// Namuna — mahsulot NOMI bo'yicha karta matnini AI ga yozdirish.
//
// ── NEGA ALOHIDA BO'LIMCHA ───────────────────────────────────────
//
// «Ro'yxat» va «AI bilan yozdirish» — ikkalasi ham BAZADAGI mahsulot
// ustida ishlaydi: mavjud hujjatni topadi, `about` ni o'qiydi va
// `description` ni tuzatadi. Ya'ni ular yangi mahsulot uchun yaramaydi —
// bazada hali yo'q narsani tanlab bo'lmaydi.
//
// Bu bo'limcha teskari tomondan boshlaydi: KIRISH — faqat mahsulot nomi
// («Hk-5 Pro», «iPhone orginal kabel 1m»), CHIQISH — kartaning uchala
// matni birdan:
//
//   1. Nom            — katalog uslubidagi to'liq nom
//   2. Afzalliklar    — `description` uchun 5–6 qator
//   3. Batafsil tavsif — `about` uchun to'liq matn
//
// ── BAZAGA UMUMAN TEGMAYDI ───────────────────────────────────────
//
// Bu yerda `_id` yo'q — mahsulot hali mavjud emas. Natija faqat ekranda
// turadi va NUSXA OLINADI, keyin do'kon admin panelida yangi mahsulot
// yaratishda qo'yiladi. Shuning uchun modul `mongo.js` ni umuman
// chaqirmaydi: yozuv eshigi ham, o'qish ham kerak emas.
//
// ── INTERNETDAN TEKSHIRISH ───────────────────────────────────────
//
// Mahsulot nomi qisqa va noaniq bo'ladi («Hk-5 Pro» — bu nima?). Model
// o'z bilimidan yozsa, mavjud bo'lmagan xususiyatni o'ylab topadi va u
// to'g'ridan-to'g'ri vitrinaga chiqib ketardi. Shuning uchun bu yerda
// Google Search grounding SUKUT BO'YICHA YOQILGAN (`chat({webSearch})`) —
// tizimning boshqa joyida u ataylab o'chiq (token qimmat), lekin bu
// yerda so'rov bittayu-bitta va aniqlik hammasidan muhim.
//
// ── JAVOB SHAKLINI TIZIM USHLAB TURADI ───────────────────────────
//
// Model `about` ni tayyor matn qilib qaytarmaydi — u BO'LAKLARNI beradi
// (kirish, xususiyatlar, moslik, afzalliklar, komplekt, yakun), matnni
// esa `buildAbout()` katalog skeleti bo'yicha o'zi yig'adi. Ikki sabab:
//
//   · JSON ichidagi ko'p qatorli matn modellarda tez-tez buziladi
//     (qatorni ekranlashni unutadi) — bo'laklarda bunday xavf yo'q;
//   · sarlavhalar (`🎯 Afzalliklari:`), bo'sh qatorlar va `✅` belgilari
//     KODDA turadi, ya'ni natija har safar bir xil ko'rinishda chiqadi.
//
// ── KATALOGDAN O'LCHAB OLINGAN QOIDALAR ──────────────────────────
//
// `SYSTEM` dagi har bir raqam 853 ta mahsulot ustida o'lchangan
// (o'lchov: 599 ta «sifatli» mahsulot — 5–6 qatorli afzallik va
// 600+ belgili tavsifi bor):
//
//   NOM         median 62 belgi (p10 40, p90 84), 10 so'z; 289 tasida
//               `—` ajratgich, 232 tasida raqamli ko'rsatkich
//               (60W, 10000mAh, 1m, 15.6"), 162 tasida «uchun» moslik
//   AFZALLIK    5 ta (233 mahsulot) yoki 6 ta (383) qator; 3627/3628
//               qator emoji bilan boshlanadi; median 52 belgi, 7 so'z;
//               nuqta bilan tugamaydi (3628 dan atigi 82 tasi)
//   TAVSIF      median 1411 belgi, 17 qator; 837/852 da emoji bor;
//               HTML tegi 0 ta, markdown 0 ta
//   SKELET      194 ta mahsulotda aynan shu tartib: kirish paragrafi →
//               xususiyat paragraflari → `📱 Mos qurilmalar:` →
//               `🎯 Afzalliklari:` → `📦 Komplekt:` → yakun
import { CONFIG } from './config.js';
import { chat, aiReady } from './ai.js';
import { normalizeBenefits } from './benefits.js';

const AI = CONFIG.ai;
const B = CONFIG.benefits;

// Bo'lim sarlavhalari — KODDA. Katalogda 194 ta mahsulotda aynan shu
// uchtasi va aynan shu emoji bilan uchraydi (`🎯 Afzalliklari:` 194,
// `📦 Komplekt:` 194, `📱 Mos qurilmalar:` 166 + `💻` bilan 27).
// Modelga tanlov berilmaydi: aks holda har mahsulotda boshqa emoji
// chiqib, kartalar bir-biriga o'xshamay qolardi.
const HEAD = {
  compatible: '📱 Mos qurilmalar:',
  advantages: '🎯 Afzalliklari:',
  package: '📦 Komplekt:',
};
const TICK = '✅';        // moslik va afzallik qatorlari oldidan
const PIN = '📌';         // komplekt qatorlari oldidan

/**
 * Tizim ko'rsatmasi.
 *
 * Bu yerda mahsulot haqida hech narsa yo'q — faqat KATALOG USLUBI va
 * javob shakli. Uslub qoidalari yuqoridagi o'lchovdan olingan, ya'ni
 * «chiroyli bo'lsin» emas, «bazadagi 599 ta yaxshi kartaga o'xshasin».
 */
const SYSTEM = [
  "Siz O'zbekistondagi elektronika va aksessuarlar onlayn do'koni uchun",
  'mahsulot kartasi matnini yozasiz. Sizga faqat mahsulot NOMI beriladi.',
  '',
  '── AVVAL MAHSULOTNI ANIQLANG ──',
  'Internetdan qidiring va mahsulotni ANIQLANG: ishlab chiqaruvchining',
  "rasmiy sahifasi, rasmiy do'konlari va yirik marketpleyslardagi (Amazon,",
  "AliExpress, Uzum, Yandex Market, Asaxiy, DNS, Citilink) mahsulot",
  "sahifalari eng ishonchli manba. Forum, blog va sharhlarga ikkinchi",
  'darajali manba sifatida qarang.',
  '',
  "MUHIM: topilmagan ma'lumotni O'YLAB TOPMANG. Quvvat, sig'im, uzunlik,",
  "material, Bluetooth versiyasi, ish vaqti va model raqamini faqat manbada",
  "ko'rgan bo'lsangiz yozing. Ishonchingiz komil bo'lmasa — o'sha",
  "xususiyatni umuman tilga olmang va `notes` da qaysi ma'lumot",
  "topilmaganini ayting. Noto'g'ri raqam do'kon vitrinasiga chiqib ketadi.",
  '',
  '── 1. NOM ──',
  "Xaridor qidiruvga yozadigan so'z BOSHIDA tursin, keyin brend va model,",
  "oxirida farqlovchi ko'rsatkich. Namunalar:",
  '  «Telefon kulleri HK-5 Pro — RGB yoritgichli o\'yin sovutgichi»',
  '  «iPhone uchun original Type-C to Type-C kabel 1m»',
  '  «Powerbank ANKER MagGo 5000mAh — simsiz magnitli tashqi batareya»',
  '  «Simsiz quloqchin WIWU T29 ENC — Bluetooth 5.3, ikki mikrofonli»',
  'Qoidalar:',
  `  - Uzunligi ${AI.sampleTitleMin}–${AI.sampleTitleMax} belgi (eng yaxshisi ~60–70).`,
  "  - Lotin yozuvidagi o'zbek tili. Kirill harflari ISHLATILMAYDI.",
  '  - Brend va model asl yozuvida qoladi (WIWU, Type-C, MagSafe, HK-5 Pro).',
  "  - Raqamli ko'rsatkich bo'lsa kiriting: 65W, 10000mAh, 1m, 15.6\".",
  "  - Moslikni «X uchun» bilan yozing (masalan «iPhone 16 Pro uchun»).",
  "  - Qo'shimcha izoh «—» tiredan keyin qo'yiladi.",
  "  - HAR SO'ZNI katta harf bilan boshlamang, hammasini katta qilmang.",
  '  - Narx, chegirma, «eng yaxshi», «arzon» kabi so\'zlar YO\'Q.',
  '',
  '── 2. AFZALLIKLAR ──',
  `${B.fewThreshold} yoki 6 ta qator. Har biri: mos EMOJI + probel + jumla.`,
  'Qoidalar:',
  '  - Bitta qator — bitta fikr. Ichida yangi qator yoki nuqta-vergul yo\'q.',
  `  - Uzunligi 40–${B.softLineLength} belgi (eng yaxshisi ~50), 6–8 so'z.`,
  '  - Nuqta bilan TUGAMAYDI.',
  "  - Tuzilishi «xususiyat + u nima beradi»: «⚡ 65W tezkor quvvatlash",
  "    telefonni 30 daqiqada to'ldiradi».",
  "  - Bo'sh maqtov yozmang («sifatli», «ishonchli», «eng yaxshi») — har",
  '    qatorda aniq foyda bo\'lsin.',
  '  - Ikki qator bir xil narsani aytmasin.',
  '  - Eng ko\'p ishlatiladigan emojilar: ✅ 🛡️ ⚡ 🔌 🔋 🌐 💡 📦 📱 📏 💎 🧲 🪶 ✨',
  '',
  '── 3. BATAFSIL TAVSIF ──',
  "Uni BO'LAKLAB qaytarasiz, tayyor matn qilib emas — matnni tizim yig'adi.",
  '  intro       — 1 ta paragraf: emoji + mahsulot nima ekani va kimga',
  '                mos ekani. 150–250 belgi.',
  '  features    — 4–6 ta paragraf, har biri emoji bilan boshlanadi va',
  '                BITTA xususiyatni ochib beradi (100–250 belgi).',
  "                Afzalliklar ro'yxatini so'zma-so'z takrorlamang —",
  '                bu yerda tushuntirish beriladi.',
  "  compatible  — 4–8 ta qisqa qator: qaysi qurilma/model mos keladi.",
  '                Emoji va belgi QO\'YMANG, tizim o\'zi qo\'yadi.',
  '  advantages  — 6–10 ta qisqa qator: ko\'rsatkich va ustunliklar',
  "                («65W tezkor quvvatlash», «2 metr uzunlik»). Belgisiz.",
  "  package     — qutida nima borligi, 1–4 qator. Belgisiz. Bilmasangiz",
  '                faqat mahsulotning o\'zini yozing.',
  '  outro       — yakuniy 1 ta jumla, 🎁 emojisi bilan boshlanadi.',
  '',
  '── JAVOB ──',
  'FAQAT JSON qaytaring. Izoh, sarlavha, markdown belgisi (```, **, #) yo\'q.',
  'Tuzilishi aynan shunday:',
  '{"identified":"aniqlangan mahsulot nomi va turi",',
  ' "confidence":"high",',
  ' "sources":["rasmiy sayt yoki marketpleys domeni"],',
  ' "title":"…",',
  ' "benefits":["⚡ …","🛡️ …"],',
  ' "about":{"intro":"…","features":["…"],"compatible":["…"],',
  '          "advantages":["…"],"package":["…"],"outro":"🎁 …"},',
  ' "notes":"topilmagan ma\'lumot haqida qisqa izoh yoki bo\'sh satr"}',
  '',
  '"confidence": "high" — mahsulot aniq topildi; "medium" — o\'xshashi',
  'topildi, ba\'zi xususiyat noaniq; "low" — mahsulot aniqlanmadi.',
  '"low" bo\'lsa ham javob bering, lekin faqat nomdan ANIQ ko\'rinib',
  'turgan narsani yozing va `notes` da nima noaniqligini ayting.',
  'Barcha matn — lotin yozuvidagi o\'zbek tilida.',
].join('\n');

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Ro'yxat belgisi — model ba'zan qator boshiga qo'shib yuboradi.
const LIST_MARK = /^\s*(?:[-*•‣▪]|\d+[.)])\s*/;
// Qator boshidagi emoji (variant selektori va ZWJ birikmalari bilan).
//
// `u` BAYROG'I MAJBURIY. Usiz emoji sinfi surrogat juftlikni ikkita
// alohida belgi deb ko'radi va `🎮` ning faqat BIRINCHI yarmini kesib
// tashlaydi — natijada matnda `` paydo bo'ladi. Bu aynan shu yerda
// o'lchangan xato, shuning uchun izoh qoldirilgan.
const LEAD_EMOJI = /^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*)+/u;

const toLines = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : []);

/**
 * Paragraflar (`features`): faqat ro'yxat belgisi olinadi.
 * Boshidagi EMOJI ataylab qoladi — katalogda har paragraf emoji bilan
 * boshlanadi (852 tadan 837 tasida).
 */
const cleanParas = (v, max) => toLines(v)
  .map((s) => clean(s).replace(LIST_MARK, '').trim())
  .filter(Boolean)
  .slice(0, max);

/**
 * Ro'yxat qatorlari (`compatible`, `advantages`, `package`): belgi ham,
 * boshidagi emoji ham olinadi — ularning oldiga `✅` yoki `📌` ni KOD
 * qo'yadi, aks holda ikkita emoji yonma-yon tushardi.
 */
const cleanList = (v, max) => cleanParas(v, max)
  .map((s) => s.replace(LEAD_EMOJI, '').trim())
  .filter(Boolean);

/**
 * Batafsil tavsifni katalog skeleti bo'yicha yig'adi.
 *
 * Skelet 194 ta mahsulotda o'lchangan tartib: kirish → xususiyatlar →
 * moslik → afzalliklar → komplekt → yakun. Paragraflar orasida bitta
 * bo'sh qator; sarlavha va belgilar shu yerda qo'yiladi, modeldan
 * kelmaydi.
 */
export function buildAbout(a = {}) {
  const out = [];
  const push = (s) => { if (out.length) out.push(''); out.push(s); };

  const intro = clean(a.intro);
  if (intro) push(intro);

  for (const f of cleanParas(a.features, 8)) push(f);

  const compatible = cleanList(a.compatible, 10);
  if (compatible.length) push([HEAD.compatible, ...compatible.map((l) => `${TICK} ${l}`)].join('\n'));

  const advantages = cleanList(a.advantages, 12);
  if (advantages.length) push([HEAD.advantages, ...advantages.map((l) => `${TICK} ${l}`)].join('\n'));

  const pkg = cleanList(a.package, 6);
  if (pkg.length) push([HEAD.package, ...pkg.map((l) => `${PIN} ${l}`)].join('\n'));

  const outro = clean(a.outro);
  if (outro) push(outro);

  return out.join('\n');
}

/**
 * Model javobini o'qiydi.
 *
 * Buzuq javobda `null` qaytadi — chaqiruvchi tomon xato ko'rsatadi.
 * Yarim tayyor natija qaytarilmaydi: nusxa olinadigan matnda «yarmi
 * yo'q» holat eng chalg'ituvchisi bo'lardi.
 */
export function parseSampleJson(text) {
  const cleaned = String(text || '').replace(/```json\s*|```/gi, '').trim();
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (!m) return null;

  let data;
  try { data = JSON.parse(m[0]); } catch { return null; }

  const title = clean(data.title).slice(0, 300);

  // Afzalliklar `benefits.js` dagi AYNI qoidalar bilan tozalanadi —
  // bitta manba, ikki xil natija bo'lmasin. Chegaradan o'tmasa
  // (juda uzun qator, takror) — bo'sh ro'yxat, xato emas: nom va
  // tavsif baribir kerakli natija.
  let benefits = [];
  try {
    benefits = normalizeBenefits(
      (Array.isArray(data.benefits) ? data.benefits : [])
        .map((s) => String(s ?? '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')),
    );
  } catch { benefits = []; }

  const about = buildAbout(data.about || {});
  if (!title && !benefits.length && !about) return null;

  const conf = String(data.confidence || '').toLowerCase();
  return {
    identified: clean(data.identified).slice(0, 200),
    confidence: ['high', 'medium', 'low'].includes(conf) ? conf : 'medium',
    sources: cleanList(data.sources, 6).map((s) => s.slice(0, 80)),
    title,
    benefits,
    about,
    notes: clean(data.notes).slice(0, 400),
  };
}

/**
 * Natijani katalog o'lchoviga solishtiradi.
 *
 * Bu TO'SIQ EMAS — natija baribir ko'rsatiladi. Maqsad: nusxa olishdan
 * oldin «bu yerga qarang» deb belgilab qo'yish, chunki matn keyin
 * to'g'ridan-to'g'ri vitrinaga tushadi.
 */
export function checkSample(r) {
  const warn = [];
  const t = r.title.length;
  if (!t) warn.push('nom yozilmadi');
  else if (t < AI.sampleTitleMin) warn.push(`nom qisqa (${t} belgi, katalogda ~60)`);
  else if (t > AI.sampleTitleMax) warn.push(`nom uzun (${t} belgi, katalogda ~60)`);
  if (/[а-яА-Я]/.test(r.title)) warn.push('nomda kirill harflari bor');

  const n = r.benefits.length;
  if (!n) warn.push('afzalliklar yozilmadi');
  else if (n < B.fewThreshold) warn.push(`afzallik kam (${n} ta, katalogda 5–6)`);
  else if (n > B.manyThreshold) warn.push(`afzallik ko'p (${n} ta, katalogda 5–6)`);

  const long = r.benefits.filter((l) => l.length > B.softLineLength).length;
  if (long) warn.push(`${long} ta afzallik qatori ${B.softLineLength} belgidan uzun`);

  const a = r.about.length;
  if (!a) warn.push('batafsil tavsif yozilmadi');
  else if (a < AI.sampleAboutMin) warn.push(`tavsif qisqa (${a} belgi, katalogda ~1400)`);

  if (r.confidence === 'low') warn.push("mahsulot aniq topilmadi — ma'lumotni tekshiring");
  return warn;
}

/**
 * Bitta mahsulot nomi bo'yicha karta matnini yozdiradi.
 *
 * Bitta so'rov — bitta javob, shuning uchun bu yerda partiya ham, oqim
 * ham yo'q (afzallik va kalit so'z bo'limlaridagidan farqi shu).
 *
 * @param {string} query  foydalanuvchi yozgan nom («Hk-5 Pro»)
 * @param {object} opts   { webSearch }
 */
export async function generateSample(query, { webSearch = AI.sampleWebSearch } = {}) {
  const q = clean(query);
  if (!q) throw new Error('Mahsulot nomi yozilmadi');
  if (q.length > AI.sampleQueryMax) throw new Error(`Nom juda uzun (${AI.sampleQueryMax} belgigacha)`);
  if (!aiReady(AI.sampleModels)) {
    throw new Error("AI tayyor emas — kie.ai kaliti yoki model mavjud emas");
  }

  const t0 = Date.now();
  const { text, usage, model } = await chat(
    [{ role: 'system', content: SYSTEM },
     { role: 'user', content: `Mahsulot nomi: ${q}\n\nShu mahsulot uchun karta matnini yozing.` }],
    {
      models: AI.sampleModels,
      maxTokens: AI.sampleMaxTokens,
      timeoutMs: AI.sampleTimeoutMs,
      webSearch,
    },
  );

  const parsed = parseSampleJson(text);
  if (!parsed) throw new Error("Model javobini o'qib bo'lmadi — qayta urinib ko'ring");

  return {
    query: q,
    ...parsed,
    warnings: checkSample(parsed),
    meta: {
      model,
      webSearch,
      ms: Date.now() - t0,
      tokens: (usage.prompt_tokens || 0) + (usage.completion_tokens || 0),
    },
  };
}

export const __test = { buildAbout, parseSampleJson, checkSample, SYSTEM };
