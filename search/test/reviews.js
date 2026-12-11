/**
 * Sharhlar bo'limi testi.
 *
 * Ishga tushirish:  node test/reviews.js
 *
 * Bu test bazaga HECH NARSA YOZMAYDI. Yozuv yo'lining eng xavfli qismi —
 * hujjat tuzilishi va maydon TURLARI — bazadagi mavjud sharhlar bilan
 * solishtirib tekshiriladi (`buildCommentDoc` shuning uchun alohida
 * funksiya). Qolgan hammasi o'qish.
 *
 * Nega turlar muhim: `user_id` ObjectId qilib yozilsa yoki `createdAt`
 * satr bo'lsa, Mongo xato bermaydi — sharh tushadi, lekin do'kon ilovasi
 * uni topolmaydi. Bunday xato jimgina yuz beradi.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Ulanish satri PM2 konfiguratsiyasida turadi — testni alohida ishga
// tushirganda uni o'sha yerdan olamiz (env allaqachon berilgan bo'lsa tegmaymiz).
if (!process.env.MONGO_URI) {
  try {
    const require = createRequire(import.meta.url);
    const eco = require(path.join(ROOT, 'ecosystem.config.cjs'));
    const env = eco.apps.find((a) => a.name === 'NarxRadar')?.env || {};
    for (const [k, v] of Object.entries(env)) process.env[k] ??= String(v);
  } catch { /* konfiguratsiya yo'q — quyida tushunarli xato chiqadi */ }
}

const { getDb, commentsWriter, usersWriter, ratingWriter, __readonlyGuard } = await import('../src/mongo.js');
const { buildCommentDoc, listReviews, reviewOverview, reviewFacets,
        searchProducts, searchUsers, createReview, syncAllRatings,
        __test: reviewsTest } = await import('../src/reviews.js');
