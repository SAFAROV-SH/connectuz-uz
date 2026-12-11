// kie.ai chat-completions mijozi (OpenAI-mos format).
//
// Bir nechta model ketma-ket sinaladi: birinchisi ishlamasa (limit tugadi,
// model vaqtincha o'chirilgan, javob kechikdi) — ikkinchisiga o'tiladi.
// Xato bergan model qisqa muddatga chetlab o'tiladi, shuning uchun buzuq
// model har bir qidiruvni sekinlashtirmaydi.
//
// DIQQAT: 401 (Unauthorized) — modelning emas, KALITNING muammosi. Barcha
// modellar bitta KIE_API_KEY bilan ishlaydi, shuning uchun kalit noto'g'ri
// bo'lsa zaxira model ham yordam bermaydi.
import { CONFIG } from './config.js';

const AI = CONFIG.ai;

// Xato bergan modelni chetlab o'tish muddati (ketma-ket xatolar bo'yicha)
const COOLDOWNS = [15000, 60000, 300000];   // 15 s -> 1 daq -> 5 daq

// O'TKINCHI xatolar: kie.ai tomonidagi vaqtinchalik nosozlik yoki tarmoq
// uzilishi. Ular modelning aybi EMAS, shuning uchun ikki xil munosabat:
//   1) o'sha modelga qisqa tanaffusdan keyin QAYTA urinamiz;
//   2) baribir yiqilsa, navbatdan chiqarish muddati eng qisqasi bo'ladi.
// Aks holda bitta tasodifiy 500 butun modelni 5 daqiqaga o'chirib qo'yardi
// va keyingi qidiruvlar ham filtrsiz qolardi (o'lchovda 10 tadan 2 tasi).
const TRANSIENT_HTTP = new Set([408, 429, 500, 502, 503, 504]);
const isTransient = (e) =>
  TRANSIENT_HTTP.has(Number(e.code)) ||
  /vaqt tugadi|fetch failed|ECONNRESET|ETIMEDOUT|socket hang up|network/i.test(e.message || '');
const RETRY_DELAY_MS = Number(process.env.AI_RETRY_DELAY_MS || 900);

/**
 * Har bir model uchun alohida holat — biri yiqilsa ikkinchisi ishlaydi.
 *
 * Xarita TALAB BO'YICHA to'ldiriladi: filtr va kalit so'z yaratish turli
 * modellar ro'yxatidan foydalanadi (birinchisi tez va arzon, ikkinchisi
 * chuqurroq), shuning uchun ro'yxatni oldindan bilib bo'lmaydi.
 */
const health = new Map();
const healthOf = (m) => {
  if (!health.has(m)) {
    health.set(m, { model: m, calls: 0, errors: 0, fails: 0, pausedUntil: 0, lastError: null, lastMs: 0 });
  }
  return health.get(m);
};
for (const m of AI.models) healthOf(m);

export const aiStats = {
  calls: 0, errors: 0, promptTokens: 0, completionTokens: 0,
  lastError: null, lastMs: 0, lastModel: null,
};

const paused = (h) => Date.now() < h.pausedUntil;
const available = (models = AI.models) => models.filter((m) => !paused(healthOf(m)));

export const aiReady = (models) => Boolean(AI.enabled && AI.key) && available(models).length > 0;

/** Model manzili: https://api.kie.ai/<model>/v1/chat/completions */
export function aiEndpoint(model = AI.models[0]) {
  if (AI.url) return AI.url;
  return `${AI.base.replace(/\/+$/, '')}/${model}/v1/chat/completions`;
}

/** Gemini/GPT javobida `content` matn yoki qismlar massivi bo'lishi mumkin. */
function readContent(msg) {
  const c = msg?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((x) => (typeof x === 'string' ? x : x?.text || '')).join('');
  return '';
}

