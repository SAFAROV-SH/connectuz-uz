// Do'kon bazasiga (MongoDB) ulanish — QAT'IY FAQAT O'QISH.
//
// Bu modul analitika bo'limi uchun `connect-store` bazasini o'qiydi. Baza
// boshqa serverda turadi va faqat localhost'ga ochiq, shuning uchun unga
// SSH tunnel orqali kiriladi:
//
//   ssh -f -N -L 27090:127.0.0.1:27090 <user>@<server>
//
// XAVFSIZLIK. Bu baza — jonli do'konning ma'lumoti, unga yozish huquqi
// bizga berilmagan. Drayver esa yozuv metodlarini bemalol taklif qiladi,
// ya'ni bitta noto'g'ri chaqiruv jonli ma'lumotni o'zgartirib yuborishi
// mumkin. Shuning uchun ulanishdan OLDIN drayverning barcha yozuv metodlari
// o'chiriladi: chaqirilsa, so'rov serverga ketmaydi — darhol Error tashlanadi.
// Bu "e'tiborli bo'lamiz" degan va'da emas, kod darajasidagi to'siq.
//
// ── NUQTALI ISTISNOLAR ───────────────────────────────────────────
//
// Qulfni umuman ochish o'rniga tor eshiklar qo'yilgan:
//
//   comments.insertOne   — sharhning o'zi
//   users.insertOne      — sharh muallifi (hisobi yo'q mijoz)
//   products.updateOne   — FAQAT `searchKeywords` maydoni
//   products.updateOne   — FAQAT `rating_count` + `rating_average`
//   products.updateOne   — FAQAT `description` maydoni (afzalliklar)
//   comments.updateOne   — FAQAT `is_verified`, `reply`, `repliedAt`, `repliedBy`
//                          (izohlar moderatsiyasi: tasdiqlash va javob)
//   comments.deleteOne   — rad etish; nusxa avval .state ga yoziladi
//   notifications.insertOne — mijozga «tasdiqlandi» / «javob berildi»
//
// Birinchi ikkitasi — qo'shish, ya'ni mavjud ma'lumotni buza olmaydi.
//
// OXIRGI UCHTASI BOSHQACHA va shuning uchun eng tor qilib qurilgan: ular
// jonli mahsulot hujjatini O'ZGARTIRADI. Xato filtr yoki xato operator
// bilan butun katalogni buzish mumkin bo'lardi, shuning uchun eshiklar
// generik `updateOne` ni TASHQARIGA UMUMAN CHIQARMAYDI. Uning o'rniga
// bittadan funksiya beriladi — `setKeywords(id, keywords)`,
// `setRating(id, {count, average})` va `setBenefits(id, text)` — va ular
// ichkarida:
//
//   · filtrni o'zi quradi: doim `{ _id: <bitta ObjectId> }`;
//   · operatorni o'zi quradi: doim `$set`, boshqasi emas;
//   · maydon nomlarini o'zi qo'yadi (+ `updatedAt`).
//
// Ya'ni chaqiruvchi na filtrni, na maydonni tanlay oladi: narx, qoldiq,
// status yoki variantlarga tegib bo'lmaydi, ko'p hujjatni birdan
// o'zgartirib ham bo'lmaydi.
//
// ── NEGA REYTING ESHIGI KERAK BO'LDI ─────────────────────────────
//
// `rating_count` va `rating_average` — `comments` dan HISOBLANMAYDI. Ular
// `products` hujjatida alohida yotadi va do'kon ilovasi (shuningdek
// gateway.connectmobile.uz API'si) sharhlar sonini AYNAN shu maydondan
// oladi.
//
// Do'konning o'z oqimida sharh `is_verified: 'wait'` bo'lib tushadi va
// admin uni tasdiqlaganda hisoblagich oshadi. Bizning panel esa sharhni
// to'g'ridan-to'g'ri `checked` qilib yozadi — o'sha tasdiqlash qadami
// umuman bajarilmaydi, ya'ni hisoblagich joyida qoladi. Natijada sharh
// bazada bor, lekin do'konda "yo'q" bo'lib ko'rinadi. O'lchangan holat:
// 24 ta `checked` sharhga jami 15 ta hisoblangan; «Memo CX 20» da 5 ta
// sharh bor edi, do'kon 2 ta deb ko'rsatardi.
//
// Shu eshik sharh yozilgandan keyin hisoblagichni `comments` dagi
// `checked` sharhlardan QAYTA HISOBLAB qo'yadi — oshirmaydi, balki
// haqiqiy holatga tenglashtiradi. Shuning uchun u sharh o'chirilganda
// paydo bo'ladigan teskari og'ishni ham tuzatadi.
//
// Qolgan hamma narsa — boshqa kolleksiyalar, `deleteOne`, `drop`,
// indekslar — baribir qulfda.
//
// Eshiklar shunday qurilganki, ularni chetlab o'tib bo'lmaydi: qulflashdan
// OLDIN asl metodlar yopiq `original` xaritasiga olinadi va tashqariga
// faqat nomi KODDA yozilgan kolleksiyaga bog'langani chiqariladi.
import { MongoClient, Collection, Db, ObjectId } from 'mongodb';
import { CONFIG } from './config.js';

