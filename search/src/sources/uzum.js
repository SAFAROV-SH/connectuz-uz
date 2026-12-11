import { CONFIG } from '../config.js';
import { withPage, resetContext, saveState } from '../browser.js';
import { normalizeProduct, cleanText, retry } from '../util.js';

const SOURCE = 'uzum';
const SEARCH_URL = (q) => `https://uzum.uz/uz/search?query=${encodeURIComponent(q)}`;
const CAPTCHA_RE = /верификац|verification|проверка браузера|captcha/i;

/**
 * Uzum Market.
 *
 * Sayt Yandex SmartCaptcha bilan himoyalangan — oddiy HTTP so'rov
 * "Верификация" sahifasiga tushadi. Yechim: headful brauzer (xvfb ostida),
 * captcha avtomatik o'tguncha kutish.
 *
 * Ma'lumot DOM'dan emas, sahifaning o'z GraphQL javobidan olinadi
 * (`MakeSearch_ItemsAndFilters`) — u toza, to'liq va dizayn o'zgarsa ham buzilmaydi.
 * DOM faqat mahsulot havolalari uchun va zaxira sifatida ishlatiladi.
 */
export async function searchUzum(query, limit = CONFIG.limitPerSource, opts = {}) {
  return retry(() => scrape(query, limit, opts), {
    tries: 2,
    delay: 2000,
    onError: async (e, i) => {
      console.warn(`[uzum] urinish ${i + 1} xato: ${e.message.slice(0, 120)}`);
      if (i === 0) await resetContext(SOURCE);   // captcha cookie buzilgan bo'lishi mumkin
    },
  });
}

async function scrape(query, limit, { onEarly } = {}) {
  return withPage(SOURCE, async (page) => {
    const T0 = Date.now();
    const lap = {};                       // bosqichlar vaqti — sekinlashuvni topish uchun
    const mark = (k) => { lap[k] = Date.now() - T0; };
    const gqlItems = [];
    // GraphQL javobi kelishi bilan darhol davom etamiz — 500 ms li tekshirish
    // sikli o'rniga hodisaga ulanamiz (qidiruv ~2-4 s tez bo'ladi).
    let gqlArrived;
    const gqlReady = new Promise((r) => { gqlArrived = r; });

    page.on('response', async (res) => {
      try {
        if (!/graphql/i.test(res.url()) || res.request().method() !== 'POST') return;
        const json = await res.json();
        const items = json?.data?.makeSearch?.items;
        if (Array.isArray(items) && items.length) { gqlItems.push(...items); gqlArrived(); }
      } catch { /* JSON emas — e'tibor bermaymiz */ }
    });

    await page.goto(SEARCH_URL(query), { waitUntil: 'domcontentloaded' });
    mark('goto');

    // 1) Captcha o'tishini kutamiz (odatda 6-10 soniya)
    await waitCaptcha(page);
    mark('captcha');

    // 2) GraphQL javobi yoki (u kelmasa) mahsulot kartalari — qaysi biri avval
    //    bo'lsa. Odatda GraphQL DOM'dan oldin keladi.
    await Promise.race([
      gqlReady,
      page.waitForSelector('a[href*="/product/"]', { timeout: 30000 }).then(
        // Kartalar chiqdi, ammo GraphQL hali yo'q bo'lishi mumkin — qisqa muhlat
        () => gqlItems.length ? null : Promise.race([gqlReady, page.waitForTimeout(3000)]),
      ),
    ]).catch(() => {});

    if (!gqlItems.length) {
      await page.waitForSelector('a[href*="/product/"]', { timeout: 15000 })
        .catch(() => { throw new Error('Uzum: mahsulot kartalari topilmadi'); });
    }

    mark('gql');

    // 3) DOM'dan havola xaritasi: productId -> to'liq URL
    const hrefMap = await page.evaluate(() => {
      const map = {};
      for (const a of document.querySelectorAll('a[href*="/product/"]')) {
        const href = a.getAttribute('href') || '';
        const m = href.match(/\/product\/[^?]*?(\d+)(?:\?|$)/);
        if (m) map[m[1]] = new URL(href, location.origin).toString();
      }
      return map;
    });

    // 4) Zaxira: DOM'dan o'qiymiz. IKKI holatda ishga tushadi:
    //      · GraphQL javobi umuman ushlanmadi;
    //      · javob keldi, LEKIN undan bitta ham mahsulot chiqmadi.
    //
    //    Ikkinchisi ataylab qo'shilgan. Uzum 2026-09 da narx maydonlarini
    //    ko'chirganda `fromGraphQL` jimgina bo'sh ro'yxat qaytardi va manba
    //    "ok, 0 ta mahsulot" bo'lib ko'rindi — xato emas, shunchaki natija
    //    yo'q. Shu sababli nosozlik bir hafta sezilmay qoldi. Endi bunday
    //    holatda DOM zaxirasi ishlaydi va logga ochiq ogohlantirish tushadi.
    let products = gqlItems.length ? fromGraphQL(gqlItems, hrefMap, limit) : [];
    if (!products.length) {
      console.warn(gqlItems.length
        ? `[uzum] GraphQL javobidan mahsulot chiqmadi (${gqlItems.length} ta yozuv) — `
          + 'maydon nomlari o\'zgargan bo\'lishi mumkin, DOM zaxirasi ishlatilmoqda'
        : '[uzum] GraphQL ushlanmadi — DOM zaxirasi ishlatilmoqda');
      products = fromDom(await readDom(page), limit);
    }

    mark('parse');
    // Captcha o'tildi — cookie'larni saqlaymiz, keyingi ishga tushirishda
    // captcha bosqichi (~10 s) takrorlanmasin.
    saveState(SOURCE).catch(() => {});

    // Mahsulotlar tayyor — foydalanuvchiga DARHOL yuboriladi. Sotuv soni
    // qo'shimcha ~4 soniya oladi (24 ta mahsulot sahifasi), uni kutib
    // turish shart emas: raqamlar keyinroq kartalarga qo'shiladi.
    onEarly?.(products);

    // 5) Sotuv soni — qidiruv javobida yo'q, mahsulot sahifasidan olinadi
    if (CONFIG.enrichSold) await addSoldCounts(page, products);
    mark('sold');

    console.log(`[uzum] ${Date.now() - T0}ms — ochish ${lap.goto}, captcha +${lap.captcha - lap.goto}, ` +
                `graphql +${lap.gql - lap.captcha}, o'qish +${lap.parse - lap.gql}, sotuv +${lap.sold - lap.parse}`);
    return products;
  });
}

