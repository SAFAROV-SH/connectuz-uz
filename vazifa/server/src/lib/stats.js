/**
 * Vazifa statistikasi uchun yagona SQL ta'riflari.
 *
 * Bosh sahifadagi raqamlar, xodimlar ro'yxatidagi raqamlar va "Bugungi
 * vazifalarim" ro'yxati bir xil shartdan foydalanishi shart — aks holda
 * karta 2 ta, ro'yxat esa 1 ta vazifa ko'rsatib qoladi. Shu sababli barcha
 * shartlar faqat shu faylda ta'riflanadi.
 *
 * `t` — tasks jadvalining aliasi.
 */

/** Yopilmagan (aktiv) vazifa */
export const OPEN = (t = 't') => `(${t}.status <> 'bajarildi')`;

/** Muddati soat aniqligida o'tib ketgan, hali yopilmagan vazifa */
export const OVERDUE = (t = 't') =>
  `(${t}.status <> 'bajarildi' AND ${t}.deadline IS NOT NULL AND ${t}.deadline < NOW())`;

/**
 * "Bugun e'tibor talab qiladi" — yopilmagan va muddati bugun yoki allaqachon
 * o'tgan (yoki umuman muddatsiz) vazifalar. Bajarilgan vazifa bu to'plamga
 * hech qachon tushmaydi. Kartadagi «Bugungi vazifalar» soni ham, pastdagi
 * ro'yxat ham aynan shu to'plam.
 */
export const FOCUS = (t = 't') =>
  `(${t}.status <> 'bajarildi' AND (${t}.deadline IS NULL OR DATE(${t}.deadline) <= CURDATE()))`;

/** Ish ketayotgan vazifalar (har doim yopilmagan holatlar) */
export const IN_PROGRESS = (t = 't') => `(${t}.status IN ('jarayonda','tekshiruvda'))`;

/** Bugun yopilgan vazifa */
export const DONE_TODAY = (t = 't') =>
  `(${t}.status = 'bajarildi' AND ${t}.completed_at IS NOT NULL AND DATE(${t}.completed_at) = CURDATE())`;

/** Yopilgan vazifa (jami) */
export const DONE = (t = 't') => `(${t}.status = 'bajarildi')`;

/**
 * Shartni sanaydigan yig'indi. `SUM(shart)` o'rniga CASE ishlatiladi:
 * LEFT JOIN'da yoki `DATE(NULL)` da shart NULL bo'lib qolsa ham natija 0 chiqadi,
 * NULL butun yig'indini buzmaydi.
 */
export const cnt = (cond) => `COALESCE(SUM(CASE WHEN ${cond} THEN 1 ELSE 0 END), 0)`;