// ── Yozuvni bloklovchi qulf ──────────────────────────────────────
const BANNED_COLLECTION = [
  'insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne',
  'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndReplace',
  'findOneAndDelete', 'bulkWrite', 'drop', 'rename', 'createIndex',
  'createIndexes', 'dropIndex', 'dropIndexes', 'createSearchIndex',
  'dropSearchIndex', 'updateSearchIndex', 'insert', 'update', 'remove', 'save',
];
const BANNED_DB = [
  'dropDatabase', 'createCollection', 'dropCollection', 'renameCollection',
];

// Nuqtali istisnolar. Ro'yxatni kengaytirish — ongli qaror bo'lishi kerak,
// shuning uchun u shu yerda, qulfning yonida turadi va boshqa joydan
// o'zgartirilmaydi.
//
// `id` — eshikni ANIQ tanlash uchun. `products.updateOne` ro'yxatda ikki
// marta uchraydi (kalit so'z va reyting), ya'ni qoidani kolleksiya+metod
// bo'yicha izlash endi yetarli emas: xato qoida topilsa eshik boshqa
// maydonga ochilib qolardi. Shuning uchun izlash faqat `id` bo'yicha.
const WRITE_ALLOW = [
  { id: 'comment',  collection: 'comments', method: 'insertOne' },   // sharh
  { id: 'user',     collection: 'users',    method: 'insertOne' },   // sharh muallifi
  // O'zgartirish ruxsatlari. `fields` — qat'iy: shu maydonlardan boshqasiga
  // tegib bo'lmaydi (narx, qoldiq, status, variantlar — hammasi himoyada).
  { id: 'keywords', collection: 'products', method: 'updateOne', fields: ['searchKeywords'] },
  { id: 'rating',   collection: 'products', method: 'updateOne', fields: ['rating_count', 'rating_average'] },
  // Afzalliklar — mahsulot kartasida ko'rinadigan qatorma-qator ro'yxat.
  // `description` NOMI chalg'itmasin: bu uzun tavsif emas (u `about` da),
  // balki har qatori bitta afzallik bo'lgan qisqa ro'yxat.
  { id: 'benefits', collection: 'products', method: 'updateOne', fields: ['description'] },

  // ── Izohlar moderatsiyasi (src/moderation.js) ──
  //
  // Do'kon adminkasidagi uchta amalning AYNAN o'zi — `audit_logs` dan
  // o'lchab olingan: PATCH …/comments/:id/verify, PATCH …/:id/reply va
  // DELETE …/:id. Maydonlar ham shu ro'yxat bilan cheklangan: matn, baho,
  // muallif yoki mahsulotga tegib bo'lmaydi.
  { id: 'moderate', collection: 'comments', method: 'updateOne',
    fields: ['is_verified', 'reply', 'repliedAt', 'repliedBy'] },
  // Rad etish = o'chirish (do'kon adminkasida boshqa «rad» holati yo'q).
  // O'chirishdan OLDIN hujjat to'liq `.state/comments-removed.jsonl` ga
  // yoziladi va `comment` eshigi (insertOne) orqali qaytarib qo'yiladi.
  { id: 'comment-delete', collection: 'comments', method: 'deleteOne' },
  // Mijozga «izohingiz tasdiqlandi» / «sotuvchi javob berdi» — do'kon
  // backend'i yozadigan hujjatning aynan nusxasi.
  { id: 'notification', collection: 'notifications', method: 'insertOne' },
];

