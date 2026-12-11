// Narx / matn normalizatsiyasi va umumiy yordamchilar.
import { createHash } from 'node:crypto';

/** "13 828 551 soʻm" | "9 169 000 so'm" | 19490000  ->  13828551 */
export function toNumber(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  // Yandex ` ` (NBSP), ` ` (narrow NBSP) ishlatadi
  const digits = String(v).replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Eski narxni tekshiradi. Marketplace'larda buzuq ma'lumot uchraydi
 * (masalan Asaxiy'da 9 169 000 so'mlik telefonga "142 908 089 000" eski narx).
 * Qoida: eski narx joriydan katta, lekin 10 barobardan oshmasligi kerak.
 */
export function sanitizeOldPrice(oldPrice, price) {
  if (!oldPrice || !price) return null;
  if (oldPrice <= price) return null;
  if (oldPrice > price * 10) return null;   // ishonchsiz ma'lumot
  return oldPrice;
}

export function discountPercent(price, oldPrice) {
  if (!oldPrice || !price || oldPrice <= price) return null;
  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

export function fmtSum(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('ru-RU').format(n) + " so'm";
}

export function cleanText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

export function absUrl(href, base) {
  if (!href) return null;
  try { return new URL(href, base).toString(); } catch { return null; }
}

/** Bitta mahsulot obyektini yagona ko'rinishga keltiradi. */
export function normalizeProduct(raw, source) {
  const price = toNumber(raw.price);
  if (!price) return null;                       // narxsiz mahsulot analiz uchun foydasiz
  const title = cleanText(raw.title);
  if (!title) return null;
  const oldPrice = sanitizeOldPrice(toNumber(raw.oldPrice), price);
  return {
    source,
    // Barqaror identifikator: AI filtri qaysi mahsulotni olib tashlaganini
    // brauzerga shu kalit orqali aytadi (indeks oqimda o'zgarib ketadi).
    uid: createHash('sha1').update(`${source}|${raw.url || ''}|${title}`).digest('hex').slice(0, 12),
    title,
    price,
    oldPrice,
    discount: discountPercent(price, oldPrice),
    image: raw.image || null,
    imageFallback: raw.imageFallback || null,
    url: raw.url || null,
    rating: raw.rating ?? null,
    reviews: raw.reviews ?? null,
    seller: raw.seller ?? null,
    // Sotuv soni. Marketplace'lar buni har xil davr uchun beradi, shuning uchun
    // raqam bilan birga davri ham saqlanadi — UI "hafta" va "jami"ni aralashtirmasin.
    // Hozircha faqat Uzum beradi (haftalik), qolganlarida null.
    sold: toNumber(raw.sold),
    soldPeriod: toNumber(raw.sold) ? (raw.soldPeriod || 'week') : null,
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Xatolikda qayta urinish (eksponensial kutish bilan). */
export async function retry(fn, { tries = 2, delay = 1200, onError, giveUp } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try { return await fn(i); }
    catch (e) {
      lastErr = e;
      // Ba'zi xatolar qayta urinishdan tuzalmaydi (masalan "natija topilmadi") —
      // ularda darhol to'xtaymiz, foydalanuvchini kutdirmaymiz.
      if (giveUp?.(e)) break;
      onError?.(e, i);
      if (i < tries - 1) await sleep(delay * (i + 1));
    }
  }
  throw lastErr;
}

/** Har bir kalit uchun so'rovlar orasida minimal interval ushlab turadi. */
export function createThrottle(minGapMs) {
  const last = new Map();
  return async function throttle(key) {
    const prev = last.get(key) || 0;
    const wait = prev + minGapMs - Date.now();
    last.set(key, Date.now() + Math.max(0, wait));
    if (wait > 0) await sleep(wait);
  };
}

/** Bir vaqtda ishlayotgan vazifalar sonini cheklaydi (RAM himoyasi). */
export function createSemaphore(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || !queue.length) return;
    active++;
    queue.shift()();
  };
  return async function acquire(fn) {
    await new Promise((res) => { queue.push(res); next(); });
    try { return await fn(); }
    finally { active--; next(); }
  };
}