/**
 * Sotuv sonini qo'shadi: "Bu haftada 9 kishi sotib oldi".
 *
 * Bu ma'lumot qidiruv javobida (GraphQL `makeSearch`) YO'Q — Uzum uni faqat
 * mahsulot sahifasida, Nuxt SSR payload'i ichida `label:"..."` matni sifatida
 * beradi. Alohida raqamli maydon yo'q, shuning uchun matndan o'qiladi.
 *
 * Har bir mahsulot uchun sahifani BRAUZERDA OCHISH juda qimmat (24 ta sahifa —
 * bir necha daqiqa). Buning o'rniga qidiruv sahifasining o'z kontekstidan
 * `fetch` qilinadi: captcha cookie'lari allaqachon shu kontekstda, javob esa
 * server tomonda tayyor HTML. O'lchov: 12 ta mahsulot ~1.3 s.
 *
 * Xatolik butun qidiruvni yiqitmaydi — sotuv soni shunchaki `null` qoladi.
 */
async function addSoldCounts(page, products) {
  const urls = products.map((p) => p.url).filter(Boolean);
  if (!urls.length) return;

  const t0 = Date.now();
  let counts = {};
  try {
    counts = await page.evaluate(async ({ list, conc }) => {
      const found = {};
      let i = 0;
      async function worker() {
        while (i < list.length) {
          const url = list[i++];
          try {
            const res = await fetch(url, { credentials: 'include' });
            if (!res.ok) continue;
            const html = await res.text();
            // Banner matni: uz "Bu haftada 9 kishi sotib oldi" / ru "... купили"
            const m = html.match(/label:"([^"]*?(?:sotib oldi|купил[аи]?)[^"]*)"/);
            const n = m && m[1].match(/\d[\d\s ]*/);
            if (n) found[url] = Number(n[0].replace(/\D/g, ''));
          } catch { /* bitta mahsulot ochilmasa — qolganlari davom etadi */ }
        }
      }
      await Promise.all(Array.from({ length: conc }, worker));
      return found;
    }, { list: urls, conc: CONFIG.soldConcurrency });
  } catch (e) {
    console.warn(`[uzum] sotuv soni olinmadi: ${e.message.slice(0, 120)}`);
    return;
  }

  let n = 0;
  for (const p of products) {
    const c = counts[p.url];
    if (c > 0) { p.sold = c; p.soldPeriod = 'week'; n++; }
  }
  console.log(`[uzum] sotuv soni: ${n}/${products.length} ta mahsulotda (${Date.now() - t0}ms)`);
}

