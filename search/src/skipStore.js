// AI tegmasligi kerak bo'lgan kategoriyalar — diskda saqlanadigan ro'yxat.
//
// NEGA KERAK. «Barcha kategoriyalar» tanlanganda AI butun katalog bo'ylab
// yuguradi. Lekin ba'zi kategoriyalarning matni qo'lda, puxta yozilgan yoki
// ular umuman AI ga topshirilmasligi kerak. Ilgari bunday kategoriyani
// chetlab o'tishning yagona yo'li — har bir qolganini BITTALAB tanlab
// chiqish edi (59 ta kategoriya bor).
//
// NEGA DISKDA SAQLANADI. Bu ro'yxat — HIMOYA. Agar u faqat brauzerda
// tursa, sahifa yangilanganda yo'qolardi va foydalanuvchi buni sezmay
// «Barcha kategoriyalar» ni yugurtirib, aynan himoyalangan mahsulotlarni
// qayta yozib yuborishi mumkin edi. Bir marta belgilanadi va joyida qoladi.
//
// ── HAR BIR BO'LIMNING O'Z RO'YXATI ──────────────────────────────
//
// Kalit so'z va afzallik — BOSHQA-BOSHQA qarorlar. Kalit so'zlari qo'lda
// yozilgan kategoriyaning afzalliklari ham qo'lda yozilgan bo'lishi shart
// emas, teskarisi ham. Shuning uchun ro'yxat bitta emas: bu fayl faqat
// SAQLASH mexanizmini beradi, har bir bo'lim esa o'z faylini oladi
// (`keyword-skip.json`, `benefit-skip.json`).
//
// ── QAYERDA QO'LLANADI ───────────────────────────────────────────
//
// Ro'yxat IKKI joyda tekshiriladi va bu ataylab takror:
//
//   1. nomzodlar yig'ilishida — chetlangan kategoriya mahsulotlari AI ga
//      umuman YUBORILMAYDI (token ham tejaladi);
//   2. `…/ai/apply` da — saqlashdan oldin yana tekshiriladi.
//
// Ikkinchisi kerak, chunki natijalar ekranda turadi: foydalanuvchi
// ro'yxatni yugurtirgandan KEYIN kategoriyani chetlashi mumkin, yoki
// brauzerda eski natijalar bilan ochiq varaq qolib ketishi mumkin.
// Oxirgi to'siq har doim serverda bo'lishi kerak.
//
// Bu ro'yxat FAQAT AI ga tegishli. Qo'lda tahrirlash — bitta mahsulotga
// qaratilgan ongli amal, u to'silmaydi.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');

// Bazada 59 ta kategoriya bor — chegara keng zaxira bilan qo'yilgan.
const MAX = 200;

// Kategoriya identifikatori — ObjectId satri. Boshqa narsa yozilmasin:
// ro'yxat filtrga kiradi, ya'ni buzuq qiymat jimgina "hech narsa mos
// kelmadi" ga aylanib, himoyani ishlamay qoldirardi.
const isCatId = (s) => /^[0-9a-f]{24}$/i.test(String(s));

/**
 * Bitta chetlash ro'yxatini yaratadi.
 *
 * @param {string} fileName `.state/` ichidagi fayl nomi
 */
export function createSkipStore(fileName) {
  const FILE = path.join(STATE_DIR, fileName);
  let cached = null;

  function readAll() {
    if (cached) return cached;
    try {
      const disk = JSON.parse(readFileSync(FILE, 'utf8'));
      cached = Array.isArray(disk?.categories) ? disk.categories.filter(isCatId) : [];
    } catch { cached = []; }        // fayl yo'q yoki buzuq — bo'sh ro'yxat
    return cached;
  }

  /** Chetlab o'tiladigan kategoriya identifikatorlari. */
  const getSkip = () => [...readAll()];

  /** Tez tekshiruv uchun — nomzodlar yig'ilishida har bir qatorda chaqiriladi. */
  const skipSet = () => new Set(readAll());

  /** Kategoriya chetlanganmi. */
  const isSkipped = (categoryId) => readAll().includes(String(categoryId || ''));

  /**
   * Ro'yxatni to'liq almashtiradi (qo'shish/olib tashlash emas — o'rniga
   * qo'yish). Interfeys butun ro'yxatni yuboradi, shuning uchun shu shakl
   * eng oddiysi va "yarim saqlanib qolgan" holat bo'lmaydi.
   */
  function saveSkip(list) {
    if (!Array.isArray(list)) throw new Error('Kategoriyalar ro\'yxati kutilgan');

    const ids = [...new Set(list.map((s) => String(s ?? '').trim()).filter(Boolean))];
    const bad = ids.filter((s) => !isCatId(s));
    if (bad.length) throw new Error(`Kategoriya identifikatori noto'g'ri: ${bad.slice(0, 3).join(', ')}`);
    if (ids.length > MAX) throw new Error(`Juda ko'p kategoriya (${ids.length} / ${MAX})`);

    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify({
      categories: ids,
      updatedAt: new Date().toISOString(),
    }, null, 2));
    cached = ids;
    return getSkip();
  }

  /** Saqlangan vaqti — interfeysda ko'rsatiladi. */
  function skipMeta() {
    try {
      const disk = JSON.parse(readFileSync(FILE, 'utf8'));
      return { categories: getSkip(), updatedAt: disk?.updatedAt || null };
    } catch {
      return { categories: [], updatedAt: null };
    }
  }

  return { getSkip, skipSet, isSkipped, saveSkip, skipMeta };
}
