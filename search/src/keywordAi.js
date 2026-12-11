// Kalit so'zlarni AI bilan yozish — kie.ai orqali.
//
// Bo'linish aniq: SIZ mahsulot toifasi haqida nima bilishni yozasiz, tizim
// esa javob SHAKLINI va xavfsizlik qoidalarini ushlab turadi. Prompt matni
// to'liq sizniki; JSON tuzilishi, raqamlash va tozalash — tizimniki.
//
// ── JAVOB SHARTNOMASI ────────────────────────────────────────────
//
// Model AYNAN shu ko'rinishda qaytarishi kerak:
//
//   {"items":[{"i":1,"keywords":["type-c kabel","zaryadlash kabeli"]},
//             {"i":2,"keywords":["..."]}]}
//
//   i         — mahsulot RAQAMI (ro'yxatda berilgani). Majburiy.
//   keywords  — kalit so'zlar massivi.
//
// Nega har bir yozuvda o'z raqami bor: model bitta mahsulotni tushirib
// qoldirsa, qolganlari SILJIMAYDI. Bu loyihada allaqachon o'rganilgan dars —
// `src/relevance.js` da javob formati aynan shu sababdan `<raqam>|...`
// ko'rinishiga o'tkazilgan: raqamsiz ro'yxatda bitta yo'qolgan qator
// undan keyingi BARCHA qarorlarni boshqa mahsulotga yopishtirib yuborardi.
//
// Raqami kelmagan mahsulot shunchaki O'TKAZIB YUBORILADI — uning eski
// kalit so'zlari joyida qoladi. Taxmin qilinmaydi.
//
// ── Nega natija darhol saqlanmaydi ───────────────────────────────
//
// Model javobi avval EKRANGA chiqadi, saqlash alohida qadam. Sabab: prompt
// bir marta yozilib bitmaydi — uni sinab, o'qib, tuzatib boriladi. Agar
// har yugurish darhol bazaga yozilsa, yomon prompt 124 ta mahsulotni
// birdan buzib qo'yardi.
import { CONFIG } from './config.js';
import { chat, aiReady } from './ai.js';
import { normalizeKeywords } from './keywords.js';

const AI = CONFIG.ai;

/**
 * Tizim ko'rsatmasi — javob SHAKLI uchun javob beradi.
 *
 * Bu yerda mahsulot haqida hech narsa yozilmagan: uni foydalanuvchi
 * o'zining promptida aytadi. Bu yerda faqat "qanday qaytar" turadi.
 */
const SYSTEM = [
  "Siz O'zbekiston onlayn do'koni uchun mahsulot qidiruv kalit so'zlarini yozasiz.",
  'Kalit so\'z — bu xaridor qidiruv maydoniga YOZADIGAN so\'z yoki ibora.',
  '',
  'JAVOB FAQAT JSON bo\'lsin. Izoh, sarlavha, markdown belgisi yo\'q.',
  'Tuzilishi aynan shunday:',
  '{"items":[{"i":1,"keywords":["birinchi","ikkinchi"]},{"i":2,"keywords":["..."]}]}',
  '',
  '"i" — mahsulotning ro\'yxatdagi RAQAMI. Har bir mahsulot uchun bittadan',
  'yozuv qaytaring va raqamni o\'zgartirmang.',
  '',
  'Qoidalar:',
  '- Kalit so\'zlar kichik harfda.',
  '- Takrorlanmasin.',
  '- Faqat SHU mahsulotga tegishli bo\'lsin. Boshqa mahsulotning nomini yozmang.',
  '- Bitta belgi yoki ma\'nosiz bo\'lak yozmang ("3", "0", "c", "va", "uchun").',
  '- Ko\'p so\'zli ibora ham bo\'lishi mumkin ("type-c kabel"), agar xaridor',
  '  aynan shunday qidirsa.',
  '- Ishonchingiz komil bo\'lmasa, o\'ylab topmang: kamroq, lekin to\'g\'ri yozing.',
].join('\n');

/** Foydalanuvchi promptidan keyin qo'yiladigan qism: mahsulotlar ro'yxati. */
function buildUser(userPrompt, batch) {
  const L = [];
  L.push(userPrompt.trim());
  L.push('');
  L.push(`Quyidagi ${batch.length} ta mahsulotning HAR BIRI uchun ` +
         `${AI.keywordMin}–${AI.keywordMax} ta kalit so'z yozing.`);
  L.push('');
  for (const [i, p] of batch.entries()) {
    L.push(`${i + 1}. ${p.title}`);
    if (p.brand && p.brand !== '(brendsiz)') L.push(`   brend: ${p.brand}`);
    // Tavsif eng qimmatli manba: model raqami, material, ulagich turi
    // aynan o'sha yerda yoziladi. Lekin u uzun bo'lgani uchun qisqartiriladi.
    if (p.description) {
      const d = String(p.description).replace(/\s+/g, ' ').trim().slice(0, AI.keywordDescChars);
      if (d) L.push(`   tavsif: ${d}`);
    }
  }
  return L.join('\n');
}