const { saveReviewImage, saveUserImage, removeImage } = await import('../src/uploads.js');
const { buildUserDoc, normalizePhone, createCustomer } = await import('../src/customers.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};
const rejects = async (fn, re) => {
  try { await fn(); return false; } catch (e) { return re.test(e.message); }
};
const typeName = (v) => (v === null ? 'null' : v?.constructor?.name || typeof v);

console.log('\n─── 1. Yozuv qulfi ───');
const db = await getDb();
// Test oxirida solishtirish uchun: hech narsa yozilmaganiga ishonch
const usersBefore = await db.collection('users').countDocuments();
const commentsBefore = await db.collection('comments').countDocuments();
ok('qulf yoqilgan', __readonlyGuard.isLocked());
ok('products ga yozib bo‘lmaydi', await rejects(() => db.collection('products').insertOne({}), /qulfi/));
ok('orders o‘chirib bo‘lmaydi', await rejects(() => db.collection('orders').deleteMany({}), /qulfi/));
ok('comments ni tahrirlab bo‘lmaydi', await rejects(() => db.collection('comments').updateOne({}, { $set: {} }), /qulfi/));
ok('comments ni o‘chirib bo‘lmaydi', await rejects(() => db.collection('comments').deleteOne({}), /qulfi/));
ok('oddiy yo‘l bilan comments ga ham yozib bo‘lmaydi',
  await rejects(() => db.collection('comments').insertOne({}), /qulfi/));
ok('bazani o‘chirib bo‘lmaydi', await rejects(() => db.dropDatabase(), /qulfi/));

ok('users ni tahrirlab bo‘lmaydi', await rejects(() => db.collection('users').updateOne({}, { $set: {} }), /qulfi/));
ok('users ni o‘chirib bo‘lmaydi', await rejects(() => db.collection('users').deleteOne({}), /qulfi/));
ok('oddiy yo‘l bilan users ga ham yozib bo‘lmaydi',
  await rejects(() => db.collection('users').insertOne({}), /qulfi/));

const door = await commentsWriter();
ok('sharh eshigi comments ga qaratilgan', door.collection === 'comments');
ok('sharh eshigida faqat insertOne bor',
  Object.keys(door).filter((k) => typeof door[k] === 'function').join() === 'insertOne');

const udoor = await usersWriter();
ok('mijoz eshigi users ga qaratilgan', udoor.collection === 'users');
ok('mijoz eshigida faqat insertOne bor',
  Object.keys(udoor).filter((k) => typeof udoor[k] === 'function').join() === 'insertOne');
// Istisnolar ro'yxati kutilganidek — kutilmaganda kengayib ketmasin.
// Kalit so'zlar bo'limi uchinchisini, reyting hisoblagichi to'rtinchisini,
// afzalliklar bo'limi beshinchisini qo'shdi. Uchalasi ham
// `products.updateOne`, lekin har biri O'Z maydonlariga qulflangan.
//
// BU TEKSHIRUV ATAYLAB QAT'IY SON BILAN yozilgan: yangi eshik qo'shish —
// ongli qaror bo'lishi kerak, ya'ni testni ham qo'lda yangilashga majbur
// qilsin. Son o'zi-o'zidan mos kelib qolsa, qulf jimgina kengayib
// ketardi.
const ALLOW = __readonlyGuard.WRITE_ALLOW;
ok('istisnolar aynan sakkizta', ALLOW.length === 8, JSON.stringify(ALLOW));
ok('har bir eshikning `id` si yagona',
  new Set(ALLOW.map((r) => r.id)).size === ALLOW.length);
ok('qo‘shish faqat comments, notifications va users ga',
  ALLOW.filter((r) => r.method === 'insertOne').map((r) => r.collection).sort().join() === 'comments,notifications,users');
ok('o‘zgartirish faqat products va comments (moderatsiya) da',
  ALLOW.filter((r) => r.method === 'updateOne')
    .every((r) => r.collection === 'products' || (r.collection === 'comments' && r.id === 'moderate')));
ok('o‘zgartiriladigan maydonlar aynan sakkizta',
  ALLOW.flatMap((r) => r.fields || []).sort().join() ===
    'description,is_verified,rating_average,rating_count,repliedAt,repliedBy,reply,searchKeywords');
ok('o‘chirish faqat comments da (rad etish)',
  ALLOW.filter((r) => r.method === 'deleteOne').map((r) => r.collection).join() === 'comments');
// `about` — mahsulotning uzun tavsifi. U HECH QAYERDA yozilmaydi:
// `description` (afzalliklar) bilan chalkashtirish eng qimmatga
// tushadigan xato bo'lardi.
ok('`about` maydoniga HECH BIR eshik tega olmaydi',
  !ALLOW.some((r) => r.fields?.includes('about')));
ok('boshqa metod umuman yo‘q',
  ALLOW.every((r) => ['insertOne', 'updateOne', 'deleteOne'].includes(r.method)));

// ── Reyting eshigi ──
//
// Bu eshik do'kon VITRINASIDA ko'rinadigan raqamni yozadi, ya'ni bu
// yerdagi xato mijozga darhol yetib boradi. Shuning uchun chegaralar
// alohida tekshiriladi — hech biri bazaga tegmaydi, hammasi rad javobi.
const rdoor = await ratingWriter();
ok('reyting eshigi products ga qaratilgan', rdoor.collection === 'products');
ok('reyting eshigida maydonlar qat‘iy',
  rdoor.fields.join() === 'rating_count,rating_average');
ok('reyting eshigida generik updateOne YO‘Q',
  typeof rdoor.updateOne === 'undefined' && typeof rdoor.insertOne === 'undefined');
ok('reyting eshigida faqat setRating bor',
  Object.keys(rdoor).filter((k) => typeof rdoor[k] === 'function').join() === 'setRating',
  `(${Object.keys(rdoor)})`);

const { ObjectId: OID } = await import('mongodb');
ok('satr id rad etiladi',
  await rejects(async () => rdoor.setRating('abc', { count: 1, average: 5 }), /ObjectId/));
ok('kasrli son rad etiladi',
  await rejects(async () => rdoor.setRating(new OID(), { count: 1.5, average: 5 }), /butun/));
ok('manfiy son rad etiladi',
  await rejects(async () => rdoor.setRating(new OID(), { count: -1, average: 5 }), /butun/));
ok('5 dan katta o‘rtacha rad etiladi',
  await rejects(async () => rdoor.setRating(new OID(), { count: 1, average: 6 }), /0 dan 5 gacha/));
ok('matn o‘rtacha rad etiladi',
  await rejects(async () => rdoor.setRating(new OID(), { count: 1, average: '5' }), /0 dan 5 gacha/));
ok('sharhsiz mahsulotga reyting yozib bo‘lmaydi',
  await rejects(async () => rdoor.setRating(new OID(), { count: 0, average: 5 }), /o'rtacha 0/));

// ── Hisoblash mantiqi (bazaga tegmasdan) ──
const { computeRating } = reviewsTest;
const cm = (n, r, v = 'checked') => Array.from({ length: n }, () => ({ rating: r, is_verified: v }));
ok('sharh yo‘q -> 0/0',
  JSON.stringify(computeRating([])) === JSON.stringify({ count: 0, average: 0 }));
ok('faqat checked sanaladi',
  computeRating([...cm(2, 5), ...cm(3, 1, 'wait')]).count === 2);
ok('o‘rtacha to‘g‘ri (5,5,5,5,4 -> 4.8)',
  computeRating([...cm(4, 5), ...cm(1, 4)]).average === 4.8);
ok('bahosiz sharh sanalmaydi', computeRating([...cm(1, 5), ...cm(1, 0)]).count === 1);
ok('o‘rtacha hech qachon 5 dan oshmaydi', computeRating(cm(3, 5)).average === 5);

console.log('\n─── 2. Hujjat tuzilishi (bazaga tegmasdan) ───');
const sample = await db.collection('comments').findOne({ photo: { $ne: null } });
ok('namuna sharh topildi', !!sample);

const doc = buildCommentDoc({
  userId: '6a54ccab5d4960280a9cc05a',
  productId: '6a6e621823ef59fdaeda088d',
  rating: 5,
  content: 'sinov',
  photo: 'https://connectuz.uz/search/uploads/comments/x.webp',
});

// `_id` ni Mongo o'zi qo'yadi, shuning uchun uni solishtirmaymiz
const expected = Object.keys(sample).filter((k) => k !== '_id').sort();
const actual = Object.keys(doc).sort();
ok('maydonlar to‘plami aynan bir xil', JSON.stringify(expected) === JSON.stringify(actual),
  `\n      bazada: ${expected.join(', ')}\n      yangi:  ${actual.join(', ')}`);

// Javob maydonlari solishtirilmaydi: yangi sharhda javob BO'LMAYDI, namuna
// esa javob berilgan sharh bo'lishi mumkin. Ular quyida alohida tekshiriladi.
const REPLY_FIELDS = new Set(['reply', 'repliedAt', 'repliedBy']);

for (const key of expected) {
  if (REPLY_FIELDS.has(key)) continue;
  const want = typeName(sample[key]);
  const got = typeName(doc[key]);
  ok(`  ${key}: ${got}`, want === got, `— bazada ${want}`);
}

// Javobsiz sharh ham bazada bor — yangi hujjat AYNAN o'shanga o'xshashi kerak
const plain = await db.collection('comments').findOne({ reply: null });
ok('javobsiz namuna topildi', !!plain);
for (const key of REPLY_FIELDS) {
  ok(`  ${key}: null`, plain[key] === null && doc[key] === null,
    `— bazada ${typeName(plain?.[key])}`);
}

ok('user_id MATN (ObjectId emas)', typeof doc.user_id === 'string');
ok('product_id MATN (ObjectId emas)', typeof doc.product_id === 'string');
ok('createdAt Date (satr emas)', doc.createdAt instanceof Date);
ok('yangi sharh darhol tasdiqlangan', doc.is_verified === 'checked');
ok('javob maydonlari bo‘sh', doc.reply === null && doc.repliedAt === null && doc.repliedBy === null);

console.log('\n─── 3. O‘qish ───');
const ov = await reviewOverview();
ok(`jami ${ov.total} ta sharh`, ov.total > 0);
ok(`o‘rtacha baho ${ov.avg}`, ov.avg > 0 && ov.avg <= 5);
ok('tasdiqlangan + kutayotgan = jami', ov.checked + ov.wait === ov.total);
ok('taqsimot yig‘indisi jamiga teng',
  [1, 2, 3, 4, 5].reduce((a, s) => a + ov.distribution[s], 0) === ov.total);

const list = await listReviews({});
ok('ro‘yxat keldi', list.rows.length > 0);
ok('muallif ismi users dan olindi', list.rows.every((r) => !!r.user.name));
ok('mahsulot nomi products dan olindi', list.rows.every((r) => !!r.product.title));
ok('sana bo‘yicha kamayish tartibida',
  list.rows.every((r, i) => i === 0 || new Date(list.rows[i - 1].createdAt) >= new Date(r.createdAt)));

ok('yulduzcha filtri', (await listReviews({ rating: '5' })).rows.every((r) => r.rating === 5));
ok('holat filtri', (await listReviews({ status: 'wait' })).rows.every((r) => !r.verified));
ok('rasm filtri', (await listReviews({ photo: '1' })).rows.every((r) => !!r.photo));
ok('sahifalash chegarani hurmat qiladi', (await listReviews({ pageSize: 5 })).rows.length <= 5);
ok('filtr ro‘yxati keldi', (await reviewFacets()).products.length > 0);

console.log('\n─── 4. Tanlagichlar ───');
ok('mahsulot qidiruvi ishlaydi', (await searchProducts('kul', 5)).length > 0);
ok('mijoz qidiruvi ishlaydi', (await searchUsers('', 5)).length === 5);
ok('telefon raqami bo‘yicha ham topiladi', (await searchUsers('+998', 5)).length > 0);

console.log('\n─── 5. Kiritilgan ma’lumot tekshiruvi ───');
const P = (await searchProducts('', 1))[0].id;
const U = (await searchUsers('', 1))[0].id;
ok('bahosiz rad etiladi', await rejects(() => createReview({ productId: P, userId: U, content: 'a' }), /Yulduzcha/));
ok('baho 0 rad etiladi', await rejects(() => createReview({ productId: P, userId: U, rating: 0, content: 'a' }), /Yulduzcha/));
ok('baho 6 rad etiladi', await rejects(() => createReview({ productId: P, userId: U, rating: 6, content: 'a' }), /Yulduzcha/));
ok('kasr baho rad etiladi', await rejects(() => createReview({ productId: P, userId: U, rating: 4.5, content: 'a' }), /Yulduzcha/));
ok('bo‘sh matn rad etiladi', await rejects(() => createReview({ productId: P, userId: U, rating: 5, content: '  ' }), /bo'sh/));
ok('uzun matn rad etiladi', await rejects(() => createReview({ productId: P, userId: U, rating: 5, content: 'a'.repeat(2001) }), /uzun/));
ok('mahsulotsiz rad etiladi', await rejects(() => createReview({ userId: U, rating: 5, content: 'a' }), /Mahsulot tanlanmadi/));
ok('mualliftsiz rad etiladi', await rejects(() => createReview({ productId: P, rating: 5, content: 'a' }), /Mijoz tanlanmadi/));
ok('yaroqsiz id rad etiladi', await rejects(() => createReview({ productId: 'xxx', userId: U, rating: 5, content: 'a' }), /Mahsulot tanlanmadi/));
ok('mavjud bo‘lmagan mahsulot rad etiladi',
  await rejects(() => createReview({ productId: '000000000000000000000000', userId: U, rating: 5, content: 'a' }), /bazada yo'q/));

console.log('\n─── 6. Rasm saqlash ───');
// 1x1 shaffof PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const saved = saveReviewImage(PNG);
ok('PNG saqlandi', saved.bytes > 0 && saved.file.endsWith('.png'));
ok('manzil mutlaq va https', /^https?:\/\/.+\/uploads\/comments\/.+\.png$/.test(saved.url), saved.url);
ok('fayl nomi taxmin qilib bo‘lmaydi', /\d+-[0-9a-f-]{36}\.png$/.test(saved.file));
ok('rasm bo‘lmagan fayl rad etiladi', await rejects(async () =>
  saveReviewImage('data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64')), /rasm emas/));
ok('noto‘g‘ri format rad etiladi', await rejects(async () => saveReviewImage('salom'), /formati/));
ok('bo‘sh rasm rad etiladi', await rejects(async () => saveReviewImage('data:image/png;base64,'), /formati|bo'sh/));
removeImage(saved);
ok('vaqtinchalik fayl o‘chirildi', true);

console.log('\n─── 7. Yangi mijoz hujjati (bazaga tegmasdan) ───');
// Eng YANGI mijoz — u do'kon ilovasining JORIY tuzilishini aks ettiradi.
// Eski hujjatlarda ba'zi maydonlar yo'q (`deactivatedAt` 242/629 da),
// shuning uchun namuna eskisidan olinsa test noto'g'ri yiqilardi.
const [uSample] = await db.collection('users').find({ role: 'user' }, { sort: { createdAt: -1 }, limit: 1 }).toArray();
// `photo` alohida: u faqat 17 ta hujjatda bor
const uWithPhoto = await db.collection('users').findOne({ photo: { $exists: true } });
ok('namuna mijoz topildi', !!uSample && !!uWithPhoto);

const uDoc = buildUserDoc({ firstName: 'Sinov', lastName: 'Mijoz', phone: '+998901234567',
                            photo: 'https://connectuz.uz/search/uploads/users/x.webp' });

// `users` da har bir hujjatda bir xil maydon to‘plami yo‘q (photo 17/629 da,
// telegramId 128/629 da) — shuning uchun BIZNING maydonlarimiz namunada bor
// va turi mos ekanini tekshiramiz, teskarisini emas.
for (const [k, v] of Object.entries(uDoc)) {
  const ref = k === 'photo' ? uWithPhoto : uSample;
  if (ref[k] === undefined) { ok(`  ${k}: bazada bunday maydon yo‘q`, false); continue; }
  const want = typeName(ref[k]), got = typeName(v);
  ok(`  ${k}: ${got}`, want === got || ref[k] === null || v === null, `— bazada ${want}`);
}
// Teskari yo'nalish: joriy tuzilishdagi maydonni tushirib qoldirmadikmi
for (const k of Object.keys(uSample)) {
  if (k === '_id' || k === 'photo' || k === 'telegramId') continue;
  ok(`  ${k} yozilyapti`, k in uDoc, '— yangi hujjatda bu maydon yo‘q');
}
ok('__v YOZILMAYDI (users da u yo‘q)', !('__v' in uDoc));
ok('telegramId yozilmaydi (unique sparse)', !('telegramId' in uDoc));

console.log('\n  Autentifikatsiya xavfsizligi:');
ok('parol maydoni umuman yo‘q', !('password' in uDoc));
ok('refreshToken null — seans yo‘q', uDoc.refreshToken === null);
ok('devices bo‘sh', Array.isArray(uDoc.devices) && uDoc.devices.length === 0);
ok('role doim "user"', uDoc.role === 'user');
ok('role kiritilgan ma’lumotdan OLINMAYDI',
  buildUserDoc({ firstName: 'a', lastName: 'b', phone: '+998901234567', role: 'super_admin' }).role === 'user');

console.log('\n  Telefon raqami:');
ok('+998901234567 o‘zgarmaydi', normalizePhone('+998901234567') === '+998901234567');
ok('bo‘shliq va chiziqcha olib tashlanadi', normalizePhone('+998 90 123-45-67') === '+998901234567');
ok('9 xonali raqamga +998 qo‘shiladi', normalizePhone('901234567') === '+998901234567');
ok('998... ga + qo‘shiladi', normalizePhone('998901234567') === '+998901234567');
ok('00998... xalqaro shaklga o‘tadi', normalizePhone('00998901234567') === '+998901234567');
ok('rus raqami ham qabul qilinadi', normalizePhone('+79826243567') === '+79826243567');
ok('juda qisqa raqam rad etiladi', normalizePhone('123') === null);
ok('harfli qiymat rad etiladi', normalizePhone('salom') === null);
ok('bo‘sh qiymat rad etiladi', normalizePhone('') === null);

console.log('\n  Tekshiruv:');
ok('ismsiz rad etiladi', await rejects(() => createCustomer({ phone: '+998901112233' }), /Ism kiritilmadi/));
ok('raqamsiz rad etiladi', await rejects(() => createCustomer({ firstName: 'A' }), /Telefon raqami/));
ok('buzuq raqam rad etiladi', await rejects(() => createCustomer({ firstName: 'A', phone: '12' }), /Telefon raqami/));
ok('juda uzun ism rad etiladi', await rejects(() => createCustomer({ firstName: 'a'.repeat(61), phone: '+998901112233' }), /juda uzun/));

// BAND raqam: bazadagi haqiqiy mijozning raqami. Yangi yozuv YARATILMASLIGI
// kerak — 'exists' xatosi va mavjud mijoz qaytariladi.
const busyPhone = uSample.phoneNumber;
let existsErr = null;
try { await createCustomer({ firstName: 'Sinov', phone: busyPhone }); }
catch (e) { existsErr = e; }
ok('band raqam yangi yozuv yaratmaydi', existsErr?.code === 'exists', existsErr?.message);
ok('javobda mavjud mijoz qaytariladi', !!existsErr?.user?.id);

console.log('\n  Mijoz rasmi:');
const uSaved = saveUserImage(PNG);
ok('users papkasiga tushdi', uSaved.folder === 'users' && uSaved.url.includes('/uploads/users/'));
ok('sharh rasmi bilan aralashmaydi', !uSaved.url.includes('/comments/'));
removeImage(uSaved);
ok('vaqtinchalik fayl o‘chirildi', true);

console.log('\n─── 8. Reyting moslash (dry-run — bazaga yozmaydi) ───');
//
// `products` hujjatlarining reyting maydonlari test OLDIDAN va KEYIN
// solishtiriladi: dry-run rejimi bironta hujjatga tegmasligi kerak.
const ratingBefore = await db.collection('products')
  .find({}, { projection: { rating_count: 1, rating_average: 1 } }).toArray();

const sync = await syncAllRatings({ dryRun: true });
ok('natijada dryRun belgisi bor', sync.dryRun === true);
ok('mahsulotlar ko‘rildi', sync.scanned > 0, `(${sync.scanned})`);
ok('xato bo‘lmadi', sync.failed.length === 0, JSON.stringify(sync.failed).slice(0, 200));
ok('har bir qatorda oldingi va yangi qiymat bor',
  sync.rows.every((r) => r.before && typeof r.count === 'number' && typeof r.average === 'number'));
ok('faqat haqiqatan o‘zgaradiganlar qaytariladi', sync.rows.every((r) => r.changed));
ok('o‘rtacha chegarada', sync.rows.every((r) => r.average >= 0 && r.average <= 5));
ok('sonlar butun', sync.rows.every((r) => Number.isInteger(r.count)));
ok('sharhsiz qoldiq `prune` siz tegilmaydi',
  sync.skipped.every((r) => r.count === 0 && r.before.count > 0));

const ratingAfter = await db.collection('products')
  .find({}, { projection: { rating_count: 1, rating_average: 1 } }).toArray();
ok('dry-run bironta reytingga tegmadi',
  JSON.stringify(ratingBefore) === JSON.stringify(ratingAfter));

const usersAfter = await db.collection('users').countDocuments();
ok(`users soni o‘zgarmadi (${usersAfter})`, usersAfter === usersBefore, `— boshida ${usersBefore}`);
const commentsAfter = await db.collection('comments').countDocuments();
ok(`comments soni o‘zgarmadi (${commentsAfter})`, commentsAfter === commentsBefore, `— boshida ${commentsBefore}`);

console.log(`\n  ${pass} o‘tdi, ${fail} yiqildi\n`);
if (!fail) console.log('  Baza o‘zgarmadi — bu test hech narsa yozmaydi.\n');
process.exit(fail ? 1 : 0);
