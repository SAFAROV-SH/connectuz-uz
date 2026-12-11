import * as cheerio from 'cheerio';
import { request } from 'undici';
import { CONFIG } from '../config.js';
import { normalizeProduct, absUrl, cleanText, retry } from '../util.js';

const SOURCE = 'asaxiy';
const BASE = 'https://asaxiy.uz';
// Diqqat: qidiruv parametri `?search=` EMAS, `?key=` (sayt formasidan aniqlangan)
const SEARCH_URL = (q) => `${BASE}/uz/product?key=${encodeURIComponent(q)}`;

/**
 * Asaxiy.uz
 *
 * Muammo: sayt Cloudflare bilan himoyalangan va datacenter IP'larini
 * (bizning server ham shunday) 403 bilan rad etadi — brauzer ham yordam bermaydi,
 * chunki blok IP darajasida. Shuning uchun bosqichma-bosqich urinamiz:
 *   1. To'g'ridan-to'g'ri  — agar server IP'si bloklanmagan bo'lsa eng tez yo'l
 *   2. O'z proxy'ingiz    — SCRAPE_PROXY env o'rnatilgan bo'lsa (eng ishonchli)
 *   3. r.jina.ai          — ochiq matn-proxy, kalitsiz ham ishlaydi (zaxira)
 *
 * HTML server tomonda render qilinadi, shuning uchun brauzer kerak emas —
 * bu Asaxiy'ni eng tez manba qiladi (~2 soniya).
 */
export async function searchAsaxiy(query, limit = CONFIG.limitPerSource) {
  const html = await retry(() => fetchHtml(SEARCH_URL(query)), {
    tries: 2,
    delay: 1500,
    onError: (e, i) => console.warn(`[asaxiy] urinish ${i + 1} xato: ${e.message.slice(0, 120)}`),
  });
  return parse(html, limit);
}

const HEADERS = {
  'User-Agent': CONFIG.userAgent,
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'uz-UZ,uz;q=0.9,ru;q=0.8,en;q=0.7',
  'sec-ch-ua': '"Chromium";v="140", "Not=A?Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Upgrade-Insecure-Requests': '1',
};

async function fetchHtml(url) {
  const errors = [];

  // 1) To'g'ridan-to'g'ri
  try {
    const r = await request(url, { headers: HEADERS, headersTimeout: 15000, bodyTimeout: 20000 });
    const body = await r.body.text();
    if (r.statusCode === 200 && body.includes('product__item')) return body;
    errors.push(`to'g'ridan: HTTP ${r.statusCode}`);
  } catch (e) { errors.push(`to'g'ridan: ${e.message}`); }

  // 2) r.jina.ai (HTML rejimida — struktura saqlanadi)
  try {
    const headers = { 'x-respond-with': 'html', 'Accept': 'text/html' };
    if (CONFIG.jinaKey) headers.Authorization = `Bearer ${CONFIG.jinaKey}`;
    const r = await request(`https://r.jina.ai/${url}`, {
      headers, headersTimeout: 45000, bodyTimeout: 60000,
    });
    const body = await r.body.text();
    if (r.statusCode === 200 && body.includes('product__item')) return body;
    errors.push(`jina: HTTP ${r.statusCode}`);
  } catch (e) { errors.push(`jina: ${e.message}`); }

  throw new Error(`Asaxiy ochilmadi (${errors.join('; ')})`);
}

function parse(html, limit) {
  const $ = cheerio.load(html);
  const out = [];
  const seen = new Set();

  $('.product__item').each((_, el) => {
    if (out.length >= limit) return false;
    const card = $(el);

    // Joriy narx: `data-actual-price` eng ishonchli (toza raqam)
    let price = card.attr('data-actual-price');
    if (!price) price = card.find('.product__item-price').first().text();

    const oldPrice = card.find('.product__item-old--price').first().text();
    const title = cleanText(card.find('.product__item__info-title').first().text());

    const href = card.find('a[href*="/product/"]').first().attr('href');
    const url = absUrl(href, BASE);
    if (url && seen.has(url)) return;
    if (url) seen.add(url);

    // Rasm. Asaxiy CDN'i ba'zi fayllarni faqat `.webp` variantida saqlaydi va
    // `src` dagi oddiy `.jpg` 404 qaytaradi — saytning o'zi ham shu sababli
    // `data-fallback` (assets.asaxiy.uz) manzilini beradi. Ikkalasini ham
    // uzatamiz, brauzer birinchisi ochilmasa ikkinchisiga o'tadi.
    const imgEl = card.find('.product__item-img img').first();
    const image = imgEl.attr('src') || imgEl.attr('data-src') || imgEl.attr('data-fallback') || null;
    const imageFallback = imgEl.attr('data-fallback') || null;

    const reviews = (card.find('.product__item-info--comments').text().match(/\d+/) || [])[0] || null;
    const rating = card.find('.product__item-rating--stars .fa-star').length || null;

    const p = normalizeProduct({
      title, price, oldPrice,
      image: image && image.startsWith('http') ? image : absUrl(image, BASE),
      imageFallback: imageFallback && imageFallback !== image ? imageFallback : null,
      url, reviews, rating,
    }, SOURCE);

    if (p) out.push(p);
  });

  return out;
}
