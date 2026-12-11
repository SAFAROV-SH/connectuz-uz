import { CONFIG, SOURCES } from './config.js';
import { cache, dedupe } from './cache.js';
import { createThrottle } from './util.js';
import { filterRelevant, filterSummary } from './relevance.js';
import { searchUzum } from './sources/uzum.js';
import { searchYandex } from './sources/yandex.js';
import { searchAsaxiy } from './sources/asaxiy.js';

const ADAPTERS = { uzum: searchUzum, yandex: searchYandex, asaxiy: searchAsaxiy };
const throttle = createThrottle(CONFIG.throttleMs);

const keyFor = (src, q, limit) => `${src}:${limit}:${q.toLowerCase().trim()}`;

/**
 * Bitta manbadan qidiradi: kesh -> dedupe -> throttle -> adapter.
 * Hech qachon xato tashlamaydi; muvaffaqiyatsizlikni natija ichida qaytaradi,
 * shunda bitta marketplace yiqilsa ham qolganlari ko'rsatiladi.
 */
export async function searchSource(src, query, { limit = CONFIG.limitPerSource, fresh = false, onEarly } = {}) {
  const meta = SOURCES[src];
  if (!meta) return { source: src, ok: false, error: 'Noma\'lum manba', products: [], ms: 0 };

  const key = keyFor(src, query, limit);
  if (!fresh) {
    const hit = cache.get(key);
    if (hit) return { ...hit, cached: true, cacheAgeMs: cache.ageMs(key) };
  }

  return dedupe(key, async () => {
    const t0 = Date.now();
    try {
      await throttle(src);
      // `onEarly` — mahsulotlar tayyor bo'lishi bilan (qo'shimcha ma'lumot
      // yig'ilishini kutmasdan) chaqiriladi; hozircha faqat Uzum ishlatadi.
      const products = await ADAPTERS[src](query, limit, { onEarly });
      const res = {
        source: src, name: meta.name, ok: true, error: null,
        products, count: products.length, ms: Date.now() - t0,
      };
      if (products.length) cache.set(key, res);
      return { ...res, cached: false };
    } catch (e) {
      console.error(`[${src}] xato:`, e.message);
      return {
        source: src, name: meta.name, ok: false,
        error: e.message.slice(0, 200), products: [], count: 0,
        ms: Date.now() - t0, cached: false,
      };
    }
  });
}

/**
 * Hamma manbalardan parallel qidiradi va AI mos kelish filtridan o'tkazadi.
 * `ai:false` bilan filtr o'chiriladi (xom natijalarni ko'rish uchun).
 */
export async function searchAll(query, { sources = Object.keys(SOURCES), limit, fresh, ai = CONFIG.ai.enabled } = {}) {
  const t0 = Date.now();
  const results = await Promise.all(sources.map((s) => searchSource(s, query, { limit, fresh })));
  const found = results.flatMap((r) => r.products);

  const rel = ai ? await filterRelevant(query, found) : null;
  const products = rel?.ok ? found.filter((p) => rel.keep.has(p.uid)) : found;

  return {
    query,
    at: new Date().toISOString(),
    ms: Date.now() - t0,
    sources: results.map(({ products: list, ...rest }) => ({
      ...rest,
      // `count` — marketplace qaytargani, `kept` — filtrdan o'tgani
      kept: rel?.ok ? list.filter((p) => rel.keep.has(p.uid)).length : list.length,
    })),
    products,
    // Olib tashlanganlar ham qaytariladi — nima uchun yo'qolganini ko'rsatish uchun
    removed: rel?.ok ? rel.dropped : [],
    filter: rel ? filterSummary(rel, found.length) : null,
    analytics: analyze(products),
  };
}

/** Product manager uchun narx analitikasi. */
export function analyze(products) {
  if (!products.length) return null;

  const bySource = {};
  for (const p of products) (bySource[p.source] ||= []).push(p);

  const stat = (list) => {
    const prices = list.map((p) => p.price).sort((a, b) => a - b);
    const mid = Math.floor(prices.length / 2);
    const discounted = list.filter((p) => p.discount != null);
    // Sotuv soni hamma marketplace'da yo'q (hozircha faqat Uzum beradi) —
    // shuning uchun jamini ma'lumot BOR mahsulotlar bo'yicha hisoblaymiz va
    // nechtasida borligini ham qaytaramiz, aks holda "0 sotildi" xato ma'no beradi.
    const withSold = list.filter((p) => p.sold != null);
    return {
      count: list.length,
      min: prices[0],
      max: prices[prices.length - 1],
      avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
      median: prices.length % 2 ? prices[mid] : Math.round((prices[mid - 1] + prices[mid]) / 2),
      discounted: discounted.length,
      avgDiscount: discounted.length
        ? Math.round(discounted.reduce((a, p) => a + p.discount, 0) / discounted.length)
        : null,
      soldKnown: withSold.length,
      soldTotal: withSold.length ? withSold.reduce((a, p) => a + p.sold, 0) : null,
    };
  };

  const overall = stat(products);
  const cheapest = products.reduce((a, b) => (b.price < a.price ? b : a));
  const priciest = products.reduce((a, b) => (b.price > a.price ? b : a));
  const bestDeal = products
    .filter((p) => p.discount != null)
    .sort((a, b) => b.discount - a.discount)[0] || null;
  const bestSeller = products
    .filter((p) => p.sold != null)
    .sort((a, b) => b.sold - a.sold)[0] || null;

  return {
    overall,
    bySource: Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, stat(v)])),
    cheapest,
    priciest,
    bestDeal,
    bestSeller,
    // Narx tarqoqligi — bozorda qanchalik farq borligini ko'rsatadi
    spread: overall.max - overall.min,
    spreadPct: overall.min ? Math.round(((overall.max - overall.min) / overall.min) * 100) : null,
  };
}

/** CSV eksport (Excel uchun BOM bilan). */
export function toCsv(products) {
  const head = ['Marketplace', 'Mahsulot nomi', 'Joriy narx', 'Eski narx', 'Chegirma %',
    'Haftalik xaridorlar', 'Reyting', 'Sharhlar', 'Havola', 'Rasm'];
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = products.map((p) => [
    SOURCES[p.source]?.name || p.source, p.title, p.price, p.oldPrice ?? '',
    p.discount ?? '', p.sold ?? '', p.rating ?? '', p.reviews ?? '', p.url ?? '', p.image ?? '',
  ].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...rows].join('\r\n');
}
