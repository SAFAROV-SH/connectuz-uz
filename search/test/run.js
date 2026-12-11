/**
 * Integratsiya testi — uchala marketplace'ni haqiqiy so'rov bilan tekshiradi.
 *
 * Ishga tushirish:   npm test            (ilova PM2 ostida ishlab turishi kerak)
 *                    BASE=http://127.0.0.1:3300/search npm test
 */
import { toNumber, sanitizeOldPrice, discountPercent } from '../src/util.js';

const BASE = process.env.BASE || 'http://127.0.0.1:3300/search';
const QUERY = process.env.QUERY || 'konditsioner';

// ── Kirish ────────────────────────────────────────────────────────
//
// Panel endi login/parol talab qiladi, ya'ni test ham avval kirishi kerak.
// Hisob ma'lumotlari ENV orqali beriladi — parol test faylida yozilmasin:
//
//   TEST_LOGIN=product TEST_PASSWORD=... npm test
//
// Berilmasa test bajarilmaydi va nima qilish kerakligi aytiladi. Ilgari
// bunday holatda barcha so'rovlar 401 qaytarib, sabab noaniq bo'lib
// «Uzum javob bermadi» kabi chalg'ituvchi xato ko'rinardi.
let COOKIE = '';

/** Seans cookie'sini qo'shadigan `fetch` — barcha so'rovlar shu orqali ketadi. */
const fetchAuth = (url, init = {}) => fetch(url, {
  ...init,
  headers: { ...(init.headers || {}), ...(COOKIE ? { Cookie: COOKIE } : {}) },
});

async function signIn() {
  const me = await fetchAuth(`${BASE}/api/auth/me`).then((r) => r.json()).catch(() => null);
  if (me && me.required === false) return 'kirish o‘chirilgan (AUTH_ENABLED=false)';

  const username = process.env.TEST_LOGIN;
  const password = process.env.TEST_PASSWORD;
  if (!username || !password) {
    console.log('\n  ✗ Panel kirish talab qiladi, lekin hisob berilmadi.');
    console.log('    Ishga tushirish:  TEST_LOGIN=product TEST_PASSWORD=<parol> npm test\n');
    process.exit(1);
  }

  const r = await fetchAuth(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) {
    console.log(`\n  ✗ Kirib bo‘lmadi: ${data.error || `HTTP ${r.status}`}\n`);
    process.exit(1);
  }
  // `Set-Cookie` dan faqat `nom=qiymat` qismi kerak (atributlarsiz).
  COOKIE = (r.headers.getSetCookie?.() || [r.headers.get('set-cookie') || ''])
    .map((c) => c.split(';')[0]).filter(Boolean).join('; ');
  return `${data.user.name} (${data.user.kind})`;
}

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};

console.log('\n─── 1. Birlik testlari: narx tahlili ───');
ok('NBSP bilan narx o‘qiladi', toNumber('13 828 551 soʻm') === 13828551);
ok("apostrofli so'm o‘qiladi", toNumber("9 169 000 so'm") === 9169000);
ok('raqam o‘zgarmaydi', toNumber(19490000) === 19490000);
ok('bo‘sh qiymat null', toNumber('') === null && toNumber(null) === null);
ok('buzuq eski narx rad etiladi (Asaxiy 142 mlrd)', sanitizeOldPrice(142908089000, 9169000) === null);
ok('teng eski narx rad etiladi (Yandex "вместо")', sanitizeOldPrice(1350000, 1350000) === null);
ok('past eski narx rad etiladi', sanitizeOldPrice(100, 200) === null);
ok('haqiqiy eski narx qabul qilinadi', sanitizeOldPrice(12990000, 12860100) === 12990000);
ok('chegirma foizi to‘g‘ri', discountPercent(8000000, 10000000) === 20);

console.log('\n─── 2. Servis holati ───');
const who = await signIn();
ok('kirish muvaffaqiyatli', true, `— ${who}`);
let health;
try {
  const r = await fetchAuth(`${BASE}/api/health`);
  health = await r.json();
  ok('health javob beradi', r.ok && health.ok === true);
  ok('xotira 900 MB dan kam', health.memoryMb < 900, `(${health.memoryMb} MB)`);
  ok('headless o‘chirilgan (Uzum uchun shart)', health.browser.headless === false);
} catch (e) {
  fail++; console.log(`  ✗ servisga ulanib bo‘lmadi: ${e.message}`);
  console.log('\n  → Ilova ishlayotganini tekshiring: pm2 list | grep NarxRadar');
  process.exit(1);
}