/**
 * Model javobini o'qiydi.
 *
 * Javob buzuq bo'lsa yoki biror raqam kelmasa — o'sha mahsulot tashlab
 * ketiladi, taxmin qilinmaydi.
 *
 * @returns {Map<number, string[]>} raqam -> tozalangan kalit so'zlar
 */
export function parseKeywordJson(text, expected) {
  const out = new Map();

  // Model ba'zan JSON ni ```json ... ``` ichida yoki izoh bilan beradi
  const cleaned = String(text || '').replace(/```json\s*|```/gi, '').trim();

  // Ikki shakl ham qabul qilinadi: `{"items":[…]}` va oddiy `[…]`.
  // So'ralgani birinchisi, lekin model ba'zan o'ramsiz massiv qaytaradi —
  // javob mazmunan to'g'ri bo'lsa uni shakl uchun tashlab yuborish ortiqcha.
  const objAt = cleaned.indexOf('{');
  const arrAt = cleaned.indexOf('[');
  const useArray = arrAt !== -1 && (objAt === -1 || arrAt < objAt);
  const m = useArray ? cleaned.match(/\[[\s\S]*\]/) : cleaned.match(/\{[\s\S]*\}/);
  if (!m) return out;

  let data;
  try { data = JSON.parse(m[0]); } catch { return out; }

  const items = Array.isArray(data?.items) ? data.items
    : Array.isArray(data) ? data : null;
  if (!items) return out;

  for (const it of items) {
    const i = Number(it?.i ?? it?.index ?? it?.n);
    if (!Number.isInteger(i) || i < 1 || i > expected || out.has(i)) continue;

    const raw = Array.isArray(it?.keywords) ? it.keywords
      : Array.isArray(it?.k) ? it.k
      // Model ba'zan vergul bilan ajratilgan satr qaytaradi
      : typeof it?.keywords === 'string' ? it.keywords.split(',')
      : null;
    if (!raw) continue;

    let words;
    // Tozalash `keywords.js` dagi AYNI qoidalar bilan: kichik harf,
    // takrorsiz, uzunlik chegarasi. Bitta manba — ikki xil natija bo'lmasin.
    try { words = normalizeKeywords(raw); } catch { continue; }
    if (words.length) out.set(i, words);
  }
  return out;
}

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/**
 * Mahsulotlar ro'yxati uchun kalit so'z yozadi.
 *
 * Partiyalar KETMA-KET yuboriladi (parallel emas): chuqur modellar sekin va
 * qimmat, parallel yuborish esa kie.ai tomonida limitga urilardi. Har bir
 * partiya tugashi bilan `onBatch` chaqiriladi — natija ekranga oqim bilan
 * chiqadi, foydalanuvchi kutib o'tirmaydi.
 *
 * @param {Array}  products  [{ _id, title, brand, description, keywords }]
 * @param {string} prompt    foydalanuvchi yozgan ko'rsatma
 * @param {object} opts      { onBatch, signal }
 */
export async function generateKeywords(products, prompt, { onBatch, signal } = {}) {
  if (!aiReady(AI.keywordModels)) {
    throw new Error("AI tayyor emas — kie.ai kaliti yoki model mavjud emas");
  }
  if (!String(prompt || '').trim()) throw new Error('Prompt yozilmagan');
  if (!products.length) throw new Error('Mahsulot tanlanmadi');

  const batches = chunk(products, AI.keywordBatch);
  const stats = { batches: batches.length, done: 0, ok: 0, failed: 0, skipped: 0, tokens: 0, model: null };

  for (const [bi, batch] of batches.entries()) {
    if (signal?.aborted) break;

    const results = [];
    let error = null;

    try {
      const { text, usage, model } = await chat(
        [{ role: 'system', content: SYSTEM },
         { role: 'user', content: buildUser(prompt, batch) }],
        {
          models: AI.keywordModels,
          maxTokens: AI.keywordMaxTokens,
          timeoutMs: AI.keywordTimeoutMs,
        },
      );
      stats.tokens += (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
      stats.model = model;

      const map = parseKeywordJson(text, batch.length);
      for (const [i, p] of batch.entries()) {
        const words = map.get(i + 1);
        if (!words) { stats.skipped++; continue; }     // javob kelmadi — tegmaymiz
        stats.ok++;
        results.push({
          id: p._id,
          title: p.title,
          before: p.keywords || [],
          keywords: words,
        });
      }
      if (!map.size) error = "javobdan hech narsa o'qilmadi";
    } catch (e) {
      // Bitta partiya yiqilsa qolganlari davom etadi: 124 ta mahsulotlik
      // ishni bitta tarmoq uzilishi to'xtatib qo'ymasin.
      error = e.message.slice(0, 180);
      stats.failed += batch.length;
      console.error(`[kalit-ai] ${bi + 1}/${batches.length} partiya yiqildi: ${error}`);
    }

    stats.done++;
    onBatch?.({ index: bi + 1, total: batches.length, results, error, stats: { ...stats } });
  }

  return stats;
}