/** Bitta modelga bitta so'rov. Xatoda Error tashlaydi. */
async function callModel(model, messages, { maxTokens, webSearch, timeoutMs }) {
  const body = {
    model: AI.modelId || model,
    messages,
    temperature: 0,          // tasniflash — ijod emas, barqaror javob kerak
    max_tokens: maxTokens,
    stream: false,
  };
  // Internetdan tekshirish: faqat "mahsulot profili" so'rovida yoqiladi.
  if (webSearch) {
    body.tools = [{ type: 'function', function: { name: 'googleSearch', description: 'Search Google', parameters: { type: 'object', properties: {} } } }];
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(aiEndpoint(model), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${AI.key}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const raw = await res.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(`javob JSON emas (HTTP ${res.status}): ${raw.slice(0, 120)}`); }

    // kie.ai xatolarni HTTP 200 bilan ham qaytaradi: {"code":401,"msg":"..."}
    if (!data.choices) {
      const code = data.code ?? res.status;
      const err = new Error(`kie.ai ${code}: ${data.msg || data.error?.message || raw.slice(0, 120)}`);
      err.code = code;
      throw err;
    }
    return { text: readContent(data.choices[0]?.message).trim(), usage: data.usage || {} };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error(`vaqt tugadi (${timeoutMs} ms)`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Bitta modelga so'rov, o'tkinchi xatoda BIR MARTA qayta urinish bilan.
 * Doimiy xato (401 kalit, 422 noma'lum model) darhol qaytariladi — qayta
 * urinish faqat vaqt yo'qotardi.
 */
async function callWithRetry(model, messages, opts) {
  try {
    return await callModel(model, messages, opts);
  } catch (e) {
    if (!isTransient(e)) throw e;
    console.warn(`[ai] ${model} o'tkinchi xato (${e.code || '—'}), qayta urinilmoqda: ${e.message.slice(0, 90)}`);
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    return callModel(model, messages, opts);
  }
}

/**
 * Modellarni navbat bilan sinaydi va birinchi muvaffaqiyatli javobni qaytaradi.
 * Hammasi yiqilsa — Error (chaqiruvchi tomon "hammasini qoldirish"ga qaytadi).
 */
export async function chat(messages, {
  maxTokens = 256, webSearch = false, timeoutMs = AI.timeoutMs,
  // `models` — shu chaqiruv uchun boshqa navbat. Mos kelish filtri tez
  // modelni, kalit so'z yaratish esa chuqurroq modelni ishlatadi.
  models = AI.models,
} = {}) {
  if (!AI.enabled || !AI.key) throw new Error('kie.ai kaliti kiritilmagan (KIE_API_KEY)');

  const queue = available(models);
  if (!queue.length) {
    const soonest = Math.min(...models.map((m) => healthOf(m).pausedUntil));
    throw new Error(`AI vaqtincha o'chirilgan (${Math.ceil((soonest - Date.now()) / 1000)} s) — oxirgi xato: ${aiStats.lastError}`);
  }

  const errors = [];
  for (const model of queue) {
    const h = healthOf(model);
    const t0 = Date.now();
    try {
      const { text, usage } = await callWithRetry(model, messages, { maxTokens, webSearch, timeoutMs });
      h.calls++; h.fails = 0; h.pausedUntil = 0; h.lastError = null; h.lastMs = Date.now() - t0;
      aiStats.calls++;
      aiStats.promptTokens += usage.prompt_tokens || 0;
      aiStats.completionTokens += usage.completion_tokens || 0;
      aiStats.lastMs = Date.now() - t0;
      aiStats.lastModel = model;
      return { text, usage, model };
    } catch (e) {
      const msg = e.message.slice(0, 200);
      h.errors++; h.fails++; h.lastError = msg;
      // 422 — bunday model kie.ai da yo'q (sozlama xatosi): uzoq tanaffus.
      // O'tkinchi xato (500, timeout) — kie.ai vaqtincha band: eng qisqa
      // tanaffus, aks holda bitta tasodifiy nosozlik keyingi qidiruvlarni
      // ham filtrsiz qoldirardi.
      h.pausedUntil = Date.now() + (
        e.code === 422 ? 3600000
        : isTransient(e) ? COOLDOWNS[0]
        : COOLDOWNS[Math.min(h.fails - 1, COOLDOWNS.length - 1)]);
      if (isTransient(e)) h.fails = 0;      // o'tkinchi xato "ketma-ketlik"ka qo'shilmaydi
      aiStats.errors++;
      aiStats.lastError = msg;
      errors.push(`${model}: ${msg}`);
      console.error(`[ai] ${model} yiqildi — ${msg}`);
      // 401 = kalit muammosi; qolgan modellar ham xuddi shu kalitni ishlatadi,
      // shuning uchun navbatni davom ettirish keraksiz kechikish beradi.
      if (e.code === 401 || e.code === 403) {
        for (const m of queue) {
          const hh = healthOf(m);
          if (hh.pausedUntil < Date.now()) { hh.fails++; hh.lastError = msg; hh.pausedUntil = h.pausedUntil; }
        }
        break;
      }
    }
  }
  throw new Error(errors.join(' | ').slice(0, 300));
}

export function aiStatus() {
  return {
    enabled: AI.enabled,
    ready: aiReady(),
    models: AI.models,
    keywordModels: AI.keywordModels,
    active: available()[0] || null,
    webSearch: AI.webSearch,
    calls: aiStats.calls,
    errors: aiStats.errors,
    tokens: { prompt: aiStats.promptTokens, completion: aiStats.completionTokens },
    lastModel: aiStats.lastModel,
    lastError: aiStats.lastError,
    // Ikkala ro'yxat ham ko'rsatiladi: filtr va kalit so'z yaratish
    // turli modellarni ishlatadi, holatlari ham alohida.
    perModel: [...new Set([...AI.models, ...AI.keywordModels])].map((m) => {
      const h = healthOf(m);
      return {
        model: m, calls: h.calls, errors: h.errors, lastError: h.lastError,
        pausedSec: paused(h) ? Math.ceil((h.pausedUntil - Date.now()) / 1000) : 0,
      };
    }),
  };
}
