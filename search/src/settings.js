// Admin panel sozlamalari — diskda saqlanadi (.state/settings.json).
//
// Nega serverda, brauzerda emas: USD kursi kalkulyatorning BARCHA hisob-kitobiga
// ta'sir qiladi. localStorage'da saqlansa har bir brauzer o'z kursini ko'rardi va
// bir xil mahsulotga ikki xil narx chiqardi. Bu yerda esa kurs bitta — kim
// o'zgartirsa, hammaga o'sha qiymat ko'rinadi.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.state');
const FILE = path.join(STATE_DIR, 'settings.json');

// Kalkulyatorning boshlang'ich qiymatlari.
//
// Xarajatlar ikki xil: FOIZ (tan narxdan olinadi) va QAT'IY SUMMA (har bir
// sotuvga qo'shiladi). Ikkalasi bitta obyektda turadi, farqi RANGES va
// interfeysdagi birlik orqali bilinadi.
export const DEFAULTS = {
  usdRate: 12140,
  soliq: 1,          // %
  click: 2,          // %  Click to'lov tizimi komissiyasi
  pochtaEcom: 2.5,   // %  Pochta e-com xizmati
  pochta: 5000,      // so'm  Pochta yetkazib berish harajati
  qadoq: 3000,       // so'm  Qadoqlash
  updatedAt: null,
};

// Har bir maydon uchun ruxsat etilgan oraliq. Tashqaridan kelgan qiymat
// tekshirilmasa, kalkulyator NaN yoki manfiy narx chiqarib qo'yadi.
const RANGES = {
  usdRate:    [1, 10_000_000],
  soliq:      [0, 100],
  click:      [0, 100],
  pochtaEcom: [0, 100],
  pochta:     [0, 100_000_000],
  qadoq:      [0, 100_000_000],
};

let cached = null;

export function getSettings() {
  if (cached) return cached;
  try {
    const disk = JSON.parse(readFileSync(FILE, 'utf8'));
    // FAQAT tanish maydonlar olinadi. Diskdagi fayl eski tuzilishda bo'lishi
    // mumkin (masalan olib tashlangan `bank` komissiyasi) — `{...DEFAULTS,
    // ...disk}` uni jimgina qaytarib olib kelardi va kalkulyator sozlamalar
    // sahifasida ko'rinmaydigan xarajat bilan hisoblab yurardi.
    cached = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
      if (disk[key] != null) cached[key] = disk[key];
    }
  } catch {
    cached = { ...DEFAULTS };      // fayl yo'q yoki buzuq — sukutdagi qiymatlar
  }
  return cached;
}

/** Faqat berilgan maydonlarni yangilaydi; noto'g'ri qiymatda Error tashlaydi. */
export function saveSettings(patch = {}) {
  const next = { ...getSettings() };

  for (const [key, [min, max]] of Object.entries(RANGES)) {
    if (patch[key] == null || patch[key] === '') continue;
    const n = Number(patch[key]);
    if (!Number.isFinite(n) || n < min || n > max) {
      throw new Error(`"${key}" qiymati noto'g'ri (${min} … ${max} oralig'ida bo'lishi kerak)`);
    }
    next[key] = Math.round(n * 100) / 100;      // 2 kasrgacha
  }

  next.updatedAt = new Date().toISOString();
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(FILE, JSON.stringify(next, null, 2));
  cached = next;
  return next;
}

/** Sukutdagi holatga qaytarish. */
export function resetSettings() {
  cached = null;
  return saveSettings(DEFAULTS);
}
