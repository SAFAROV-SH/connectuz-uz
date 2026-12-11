// Yangi mijoz yozuvi — do'kon bazasidagi `users` kolleksiyasi.
//
// NEGA KERAK. Sharh hujjatida muallif ismi yo'q, faqat `user_id` havolasi
// bor. Ya'ni sharh yozish uchun muallifning bazada yozuvi bo'lishi SHART.
// Telefon orqali yoki Telegram'dan xarid qilgan mijozning ilovada hisobi
// bo'lmasligi mumkin — u holda uning sharhini biriktirib bo'lmasdi.
//
// ── XAVFSIZLIK ───────────────────────────────────────────────────
//
// `users` — autentifikatsiya kolleksiyasi, shuning uchun bu yerda
// yoziladigan hujjat ataylab "kirib bo'lmaydigan" qilib quriladi:
//
//   · `password` maydoni UMUMAN yozilmaydi (bazada u faqat 5 ta xodimda bor);
//   · `refreshToken` va `devices` bo'sh — faol seans yo'q;
//   · `role` DOIM "user" — u kiritilgan ma'lumotdan olinmaydi, shuning
//     uchun panel orqali admin yoki kuryer yaratib bo'lmaydi;
//   · `telegramId` yozilmaydi (unique sparse indeks — to'qnashuv bo'lmasin).
//
// `phoneNumber` da bazaning O'ZIDA unique indeks turibdi. Demak mavjud
// mijozning raqamini kiritib, uning hisobini "bosib olish" mumkin emas:
// bunday yozuvni Mongo rad etadi. Biz uni oldindan tekshirib, tushunarli
// xato beramiz, poyga holatida esa E11000 ushlanadi.
//
// Yozuv eshigi faqat `insertOne` ga ochiq — MAVJUD mijozni tahrirlash yoki
// o'chirish bu moduldan ham mumkin emas.
import { getDb, usersWriter } from './mongo.js';
import { saveUserImage, removeImage } from './uploads.js';
import { appendJournal } from './journal.js';

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Telefon raqamini bazadagi ko'rinishga keltiradi.
 *
 * Bazada hammasi xalqaro formatda: `+998...`, ba'zilari `+7...`. Bo'shliq,
 * chiziqcha va qavslar olib tashlanadi — foydalanuvchi ularni yozishi
 * tabiiy, lekin baza ularsiz saqlaydi va unique indeks ham shunga qarab
 * ishlaydi (`+998 90 123-45-67` va `+998901234567` bir xil raqam).
 */
export function normalizePhone(raw) {
  let s = String(raw ?? '').replace(/[\s()\-–—]/g, '');
  if (!s) return null;
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  // O'zbekiston raqami ko'pincha `+` siz yoki `998...` deb yoziladi
  if (/^\d{9}$/.test(s)) s = `+998${s}`;             // 901234567
  else if (/^998\d{9}$/.test(s)) s = `+${s}`;        // 998901234567
  else if (!s.startsWith('+')) s = `+${s}`;
  return /^\+\d{9,15}$/.test(s) ? s : null;
}

/**
 * Yangi mijoz yozuvini quradi.
 *
 * ALOHIDA va toza funksiya — `buildCommentDoc` bilan bir sababga ko'ra:
 * maydon to'plami va turlari bazadagi mavjud hujjatlarga aynan mos
 * kelishi kerak, buni esa bazaga tegmasdan test qilish mumkin
 * (`test/reviews.js`).
 *
 * DIQQAT: `users` da `__v` YO'Q (`comments` da bor) — ikki kolleksiya
 * tuzilishi har xil, shuning uchun ular nusxa ko'chirilmaydi.
 */
export function buildUserDoc({ firstName, lastName, phone, photo = null, at = new Date() }) {
  return {
    firstName: String(firstName),
    lastName: String(lastName),
    phoneNumber: String(phone),
    role: 'user',                  // HECH QACHON kiritilgan ma'lumotdan emas
    isVerified: true,              // bazadagi 629 ta yozuvning hammasi shunday
    deactivatedAt: null,
    gender: null,
    age: null,
    lastKnownLocation: null,
    deletedAt: null,
    purgeAt: null,
    devices: [],                   // faol qurilma yo'q
    createdAt: at,
    updatedAt: at,
    refreshToken: null,            // seans yo'q — bu hisobga kirib bo'lmaydi
    // `photo` faqat berilganda qo'shiladi: bazada u 17/629 hujjatda bor,
    // qolganlarida maydonning O'ZI yo'q (null emas).
    ...(photo ? { photo } : {}),
  };
}

/**
 * Yangi mijoz qo'shadi.
 * @returns {{id, name, photo, phone, role, created:true}}
 */
export async function createCustomer(input = {}) {
  const firstName = clean(input.firstName);
  const lastName = clean(input.lastName);
  const phone = normalizePhone(input.phone);

  if (!firstName) throw new Error('Ism kiritilmadi');
  if (firstName.length > 60 || lastName.length > 60) throw new Error("Ism yoki familiya juda uzun (60 belgigacha)");
  if (!phone) {
    throw new Error("Telefon raqami noto'g'ri — xalqaro formatda kiriting (masalan +998901234567)");
  }

  const db = await getDb();

  // Raqam band bo'lsa — bu XATO emas, balki "mijoz allaqachon bor" degani.
  // Uning yozuvini qaytaramiz, panel esa o'shani tanlaydi: ikki xil yozuv
  // paydo bo'lgandan ko'ra mavjudini ishlatgan to'g'ri.
  const existing = await db.collection('users').findOne(
    { phoneNumber: phone },
    { projection: { firstName: 1, lastName: 1, phoneNumber: 1, photo: 1, role: 1 } },
  );
  if (existing) {
    const e = new Error(
      `${phone} raqami bilan mijoz allaqachon bor: ${clean(`${existing.firstName || ''} ${existing.lastName || ''}`) || phone}`,
    );
    e.code = 'exists';
    e.user = {
      id: String(existing._id),
      name: clean(`${existing.firstName || ''} ${existing.lastName || ''}`) || phone,
      photo: existing.photo || null,
      phone: existing.phoneNumber || null,
      role: existing.role || 'user',
    };
    throw e;
  }

  let image = null;
  if (input.photo) image = saveUserImage(input.photo);

  const doc = buildUserDoc({ firstName, lastName, phone, photo: image?.url || null });

  let res;
  try {
    const writer = await usersWriter();
    res = await writer.insertOne(doc);
  } catch (e) {
    removeImage(image);
    // Poyga holati: tekshiruv bilan yozuv orasida o'sha raqam band bo'ldi.
    // Bazadagi unique indeks ushlab qoldi — bu himoya ishlagani.
    if (e.code === 11000 || /E11000|duplicate key/i.test(e.message)) {
      const err = new Error(`${phone} raqami hozirgina band qilindi — qaytadan urinib ko'ring`);
      err.code = 'exists';
      throw err;
    }
    throw new Error(`Mijoz bazaga yozilmadi: ${e.message}`);
  }

  const id = String(res.insertedId);
  const name = clean(`${firstName} ${lastName}`);
  console.log(`[mijoz] qo'shildi ${id} — ${name} ${phone}${image ? ' (rasmli)' : ''}`);

  appendJournal({
    kind: 'user',
    at: doc.createdAt.toISOString(),
    id, name, phone,
    photo: image?.url || null,
  });

  return { id, name, photo: image?.url || null, phone, role: 'user', created: true };
}