/** Eshik qoidasini `id` bo'yicha oladi — noaniqlik qolmasin. */
function allowRule(id) {
  const rule = WRITE_ALLOW.find((r) => r.id === id);
  if (!rule) throw new Error(`MongoDB qulfi: "${id}" eshigi mavjud emas`);
  return rule;
}

// Qulflashdan oldin olingan asl metodlar. Modul tashqarisiga chiqmaydi.
const original = new Map();

let locked = false;
function lockWrites() {
  if (locked) return;
  const block = (proto, tag, name) => {
    if (typeof proto[name] !== 'function') return;
    original.set(`${tag}:${name}`, proto[name]);      // asl nusxa — istisno uchun
    proto[name] = function () {
      throw new Error(`MongoDB qulfi: "${name}" taqiqlangan — bu ulanish faqat o'qish uchun`);
    };
  };
  for (const m of BANNED_COLLECTION) block(Collection.prototype, 'c', m);
  for (const m of BANNED_DB) block(Db.prototype, 'd', m);
  locked = true;
}

// Qulf MODUL YUKLANISHI BILAN o'rnatiladi, birinchi ulanishda emas.
//
// Ilgari u `getDb()` ichida chaqirilardi va shu sababli ilova ishga
// tushgandan keyin, lekin birinchi so'rovgacha bo'lgan oraliqda drayver
// metodlari ochiq turardi. Amalda undan foydalanish uchun ulanish kerak
// edi, ammo `/api/health` o'sha paytda `locked: false` deb ko'rsatardi —
// ya'ni holat noto'g'ri o'qilardi. Endi bu fayl import qilinishi bilan
// prototiplar yopiladi.
lockWrites();

// ── Ulanish ──────────────────────────────────────────────────────
const M = CONFIG.mongo;

let client = null;
let connecting = null;
const status = {
  configured: Boolean(M.uri),
  connected: false,
  lastError: null,
  connectedAt: null,
  db: M.db,
};

/**
 * Ulangan bazani qaytaradi. Ulanish bir marta ochiladi va qayta ishlatiladi;
 * uzilib qolsa keyingi chaqiruvda qaytadan ochiladi.
 */
export async function getDb() {
  if (!M.uri) throw new Error("MongoDB ulanish satri kiritilmagan (MONGO_URI)");
  if (client) return client.db(M.db);
  if (connecting) return connecting;

  lockWrites();

  connecting = (async () => {
    const c = new MongoClient(M.uri, {
      serverSelectionTimeoutMS: M.timeoutMs,
      connectTimeoutMS: M.timeoutMs,
      socketTimeoutMS: M.socketTimeoutMs,
      maxPoolSize: M.poolSize,
      appName: 'narx-radar-analitika',
      // Replica set bo'lsa o'qish yukini asosiy tugundan olib tashlaymiz.
      readPreference: 'secondaryPreferred',
    });
    c.on('close', () => { status.connected = false; client = null; });
    try {
      await c.connect();
      await c.db(M.db).command({ ping: 1 });
      client = c;
      status.connected = true;
      status.connectedAt = new Date().toISOString();
      status.lastError = null;
      console.log(`[mongo] ulandi — ${M.db} (faqat o'qish)`);
      return c.db(M.db);
    } catch (e) {
      status.connected = false;
      status.lastError = e.message.slice(0, 200);
      try { await c.close(); } catch {}
      throw new Error(hint(e));
    }
  })();

  try { return await connecting; }
  finally { connecting = null; }
}

