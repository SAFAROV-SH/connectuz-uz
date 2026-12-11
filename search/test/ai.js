/**
 * kie.ai ulanishini va AI mos kelish filtrining ANIQLIGINI tekshiradi
 * (server ishga tushmasdan ham ishlaydi — jonli API chaqiriladi).
 *
 *   npm run test:ai                    # to'liq aniqlik to'plami
 *   node test/ai.js "telefon uchun cooler"   # bitta so'rovni ko'rish
 *
 * Filtr ikki xil xato qilishi mumkin va ular OG'IRLIGI TENG EMAS:
 *   – kerakli mahsulotni olib tashlash  → foydalanuvchi uni umuman ko'rmaydi
 *   – begonani qoldirish                → shunchaki ortiqcha karta
 * Shuning uchun birinchisi qat'iy tekshiriladi, ikkinchisiga yo'l qo'yiladi.
 */
import { CONFIG } from '../src/config.js';
import { aiEndpoint, aiReady, aiStats } from '../src/ai.js';
import { productProfile, filterRelevant } from '../src/relevance.js';
import { normalizeProduct } from '../src/util.js';

const ONE = process.argv[2];

console.log(`\nModellar: ${CONFIG.ai.models.join(' → ')}   (birinchisi ishlamasa keyingisi)`);
console.log(`Manzil:   ${aiEndpoint()}`);
console.log(`Kalit:    ${CONFIG.ai.key ? CONFIG.ai.key.slice(0, 6) + '…' + CONFIG.ai.key.slice(-4) : '(yo‘q)'}`);
console.log(`Batch:    ${CONFIG.ai.batchSize} ta nom / so'rov\n`);
if (!aiReady()) { console.log('✗ AI o‘chirilgan yoki kalit kiritilmagan (KIE_API_KEY).\n'); process.exit(1); }

// ── Sinov to'plami ────────────────────────────────────────────────
// `1` = qolishi SHART, `0` = olib tashlanishi kutiladi.
const SUITE = [
  {
    q: 'konditsioner',
    why: 'umumiy toifa: har qanday brend qolsin, aksessuar olinsin',
    items: [
      ['Konditsioner Artel ART-12 Marvarid 12000 BTU split-sistema', 1],
      ['Кондиционер LG DualCool 12000 BTU инверторный белый', 1],
      ['Split-sistema Shivaki SSH-P099BE 9000 BTU inverter', 1],
      ['Konditsioner uchun devor kronshteyni juftlik metall', 0],
      ['Kondisioner Kerasys Damage Clinic soch balzami 600 ml', 0],
      ['Freon R32 balloni 1 kg konditsioner uchun', 0],
    ],
  },
  {
    q: 'telefon',
    why: 'umumiy toifa: smartfon ham, tugmali ham, statsionar ham telefon',
    items: [
      ['Smartfon Redmi Note 13 Pro 8/256GB', 1],
      ['Мобильный телефон Nokia 105 кнопочный', 1],
      ['Simsiz statsionar telefon Panasonic KX-TG1611', 1],
      ['Telefon uchun stend, stol ustida o‘rnatiladigan', 0],
    ],
  },
  {
    q: 'telefon g\'ilofi',
    why: 'so‘ralgan narsaning O‘ZI aksessuar — u rad etilmasin',
    items: [
      ['Samsung A55 uchun silikon g‘ilof, qora', 1],
      ['iPhone 15 Pro uchun MagSafe chexol, shaffof', 1],
      ['Чехол для Redmi Note 13 противоударный', 1],
      ['Muzlatgich Artel HD-341 oq', 0],
    ],
  },
  {
    q: 'iphone 15',
    why: 'aniq model: variantlar qolsin, aksessuar olinsin',
    items: [
      ['Apple iPhone 15 128GB Black', 1],
      ['iPhone 15 Pro Max 256GB Natural Titanium', 1],
      ['Смартфон Apple iPhone 15 Plus 256 ГБ, синий', 1],
      ['iPhone 15 uchun silikon g‘ilof, shaffof', 0],
      ['Kabel USB-C Lightning 1m iPhone uchun', 0],
    ],
  },
  {
    // Foydalanuvchi xabar bergan xato. «HK 5 Pro» — telefon uchun magnitli
    // kuler, LEKIN shu nomdagi aqlli soat ham bor va model ilgari ishonch
    // bilan «aqlli soat» deb javob berardi: barcha kullerlar olib
    // tashlanardi. Endi profil marketplace nomlarini dalil sifatida ko'radi.
    q: 'hk 5 pro',
    why: 'noaniq model nomi: kuler qolsin, HK 11/9 Pro Max soatlari olinsin',
    items: [
      ['HK 5Pro o\'yin sovutgichi - raqamli displey, C-turi, AI sovutish', 1],
      ['HK-5 Pro Kuler telefon va planshetlar uchun sovutgich kuller memo, pubg geymer', 1],
      ['HK-5 Pro telefon sovutgichi RGB yoritgichi va magnit o\'rnatgichi bilan', 1],
      ['Smart soat HK 11 Pro Max, AMOLED ekran, ChatGPT va WearFit Pro', 0],
      ['Smart Watch HK 10 Pro Max Full AMOLED, 46 mm', 0],
      ['Aqlli soat HONOR Watch X5i, AMOLED ekran, Bluetooth', 0],
    ],
  },
  {
    q: 'Memo CX 07',
    why: 'noaniq model nomi: CX07 kulerlari qolsin',
    items: [
      ['MEMO CX07 telefon sovutgichi, gaming cooler, Android va iPhone uchun', 1],
      ['Memo CX-07 telefon uchun magnitli Kuler, RGB yoritgichli, 8000 aylanma', 1],
      ['MEMO CX07/CX15 telefon sovutgichi, gaming cooler', 1],
      ['Aqlli soat Smart Watch HK 11 Pro Max Full Amoled', 0],
    ],
  },
  {
    // BREND + TOIFA (model kodi yo'q) — bu "toifa" qamrovi bo'lishi kerak.
    // Ilgari `scope` yugurishdan yugurishga model/toifa deb sakrab, bir xil
    // so'rov 12/32 yoki 32/32 natija berardi.
    q: 'Apple original Type-C kabel 1m',
    why: 'brend majburiy, ulagich turi va uzunlik esa faqat variant',
    items: [
      ['Apple USB-C to USB-C kabeli 60W, uzunligi 1 m', 1],
      ['Apple USB-C to Lightning kabeli 1m (MUQ93AM/A) Oq', 1],
      ['USB-C zaryadlash kabeli Type-C 1m 60W A2795 MQKJ3ZM/A (oq/quti)', 1],
      ['Redmi, Samsung va Android uchun Type-C USB prujinali kabel', 0],
      ['Simsiz quloqchin Pods Pro 2, Android va iPhone uchun', 0],
    ],
  },
  {
    q: 'telefon uchun cooler',
    why: 'asl muammo: kitob va noutbuk salqinlatgichi olinsin',
    items: [
      ['Telefon uchun sovutgich cooler radiator magnitli', 1],
      ['Kitob: Ona tili darsligi 5-sinf', 0],
      ['Роман «Война и мир», книга в твёрдом переплёте', 0],
    ],
  },
];

