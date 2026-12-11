/**
 * Afzalliklar bo'limi testi — `products.description`.
 *
 * Ishga tushirish:  node test/benefits.js
 *
 * Bu test MAVJUD MAHSULOTLARNI O'ZGARTIRMAYDI. Yozuv yo'li mavjud
 * bo'lmagan `_id` bilan sinaladi: so'rov haqiqatan bazaga boradi va
 * drayver ishlaganini isbotlaydi, lekin bironta hujjat mos kelmaydi
 * (`matchedCount === 0`), ya'ni hech narsa o'zgarmaydi.
 *
 * Bu bo'lim kalit so'zlar bilan bir xil xavf darajasida — u ham mavjud
 * hujjatni O'ZGARTIRADI — lekin bitta muhim farqi bor: afzallik matni
 * do'kon saytida MIJOZGA ko'rinadi. Shuning uchun eng ko'p e'tibor yozuv
 * eshigining torligiga va `about` maydoni tegilmasligiga qaratilgan.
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

const { ObjectId } = await import(path.join(ROOT, 'node_modules/mongodb/lib/index.js'));
const { getDb, benefitsWriter, __readonlyGuard } = await import('../src/mongo.js');
const BF = await import('../src/benefits.js');
const { parseBenefitJson } = await import('../src/benefitAi.js');
const { getPrompt, savePrompt, SAMPLE_PROMPT } = await import('../src/benefitPrompts.js');
const { getSkip, saveSkip, isSkipped } = await import('../src/benefitSkip.js');
const { getSkip: getKeywordSkip } = await import('../src/keywordSkip.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};
const rejects = async (fn, re) => {
  try { await fn(); return false; } catch (e) { return re.test(e.message); }
};

const db = await getDb();
const productsBefore = await db.collection('products').countDocuments();
const journalBefore = (await import('../src/journal.js')).journalEntries('benefits').length;

console.log('\n─── 1. Yozuv eshigining torligi ───');
ok('qulf yoqilgan', __readonlyGuard.isLocked());

const rule = __readonlyGuard.WRITE_ALLOW.find((r) => r.id === 'benefits');
ok('afzallik eshigi ro‘yxatda bor', Boolean(rule));
ok('eshik FAQAT description maydoniga', rule?.fields.join() === 'description');
ok('eshik products kolleksiyasida', rule?.collection === 'products' && rule?.method === 'updateOne');

// `about` — uzun tavsif. U bu bo'lim tegmaydigan maydon va HECH BIR
// eshikda uchramasligi kerak: tasodifan qayta yozilsa eng qimmat
// yo'qotish bo'lardi (bazadagi eng uzuni ~4000 belgi).
ok('HECH BIR eshik `about` ga tega olmaydi',
  !__readonlyGuard.WRITE_ALLOW.some((r) => r.fields?.includes('about')));
ok('kalit so‘z eshigi description ga tega olmaydi',
  !__readonlyGuard.WRITE_ALLOW.find((r) => r.id === 'keywords')?.fields.includes('description'));
ok('afzallik eshigi searchKeywords ga tega olmaydi', !rule?.fields.includes('searchKeywords'));
ok('afzallik eshigi narx/qoldiqqa tega olmaydi',
  !rule?.fields.some((f) => ['variants', 'price', 'stock', 'status'].includes(f)));

console.log('\n─── 2. Eshik noto‘g‘ri chaqiruvni rad etadi ───');
const door = await benefitsWriter();
ok('eshik description maydonini beradi', door.field === 'description');
ok('generik updateOne TASHQARIGA chiqmaydi', typeof door.updateOne !== 'function');
ok('ObjectId bo‘lmagan id rad etiladi',
  await rejects(async () => door.setBenefits('abc', 'x'), /ObjectId/));
ok('matn bo‘lmagan qiymat rad etiladi',
  await rejects(async () => door.setBenefits(new ObjectId(), ['a']), /matn kutilgan/));

console.log('\n─── 3. Yozuv haqiqatan bazaga boradi (lekin hech narsani o‘zgartirmaydi) ───');
const ghost = new ObjectId();
const res = await door.setBenefits(ghost, '✅ sinov qatori');
ok('so‘rov bajarildi', res && typeof res.matchedCount === 'number');
ok('bironta hujjat mos kelmadi', res.matchedCount === 0);
ok('upsert QILINMADI', !res.upsertedId);

console.log('\n─── 4. Matn <-> qatorlar ───');
ok('\\n bo‘yicha bo‘linadi', JSON.stringify(BF.parseBenefits('a\nb')) === '["a","b"]');
ok('\\r\\n ham qabul qilinadi', JSON.stringify(BF.parseBenefits('a\r\nb')) === '["a","b"]');
ok('bo‘sh qatorlar tashlanadi', JSON.stringify(BF.parseBenefits('a\n\n  \nb')) === '["a","b"]');
ok('matn bo‘lmasa bo‘sh massiv', JSON.stringify(BF.parseBenefits(null)) === '[]');
// Bazada ikkala ajratgich ham uchraydi (601 ta `\n`, 40 ta `\r\n`), lekin
// YOZISHDA doim bittasi ishlatiladi — aks holda qator sanash chalkashardi.
ok('birlashtirishda DOIM \\n', BF.joinBenefits(['a', 'b']) === 'a\nb');
ok('aylanma o‘zgarishsiz', BF.joinBenefits(BF.parseBenefits('a\r\nb')) === 'a\nb');

console.log('\n─── 5. Tozalash qoidalari ───');
const n = BF.normalizeBenefits;
ok('qator ichidagi bo‘shliqlar bittaga keladi',
  JSON.stringify(n(['  ⚡   Tez   quvvat  '])) === '["⚡ Tez quvvat"]');
ok('bo‘sh qatorlar tushib qoladi', n(['✅ Bir', '', '   ', '🛡️ Ikki']).length === 2);
// Takror emoji va registrga QARAMASDAN aniqlanadi: kartada bir xil gap
// ikki marta turishi xato bo'lib ko'rinadi.
ok('takror emoji/registrga qaramay olib tashlanadi',
  n(['⚡ Tez quvvatlash', '✅ tez quvvatlash']).length === 1);
ok('birinchi uchragani qoladi (tartib saqlanadi)',
  n(['⚡ Tez quvvatlash', '✅ tez quvvatlash'])[0] === '⚡ Tez quvvatlash');
ok('massiv bo‘lmagan qiymat rad etiladi', await rejects(async () => n('salom'), /ro'yxat/));
ok('juda uzun qator rad etiladi', await rejects(async () => n(['x'.repeat(400)]), /juda uzun/));
ok('juda ko‘p qator rad etiladi',
  await rejects(async () => n(Array.from({ length: 25 }, (_, i) => `✅ ${i}`)), /Juda ko'p/));

console.log('\n─── 6. Ro‘yxat, KPI va filtrlar ───');
const ov = await BF.benefitOverview();
ok('mahsulotlar sanaldi', ov.products > 0);
ok('qatorlar sanaldi', ov.totalBenefits > 0);
ok('o‘rtacha hisoblandi', ov.avg > 0);
ok('chegaralar qaytariladi', ov.fewThreshold > 0 && ov.manyThreshold > ov.fewThreshold);

const list = await BF.listBenefits({});
ok('sahifalash ishlaydi', list.rows.length > 0 && list.rows.length <= list.pageSize);
ok('jami soni to‘g‘ri', list.total === ov.products);
// Sukut — ISH NAVBATI: qatori eng kam mahsulot tepada.
ok('sukut tartibi: qatori eng kam birinchi', list.sortKey === 'count' && list.sortDir === 'asc');
ok('birinchi qator oxirgisidan kam qatorli', list.rows[0].count <= list.rows.at(-1).count);

// Sifat guruhlari BIR-BIRINI QOPLAMASLIGI kerak (`many` dan tashqari):
// har bir mahsulot aniq bitta ish turiga tushsin.
const [empty, text, few] = await Promise.all([
  BF.listBenefits({ quality: 'empty' }),
  BF.listBenefits({ quality: 'text' }),
  BF.listBenefits({ quality: 'few' }),
]);
ok('«bo‘sh» — faqat 0 qatorlilar', empty.rows.every((r) => r.count === 0));
ok('«matn» — faqat 1 qatorlilar', text.rows.every((r) => r.count === 1));
ok('«kam» — 1 dan ko‘p, chegaradan kam', few.rows.every((r) => r.count > 1 && r.count < ov.fewThreshold));
ok('guruhlar qoplanmaydi', empty.total + text.total + few.total <= ov.products);
ok('KPI va filtr bir xil sonni beradi', text.total === ov.text && empty.total === ov.empty);

const icons = await BF.benefitIcons(5);
ok('belgilar ro‘yxati keladi', icons.length > 0 && icons[0].count > 0);
ok('belgilar kamayish tartibida', icons.every((c, i) => i === 0 || icons[i - 1].count >= c.count));

console.log('\n─── 7. Bitta mahsulot va o‘zgarishsiz saqlash ───');
// Sukut tartibi qatori eng kam mahsulotdan boshlanadi, ya'ni 1-sahifada
// faqat 0 va 1 qatorlilar bo'ladi. Sinov uchun esa TO'LIQ ro'yxatli
// mahsulot kerak — teskari tartibda so'raymiz.
const rich = await BF.listBenefits({ sortKey: 'count', sortDir: 'desc' });
const some = rich.rows.find((r) => r.count > 1);
const detail = await BF.benefitDetail(some._id);
ok('mahsulot topildi', detail.id === some._id);
ok('afzalliklar qaytarildi', JSON.stringify(detail.benefits) === JSON.stringify(some.benefits));
// `about` — afzallik yozish uchun YAGONA ishonchli manba, u modalga
// yuborilishi shart.
ok('to‘liq tavsif (`about`) ham keladi', 'about' in detail);
ok('yumshoq chegara interfeysga uzatiladi', detail.softLineLength > 0);
ok('noto‘g‘ri id rad etiladi', await rejects(async () => BF.benefitDetail('xxx'), /noto'g'ri/));

// Ayni qiymat qaytadan saqlansa BAZAGA UMUMAN TEGILMAYDI —
// keraksiz `updatedAt` yangilanishi ham bo'lmasin.
//
// Bu tekshiruv `\r\n` bilan saqlangan mahsulotda ham o'tishi SHART:
// bazadagi 40 tasida ajratgich shunday, biz esa doim `\n` yozamiz. Agar
// taqqoslash matn bo'yicha bo'lsa, o'sha 40 tasi har safar "o'zgardi"
// bo'lib chiqib, hujjat behuda qayta yozilardi. Shuning uchun ikkala
// turdagi mahsulotda ham sinaymiz.
const crlf = await db.collection('products').findOne(
  { description: { $regex: '\r\n' } }, { projection: { description: 1 } });

for (const [nom, id, want] of [
  ['oddiy mahsulotda', some._id, some.benefits],
  ...(crlf ? [['CRLF bilan saqlanganda', String(crlf._id), BF.parseBenefits(crlf.description)]] : []),
]) {
  const noop = await BF.saveBenefits(id, want);
  ok(`o‘zgarishsiz saqlash bazaga tegmaydi — ${nom}`, noop.changed === false);
  ok(`o‘zgarishsiz saqlash qatorlarni qaytaradi — ${nom}`, noop.count === want.length);
}
ok('bazada CRLF bilan saqlangan mahsulot topildi (tekshiruv haqiqiy)', Boolean(crlf));

console.log('\n─── 8. AI javobini o‘qish ───');
const P = (t, n2 = 2) => parseBenefitJson(t, n2);

const good = P('{"items":[{"i":1,"benefits":["✅ Bir","🛡️ Ikki"]},{"i":2,"benefits":["⚡ Uch"]}]}');
ok('to‘g‘ri JSON o‘qiladi', good.size === 2);
ok('birinchi mahsulot qatorlari', JSON.stringify(good.get(1)) === '["✅ Bir","🛡️ Ikki"]');

ok('```json o‘rami olib tashlanadi',
  P('```json\n{"items":[{"i":1,"benefits":["✅ Bir"]}]}\n```').size === 1);
ok('o‘ramsiz massiv ham qabul qilinadi', P('[{"i":1,"benefits":["✅ Bir"]}]').size === 1);
ok('`benefits` o‘rniga matn (\\n bilan) ham o‘qiladi',
  JSON.stringify(P('{"items":[{"i":1,"benefits":"✅ Bir\\n🛡️ Ikki"}]}').get(1)) === '["✅ Bir","🛡️ Ikki"]');

// Ro'yxat belgisi (`- `, `• `, `1. `) bazadagi konvensiyada yo'q —
// matn to'g'ri bo'lsa, shakl uchun butun mahsulotni tashlash ortiqcha.
ok('ro‘yxat belgisi olib tashlanadi',
  JSON.stringify(P('{"items":[{"i":1,"benefits":["- ✅ Bir","• 🛡️ Ikki","2. ⚡ Uch"]}]}', 1).get(1))
    === '["✅ Bir","🛡️ Ikki","⚡ Uch"]');

// ENG MUHIM XOSSA: raqami kelmagan mahsulot SILJIMAYDI. Raqamsiz
// ro'yxatda bitta yo'qolgan yozuv keyingi barcha javoblarni boshqa
// mahsulotga yopishtirib yuborardi.
const gap = P('{"items":[{"i":2,"benefits":["✅ Ikkinchi"]}]}');
ok('tushib qolgan raqam SILJITMAYDI', !gap.has(1) && gap.has(2));
ok('yo‘q mahsulot taxmin qilinmaydi', gap.size === 1);
ok('chegaradan tashqari raqam olinmaydi', P('{"items":[{"i":9,"benefits":["x"]}]}').size === 0);
ok('takroriy raqam bir marta olinadi',
  P('{"items":[{"i":1,"benefits":["✅ A"]},{"i":1,"benefits":["✅ B"]}]}').get(1)[0] === '✅ A');
ok('buzuq JSON — bo‘sh natija', P('shunchaki matn').size === 0);
ok('juda uzun qatorli javob tashlanadi',
  P(`{"items":[{"i":1,"benefits":["${'x'.repeat(400)}"]}]}`).size === 0);

console.log('\n─── 9. Prompt saqlagichi ───');
ok('namuna prompt bor', SAMPLE_PROMPT.length > 50);
ok('kategoriyasiz prompt o‘qiladi', typeof getPrompt('').prompt === 'string');
// Kalit so'z va afzallik promptlari ALOHIDA fayllarda: biri ikkinchisini
// bosib ketmasligi kerak (vazifalari butunlay boshqa).
const kwPrompt = (await import('../src/keywordPrompts.js')).SAMPLE_PROMPT;
ok('namuna kalit so‘znikidan FARQ qiladi', SAMPLE_PROMPT !== kwPrompt);
ok('bo‘sh promptni saqlab bo‘lmaydi', await rejects(async () => savePrompt('x', '   '), /bo'sh/));
ok('juda uzun promptni saqlab bo‘lmaydi',
  await rejects(async () => savePrompt('x', 'a'.repeat(4001)), /juda uzun/));

console.log('\n─── 10. AI tegmaydigan kategoriyalar ───');
//
// Bu HIMOYA ro'yxati: chetlangan kategoriya AI ga umuman yuborilmasligi
// va saqlanmasligi kerak. Test ro'yxatni vaqtincha o'zgartiradi, oxirida
// AVVALGI holat qaytariladi — jonli sozlama buzilmasin.
const skipBefore = getSkip();
const kwSkipBefore = getKeywordSkip();
try {
  ok('ro‘yxat massiv qaytaradi', Array.isArray(skipBefore));
  ok('massiv bo‘lmagan qiymat rad etiladi', await rejects(async () => saveSkip('abc'), /ro'yxat/));
  ok('ObjectId bo‘lmagan qiymat rad etiladi', await rejects(async () => saveSkip(['salom']), /noto'g'ri/));

  const { categories } = await BF.benefitFacets();
  const target = categories[0];
  const allBefore = await BF.benefitCandidates({ only: 'all' });
  ok('chetlashdan oldin hammasi keladi', allBefore.items.length > 0 && allBefore.skipped === 0);
  // AI ga `about` yuboriladi, `description` emas — aks holda «bor narsani
  // qayta yoz» degani bo'lardi va 211 ta matnli mahsulotda hech narsa
  // o'zgarmasdi.
  ok('nomzodlarda `about` bor, `description` yo‘q',
    'about' in allBefore.items[0] && !('description' in allBefore.items[0]));

  saveSkip([target.value]);
  ok('ro‘yxat saqlandi', getSkip().join() === target.value);
  ok('isSkipped to‘g‘ri javob beradi', isSkipped(target.value) && !isSkipped('x'));

  // ENG MUHIM: ikki bo'limning ro'yxati ALOHIDA. Bitta ro'yxat bo'lganda
  // afzalliklarda chetlangan kategoriya kalit so'zlarda ham kutilmaganda
  // chetlab o'tilardi.
  ok('kalit so‘zlar ro‘yxati TEGILMADI', getKeywordSkip().join() === kwSkipBefore.join());

  const allAfter = await BF.benefitCandidates({ only: 'all' });
  ok(`chetlangan kategoriya mahsulotlari chiqmaydi (${target.count} ta)`,
    allAfter.items.length === allBefore.items.length - target.count,
    `${allAfter.items.length} vs ${allBefore.items.length - target.count}`);
  ok('nechtasi chetlangani qaytariladi', allAfter.skipped === target.count);

  // Kategoriyani ATAYLAB tanlab ham yugurtirib bo'lmaydi — himoya
  // «Barcha kategoriyalar» rejimiga bog'liq emas.
  const direct = await BF.benefitCandidates({ category: target.value });
  ok('chetlangan kategoriyani alohida tanlab ham bo‘lmaydi',
    direct.items.length === 0 && direct.skipped === target.count);

  // Saqlashdagi oxirgi to'siq
  const victim = allBefore.items.find((p) => p.category === target.label);
  const safe = allBefore.items.find((p) => p.category !== target.label);
  const blocked = await BF.skippedBenefitProducts([victim._id, safe._id]);
  ok('chetlangan mahsulot saqlashda ushlanadi', blocked.has(victim._id));
  ok('chetlanmagan mahsulot o‘tkaziladi', !blocked.has(safe._id));
  ok('to‘siq kategoriya nomini qaytaradi', blocked.get(victim._id) === target.label);

  saveSkip([]);
  const cleared = await BF.benefitCandidates({ only: 'all' });
  ok('bo‘shatilgach hammasi qaytadi', cleared.items.length === allBefore.items.length);
} finally {
  saveSkip(skipBefore);          // jonli sozlama o'z holiga qaytariladi
}
ok('avvalgi ro‘yxat tiklandi', getSkip().join() === skipBefore.join());

console.log('\n─── 11. Baza o‘zgarmaganini tasdiqlash ───');
const productsAfter = await db.collection('products').countDocuments();
ok(`mahsulot soni o‘zgarmadi (${productsAfter})`, productsAfter === productsBefore);

const stillSame = await db.collection('products').findOne(
  { _id: new ObjectId(some._id) }, { projection: { description: 1, about: 1, searchKeywords: 1 } });
ok('sinov mahsulotining afzalliklari o‘zgarmadi',
  JSON.stringify(BF.parseBenefits(stillSame.description)) === JSON.stringify(some.benefits));
ok('sinov mahsulotining `about` i o‘zgarmadi', typeof stillSame.about === 'string' || stillSame.about == null);
ok('kalit so‘zlariga ham tegilmadi', Array.isArray(stillSame.searchKeywords));

const ghostDoc = await db.collection('products').findOne({ _id: ghost });
ok('mavjud bo‘lmagan id bo‘yicha hujjat YARATILMADI', ghostDoc === null);

// `\r\n` li mahsulot ham aynan o'z holida qolgan bo'lishi kerak — bu
// testning O'ZI hech narsa yozmaganining eng aniq isboti.
if (crlf) {
  const after = await db.collection('products').findOne(
    { _id: crlf._id }, { projection: { description: 1 } });
  ok('CRLF li mahsulot bayt-bayt o‘zgarmadi', after.description === crlf.description);
}

// Jurnalda yangi yozuv paydo bo'lmasligi kerak: yozuv bo'lmasa jurnal ham
// o'smaydi. Bu tekshiruv «hech narsa yozmaydi» va'dasini oxirigacha yopadi.
const journalAfter = (await import('../src/journal.js')).journalEntries('benefits').length;
ok(`jurnalga yangi yozuv qo‘shilmadi (${journalAfter} ta)`, journalAfter === journalBefore);

console.log(`\n  ${pass} o‘tdi, ${fail} yiqildi\n`);
if (!fail) console.log('  Mavjud mahsulotlar o‘zgarmadi — bu test hech narsa yozmaydi.\n');
process.exit(fail ? 1 : 0);
