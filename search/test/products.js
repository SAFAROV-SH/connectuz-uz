/**
 * Tashqi API testi — `/api/public/products`.
 *
 * Ishga tushirish:  node test/products.js   (yoki `npm run test:products`)
 *
 * Bu test BAZAGA HECH NARSA YOZMAYDI va yoza ham olmaydi: modul faqat
 * `getDb()` dan o'qiydi, qulf esa (`src/mongo.js`) joyida turadi. Test
 * oxirida mahsulotlar soni tekshiriladi.
 *
 * Eng ko'p e'tibor UCHTA narsaga:
 *   1) kalit sozlanmagan bo'lsa marshrut YOPIQ bo'lishi (xavfsiz sukut);
 *   2) javobda BARCHA maydon borligi va ObjectId/Date to'g'ri o'girilishi;
 *   3) bu bo'lim qulfni va mavjud eshiklarni O'ZGARTIRMAGANI.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!process.env.MONGO_URI) {
  try {
    const require = createRequire(import.meta.url);
    const eco = require(path.join(ROOT, 'ecosystem.config.cjs'));
    const env = eco.apps.find((a) => a.name === 'NarxRadar')?.env || {};
    for (const [k, v] of Object.entries(env)) process.env[k] ??= String(v);
  } catch {}
}

// Kalitni testning O'ZI belgilaydi — jonli kalit `ecosystem` da o'zgarsa
// ham test yiqilmasin.
process.env.PRODUCTS_API_KEY = 'test-kalit-' + Math.random().toString(16).slice(2);

const { getDb, __readonlyGuard } = await import('../src/mongo.js');
const { CONFIG } = await import('../src/config.js');
const API = await import('../src/productsApi.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};

/** Express javobini taqlid qiladi — server ko'tarmasdan handler sinaladi. */
function fakeRes() {
  const r = { code: 200, body: null };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  return r;
}
/** So'rov: `query` va sarlavhalar. */
const fakeReq = (query = {}, headers = {}) => ({
  query,
  get: (h) => headers[String(h).toLowerCase()] ?? undefined,
});

/** Qorovuldan o'tkazib handler'ni chaqiradi; to'silsa javobning o'zi qaytadi. */
async function call(query = {}, headers = { 'x-api-key': process.env.PRODUCTS_API_KEY }) {
  const req = fakeReq(query, headers);
  const res = fakeRes();
  let passed = false;
  API.requireApiKey(req, res, () => { passed = true; });
  if (!passed) return res;
  await API.productsHandler(req, res);
  return res;
}

const db = await getDb();
const productsBefore = await db.collection('products').countDocuments();

console.log('\n─── 1. Qorovul ───');
{
  const key = CONFIG.productsApi.key;
  ok('kalit sozlangan (test uchun)', Boolean(key));

  const noKey = await call({}, {});
  ok('kalitsiz so‘rov 401', noKey.code === 401, `(${noKey.code})`);
  ok('kalitsiz javobda mahsulot YO‘Q', !noKey.body?.products);

  const wrong = await call({}, { 'x-api-key': 'boshqa-kalit' });
  ok('noto‘g‘ri kalit 401', wrong.code === 401, `(${wrong.code})`);

  // Bir belgi farq qilsa ham o'tmasligi kerak.
  const almost = await call({}, { 'x-api-key': key.slice(0, -1) + 'x' });
  ok('deyarli to‘g‘ri kalit ham 401', almost.code === 401, `(${almost.code})`);

  ok('kalit uch yo‘l bilan qabul qilinadi',
    (await call({ limit: 1 }, { 'x-api-key': key })).code === 200 &&
    (await call({ key, limit: 1 }, {})).code === 200 &&
    (await call({ limit: 1 }, { authorization: `Bearer ${key}` })).code === 200);

  // Sozlanmagan holat — marshrut umuman ishlamasligi kerak.
  const saved = CONFIG.productsApi.key;
  CONFIG.productsApi.key = '';
  const off = await call({}, { 'x-api-key': 'nimadir' });
  ok('kalit sozlanmagan bo‘lsa 503 (sukut bo‘yicha YOPIQ)', off.code === 503, `(${off.code})`);
  ok('503 javobida sabab aytiladi', off.body?.code === 'not_configured');
  CONFIG.productsApi.key = saved;
}

console.log('\n─── 2. To‘liq ro‘yxat ───');
const full = await call({ fresh: '1' });
ok('javob 200', full.code === 200, `(${full.code})`);
const items = full.body?.products || [];
ok(`hamma mahsulot qaytdi (${items.length})`, items.length === productsBefore,
  `(bazada ${productsBefore})`);
ok('meta to‘g‘ri', full.body.total === productsBefore && full.body.count === items.length);
ok('generatedAt ISO sana', /^\d{4}-\d\d-\d\dT.*Z$/.test(full.body.generatedAt || ''));

