/**
 * Sinov nusxasini tayyorlaydi.
 *
 * ── NEGA KERAK ───────────────────────────────────────────────────
 *
 * Jonli bazada hozir `confirmationStatus:'pending'` + `status:'collecting'`
 * shartiga MOS KELADIGAN BITTA HAM buyurtma yo'q (97 ta "pending" allaqachon
 * bekor qilingan, 2 ta "collecting" esa allaqachon tasdiqlangan). Ya'ni
 * taxtaning qo'ng'iroq navbati — chapdagi to'rtta ustun — bo'sh turadi va
 * ko'chirishni, tasdiqlashni, bekor qilishni sinab ko'rib bo'lmaydi.
 *
 * ── NEGA ALOHIDA BAZA ────────────────────────────────────────────
 *
 * Sinov buyurtmalarini jonli bazaga qo'shish mumkin emas: ular do'konning
 * hisobotlariga, kuryer ilovasiga va mijoz tarixiga tushib ketardi.
 * Shuning uchun ayni o'sha serverda ALOHIDA baza ochiladi
 * (`connect-store-crm-test`), jonli bazadan esa faqat O'QILADI —
 * mahsulot, foydalanuvchi va promokod nusxalari olinadi, toki kartalar
 * haqiqiy nom va narx bilan ko'rinsin.
 */
import { MongoClient, ObjectId } from 'mongodb';
import { CONFIG } from './config.js';

const RESET = process.argv.includes('--reset');

const LIVE = CONFIG.mongo.liveDbName;
const TEST = CONFIG.mongo.db;

const soat = (n) => new Date(Date.now() - n * 3600 * 1000);
const tasodif = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Buyurtma raqami jonlidagidek ko'rinsin: ORD- + 8 ta belgi. */
const orderNumber = () => {
  const belgilar = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += belgilar[Math.floor(Math.random() * belgilar.length)];
  return `ORD-${s}`;
};

