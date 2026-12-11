/**
 * Kalit so'zlar bo'limi testi.
 *
 * Ishga tushirish:  node test/keywords.js
 *
 * Bu test MAVJUD MAHSULOTLARNI O'ZGARTIRMAYDI. Yozuv yo'li mavjud
 * bo'lmagan `_id` bilan sinaladi: so'rov haqiqatan bazaga boradi va
 * drayver ishlaganini isbotlaydi, lekin bironta hujjat mos kelmaydi
 * (`matchedCount === 0`), ya'ni hech narsa o'zgarmaydi.
 *
 * Bu bo'lim boshqalaridan farq qiladi: u mavjud hujjatni O'ZGARTIRADI.
 * Shuning uchun eng ko'p e'tibor yozuv eshigining torligiga qaratilgan —
 * u faqat `searchKeywords` maydoniga va faqat bitta `_id` ga tega olsin.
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
const { getDb, keywordsWriter, __readonlyGuard } = await import('../src/mongo.js');
const KW = await import('../src/keywords.js');
const { parseKeywordJson } = await import('../src/keywordAi.js');
const { getPrompt, savePrompt, SAMPLE_PROMPT } = await import('../src/keywordPrompts.js');
const { getSkip, saveSkip, isSkipped } = await import('../src/keywordSkip.js');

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

console.log('\n─── 1. Yozuv eshigining torligi ───');
ok('qulf yoqilgan', __readonlyGuard.isLocked());
ok('istisnolar ro‘yxatida products.updateOne bor',
  __readonlyGuard.WRITE_ALLOW.some((r) => r.collection === 'products' && r.method === 'updateOne'));
// `products.updateOne` ro'yxatda ikki marta uchraydi (kalit so'z va
// reyting), shuning uchun qoida `id` bo'yicha izlanadi — kolleksiya
// bo'yicha izlansa boshqa eshik topilib qolardi.
ok('kalit so‘z eshigi FAQAT searchKeywords maydoniga',
  __readonlyGuard.WRITE_ALLOW.find((r) => r.id === 'keywords')?.fields.join() === 'searchKeywords');
ok('reyting eshigi kalit so‘zga TEGA OLMAYDI',
  !__readonlyGuard.WRITE_ALLOW.find((r) => r.id === 'rating')?.fields.includes('searchKeywords'));

ok('products.updateOne oddiy yo‘l bilan TAQIQLANGAN',
  await rejects(() => db.collection('products').updateOne({}, { $set: { title: 'x' } }), /qulfi/));
ok('products.updateMany TAQIQLANGAN',
  await rejects(() => db.collection('products').updateMany({}, { $set: { searchKeywords: [] } }), /qulfi/));
ok('products.deleteOne TAQIQLANGAN',
  await rejects(() => db.collection('products').deleteOne({}), /qulfi/));
ok('products.findOneAndUpdate TAQIQLANGAN',
  await rejects(() => db.collection('products').findOneAndUpdate({}, { $set: {} }), /qulfi/));

const door = await keywordsWriter();
ok('eshik products ga qaratilgan', door.collection === 'products');
ok('eshikda maydon qat‘iy yozilgan', door.field === 'searchKeywords');
ok('eshikda generik updateOne YO‘Q',
  typeof door.updateOne === 'undefined' && typeof door.insertOne === 'undefined');
ok('eshikda faqat setKeywords bor',
  Object.keys(door).filter((k) => typeof door[k] === 'function').join() === 'setKeywords',
  `(${Object.keys(door)})`);

console.log('\n  Eshik yaroqsiz kiritmani rad etadi:');
ok('satr id rad etiladi', await rejects(async () => door.setKeywords('abc', []), /ObjectId/));
ok('massiv bo‘lmagan qiymat rad etiladi',
  await rejects(async () => door.setKeywords(new ObjectId(), 'salom'), /massiv/));
ok('ichida raqam bo‘lsa rad etiladi',
  await rejects(async () => door.setKeywords(new ObjectId(), ['ok', 5]), /massiv/));

console.log('\n─── 2. Yozuv yo‘li (hech bir hujjatga tegmasdan) ───');
// Mavjud bo'lmagan `_id`: so'rov haqiqatan bazaga boradi, lekin 0 ta hujjat
// mos keladi. Shu tariqa drayver yo'li tekshiriladi, ma'lumot esa tegilmaydi.
const ghost = new ObjectId();
const res = await door.setKeywords(ghost, ['sinov']);
ok('so‘rov bazaga yetib bordi', res && typeof res.matchedCount === 'number');
ok('BIRONTA hujjat mos kelmadi', res.matchedCount === 0, `(matched=${res.matchedCount})`);
ok('hech narsa o‘zgarmadi', res.modifiedCount === 0);
ok('yangi hujjat ham yaratilmadi (upsert yo‘q)', !res.upsertedId);

console.log('\n─── 3. Kalit so‘zlarni tozalash ───');
const n = KW.normalizeKeywords;
ok('katta harf kichrayadi', n(['USB', 'Type-C']).join() === 'usb,type-c');
ok('chetki probel olib tashlanadi', n(['  quloqchin  ']).join() === 'quloqchin');
ok('ichki probel bittaga tushadi', n(['simsiz   quloqchin']).join() === 'simsiz quloqchin');
ok('takror olib tashlanadi', n(['usb', 'USB', ' usb ']).join() === 'usb');
ok('birinchi uchragan tartib saqlanadi', n(['zeta', 'alfa', 'zeta']).join() === 'zeta,alfa');
ok('bo‘sh qiymatlar tashlanadi', n(['a', '', '   ', null, undefined]).join() === 'a');
ok('bo‘sh ro‘yxat — bo‘sh natija', n([]).length === 0);
ok('juda uzun so‘z tashlanadi', n(['a'.repeat(41)]).length === 0);
ok('40 belgi hali ham qabul qilinadi', n(['a'.repeat(40)]).length === 1);
ok('massiv bo‘lmasa xato', await rejects(async () => n('salom'), /ro'yxat/));
ok('60 tadan ko‘p bo‘lsa xato',
  await rejects(async () => n(Array.from({ length: 61 }, (_, i) => `w${i}`)), /Juda ko'p/));

console.log('\n─── 4. O‘qish ───');
const ov = await KW.keywordOverview();
ok(`${ov.products} ta mahsulot`, ov.products === productsBefore);
ok(`${ov.uniqueKeywords} ta noyob kalit so‘z`, ov.uniqueKeywords > 100);
ok(`o‘rtacha ${ov.avg} ta`, ov.avg > 0 && ov.avg < 30);
ok(`bo‘sh: ${ov.empty}, kam: ${ov.few}, ko‘p: ${ov.many}`, ov.empty + ov.few + ov.many <= ov.products);

const list = await KW.listKeywords({});
ok('ro‘yxat keldi', list.rows.length > 0);
ok('sukut bo‘yicha eng kam kalit so‘zli birinchi',
  list.rows[0].count <= list.rows[list.rows.length - 1].count,
  `(${list.rows[0].count} … ${list.rows.at(-1).count})`);
ok('har bir qatorda kalit so‘zlar massiv', list.rows.every((r) => Array.isArray(r.keywords)));

ok('bo‘sh filtri', (await KW.listKeywords({ quality: 'empty' })).rows.every((r) => r.count === 0));
ok('kam filtri', (await KW.listKeywords({ quality: 'few' })).rows.every((r) => r.count > 0 && r.count < ov.fewThreshold));
ok('ko‘p filtri', (await KW.listKeywords({ quality: 'many' })).rows.every((r) => r.count > ov.manyThreshold));

// Kalit so'z bo'yicha qidiruv — "bu so'z qaysi mahsulotlarda?"
const byWord = await KW.listKeywords({ q: 'powerbank' });
ok(`kalit so‘z bo‘yicha qidiruv: ${byWord.total} ta mahsulot`, byWord.total > 0);
ok('topilganlarda o‘sha so‘z bor',
  byWord.rows.every((r) => r.keywords.some((w) => w.includes('powerbank')) || /powerbank/i.test(r.title)));

const cloud = await KW.keywordCloud(10);
ok('eng ko‘p ishlatilganlar ro‘yxati', cloud.length === 10 && cloud[0].count >= cloud[9].count);
ok('filtr qiymatlari keldi', (await KW.keywordFacets()).categories.length > 0);

console.log('\n─── 5. Bitta mahsulot (tahrirlash oynasi) ───');
const some = list.rows.find((r) => r.count > 0);
const detail = await KW.keywordDetail(some._id);
ok('nomi keldi', !!detail.title);
ok('kalit so‘zlari keldi', detail.keywords.length === some.count);
ok('tavsif keldi (kalit so‘z yozishga yordam beradi)', detail.description !== undefined);
ok('rasmlar keldi', Array.isArray(detail.images));
ok('yaroqsiz id rad etiladi', await rejects(() => KW.keywordDetail('xxx'), /noto'g'ri/));
ok('mavjud bo‘lmagan mahsulot rad etiladi',
  await rejects(() => KW.keywordDetail('000000000000000000000000'), /topilmadi/));

console.log('\n─── 6. Saqlash tekshiruvlari (bazaga tegmasdan) ───');
ok('yaroqsiz id rad etiladi', await rejects(() => KW.saveKeywords('xxx', ['a']), /noto'g'ri/));
ok('massiv bo‘lmasa rad etiladi', await rejects(() => KW.saveKeywords(some._id, 'salom'), /ro'yxat/));
ok('mavjud bo‘lmagan mahsulot rad etiladi',
  await rejects(() => KW.saveKeywords('000000000000000000000000', ['a']), /topilmadi/));

// O'ZGARISHSIZ saqlash bazaga BORMASLIGI kerak
const noop = await KW.saveKeywords(some._id, some.keywords);
ok('bir xil qiymat bazaga yozilmaydi', noop.changed === false);
ok('qaytgan qiymat o‘zgarmagan', noop.keywords.join() === some.keywords.join());

ok('tahrirlanmagan mahsulotni qaytarib bo‘lmaydi',
  await rejects(() => KW.revertKeywords('000000000000000000000000'), /tahrirlanmagan/));

console.log('\n─── 7. AI javobini o‘qish (API chaqirmasdan) ───');
const P = (t, n = 2) => parseKeywordJson(t, n);

const good = P('{"items":[{"i":1,"keywords":["type-c kabel","shnur"]},{"i":2,"keywords":["aux kabel"]}]}');
ok('to‘g‘ri JSON o‘qiladi', good.size === 2 && good.get(1).join() === 'type-c kabel,shnur');
ok('markdown ichidagi JSON ham o‘qiladi',
  P('```json\n{"items":[{"i":1,"keywords":["a"]}]}\n```').get(1)?.join() === 'a');
ok('izoh bilan kelgan JSON ham o‘qiladi',
  P('Mana natija:\n{"items":[{"i":1,"keywords":["a"]}]}\nTayyor.').get(1)?.join() === 'a');

// ENG MUHIMI: tushib qolgan yozuv qolganlarini SILJITMASLIGI kerak
const gap = P('{"items":[{"i":2,"keywords":["ikkinchi"]}]}');
ok('tushib qolgan raqam qolganini siljitmaydi', gap.size === 1 && gap.has(2) && !gap.has(1));
ok('o‘tkazib yuborilgan mahsulot tegilmaydi (xarita bo‘sh qoladi)', gap.get(1) === undefined);

ok('chegaradan tashqari raqam rad etiladi', P('{"items":[{"i":9,"keywords":["a"]}]}').size === 0);
ok('nol va manfiy raqam rad etiladi',
  P('{"items":[{"i":0,"keywords":["a"]},{"i":-1,"keywords":["b"]}]}').size === 0);
ok('takroriy raqamda birinchisi qoladi',
  P('{"items":[{"i":1,"keywords":["birinchi"]},{"i":1,"keywords":["ikkinchi"]}]}').get(1).join() === 'birinchi');

ok('kalit so‘zlar tozalanadi (katta harf, takror)',
  P('{"items":[{"i":1,"keywords":["USB","usb"," Type-C "]}]}').get(1).join() === 'usb,type-c');
ok('bo‘sh massiv tashlanadi', P('{"items":[{"i":1,"keywords":[]}]}').size === 0);
ok('vergulli satr ham qabul qilinadi',
  P('{"items":[{"i":1,"keywords":"a, b, c"}]}').get(1)?.join() === 'a,b,c');
ok('qisqa "k" kaliti ham ishlaydi', P('{"items":[{"i":1,"k":["a"]}]}').get(1)?.join() === 'a');
ok('ildizdagi massiv ham ishlaydi', P('[{"i":1,"keywords":["a"]}]').get(1)?.join() === 'a');

ok('JSON bo‘lmasa bo‘sh natija', P('salom dunyo').size === 0);
ok('buzuq JSON bo‘sh natija', P('{"items":[{"i":1,').size === 0);
ok('bo‘sh javob bo‘sh natija', P('').size === 0 && P(null).size === 0);
ok('items yo‘q bo‘lsa bo‘sh natija', P('{"result":[{"i":1,"keywords":["a"]}]}').size === 0);

console.log('\n─── 8. Promptlar ───');
const before = getPrompt('');
ok('namuna prompt bor', SAMPLE_PROMPT.length > 50);
ok('kategoriyasiz prompt o‘qiladi', typeof before.prompt === 'string' && before.prompt.length > 0);
ok('bo‘sh promptni saqlab bo‘lmaydi', await rejects(async () => savePrompt('x', '   '), /bo'sh/));
ok('juda uzun promptni saqlab bo‘lmaydi',
  await rejects(async () => savePrompt('x', 'a'.repeat(4001)), /juda uzun/));

console.log('\n─── 9. AI tegmaydigan kategoriyalar ───');
//
// Bu HIMOYA ro'yxati: chetlangan kategoriya AI ga umuman yuborilmasligi
// va saqlanmasligi kerak. Test ro'yxatni vaqtincha o'zgartiradi, oxirida
// AVVALGI holat qaytariladi — jonli sozlama buzilmasin.
const skipBefore = getSkip();
try {
  ok('ro‘yxat massiv qaytaradi', Array.isArray(skipBefore));
  ok('massiv bo‘lmagan qiymat rad etiladi', await rejects(async () => saveSkip('abc'), /ro'yxat/));
  ok('ObjectId bo‘lmagan qiymat rad etiladi',
    await rejects(async () => saveSkip(['salom']), /noto'g'ri/));
  // Identifikatorlar TURLICHA bo'lishi shart: ro'yxat avval takrorlardan
  // tozalanadi, ya'ni bir xil qiymatdan 201 ta yuborilsa 1 ta bo'lib qoladi.
  ok('juda ko‘p kategoriya rad etiladi',
    await rejects(
      async () => saveSkip(Array.from({ length: 201 }, (_, i) => i.toString(16).padStart(24, '0'))),
      /Juda ko'p/));
  ok('takrorlar bir marta olinadi',
    (saveSkip(['a'.repeat(24), 'a'.repeat(24)]), getSkip().length === 1));

  // Eng ko'p mahsulotli kategoriyani chetlaymiz — farq aniq ko'rinsin
  const { categories } = await KW.keywordFacets();
  const target = categories[0];
  const allBefore = await KW.keywordCandidates({ only: 'all' });
  ok('chetlashdan oldin hammasi keladi', allBefore.items.length > 0 && allBefore.skipped === 0);

  saveSkip([target.value]);
  ok('ro‘yxat saqlandi', getSkip().join() === target.value);
  ok('isSkipped to‘g‘ri javob beradi', isSkipped(target.value) && !isSkipped('x'));

  const allAfter = await KW.keywordCandidates({ only: 'all' });
  ok(`chetlangan kategoriya mahsulotlari chiqmaydi (${target.count} ta)`,
    allAfter.items.length === allBefore.items.length - target.count,
    `${allAfter.items.length} vs ${allBefore.items.length - target.count}`);
  ok('nechtasi chetlangani qaytariladi', allAfter.skipped === target.count);
  ok('chetlangan kategoriya ro‘yxatda umuman yo‘q',
    !allAfter.items.some((p) => p.category === target.label));

  // Kategoriyani ATAYLAB tanlab ham yugurtirib bo'lmaydi — himoya
  // «Barcha kategoriyalar» rejimiga bog'liq emas.
  const direct = await KW.keywordCandidates({ category: target.value });
  ok('chetlangan kategoriyani alohida tanlab ham bo‘lmaydi',
    direct.items.length === 0 && direct.skipped === target.count);

  // Saqlashdagi oxirgi to'siq
  const victim = allBefore.items.find((p) => p.category === target.label);
  const safe = allBefore.items.find((p) => p.category !== target.label);
  const blocked = await KW.skippedProducts([victim._id, safe._id]);
  ok('chetlangan mahsulot saqlashda ushlanadi', blocked.has(victim._id));
  ok('chetlanmagan mahsulot o‘tkaziladi', !blocked.has(safe._id));
  ok('to‘siq kategoriya nomini qaytaradi', blocked.get(victim._id) === target.label);

  saveSkip([]);
  ok('ro‘yxat bo‘shatiladi', getSkip().length === 0);
  const cleared = await KW.keywordCandidates({ only: 'all' });
  ok('bo‘shatilgach hammasi qaytadi', cleared.items.length === allBefore.items.length);
} finally {
  saveSkip(skipBefore);          // jonli sozlama o'z holiga qaytariladi
}
ok('avvalgi ro‘yxat tiklandi', getSkip().join() === skipBefore.join());

console.log('\n─── 10. Baza o‘zgarmaganini tasdiqlash ───');
const productsAfter = await db.collection('products').countDocuments();
ok(`mahsulot soni o‘zgarmadi (${productsAfter})`, productsAfter === productsBefore);
const stillSame = await db.collection('products').findOne({ _id: new ObjectId(some._id) }, { projection: { searchKeywords: 1 } });
ok('sinov mahsulotining kalit so‘zlari o‘zgarmadi',
  JSON.stringify(stillSame.searchKeywords) === JSON.stringify(some.keywords));
const ghostDoc = await db.collection('products').findOne({ _id: ghost });
ok('mavjud bo‘lmagan id bo‘yicha hujjat YARATILMADI', ghostDoc === null);

console.log(`\n  ${pass} o‘tdi, ${fail} yiqildi\n`);
if (!fail) console.log('  Mavjud mahsulotlar o‘zgarmadi — bu test hech narsa yozmaydi.\n');
process.exit(fail ? 1 : 0);