/** Xatoni foydalanuvchi tushunadigan maslahatga aylantiradi. */
function hint(e) {
  const m = e.message || String(e);
  // Ikki xil nosozlikni ajratamiz, chunki yechimi ham har xil:
  //   ECONNREFUSED — port yopiq yoki mongod ishlamayapti;
  //   timeout      — paket firewall tomonidan JIMGINA tashlanmoqda, ya'ni
  //                  bizning IP ga ruxsat berilmagan.
  if (/ECONNREFUSED/i.test(m)) {
    return `Do'kon bazasi ulanishni rad etdi (${M.host}) — mongod ishlayotganini `
         + `va portni tekshiring.`;
  }
  if (/Server selection timed out|timed out/i.test(m)) {
    return `Do'kon bazasiga ulanib bo'lmadi (${M.host}) — so'rov javobsiz qoldi, `
         + `ya'ni firewall bu serverning IP'sini (46.62.164.207) bloklayapti. `
         + `Ruxsat: ufw allow from 46.62.164.207 to any port 27090 — yoki SSH tunnel oching.`;
  }
  if (/Authentication failed|not authorized/i.test(m)) {
    return `Do'kon bazasi login/parolni qabul qilmadi yoki o'qish huquqi yo'q: ${m.slice(0, 120)}`;
  }
  return m.slice(0, 200);
}

/**
 * Yozuv eshigini ochadi.
 *
 * Bu funksiya EXPORT QILINMAYDI: kolleksiya nomi tashqaridan kelmasligi
 * kerak. Pastdagi ikkita nomlangan eshik uni qat'iy yozilgan nom bilan
 * chaqiradi, ya'ni chaqiruvchi xato qilib boshqa kolleksiyaga yozib
 * yubora olmaydi.
 */
async function openWriter(id) {
  const rule = allowRule(id);

  const db = await getDb();               // ulanish + qulfni kafolatlaydi
  if (!locked) lockWrites();              // himoya: qulfsiz yozuv bo'lmasin

  const insertOne = original.get(`c:${rule.method}`);
  if (typeof insertOne !== 'function') {
    throw new Error("MongoDB yozuv eshigi ochilmadi — drayver metodi topilmadi");
  }

  const col = db.collection(rule.collection);
  return {
    collection: rule.collection,
    insertOne: (doc) => insertOne.call(col, doc),
  };
}

/** Sharh yozish eshigi — faqat `comments.insertOne`. */
export const commentsWriter = () => openWriter('comment');

/**
 * Mijoz qo'shish eshigi — faqat `users.insertOne`.
 *
 * MAVJUD mijozni o'zgartirish yoki o'chirish bu yerdan ham mumkin emas:
 * eshikda `updateOne` ham, `deleteOne` ham yo'q. `phoneNumber` da unique
 * indeks turibdi, ya'ni takroriy raqam bazaning O'ZI tomonidan rad etiladi —
 * birovning hisobini bosib olib bo'lmaydi.
 */
export const usersWriter = () => openWriter('user');

/**
 * `products.updateOne` eshigining umumiy qismi.
 *
 * EXPORT QILINMAYDI va `id` ni faqat pastdagi ikkita nomlangan eshik
 * beradi — generik `updateOne` hech qachon tashqariga chiqmaydi.
 */
async function openProductWriter(id) {
  const rule = allowRule(id);
  if (rule.collection !== 'products' || rule.method !== 'updateOne') {
    throw new Error(`MongoDB qulfi: "${id}" mahsulot eshigi emas`);
  }

  const db = await getDb();
  if (!locked) lockWrites();

  const updateOne = original.get(`c:${rule.method}`);
  if (typeof updateOne !== 'function') {
    throw new Error("MongoDB yozuv eshigi ochilmadi — drayver metodi topilmadi");
  }

  // `$set` ni SHU YERDA quramiz va faqat qoidada sanab o'tilgan maydonlarni
  // o'tkazamiz. Ya'ni eshik ichidagi kod ham adashib boshqa maydon yoza
  // olmaydi — bu oxirgi to'siq.
  const col = db.collection(rule.collection);
  const set = (docId, patch) => {
    if (!(docId instanceof ObjectId)) {
      throw new Error('Mahsulot yozuvi: identifikator ObjectId bo\'lishi kerak');
    }
    const keys = Object.keys(patch);
    const stray = keys.filter((k) => !rule.fields.includes(k));
    if (stray.length) {
      throw new Error(`MongoDB qulfi: "${stray.join(', ')}" maydoniga yozishga ruxsat yo'q`);
    }
    if (!keys.length) throw new Error('Mahsulot yozuvi: o\'zgartiriladigan maydon yo\'q');

    return updateOne.call(col,
      { _id: docId },                                       // faqat bitta hujjat
      { $set: { ...patch, updatedAt: new Date() } });
  };

  return { rule, col, set };
}

