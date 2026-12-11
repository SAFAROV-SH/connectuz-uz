// Afzalliklarni AI bilan yozish — kie.ai orqali.
//
// Bo'linish aniq: SIZ mahsulot toifasi va uslub haqida nima bilishni
// yozasiz, tizim esa javob SHAKLINI va xavfsizlik qoidalarini ushlab
// turadi. Prompt matni to'liq sizniki; JSON tuzilishi, raqamlash va
// tozalash — tizimniki.
//
// ── KALIT SO'ZLARDAN FARQI ───────────────────────────────────────
//
// Kalit so'z — xaridor YOZADIGAN so'z, ya'ni qisqa va texnik. Afzallik —
// xaridor O'QIYDIGAN jumla, ya'ni u to'g'ri, tushunarli va sotuvchi
// bo'lishi kerak. Shu sabab bu yerda:
//
//   · manba `about` (to'liq tavsif), `description` emas — aynan
//     `description` tuzatilayotgan maydon, uni modelga qaytarib berish
//     "bor narsani qayta yoz" degani bo'lardi;
//   · tavsifdan ancha ko'proq belgi yuboriladi (~700), chunki model
//     mahsulot nima qila olishini TUSHUNISHI kerak;
//   · partiya kichikroq — har bir mahsulotga uzunroq javob yoziladi.
//
// ── JAVOB SHARTNOMASI ────────────────────────────────────────────
//
//   {"items":[{"i":1,"benefits":["🛡️ …","⚡ …"]},{"i":2,"benefits":["…"]}]}
//
//   i         — mahsulot RAQAMI (ro'yxatda berilgani). Majburiy.
//   benefits  — afzallik qatorlari massivi.
//
// Nega har bir yozuvda o'z raqami bor: model bitta mahsulotni tushirib
// qoldirsa, qolganlari SILJIMAYDI. Bu loyihada allaqachon o'rganilgan
// dars — `src/relevance.js` da javob formati aynan shu sababdan
// `<raqam>|...` ko'rinishiga o'tkazilgan.
//
// Raqami kelmagan mahsulot shunchaki O'TKAZIB YUBORILADI — uning eski
// afzalliklari joyida qoladi. Taxmin qilinmaydi.
//
// ── Nega natija darhol saqlanmaydi ───────────────────────────────
//
// Model javobi avval EKRANGA chiqadi, saqlash alohida qadam. Bu yerda
// bu kalit so'zlardagidan ham muhimroq: afzallik matni MIJOZGA ko'rinadi,
// ya'ni yomon prompt darhol vitrinaga chiqib ketardi.
import { CONFIG } from './config.js';
import { chat, aiReady } from './ai.js';
import { normalizeBenefits } from './benefits.js';

const AI = CONFIG.ai;

/**
 * Tizim ko'rsatmasi — javob SHAKLI uchun javob beradi.
 *
 * Bu yerda mahsulot haqida hech narsa yozilmagan: uni foydalanuvchi
 * o'zining promptida aytadi. Bu yerda faqat "qanday qaytar" turadi.
 */
const SYSTEM = [
  "Siz O'zbekiston onlayn do'koni uchun mahsulot kartasidagi AFZALLIKLAR",
  "ro'yxatini yozasiz. Har bir qator — bitta afzallik, xaridor uni bir",
  'qarashda o\'qiydi.',
  '',
  'JAVOB FAQAT JSON bo\'lsin. Izoh, sarlavha, markdown belgisi yo\'q.',
  'Tuzilishi aynan shunday:',
  '{"items":[{"i":1,"benefits":["🛡️ birinchi afzallik","⚡ ikkinchi"]},{"i":2,"benefits":["..."]}]}',
  '',
  '"i" — mahsulotning ro\'yxatdagi RAQAMI. Har bir mahsulot uchun bittadan',
  'yozuv qaytaring va raqamni o\'zgartirmang.',
  '',
  'Qoidalar:',
  '- Matn O\'ZBEK tilida (lotin yozuvida).',
  '- Har bir qator mos EMOJI bilan boshlansin, keyin bitta probel.',
  '- Bitta qator — bitta fikr. Ichida yangi qator, nuqta-vergul yoki',
  '  ro\'yxat belgisi (-, •, 1.) bo\'lmasin.',
  `- Qator uzunligi ${CONFIG.benefits.softLineLength} belgidan oshmasin.`,
  '- Faqat SHU mahsulotga tegishli bo\'lsin. Berilgan tavsifda yo\'q narsani',
  '  O\'YLAB TOPMANG: raqam, material yoki moslikni taxmin qilmang.',
  '- Narx, chegirma, yetkazib berish va kafolat haqida yozmang.',
  '- "Sifatli", "ishonchli", "eng yaxshi" kabi bo\'sh maqtovni yozmang —',
  '  har bir qatorda aniq foyda bo\'lsin.',
  '- Takrorlanmasin: ikki qator bir xil narsani aytmasin.',
].join('\n');

