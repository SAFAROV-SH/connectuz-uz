/**
 * Bazaga ulanish va indekslar.
 *
 * ── NEGA BU YERDA YOZUV QULFI YO'Q ───────────────────────────────
 *
 * Qo'shni `search` paneli shu bazaga FAQAT O'QISH uchun ulanadi va
 * drayverning yozuv metodlarini butunlay o'chirib qo'yadi. Bu panel
 * boshqacha: uning butun vazifasi — buyurtma holatini o'zgartirish
 * (bosqich, tasdiqlash, bekor qilish). Ya'ni yozuv bu yerda xato emas,
 * ishning o'zi.
 *
 * Shuning uchun himoya boshqa joyga qo'yilgan:
 *
 *   · sukut bo'yicha SINOV bazasi ochiladi, jonli baza emas (`config.js`);
 *   · har bir yozuv `orders.js` da SHARTLI `findOneAndUpdate` — ya'ni
 *     hujjat kutilgan holatda bo'lmasa, yozuv umuman ketmaydi;
 *   · ishga tushganda qaysi bazada ishlayotgani ekranga yoziladi.
 *
 * ── ULANISH BITTA ────────────────────────────────────────────────
 *
 * `MongoClient` o'zi ichida ulanishlar hovuzini saqlaydi, shuning uchun u
 * bitta marta yaratiladi. Har so'rovda yangi `MongoClient` ochilsa, bir
 * necha operator bir vaqtda ishlaganda serverdagi ulanishlar chegarasi
 * tezda tugardi.
 */
import { MongoClient } from 'mongodb';
import { CONFIG, isLiveDb } from './config.js';

let client = null;
let db = null;
let connecting = null;

/**
 * Baza obyekti. Birinchi chaqiruvda ulanadi, keyingilarida tayyorini beradi.
 *
 * Bir vaqtda kelgan so'rovlar bitta ulanish va'dasini kutadi (`connecting`) —
 * aks holda xizmat ko'tarilgan zahoti kelgan o'nta so'rov o'nta ulanish
 * ochib yuborardi.
 */
export async function getDb() {
  if (db) return db;
  if (connecting) return connecting;

  connecting = (async () => {
    client = new MongoClient(CONFIG.mongo.uri, {
      serverSelectionTimeoutMS: 15000,
      maxPoolSize: 20,
    });
    await client.connect();
    db = client.db(CONFIG.mongo.db);

    const belgi = isLiveDb() ? '⚠️  JONLI' : '🧪 SINOV';
    console.log(`[mongo] ${belgi} bazaga ulandi: ${CONFIG.mongo.db}`);
    if (isLiveDb()) {
      console.log('[mongo] ⚠️  Bu bazadagi buyurtmalar HAQIQIY. Tasdiqlash va '
        + 'bekor qilish ombor qoldig\'ini va mijoz bildirishnomasini o\'zgartiradi.');
    }
    return db;
  })();

  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export const ordersCol = async () => (await getDb()).collection('orders');
export const usersCol = async () => (await getDb()).collection('users');
export const productsCol = async () => (await getDb()).collection('products');
export const promocodesCol = async () => (await getDb()).collection('promocodes');
export const notificationsCol = async () => (await getDb()).collection('notifications');

/**
 * Taxta so'rovi uchun indekslar.
 *
 * Ikkalasi ham CRM so'rovidagi `$or` shoxlari uchun. Tasdiqlangan
 * buyurtmalar soni vaqt o'tib butun bazaning katta qismiga aylanadi —
 * indekssiz har taxta ochilganda ular xotirada filtrlanardi.
 *
 * `createIndex` mavjud indeksni qayta yaratmaydi, shuning uchun uni har
 * ishga tushishda chaqirsa bo'ladi. Xato bo'lsa xizmat to'xtamaydi:
 * indeks — tezlik masalasi, panel usiz ham (sekinroq) ishlaydi.
 */
export async function ensureIndexes() {
  try {
    const O = await ordersCol();
    await O.createIndex({ confirmationStatus: 1, confirmedAt: -1 });
    await O.createIndex({ status: 1, updatedAt: -1 });
    console.log('[mongo] CRM indekslari joyida');
  } catch (e) {
    console.error(`[mongo] indeks yaratilmadi (panel baribir ishlaydi): ${e.message}`);
  }
}

export async function closeDb() {
  if (client) await client.close();
  client = null;
  db = null;
}