/**
 * Kalit so'zlarni yozish eshigi — `products.searchKeywords`.
 *
 * Generik `updateOne` TASHQARIGA CHIQMAYDI. Faqat `setKeywords(id, words)`
 * beriladi va u filtr, operator hamda maydon nomini o'zi quradi. Shuning
 * uchun bu eshik orqali:
 *
 *   · bir vaqtda faqat BITTA hujjat o'zgaradi (`_id` bo'yicha);
 *   · faqat `searchKeywords` va `updatedAt` yoziladi;
 *   · `$unset`, `$pull`, `$rename` kabi operatorlar umuman mavjud emas.
 *
 * `updatedAt` ataylab yangilanadi: hujjat haqiqatan o'zgardi va do'kon
 * ilovasi shu maydonga qarab kesh yangilashi mumkin.
 */
export async function keywordsWriter() {
  const { rule, set } = await openProductWriter('keywords');
  return {
    collection: rule.collection,
    field: rule.fields[0],
    /**
     * @param {ObjectId} id       aynan bitta mahsulot
     * @param {string[]} keywords tekshirilgan kalit so'zlar
     */
    setKeywords(id, keywords) {
      // Bu tekshiruvlar yuqori qatlamda ham bor. Ular shu yerda TAKRORLANADI,
      // chunki eshik oxirgi to'siq: undan keyin so'rov to'g'ri bazaga ketadi.
      if (!(id instanceof ObjectId)) {
        throw new Error('Kalit so\'z yozuvi: mahsulot identifikatori ObjectId bo\'lishi kerak');
      }
      if (!Array.isArray(keywords) || keywords.some((w) => typeof w !== 'string')) {
        throw new Error("Kalit so'z yozuvi: matnlar massivi kutilgan");
      }
      return set(id, { [rule.fields[0]]: keywords });
    },
  };
}

/**
 * Reytingni yozish eshigi — `products.rating_count` + `rating_average`.
 *
 * `setKeywords` bilan bir xil qurilgan: generik `updateOne` chiqmaydi,
 * filtr doim bitta `_id`, operator doim `$set`, maydon nomlari koddan.
 *
 * QIYMAT CHEGARALARI eshikda TAKRORLANADI — bu oxirgi to'siq. Reyting
 * do'kon vitrinasida ko'rinadi, ya'ni bu yerdagi xato mijozga darhol
 * yetib boradi:
 *
 *   · `count`   — manfiy bo'lmagan BUTUN son;
 *   · `average` — 0 dan 5 gacha (0 — hech kim baholamagan).
 *
 * Bu yerda hech narsa OSHIRILMAYDI (`$inc` yo'q) — qiymat har safar
 * `comments` dagi haqiqiy holatdan qayta hisoblanib TENGLASHTIRILADI.
 * Shu sabab eshikni ikki marta chaqirish xavfsiz va sharh o'chirilganda
 * hisoblagich ham to'g'rilanadi.
 */