async function waitCaptcha(page) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const title = await page.title().catch(() => '');
    if (!CAPTCHA_RE.test(title)) return true;
    await page.waitForTimeout(2000);
  }
  throw new Error('Uzum: captcha 45s ichida o‘tmadi');
}

/**
 * GraphQL javobidan mahsulotlarni o'qiydi.
 *
 * DIQQAT — MAYDON NOMLARI IKKI XIL. Uzum 2026-09 da `catalogCard` tuzilishini
 * o'zgartirdi: `discovery` qatlami va ichidagi `priceBlock` yo'qoldi, narx esa
 * kartaning O'ZIDA tekis maydon bo'lib qoldi:
 *
 *   eski: catalogCard.discovery.priceBlock.sellPrice.amount / fullPrice.amount
 *   yangi: catalogCard.minSellPrice / minFullPrice   (`buyingOptions.priceBlock` — null)
 *
 * Reyting va sharh soni ham ko'chgan (`feedback.rating` -> `rating`,
 * `feedback.quantity` -> `feedbackQuantity`), `defaultSkuId` esa
 * `buyingOptions` ichiga kirgan.
 *
 * Ikkala ko'rinish ham o'qiladi: eskisi birinchi, yangisi zaxira. Uzum
 * tuzilishni A/B bilan qaytarishi mumkin, bitta shaklga bog'lanib qolmaymiz.
 */
function fromGraphQL(items, hrefMap, limit) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const d = it?.catalogCard?.discovery || it?.catalogCard;
    if (!d) continue;
    const pid = String(d.productId ?? '');
    const key = `${pid}:${d.id ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const sell = d.priceBlock?.sellPrice?.amount ?? d.priceBlock?.sellerPrice?.amount
              ?? d.minSellPrice;
    // `minFullPrice` chegirmasiz mahsulotda sotuv narxiga TENG (ba'zan bir oz
    // kichik) keladi — `sanitizeOldPrice` bunday qiymatni allaqachon rad etadi,
    // ya'ni yo'q joydan chegirma paydo bo'lmaydi.
    const full = d.priceBlock?.fullPrice?.amount ?? d.minFullPrice;
    const sku = d.defaultSkuId ?? d.buyingOptions?.defaultSkuId ?? d.id;

    const p = normalizeProduct({
      title: d.title,
      price: sell,
      oldPrice: full,
      image: d.photos?.[0]?.link?.high || null,
      url: hrefMap[pid] || (pid ? `https://uzum.uz/uz/product/p-${pid}${sku ? `?skuId=${sku}` : ''}` : null),
      rating: d.feedback?.rating ?? d.rating ?? null,
      reviews: d.feedback?.quantity ?? d.feedbackQuantity ?? null,
    }, SOURCE);

    if (p) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

function readDom(page) {
  return page.evaluate(() => {
    const cards = [];
    const seen = new Set();
    for (const a of document.querySelectorAll('a[href*="/product/"]')) {
      const href = a.getAttribute('href') || '';
      if (seen.has(href)) continue;
      seen.add(href);
      const text = (a.innerText || '').replace(/\s+/g, ' ').trim();
      if (text.length < 10) continue;
      // Kartada narxlar birinchi keladi: "12 860 100 12 990 000 920 125 so'm/oyiga <NOM>"
      const nums = (text.match(/\d[\d  ,]{4,}/g) || []).map((s) => Number(s.replace(/\D/g, '')));
      const img = a.querySelector('img');
      cards.push({
        text, nums,
        image: img ? (img.getAttribute('src') || img.getAttribute('data-src')) : null,
        url: new URL(href, location.origin).toString(),
      });
    }
    return cards;
  });
}

function fromDom(cards, limit) {
  const out = [];
  for (const c of cards) {
    const prices = c.nums.filter((n) => n >= 1000);
    if (!prices.length) continue;
    const price = prices[0];
    const oldPrice = prices[1] > price ? prices[1] : null;
    // Nomni narx bloklaridan keyingi qism sifatida olamiz
    const title = cleanText(
      c.text
        .replace(/^(Reklama|Реклама)\s*/i, '')
        .replace(/\d[\d  ,]{4,}\s*(so'm\/oyiga|сум\/месяц)?/gi, ' ')
        .replace(/\b\d+([.,]\d+)?\s*\(\d+\s*(sharh|отзыв)[^)]*\)/gi, ' ')
        .replace(/(Arzonlashdi|YANGILIK|Ertaga|Indinga|Bugun|\d+\s*KUN)/gi, ' ')
    );
    const p = normalizeProduct({ title, price, oldPrice, image: c.image, url: c.url }, SOURCE);
    if (p && p.title.length > 5) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
