import { CONFIG } from '../config.js';
import { withPage, resetContext } from '../browser.js';
import { normalizeProduct, retry } from '../util.js';

const SOURCE = 'yandex';
const SEARCH_URL = (q) => `https://market.yandex.uz/search?text=${encodeURIComponent(q)}`;
const CAPTCHA_RE = /вы не робот|подтвердите|showcaptcha|верификац|are you a robot/i;

// Faqat `searchOrganic` — bu Yandex'ning HAQIQIY qidiruv natijalari belgisi.
//
// `[data-zone-name="productSnippet"]` kengroq va tavsiya karusellarini ham
// qamrab oladi. Yandex so'rov bo'yicha hech narsa topmasa (masalan "muzlatgich"
// — uning o'zbekcha indeksi to'liq emas), organik natijalar o'rniga
// "sizga yoqishi mumkin" karuselini chizadi: quloqchin, atir, aqlli soat.
// O'sha kartalarni qaytarsak, narx tahliliga aloqasiz mahsulotlar tushib,
// o'rtacha narx va tarqoqlik ko'rsatkichlari buziladi. Shuning uchun
// natija yo'qligini ochiq aytamiz.
const CARD_SELECTOR = '[data-auto="searchOrganic"]';
const ANY_SNIPPET   = '[data-zone-name="productSnippet"]';

/**
 * Yandex Market O'zbekiston.
 *
 * Sahifa React bilan render qilinadi, lekin barqaror `data-auto` atributlari bor
 * (`searchOrganic`, `snippet-title`, `snippet-price-current`) — shular ishlatiladi.
 * Eski narx uch xil usulda qidiriladi, chunki Yandex uni A/B test qilib
 * turli ko'rinishda beradi: alohida atribut, chizilgan matn, yoki "вместо N".
 */
export async function searchYandex(query, limit = CONFIG.limitPerSource) {
  return retry(() => scrape(query, limit), {
    tries: 2,
    delay: 3000,
    onError: async (e, i) => {
      console.warn(`[yandex] urinish ${i + 1} xato: ${e.message.slice(0, 120)}`);
      if (i === 0) await resetContext(SOURCE);
    },
    // "Natija topilmadi" — bu texnik nosozlik emas, javobning o'zi.
    // Qayta urinish bir xil natija beradi, faqat vaqt ketadi.
    giveUp: (e) => e.noRetry === true,
  });
}

async function scrape(query, limit) {
  return withPage(SOURCE, async (page) => {
    await page.goto(SEARCH_URL(query), { waitUntil: 'domcontentloaded' });

    // Captcha chiqsa — kontekstni tashlab, qayta urinamiz
    const title = await page.title().catch(() => '');
    const body = await page.evaluate(() => document.body?.innerText?.slice(0, 400) || '').catch(() => '');
    if (CAPTCHA_RE.test(title) || CAPTCHA_RE.test(body)) {
      throw new Error('Yandex: captcha talab qilindi');
    }

    await page.waitForSelector(`${CARD_SELECTOR}, ${ANY_SNIPPET}`, { timeout: 30000 })
      .catch(() => { throw new Error('Yandex: sahifa yuklanmadi'); });

    // Sahifa chiqdi, lekin organik natija bormi?
    const organic = await page.locator(CARD_SELECTOR).count();
    if (!organic) {
      const err = new Error('Yandex bu so\'rov bo\'yicha mahsulot topmadi');
      err.noRetry = true;
      throw err;
    }

    // Kartalar to'liq chizilishini kutamiz. Ilgari bu yerda qat'iy 1.2 s
    // kutish bor edi; endi nom+narx tayyor bo'lishi bilan davom etamiz
    // (odatda ~200 ms) va faqat kechiksa 1.2 s gacha kutamiz.
    await page.evaluate(() => window.scrollBy(0, 1200));
    await page.waitForFunction((sel) => {
      const cards = document.querySelectorAll(sel);
      if (!cards.length) return false;
      let ready = 0;
      for (const c of cards) {
        if (c.querySelector('[data-auto="snippet-title"]') && c.querySelector('[data-auto="snippet-price-current"]')) ready++;
      }
      return ready >= Math.min(cards.length, 8);
    }, CARD_SELECTOR, { timeout: 1200, polling: 100 }).catch(() => {});

    const raw = await page.evaluate(({ max, selector }) => {
      const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : null);
      const out = [];

      for (const card of document.querySelectorAll(selector)) {
        if (out.length >= max) break;

        const title = txt(card.querySelector('[data-auto="snippet-title"]'));
        const price = txt(card.querySelector('[data-auto="snippet-price-current"]'));
        if (!title || !price) continue;

        // Eski narx — Yandex uni uch xil ko'rinishda beradi, uchalasini ham tekshiramiz.
        let oldPrice = txt(card.querySelector('[data-auto="snippet-price-old"]'));

        // 1) Chizib tashlangan matn
        if (!oldPrice) {
          const struck = [...card.querySelectorAll('span,div')].find(
            (e) => e.children.length === 0 &&
                   /\d/.test(e.innerText) &&
                   /line-through/.test(getComputedStyle(e).textDecorationLine)
          );
          if (struck) oldPrice = struck.innerText;
        }

        // 2) Skrinrider uchun yashirin matn: "Цена 1 000 000 soʻm вместо 1 350 000 soʻm"
        //
        // MUHIM: chegirma bo'lmaganda ham bu blok "... вместо " bilan (raqamsiz) tugaydi.
        // Shuning uchun faqat SHU elementning o'z matnini o'qiymiz. Agar butun karta
        // matnidan qidirsak, "вместо" dan keyin ko'rinadigan joriy narx turadi va u
        // xato ravishda "eski narx" bo'lib qoladi.
        if (!oldPrice) {
          for (const h of card.querySelectorAll('.ds-visuallyHidden')) {
            const m = h.textContent.replace(/\s+/g, ' ').match(/вместо\s*([\d  ]+\d)/i);
            if (m) { oldPrice = m[1]; break; }
          }
        }

        const link = card.querySelector('a[data-auto="snippet-link"]') ||
                     card.querySelector('a[href*="/card/"]') ||
                     card.querySelector('a[href*="/product"]');

        const img = card.querySelector('img[src*="avatars.mds"]') || card.querySelector('img');

        // Reyting va sharhlar
        const rv = txt(card.querySelector('[data-auto="reviews"]')) || '';
        const rm = card.innerText.match(/(\d[.,]\d)\s*(?:\n|\s)/);

        out.push({
          title, price, oldPrice,
          url: link ? new URL(link.getAttribute('href'), location.origin).toString() : null,
          image: img ? (img.getAttribute('src') || img.getAttribute('data-src')) : null,
          reviews: (rv.match(/\d+/) || [])[0] || null,
          rating: rm ? Number(rm[1].replace(',', '.')) : null,
        });
      }
      return out;
    }, { max: limit, selector: CARD_SELECTOR });

    return raw.map((r) => normalizeProduct(r, SOURCE)).filter(Boolean);
  });
}