export async function ratingWriter() {
  const { rule, set } = await openProductWriter('rating');
  const [COUNT, AVERAGE] = rule.fields;
  return {
    collection: rule.collection,
    fields: [...rule.fields],
    /**
     * @param {ObjectId} id                aynan bitta mahsulot
     * @param {{count:number, average:number}} value qayta hisoblangan reyting
     */
    setRating(id, { count, average } = {}) {
      if (!(id instanceof ObjectId)) {
        throw new Error('Reyting yozuvi: mahsulot identifikatori ObjectId bo\'lishi kerak');
      }
      if (!Number.isInteger(count) || count < 0) {
        throw new Error(`Reyting yozuvi: son manfiy bo'lmagan butun bo'lishi kerak (${count})`);
      }
      if (typeof average !== 'number' || !Number.isFinite(average) || average < 0 || average > 5) {
        throw new Error(`Reyting yozuvi: o'rtacha 0 dan 5 gacha bo'lishi kerak (${average})`);
      }
      // Sharh yo'q bo'lsa o'rtacha ham 0 — do'kon shu holatni "baholanmagan"
      // deb ko'rsatadi. Sharhsiz mahsulotga 5 yozib qo'ymaslik uchun.
      if (count === 0 && average !== 0) {
        throw new Error("Reyting yozuvi: sharh yo'q bo'lsa o'rtacha 0 bo'lishi kerak");
      }
      return set(id, { [COUNT]: count, [AVERAGE]: average });
    },
  };
}

/**
 * Afzalliklarni yozish eshigi — `products.description`.
 *
 * `setKeywords` bilan bir xil qurilgan: generik `updateOne` chiqmaydi,
 * filtr doim bitta `_id`, operator doim `$set`, maydon nomi koddan.
 *
 * MAYDON NOMI CHALG'ITMASIN. Bazada mahsulot matni ikki joyda:
 *
 *   `about`       — uzun, erkin tavsif (paragraflar bilan). TEGILMAYDI.
 *   `description` — mahsulot kartasidagi AFZALLIKLAR ro'yxati: har qatori
 *                   bitta afzallik, odatda emoji bilan boshlanadi.
 *
 * Eshik faqat ikkinchisiga ochilgan. `about` qulfda qoladi — u boshqa
 * vazifani bajaradi va uzunligi tufayli tasodifiy qayta yozish eng
 * qimmatga tushadigan yo'qotish bo'lardi.
 *
 * Qiymat MATN bo'lib yoziladi (bazadagi ko'rinish shunday), qatorlar esa
 * `\n` bilan ajratiladi — `src/benefits.js` dagi `joinBenefits` ga qarang.
 */
export async function benefitsWriter() {
  const { rule, set } = await openProductWriter('benefits');
  const [FIELD] = rule.fields;
  return {
    collection: rule.collection,
    field: FIELD,
    /**
     * @param {ObjectId} id   aynan bitta mahsulot
     * @param {string}   text tekshirilgan, qatorlarga ajratilgan matn
     */
    setBenefits(id, text) {
      // Bu tekshiruvlar yuqori qatlamda ham bor. Ular shu yerda TAKRORLANADI,
      // chunki eshik oxirgi to'siq: undan keyin so'rov to'g'ri bazaga ketadi.
      if (!(id instanceof ObjectId)) {
        throw new Error('Afzallik yozuvi: mahsulot identifikatori ObjectId bo\'lishi kerak');
      }
      if (typeof text !== 'string') {
        throw new Error('Afzallik yozuvi: matn kutilgan');
      }
      return set(id, { [FIELD]: text });
    },
  };
}

/**
 * Asl drayver metodini qoida bo'yicha oladi va kolleksiyaga bog'laydi.
 * EXPORT QILINMAYDI — pastdagi nomlangan eshiklar uchun.
 */
async function openRaw(id, collection, method) {
  const rule = allowRule(id);
  if (rule.collection !== collection || rule.method !== method) {
    throw new Error(`MongoDB qulfi: "${id}" eshigi ${collection}.${method} emas`);
  }
  const db = await getDb();
  if (!locked) lockWrites();
  const fn = original.get(`c:${rule.method}`);
  if (typeof fn !== 'function') {
    throw new Error("MongoDB yozuv eshigi ochilmadi — drayver metodi topilmadi");
  }
  const col = db.collection(rule.collection);
  return { rule, call: (...args) => fn.call(col, ...args) };
}

const CHECKED = 'checked';
const WAIT = 'wait';