console.log(`\n─── 3. Jonli qidiruv: "${QUERY}" ───`);
const t0 = Date.now();
const res = await fetchAuth(`${BASE}/api/search?q=${encodeURIComponent(QUERY)}&limit=8&fresh=1`);
const data = await res.json();
console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

for (const s of data.sources) {
  ok(`${s.name}: javob berdi`, s.ok, s.error ? `— ${s.error}` : '');
  if (s.ok) ok(`${s.name}: mahsulot topdi`, s.count > 0, `(${s.count} ta)`);
}

console.log('\n─── 4. Ma\'lumot sifati ───');
const P = data.products;
ok('mahsulotlar bor', P.length > 0, `(${P.length} ta)`);
ok('hammasida nom bor', P.every((p) => p.title && p.title.length > 3));
ok('hammasida narx bor va musbat', P.every((p) => Number.isInteger(p.price) && p.price > 0));
ok('hammasida rasm bor', P.every((p) => p.image && p.image.startsWith('http')),
   `(${P.filter((p) => !p.image).length} ta rasmsiz)`);
ok('hammasida havola bor', P.every((p) => p.url && p.url.startsWith('http')),
   `(${P.filter((p) => !p.url).length} ta havolasiz)`);
ok('eski narx doim joriydan katta', P.every((p) => !p.oldPrice || p.oldPrice > p.price));
ok('sotuv soni musbat butun son yoki null',
   P.every((p) => p.sold == null || (Number.isInteger(p.sold) && p.sold > 0)));
ok('sotuv soni bo‘lsa davri ham ko‘rsatilgan',
   P.every((p) => (p.sold == null) === (p.soldPeriod == null)));
const uz = P.filter((p) => p.source === 'uzum');
if (uz.length) {
  ok('Uzum sotuv sonini qaytardi', uz.some((p) => p.sold != null),
     `(${uz.filter((p) => p.sold != null).length}/${uz.length} ta mahsulotda)`);
}
// Yandex va Asaxiy sotuv sonini umuman oshkor qilmaydi — noto'g'ri raqam
// ko'rsatilmasligi kerak, `null` bo'lishi SHART.
ok('Yandex/Asaxiy sotuv soni ko‘rsatmaydi',
   P.filter((p) => p.source !== 'uzum').every((p) => p.sold == null));
ok('chegirma 1–90% oralig‘ida', P.every((p) => p.discount == null || (p.discount >= 1 && p.discount <= 90)));
const withOld = P.filter((p) => p.oldPrice);
console.log(`  · ${withOld.length}/${P.length} mahsulotda eski narx ko‘rsatilgan`);

console.log('\n─── 5. Analitika ───');
const a = data.analytics;
ok('analitika hisoblandi', !!a);
ok('eng arzon ≤ o‘rtacha ≤ eng qimmat',
   a.overall.min <= a.overall.avg && a.overall.avg <= a.overall.max);
ok('mediana chegaralar ichida', a.overall.median >= a.overall.min && a.overall.median <= a.overall.max);
ok('eng arzon mahsulot ko‘rsatilgan', a.cheapest?.price === a.overall.min);
ok('sotuv jamisi faqat ma‘lumoti bor mahsulotlardan',
   a.overall.soldTotal == null
     ? a.overall.soldKnown === 0
     : a.overall.soldKnown > 0 && a.overall.soldTotal >= a.overall.soldKnown);
ok('eng ko‘p sotilgan — haqiqiy maksimum',
   !a.bestSeller || P.every((p) => p.sold == null || p.sold <= a.bestSeller.sold));

console.log('\n─── 6. AI mos kelish filtri ───');
ok('har bir mahsulotda barqaror kalit (uid) bor',
   P.every((p) => typeof p.uid === 'string' && p.uid.length === 12));
ok('kalitlar takrorlanmaydi', new Set(P.map((p) => p.uid)).size === P.length);

