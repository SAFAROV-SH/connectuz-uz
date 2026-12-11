// AI ko'rsatmalari (promptlar) — kategoriya bo'yicha, diskda saqlanadi.
//
// NEGA SAQLANADI. Prompt bir marta yozilib bitmaydi: birinchi natijani
// ko'rib, "buni ham qo'sh", "bunday yozma" deb tuzatib boriladi. Har safar
// qaytadan yozish esa ishni bekorga sekinlashtirardi.
//
// Har bir kategoriyaning o'z prompti bor: kabel uchun yozilgan ko'rsatma
// quloqchinga to'g'ri kelmaydi. `default` — kategoriya tanlanmaganda yoki
// hali o'z prompti yozilmaganda ishlatiladigan namuna.
//
// ── HAR BIR BO'LIMNING O'Z FAYLI ─────────────────────────────────
//
// Kalit so'z prompti va afzallik prompti butunlay boshqa vazifani
// tasvirlaydi (biri qidiruv so'zi, ikkinchisi sotuvchi matn), shuning
// uchun ular aralashmasligi kerak. Bu fayl faqat SAQLASH mexanizmini
// beradi, har bir bo'lim o'z faylini va o'z namunasini oladi.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');

const MAX = 4000;

/**
 * Bitta prompt saqlagichini yaratadi.
 *
 * @param {string} fileName `.state/` ichidagi fayl nomi
 * @param {string} sample   boshlang'ich namuna (o'zgartirilishi KUTILADI)
 */
export function createPromptStore(fileName, sample) {
  const FILE = path.join(STATE_DIR, fileName);
  let cached = null;

  function readAll() {
    if (cached) return cached;
    try {
      const disk = JSON.parse(readFileSync(FILE, 'utf8'));
      cached = (disk && typeof disk === 'object') ? disk : {};
    } catch { cached = {}; }        // fayl yo'q yoki buzuq — bo'sh boshlaymiz
    return cached;
  }

  /** Kategoriya prompti. Yo'q bo'lsa — umumiy, u ham yo'q bo'lsa — namuna. */
  function getPrompt(categoryId = '') {
    const all = readAll();
    const own = all[categoryId || 'default'];
    return {
      prompt: own?.prompt ?? all.default?.prompt ?? sample,
      // `own` — shu kategoriyaning O'Z prompti bormi (interfeys buni ko'rsatadi)
      own: Boolean(own?.prompt),
      updatedAt: own?.updatedAt || null,
      sample: !own?.prompt && !all.default?.prompt,
    };
  }

  function savePrompt(categoryId, prompt) {
    const text = String(prompt ?? '').trim();
    if (!text) throw new Error('Prompt bo\'sh');
    if (text.length > MAX) throw new Error(`Prompt juda uzun (${text.length} / ${MAX} belgi)`);

    const all = readAll();
    all[categoryId || 'default'] = { prompt: text, updatedAt: new Date().toISOString() };
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify(all, null, 2));
    cached = all;
    return getPrompt(categoryId);
  }

  /** Qaysi kategoriyalarda o'z prompti bor — interfeysda belgilanadi. */
  const promptedCategories = () => Object.keys(readAll()).filter((k) => k !== 'default');

  return { getPrompt, savePrompt, promptedCategories, SAMPLE_PROMPT: sample };
}