/**
 * Izoh moderatsiyasi eshigi — `comments.updateOne`, faqat 4 ta maydon.
 *
 * Mahsulot eshiklari kabi qurilgan: generik `updateOne` chiqmaydi, filtr
 * va operatorni eshikning o'zi quradi. Ikkita amal bor:
 *
 *   approve(id)  — `wait` → `checked`. Filtrda `is_verified: 'wait'`
 *                  turadi, ya'ni ikki kishi bir vaqtda bossa ham faqat
 *                  bittasi o'tadi (ikkinchisi `matchedCount: 0` oladi va
 *                  mijozga ikkinchi bildirishnoma ketmaydi).
 *   setReply(id, v) — javob matni, vaqti va javob bergan admin. Javobni
 *                  olib tashlash — uchalasi ham `null`.
 */
export async function commentModerator() {
  const { rule, call } = await openRaw('moderate', 'comments', 'updateOne');

  const guard = (id) => {
    if (!(id instanceof ObjectId)) throw new Error('Izoh yozuvi: identifikator ObjectId bo\'lishi kerak');
  };
  const update = (filter, patch) => {
    const stray = Object.keys(patch).filter((k) => !rule.fields.includes(k));
    if (stray.length) throw new Error(`MongoDB qulfi: "${stray.join(', ')}" maydoniga yozishga ruxsat yo'q`);
    return call(filter, { $set: { ...patch, updatedAt: new Date() } });
  };

  return {
    collection: rule.collection,
    approve(id) {
      guard(id);
      return update({ _id: id, is_verified: WAIT }, { is_verified: CHECKED });
    },
    setReply(id, { reply, repliedAt, repliedBy }) {
      guard(id);
      const clear = reply === null;
      if (clear) {
        if (repliedAt !== null || repliedBy !== null) throw new Error('Javobni olib tashlashda uchala maydon ham null bo\'lishi kerak');
      } else {
        if (typeof reply !== 'string' || !reply.trim()) throw new Error('Javob matni bo\'sh');
        if (!(repliedAt instanceof Date)) throw new Error('Javob vaqti Date bo\'lishi kerak');
        if (!(repliedBy instanceof ObjectId)) throw new Error('Javob bergan admin ObjectId bo\'lishi kerak');
      }
      return update({ _id: id }, { reply, repliedAt, repliedBy });
    },
  };
}

/**
 * Izohni o'chirish eshigi — `comments.deleteOne`, doim bitta `_id`.
 * Nusxani saqlash chaqiruvchining (src/moderation.js) vazifasi — u
 * o'chirishdan OLDIN yoziladi, yozilmasa o'chirish boshlanmaydi.
 */
export async function commentRemover() {
  const { rule, call } = await openRaw('comment-delete', 'comments', 'deleteOne');
  return {
    collection: rule.collection,
    remove(id) {
      if (!(id instanceof ObjectId)) throw new Error('Izoh o\'chirish: identifikator ObjectId bo\'lishi kerak');
      return call({ _id: id });
    },
  };
}

/** Bildirishnoma qo'shish eshigi — faqat `notifications.insertOne`. */
export async function notificationsWriter() {
  const { rule, call } = await openRaw('notification', 'notifications', 'insertOne');
  return { collection: rule.collection, insertOne: (doc) => call(doc) };
}

/** `/api/health` uchun qisqa holat. */
export function mongoStatus() {
  return {
    ...status,
    host: M.host,
    // Qulfning haqiqiy holati ochiq ko'rsatiladi: nima yopiq, nimaga ruxsat bor
    readonly: {
      locked,
      exceptions: WRITE_ALLOW.map((r) =>
        `${r.collection}.${r.method}${r.fields ? ` (${r.fields.join(', ')})` : ''}`),
    },
  };
}

/** Ulanishni yopish (SIGTERM da). */
export async function closeMongo() {
  const c = client;
  client = null;
  status.connected = false;
  if (c) { try { await c.close(); } catch {} console.log('[mongo] yopildi'); }
}

/** Faqat o'qish ekanini tashqaridan tekshirish uchun (test/diagnostika). */
export const __readonlyGuard = { BANNED_COLLECTION, BANNED_DB, WRITE_ALLOW, isLocked: () => locked };