/** Foydalanuvchi promptidan keyin qo'yiladigan qism: mahsulotlar ro'yxati. */
function buildUser(userPrompt, batch) {
  const L = [];
  L.push(userPrompt.trim());
  L.push('');
  L.push(`Quyidagi ${batch.length} ta mahsulotning HAR BIRI uchun `
       + `${AI.benefitMin}–${AI.benefitMax} ta afzallik yozing.`);
  L.push('');
  for (const [i, p] of batch.entries()) {
    L.push(`${i + 1}. ${p.title}`);
    if (p.brand && p.brand !== '(brendsiz)') L.push(`   brend: ${p.brand}`);
    // To'liq tavsif — afzallik uchun YAGONA ishonchli manba. Model shu
    // yerdagi ma'lumotdan foydalanadi, o'ylab topmaydi.
    if (p.about) {
      const a = String(p.about).replace(/\s+/g, ' ').trim().slice(0, AI.benefitDescChars);
      if (a) L.push(`   tavsif: ${a}`);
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
 * @returns {Map<number, string[]>} raqam -> tozalangan afzalliklar
 */
export function parseBenefitJson(text, expected) {
  const out = new Map();

  // Model ba'zan JSON ni ```json ... ``` ichida yoki izoh bilan beradi
  const cleaned = String(text || '').replace(/```json\s*|```/gi, '').trim();

  // Ikki shakl ham qabul qilinadi: `{"items":[…]}` va oddiy `[…]`.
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

    const raw = Array.isArray(it?.benefits) ? it.benefits
      : Array.isArray(it?.b) ? it.b
      : Array.isArray(it?.lines) ? it.lines
      // Model ba'zan qatorlarni bitta matn qilib, `\n` bilan qaytaradi
      : typeof it?.benefits === 'string' ? it.benefits.split(/\r?\n/)
      : null;
    if (!raw) continue;

    // Model ba'zan qator boshiga ro'yxat belgisini qo'shadi ("- 🛡️ …",
    // "• …", "1. …"). Bu bazadagi konvensiyada yo'q, shuning uchun
    // olib tashlanadi — matnning o'zi to'g'ri bo'lsa, shakl uchun
    // butun mahsulotni tashlab yuborish ortiqcha.
    const stripped = raw
      .map((s) => String(s ?? '').replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))
      .filter(Boolean);

    let lines;
    // Tozalash `benefits.js` dagi AYNI qoidalar bilan: bo'shliqlar,
    // takrorlar, uzunlik chegarasi. Bitta manba — ikki xil natija bo'lmasin.
    try { lines = normalizeBenefits(stripped); } catch { continue; }
    if (lines.length) out.set(i, lines);
  }
  return out;
}

const chunk = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

/**
 * Mahsulotlar ro'yxati uchun afzallik yozadi.
 *
 * Partiyalar KETMA-KET yuboriladi (parallel emas): chuqur modellar sekin va
 * qimmat, parallel yuborish esa kie.ai tomonida limitga urilardi. Har bir
 * partiya tugashi bilan `onBatch` chaqiriladi — natija ekranga oqim bilan
 * chiqadi, foydalanuvchi kutib o'tirmaydi.
 *
 * @param {Array}  products [{ _id, title, brand, about, benefits }]
 * @param {string} prompt   foydalanuvchi yozgan ko'rsatma
 * @param {object} opts     { onBatch, signal }
 */
export async function generateBenefits(products, prompt, { onBatch, signal } = {}) {
  if (!aiReady(AI.benefitModels)) {
    throw new Error('AI tayyor emas — kie.ai kaliti yoki model mavjud emas');
  }
  if (!String(prompt || '').trim()) throw new Error('Prompt yozilmagan');
  if (!products.length) throw new Error('Mahsulot tanlanmadi');

  const batches = chunk(products, AI.benefitBatch);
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
          models: AI.benefitModels,
          maxTokens: AI.benefitMaxTokens,
          timeoutMs: AI.benefitTimeoutMs,
        },
      );
      stats.tokens += (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
      stats.model = model;

      const map = parseBenefitJson(text, batch.length);
      for (const [i, p] of batch.entries()) {
        const lines = map.get(i + 1);
        if (!lines) { stats.skipped++; continue; }     // javob kelmadi — tegmaymiz
        stats.ok++;
        results.push({
          id: p._id,
          title: p.title,
          before: p.benefits || [],
          benefits: lines,
        });
      }
      if (!map.size) error = "javobdan hech narsa o'qilmadi";
    } catch (e) {
      // Bitta partiya yiqilsa qolganlari davom etadi: katta ro'yxatlik
      // ishni bitta tarmoq uzilishi to'xtatib qo'ymasin.
      error = e.message.slice(0, 180);
      stats.failed += batch.length;
      console.error(`[afzallik-ai] ${bi + 1}/${batches.length} partiya yiqildi: ${error}`);
    }

    stats.done++;
    onBatch?.({ index: bi + 1, total: batches.length, results, error, stats: { ...stats } });
  }

  return stats;
}