console.log('\n─── 3. Maydonlar to‘liq va JSON-xavfsiz ───');
{
  // Projeksiya yo'q — bazadagi HAMMA maydon javobga tushishi kerak.
  const raw = await db.collection('products').find({}).sort({ _id: 1 }).limit(50).toArray();
  const rawKeys = new Set();
  for (const d of raw) for (const k of Object.keys(d)) rawKeys.add(k);
  const outKeys = new Set();
  for (const d of items.slice(0, 50)) for (const k of Object.keys(d)) outKeys.add(k);
  const missing = [...rawKeys].filter((k) => !outKeys.has(k));
  ok('bazadagi bironta maydon tushib qolmadi', missing.length === 0, `(yo‘q: ${missing.join()})`);

  ok('_id — 24 belgili hex matn', items.every((p) => /^[0-9a-f]{24}$/.test(p._id)));
  ok('sanalar ISO matn', items.every((p) => !p.createdAt || /^\d{4}-\d\d-\d\dT/.test(p.createdAt)));
  ok('variants ichidagi narx/qoldiq son bo‘lib qoldi',
    items.every((p) => !Array.isArray(p.variants)
      || p.variants.every((v) => v.price === null || typeof v.price === 'number')));
  // JSON.stringify yiqilmasligi — chaqiruvchi uchun eng muhim kafolat.
  let serialized = '';
  try { serialized = JSON.stringify(full.body); } catch {}
  ok('butun javob JSON ga o‘giriladi', serialized.length > 0);
  ok('javobda BSON qoldig‘i yo‘q ($oid / $date)', !/\$oid|\$date|_bsontype/.test(serialized));
}

console.log('\n─── 4. Havola nomlari ───');
{
  const withRef = items.find((p) => p.category);
  ok('kategoriya nomi qo‘shildi', typeof withRef?.categoryName === 'string' && withRef.categoryName.length > 0);
  ok('asl ObjectId maydoni O‘ZGARMADI', /^[0-9a-f]{24}$/.test(withRef.category));
  ok('brendsiz mahsulotda brandName null, xato emas',
    items.filter((p) => !p.brand).every((p) => p.brandName === null));
  ok('do‘kon nomi va manzili bor', items.some((p) => p.locationName && p.locationAddress));

  const bare = (await call({ expand: '0', limit: 1 })).body.products[0];
  ok('expand=0 da nomlar qo‘shilmaydi', !('categoryName' in bare) && !('brandName' in bare));
  ok('expand=0 da asl maydonlar joyida', Boolean(bare.category && bare.title));
}

console.log('\n─── 5. Sahifalash va filtr ───');
{
  const p1 = (await call({ limit: 3, skip: 0 })).body;
  const p2 = (await call({ limit: 3, skip: 3 })).body;
  ok('limit hurmat qilinadi', p1.products.length === 3 && p2.products.length === 3);
  ok('sahifalar kesishmaydi',
    !p1.products.some((a) => p2.products.some((b) => a._id === b._id)));
  // `_id` bo'yicha saralanmasa sahifalar orasida mahsulot takrorlanib
  // yoki tushib qolishi mumkin edi — tartib barqarorligi shu yerda tekshiriladi.
  const again = (await call({ limit: 3, skip: 3 })).body;
  ok('tartib barqaror (takroriy so‘rovda bir xil)',
    again.products.map((p) => p._id).join() === p2.products.map((p) => p._id).join());

  const onlyActive = (await call({ status: 'true', limit: 0 })).body;
  const onlyHidden = (await call({ status: 'false', limit: 0 })).body;
  ok('status=true faqat sotuvdagilarni sanaydi',
    onlyActive.matched === items.filter((p) => p.status === true).length);
  ok('status filtri hammasini qamraydi',
    onlyActive.matched + onlyHidden.matched === productsBefore,
    `(${onlyActive.matched} + ${onlyHidden.matched})`);
  ok('filtr `total` ni o‘zgartirmaydi', onlyActive.total === productsBefore);

  const huge = (await call({ skip: 999999, limit: 5 })).body;
  ok('chegaradan tashqari skip bo‘sh ro‘yxat beradi', huge.products.length === 0 && huge.ok === true);
  const junk = (await call({ limit: 'salom', skip: '-7' })).body;
  ok('buzuq parametr yiqitmaydi', junk.ok === true && junk.skip === 0);
}

console.log('\n─── 6. Kesh ───');
{
  const a = (await call({ fresh: '1', limit: 1 })).body;
  const b = (await call({ limit: 1 })).body;
  ok('ikkinchi so‘rov keshdan', b.generatedAt === a.generatedAt && b.cacheAgeMs >= a.cacheAgeMs);
  API.clearProductsApiCache();
  const c = (await call({ limit: 1 })).body;
  ok('kesh tozalangach qayta o‘qiladi', c.generatedAt !== a.generatedAt);
  ok('holat kalitni OSHKOR QILMAYDI',
    !JSON.stringify(API.productsApiStatus()).includes(CONFIG.productsApi.key));
}

console.log('\n─── 7. Qulf va eshiklar tegilmagan ───');
ok('qulf yoqilgan', __readonlyGuard.isLocked());
ok('eshiklar soni o‘zgarmadi (5 ta)', __readonlyGuard.WRITE_ALLOW.length === 5);
ok('eshiklar aynan o‘shalar',
  __readonlyGuard.WRITE_ALLOW.map((r) => r.id).sort().join() === 'benefits,comment,keywords,rating,user');
ok('bu modul yozuv eshigi ochmaydi',
  !Object.keys(API).some((k) => /writer|set[A-Z]/.test(k)),
  `(${Object.keys(API).join()})`);

console.log('\n─── 8. Baza o‘zgarmaganini tasdiqlash ───');
const productsAfter = await db.collection('products').countDocuments();
ok(`mahsulot soni o‘zgarmadi (${productsAfter})`, productsAfter === productsBefore);

console.log(`\n  ${pass} o‘tdi, ${fail} yiqildi\n`);
if (!fail) console.log('  Bu test hech narsa yozmaydi — baza o‘z holicha qoldi.\n');
process.exit(fail ? 1 : 0);
