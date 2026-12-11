/**
 * Mehnat intizomi — ogohlantirish chegarasi va ishdan bo'shatish qoidasi.
 *
 * Qoida bitta: bir oy ichida `WARN_LIMIT` tadan ORTIQ ogohlantirish olgan xodim
 * ishdan bo'shatiladi — hisobi bloklanadi va u boshqa tizimga kira olmaydi.
 * Ya'ni 3 ta ogohlantirish — oxirgi ogohlantirish, 4-tasi ishdan bo'shatadi.
 *
 * Chetlashtirish `users.dismissed_at` (qachon) va `users.dismissed_period`
 * (qaysi oy uchun) ustunlarida yozib qo'yiladi, holati esa `nofaol` ga o'tadi.
 * Shu sababli:
 *   • kirish nazorati bitta joyda (`routes/auth.js` va `lib/auth.js` dagi `auth()`);
 *   • ochiq sessiya ham darhol uziladi — token amal qilsa ham har so'rovda tekshiriladi;
 *   • keyingi oy kelishi bilan hisob o'z-o'zidan ochilib ketmaydi — faqat admin qaytaradi.
 *
 * Oy — ogohlantirish SANASI bo'yicha (`warn_date`), server vaqti bo'yicha emas:
 * admin ogohlantirishni orqa sana bilan kiritsa ham hisob to'g'ri chiqadi.
 */

import { q, one } from './db.js';
import { now, period } from './time.js';

/** Bir oyda ruxsat etilgan eng ko'p ogohlantirish. Undan ortig'i — ishdan bo'shatish. */
export const WARN_LIMIT = 3;

/** "2026-08-25" → "2026-08" */
export const monthOf = (d) => (d ? String(d).slice(0, 7) : period());

/** Shu xodim ko'rsatilgan oyda nechta ogohlantirish olgan */
export const monthCount = async (userId, p = period()) => {
  const row = await one(
    "SELECT COUNT(*) c FROM warnings WHERE user_id = ? AND DATE_FORMAT(warn_date, '%Y-%m') = ?",
    [userId, p]);
  return Number(row?.c) || 0;
};

/**
 * Ogohlantirish darajasi — nomi bitta joyda turadi, mijoz ham shu nomlardan
 * foydalanadi (rang va matnni shunga qarab tanlaydi).
 */
export const level = (count) => {
  if (count > WARN_LIMIT) return 'boshatildi';   // chegara oshib ketdi — ishdan bo'shatiladi
  if (count >= WARN_LIMIT) return 'oxirgi';      // yana bittasi ishdan bo'shatadi
  if (count === WARN_LIMIT - 1) return 'jiddiy'; // chegaraga bir qadam qoldi
  return 'birinchi';
};

/** Xodimga ko'rsatiladigan holat — modal va bloklangan ekran shu ma'lumot bilan chiziladi */
export const state = (count) => ({
  count,
  limit: WARN_LIMIT,
  remaining: Math.max(0, WARN_LIMIT + 1 - count), // ishdan bo'shatilgunga qadar necha ta qoldi
  level: level(count),
});

/**
 * Yangi ogohlantirishdan keyin chegarani tekshiradi.
 * Chegara oshib ketgan bo'lsa — xodim ishdan bo'shatiladi (hisob bloklanadi).
 * Admin hech qachon avtomatik chetlashtirilmaydi.
 */
export async function enforce(userId, p = period()) {
  const count = await monthCount(userId, p);
  if (count <= WARN_LIMIT) return { ...state(count), period: p, dismissed: false };
  const rs = await q(
    `UPDATE users SET status = 'nofaol', dismissed_at = ?, dismissed_period = ?
     WHERE id = ? AND role <> 'admin' AND dismissed_at IS NULL`,
    [now(), p, userId]);
  const u = await one('SELECT dismissed_at FROM users WHERE id = ?', [userId]);
  return { ...state(count), period: p, dismissed: !!(rs.affectedRows || u?.dismissed_at) };
}

/** Chetlashtirish belgisini olib tashlaydi (hisob holatiga tegmaydi) */
export const clearDismissal = (userId) =>
  q('UPDATE users SET dismissed_at = NULL, dismissed_period = NULL WHERE id = ?', [userId]);

/**
 * Ogohlantirish o'chirilgandan keyin: agar xodim aynan shu oy uchun
 * chetlashtirilgan bo'lsa va endi chegaradan tushgan bo'lsa — hisobi tiklanadi.
 * Xatoni to'g'irlashning tabiiy yo'li shu: ortiqcha ogohlantirish o'chiriladi.
 */
export async function relax(userId) {
  const u = await one('SELECT id, dismissed_period FROM users WHERE id = ? AND dismissed_at IS NOT NULL', [userId]);
  if (!u) return false;
  const count = await monthCount(userId, u.dismissed_period || period());
  if (count > WARN_LIMIT) return false;
  await q("UPDATE users SET dismissed_at = NULL, dismissed_period = NULL, status = 'faol' WHERE id = ?", [userId]);
  return true;
}

/**
 * Bloklangan ekran uchun javob — kirishda ham, ochiq sessiyada ham bir xil.
 * `dismissed: true` belgisi bo'yicha mijoz oddiy xatolik o'rniga
 * «ishdan bo'shatildingiz» ekranini ko'rsatadi.
 */
export async function dismissalPayload(u) {
  const p = u.dismissed_period || monthOf(u.dismissed_at);
  const count = await monthCount(u.id, p);
  return {
    error: 'Siz ishdan bo‘shatildingiz — tizimga kirish huquqingiz to‘xtatildi',
    dismissed: true,
    full_name: u.full_name,
    period: p,
    at: u.dismissed_at,
    ...state(count),
  };
}