// DIQQAT: profil marketplace nomlarini DALIL sifatida ishlatadi, shuning
// uchun ularsiz chaqirib bo'lmaydi — aks holda dalilsiz (va noto'g'ri)
// profil keshga tushib, filtr o'sha bilan ishlab ketardi.
const show = async (q, titles = []) => {
  const p = await productProfile(q, titles);
  console.log(`\n─── "${q}" ───`);
  console.log(`  mahsulot:  ${p.item}`);
  console.log(`  toifa:     ${p.category || '—'}`);
  console.log(`  ta'rifi:   ${p.definition || '—'}`);
  console.log(`  turi:      ${p.kind}   ·   so'rov: ${p.scope === 'model' ? 'aniq model' : 'umumiy toifa'}`);
  console.log(`  nomlari:   ${p.aliases.join(', ') || '—'}`);
};

if (ONE) { await show(ONE); process.exit(0); }   // qo'lda ko'rish: dalilsiz

let lost = 0, extra = 0, total = 0, failed = 0;

for (const { q, why, items } of SUITE) {
  await show(q, items.map(([title]) => title));
  console.log(`  maqsad:    ${why}`);

  const products = items.map(([title]) => normalizeProduct({ title, price: 500000, url: 'x/' + title }, 'uzum'));
  const r = await filterRelevant(q, products);
  if (!r.ok) { failed++; console.log(`  ✗ filtr ishlamadi: ${r.error}`); continue; }

  const reason = new Map(r.dropped.map((d) => [d.uid, d.reason]));
  items.forEach(([title, expect], i) => {
    total++;
    const kept = r.keep.has(products[i].uid) ? 1 : 0;
    if (kept === expect) {
      console.log(`    ✓ ${kept ? 'qoldi          ' : `olindi (${reason.get(products[i].uid)})`.padEnd(15)} ${title.slice(0, 52)}`);
    } else if (expect === 1) {
      lost++;
      console.log(`    ✗✗ KERAKLISI OLINDI (${reason.get(products[i].uid)}) ${title.slice(0, 46)}`);
    } else {
      extra++;
      console.log(`    ~  begona qoldi   ${title.slice(0, 52)}`);
    }
  });
}

console.log('\n══════════════════════════════════════════════');
console.log(`  ${total} ta nom tekshirildi`);
console.log(`  kerakli mahsulot yo‘qotildi: ${lost}   (0 bo‘lishi shart)`);
console.log(`  begona qoldi:                ${extra}   (yo‘l qo‘yiladi)`);
console.log(`  ${aiStats.calls} ta API chaqiruvi · ${aiStats.promptTokens + aiStats.completionTokens} token`);
console.log(`  javob bergan model: ${aiStats.lastModel}`);
console.log('══════════════════════════════════════════════\n');

process.exit(lost > 0 || failed > 0 ? 1 : 0);