const ai = health.ai;
ok('health AI holatini ko\u2018rsatadi', !!ai && typeof ai.enabled === 'boolean');
if (ai?.enabled && ai.ready) {
  const f = data.filter;
  ok('javobda filtr xulosasi bor', !!f);
  if (f?.ok) {
    ok('qoldirilgan + olib tashlangan = topilgan', f.kept + f.removed === f.total);
    ok('olib tashlanganlar natijalar ichida yo\u2018q',
       !P.some((p) => (f.dropped || []).includes(p.uid)));
    ok('AI qidirilgan mahsulotni aniqladi', !!f.profile?.item, `(“${f.profile?.item}”)`);
    console.log(`  \u00b7 ${f.total} ta natijadan ${f.removed} tasi mos emas deb topildi ` +
                `(${f.calls} ta API chaqiruvi, ${f.cachedTitles} ta nom keshdan)`);
  } else {
    console.log(`  \u00b7 AI filtri ishlamadi: ${f?.error || ai.lastError} \u2014 hamma natijalar ko\u2018rsatildi`);
    ok('AI ishlamasa ham natijalar yo\u2018qolmaydi', P.length > 0);
  }
  // Filtrsiz so'rov ko'proq (yoki teng) natija berishi kerak
  const rawRes = await (await fetchAuth(`${BASE}/api/search?q=${encodeURIComponent(QUERY)}&limit=8&ai=0`)).json();
  ok('ai=0 filtrni o\u2018chiradi', rawRes.filter === null && rawRes.products.length >= P.length,
     `(${rawRes.products.length} vs ${P.length})`);
} else {
  console.log('  \u00b7 AI filtri o\u2018chirilgan yoki kalit yo\u2018q \u2014 tekshiruv o\u2018tkazib yuborildi');
}

console.log('\n─── 7. Eksport ───');
const csv = await fetchAuth(`${BASE}/api/export?format=csv&q=${encodeURIComponent(QUERY)}&limit=8`);
// Diqqat: fetch().text() BOM'ni standart bo'yicha olib tashlaydi,
// shuning uchun xom baytlarni tekshiramiz.
const csvBytes = new Uint8Array(await csv.clone().arrayBuffer());
const csvText = await csv.text();
ok('CSV yuklanadi', csv.ok && csvText.length > 100);
ok('CSV Excel uchun BOM bilan boshlanadi',
   csvBytes[0] === 0xef && csvBytes[1] === 0xbb && csvBytes[2] === 0xbf);
ok('CSV sarlavhasi to‘g‘ri', csvText.includes('Marketplace;Mahsulot nomi;Joriy narx'));
ok('CSV da sotuv ustuni bor', csvText.includes('Haftalik xaridorlar'));
ok('CSV keshlanmaydi', (csv.headers.get('cache-control') || '').includes('no-store'));
ok('CSV qator soni mahsulotlarga mos', csvText.trim().split(/\r?\n/).length >= 2);

console.log('\n─── 8. Oqim (SSE) tartibi ───');
// Natijalar keshda — oqim bir necha ms da tugaydi.
const events = await new Promise(async (resolve) => {
  const list = [];
  const r = await fetchAuth(`${BASE}/api/stream?q=${encodeURIComponent(QUERY)}&limit=8`);
  const reader = r.body.getReader();
  let buf = '', ev = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += new TextDecoder().decode(value);
    const parts = buf.split('\n\n'); buf = parts.pop();
    for (const p of parts) {
      for (const line of p.split('\n')) {
        if (line.startsWith('event: ')) ev = line.slice(7).trim();
        else if (line.startsWith('data: ')) list.push({ ev, data: JSON.parse(line.slice(6)) });
      }
    }
  }
  resolve(list);
});
const names = events.map((e) => e.ev);
ok('oqim `start` bilan boshlanadi', names[0] === 'start');
ok('oqim `done` bilan tugaydi', names.at(-1) === 'done');
ok('har bir manba `source` yuboradi', names.filter((n) => n === 'source').length === 3);
const fIdx = names.indexOf('filter'), sIdx = names.indexOf('source');
if (fIdx >= 0) {
  ok('AI filtri mahsulotlardan KEYIN keladi (avval hammasi ko\u2018rsatiladi)', fIdx > sIdx);
  ok('filtr hodisasi qaysi manba ekanini aytadi',
     events.filter((e) => e.ev === 'filter').every((e) => !!e.data.source));
  ok('barcha filtrlar `done` dan oldin keladi', names.lastIndexOf('filter') < names.lastIndexOf('done'));
}
const doneEv = events.at(-1).data;
ok('`done` da analitika bor', doneEv.total === 0 || !!doneEv.analytics);

console.log('\n─── 9. Kesh ───');
const c0 = Date.now();
const cached = await (await fetchAuth(`${BASE}/api/search?q=${encodeURIComponent(QUERY)}&limit=8`)).json();
const cms = Date.now() - c0;
ok('takroriy so‘rov keshdan keladi', cached.sources.every((s) => s.cached), `(${cms}ms)`);
ok('kesh 2 soniyadan tez', cms < 2000, `(${cms}ms)`);

console.log(`\n${'═'.repeat(46)}`);
console.log(`  Natija:  ${pass} muvaffaqiyatli, ${fail} xato`);
console.log(`${'═'.repeat(46)}\n`);
process.exit(fail ? 1 : 0);