async function main() {
  if (TEST === LIVE) {
    console.error('✗ MONGO_DB jonli bazani ko\'rsatyapti. Sinov ma\'lumotini jonli bazaga '
      + 'yozib bo\'lmaydi — MONGO_DB ni sinov bazasiga o\'zgartiring.');
    process.exit(1);
  }

  const client = new MongoClient(CONFIG.mongo.uri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();

  const live = client.db(LIVE);
  const test = client.db(TEST);

  console.log(`[seed] manba (faqat o'qish): ${LIVE}`);
  console.log(`[seed] nishon (yoziladi):    ${TEST}`);

  if (RESET) {
    for (const c of ['orders', 'products', 'users', 'promocodes', 'notifications', 'supportmessages']) {
      await test.collection(c).deleteMany({});
    }
    console.log('[seed] eski sinov ma\'lumoti tozalandi');
  }

  // ── Ma'lumotnoma nusxalari ────────────────────────────────────
  // Mahsulot va foydalanuvchi HAQIQIYSI ko'chiriladi: kartada "Mahsulot 1"
  // emas, haqiqiy nom va narx ko'rinsin, ya'ni interfeysni haqiqiy
  // uzunlikdagi matnlar bilan sinab ko'rish mumkin bo'lsin.
  const products = await live.collection('products')
    .find({ status: true, 'variants.0': { $exists: true } }).limit(40).toArray();
  const users = await live.collection('users')
    .find({ role: 'user' }).limit(25).toArray();
  const promos = await live.collection('promocodes').find({}).limit(5).toArray();

  if (!products.length || !users.length) {
    console.error('✗ jonli bazadan namuna olinmadi — ulanishni tekshiring');
    process.exit(1);
  }

  const upsert = async (col, docs) => {
    if (!docs.length) return;
    await test.collection(col).bulkWrite(
      docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })),
    );
  };
  await upsert('products', products);
  await upsert('users', users);
  await upsert('promos'.replace('promos', 'promocodes'), promos);
  console.log(`[seed] nusxalandi: ${products.length} mahsulot, ${users.length} mijoz, ${promos.length} promokod`);

  // ── Yakuniy ustunlar uchun haqiqiy buyurtmalar ────────────────
  // So'nggi 24 soatda tasdiqlangan/bekor qilingan haqiqiy buyurtmalar
  // ko'chiriladi — "Tasdiqlandi" va "Bekor qilindi" ustunlari bo'sh
  // turmasin va sana filtri haqiqiy taqsimotda sinalsin.
  const yakuniy = await live.collection('orders').find({
    $or: [{ confirmationStatus: 'confirmed' }, { status: 'canceled' }],
  }).sort({ updatedAt: -1 }).limit(25).toArray();

  // Vaqtlari bugunga suriladi: aks holda ular sukutdagi 24 soatlik
  // oynadan tashqarida qolib, ustunlar baribir bo'sh ko'rinardi.
  yakuniy.forEach((o, i) => {
    o.updatedAt = soat(1 + i * 0.5);
    if (o.confirmedAt) o.confirmedAt = soat(1 + i * 0.5);
    o.createdAt = soat(3 + i);
  });
  await upsert('orders', yakuniy);
  console.log(`[seed] yakuniy ustunlar uchun ${yakuniy.length} ta haqiqiy buyurtma ko'chirildi`);

  // ── Qo'ng'iroq navbati ────────────────────────────────────────
  const manzillar = [
    { address: 'Toshkent, Chilonzor tumani, Bunyodkor shoh ko\'chasi 12', lat: 41.2756, long: 69.2035 },
    { address: 'Toshkent, Yunusobod tumani, Amir Temur ko\'chasi 108', lat: 41.3380, long: 69.2847 },
    { address: 'Samarqand, Registon ko\'chasi 5', lat: 39.6548, long: 66.9597 },
    { address: 'Toshkent, Mirzo Ulug\'bek tumani, Buyuk Ipak Yo\'li 45', lat: 41.3251, long: 69.3350 },
    { address: 'Farg\'ona, Mustaqillik ko\'chasi 77', lat: 40.3894, long: 71.7864 },
  ];

  // Bosqichlar ATAYLAB taqsimlangan: har bir ustunda karta bo'lsin, aks
  // holda ustunlarning rangi va sanog'i sinalmay qolardi.
  const reja = [
    { stage: null, n: 5 }, { stage: 'callback1', n: 3 },
    { stage: 'callback2', n: 2 }, { stage: 'callback3', n: 2 },
  ];

  const yangi = [];
  let k = 0;

  for (const { stage, n } of reja) {
    for (let i = 0; i < n; i++, k++) {
      const p = tasodif(products);
      const v = p.variants[0];
      const count = 1 + (k % 3);
      const user = tasodif(users);
      const loc = tasodif(manzillar);
      const deliveryType = tasodif(['tezkor', 'uzpost', 'bts']);
      const deliveryFee = deliveryType === 'tezkor' ? 15000 : 29000;
      const totalAmount = (v.price || 100000) * count;

      // "Yangi buyurtma" ustuni eng ESKISI tepada saralanadi, shuning
      // uchun yaratilish vaqtlari ataylab turlicha.
      const created = soat(1 + k * 2.5);

      yangi.push({
        _id: new ObjectId(),
        orderNumber: orderNumber(),
        userId: user._id,
        products: [{
          productId: p._id,
          count,
          colorLabel: v.colorLabel ?? null,
          modelLabel: v.modelLabel ?? null,
        }],
        totalAmount,
        deliveryFee,
        discountAmount: 0,
        finalAmount: totalAmount + deliveryFee,
        status: 'collecting',
        confirmationStatus: 'pending',
        confirmedAt: null,
        confirmedBy: null,
        cancelReason: null,
        // Click + to'lanmagan buyurtma taxtada ko'rinmasligi kerak,
        // shuning uchun navbatdagilar naqd (`cod`) qilib yaratiladi.
        paymentMethod: 'cod',
        paymentStatus: 'unpaid',
        deliveryType,
        pickupType: deliveryType === 'tezkor' ? 'home' : 'pickup',
        courierId: null,
        collectedLocations: [],
        location: { _id: new ObjectId(), ...loc },
        pickupOffice: null,
        pickupPoint: null,
        // Har uchinchisida boshqa qabul qiluvchi — interfeys uning ismini
        // buyurtmachinikidan ustun qo'yishini sinash uchun.
        recipientName: k % 3 === 0 ? 'Dilnoza Karimova' : null,
        recipientPhone: k % 3 === 0 ? '+998 90 123 45 67' : null,
        promoCode: null,
        promoCodeId: null,
        note: k % 4 === 0 ? 'Iltimos, soat 18:00 dan keyin qo\'ng\'iroq qiling' : null,
        shipmentBarcode: null,

        crmStage: stage,
        crmStageAt: stage ? soat(0.5 + i) : null,
        crmStageBy: null,
        crmStageByName: stage ? 'Operator (sinov)' : null,

        createdAt: created,
        updatedAt: stage ? soat(0.5 + i) : created,
      });
    }
  }

  // ── Ko'rinmasligi kerak bo'lgan buyurtma ──────────────────────
  // Click tanlangan, lekin pul kelmagan. Taxtada UMUMAN chiqmasligi
  // kerak — qabul mezonlaridan biri aynan shu.
  const p = products[0];
  yangi.push({
    ...yangi[0],
    _id: new ObjectId(),
    orderNumber: orderNumber(),
    paymentMethod: 'click',
    paymentStatus: 'unpaid',
    crmStage: null,
    crmStageAt: null,
    crmStageByName: null,
    note: 'BU KARTA TAXTADA KO\'RINMASLIGI KERAK (click + to\'lanmagan)',
    createdAt: soat(0.2),
    updatedAt: soat(0.2),
    products: [{ productId: p._id, count: 1, colorLabel: p.variants[0].colorLabel ?? null, modelLabel: p.variants[0].modelLabel ?? null }],
  });

  await test.collection('orders').insertMany(yangi);
  console.log(`[seed] qo'ng'iroq navbatiga ${yangi.length - 1} ta buyurtma qo'shildi `
    + '(+1 ta ko\'rinmasligi kerak bo\'lgan click/to\'lanmagan)');

  // ── Support yozishmalari ──────────────────────────────────────
  // Haqiqiy suhbatlar ko'chiriladi: javob yozishni sinash uchun matnlar
  // ham, uzunliklari ham, rasmli xabarlar ham haqiqiy bo'lishi kerak.
  // Javob JONLI mijozga yozib ko'rilmaydi — u darhol ilovasida
  // ko'rinardi, ya'ni begona odamga sinov xabari ketardi.
  // Suhbat egasi MAVJUD bo'lganlari tanlanadi. Jonli bazadagi 65 ta
  // suhbatning 14 tasi o'chirilgan hisobga tegishli — ular birinchi
  // bo'lib kelib qolsa, sinov bazasida javob yozib ko'rib bo'lmasdi
  // (o'chirilgan mijozga javob yo'q).
  const suhbatIdlar = (await live.collection('supportmessages').aggregate([
    { $group: { _id: '$userId', oxirgi: { $max: '$createdAt' } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
    { $match: { 'u.0': { $exists: true } } },
    { $sort: { oxirgi: -1 } },
    { $limit: 12 },
  ]).toArray()).map((x) => x._id);
  const xabarlar = await live.collection('supportmessages')
    .find({ userId: { $in: suhbatIdlar } }).toArray();

  if (xabarlar.length) {
    // Suhbat egalari ham ko'chirilsin, aks holda ro'yxatda ism o'rniga
    // bo'shliq turardi.
    const egalar = await live.collection('users').find({ _id: { $in: suhbatIdlar } }).toArray();
    await upsert('users', egalar);
    await upsert('supportmessages', xabarlar);
    console.log(`[seed] ${suhbatIdlar.length} ta suhbat (${xabarlar.length} xabar) ko'chirildi`);
  }

  const jami = await test.collection('orders').countDocuments();
  console.log(`[seed] ✓ tayyor — sinov bazasida jami ${jami} ta buyurtma`);

  await client.close();
}

main().catch((e) => {
  console.error(`[seed] xato: ${e.message}`);
  process.exit(1);
});
