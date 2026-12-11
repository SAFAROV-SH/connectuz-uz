/**
 * Ish haqi hisobi — bitta joyda.
 *
 * Bu fayl ikki joyga xizmat qiladi va shuning uchun alohida turadi:
 *   • `routes/salary.js` — har bir xodimning oyligi va tarixi;
 *   • `routes/expenses.js` — ish haqi kompaniyaning eng katta CHIQIMI, shuning
 *     uchun umumiy chiqim hisobiga ham kiradi.
 *
 * Formula bitta: `hisoblangan = oylik + bonus − jarima`,
 * `qolgan = hisoblangan − (avans + tolov)`. Agar u ikki joyda alohida yozilsa,
 * maosh sahifasidagi raqam bilan chiqim sahifasidagi raqam bir kun kelib
 * bir-biriga to'g'ri kelmay qolardi.
 */

import { q, one } from './db.js';
import { shiftPeriod } from './time.js';

/** Bir davr (oy) uchun yig'indilar — LEFT JOIN qilingan `salary_entries` ustidan */
export const SUMS = (t = 'e') => `
  COALESCE(SUM(CASE WHEN ${t}.kind = 'avans'  THEN ${t}.amount END), 0) AS avans,
  COALESCE(SUM(CASE WHEN ${t}.kind = 'tolov'  THEN ${t}.amount END), 0) AS tolov,
  COALESCE(SUM(CASE WHEN ${t}.kind = 'bonus'  THEN ${t}.amount END), 0) AS bonus,
  COALESCE(SUM(CASE WHEN ${t}.kind = 'jarima' THEN ${t}.amount END), 0) AS jarima`;

/** Hisob-kitob: hisoblangan = oylik + bonus − jarima, qolgan = hisoblangan − olingan */
export const calc = (row, base = row.salary, payday = row.payday) => {
  const salary = Number(base) || 0;
  const avans = Number(row.avans) || 0;
  const tolov = Number(row.tolov) || 0;
  const bonus = Number(row.bonus) || 0;
  const jarima = Number(row.jarima) || 0;
  const accrued = salary + bonus - jarima;
  const paid = avans + tolov;
  return { salary, avans, tolov, bonus, jarima, accrued, paid, remaining: accrued - paid, payday: Number(payday) || 5 };
};

/**
 * O'TGAN OYLARDAN QOLGAN SUMMA — «qoldiq».
 *
 * Xodim qaysi oyda oyligini to'liq olmagan bo'lsa, qolgani keyingi oyga
 * o'tadi va shu tariqa YIG'ILIB boradi: avgustda 1 mln, sentabrda 500 ming
 * olinmay qolgan bo'lsa, oktabrda qoldiq 1,5 mln. Aksincha, oylikdan KO'P
 * olingan bo'lsa (avans oshib ketgan) farq MANFIY bo'lib o'tadi va keyingi
 * oylikdan ayiriladi.
 *
 * Qoldiq alohida SAQLANMAYDI — har safar `salary_entries` dan hisoblanadi
 * (kuryer balansi kabi). Saqlangan qiymat eski oyga yozuv qo'shilganda yoki
 * o'chirilganda yozuvlarga zid bo'lib qolardi.
 *
 *   qoldiq = Σ oylik (hisob boshlangan oydan tanlangan oygacha, o'zi kirmaydi)
 *          + Σ bonus − Σ jarima − Σ (avans + tolov)   — shu oylardagi yozuvlar
 *
 * HISOB QACHON BOSHLANADI: tizimdagi birinchi maosh yozuvi oyidan (undan oldin
 * maosh bu yerda yuritilmagan). Xodim keyinroq ishga kirgan bo'lsa —
 * `start_date` oyidan. Ishdan bo'shatilgan xodimga `dismissed_period` dan
 * keyin oylik hisoblanmaydi, lekin qarzi yoki ortiqchasi joyida qoladi.
 *
 * MUHIM: oylik miqdori tarixiy emas — `users.salary` HOZIRGI qiymat (pastdagi
 * `payrollFor` bilan bir xil yondashuv). Oylik o'zgartirilsa o'tgan oylar ham
 * yangi miqdor bilan qayta hisoblanadi.
 *
 * QO'LDA TUZATISH (`salary_carry`): buxgalter biror oy uchun qoldiqni o'zi
 * belgilashi mumkin (masalan tizimga eski qarzni ko'chirish). Shunda o'sha oy
 * boshidagi qoldiq aynan shu summa, undan oldingi tarix esa hisobga olinmaydi;
 * keyingi oylar shu nuqtadan odatdagidek avtomatik davom etadi. Tuzatish
 * o'chirilsa avtomatik hisob qaytadi.
 *
 * `users` — `id`, `salary`, `start_date`, `dismissed_period` bor qatorlar.
 * `skipOwn` — tanlangan oyning O'Z tuzatishini e'tiborsiz qoldiradi (avtomatik
 * qiymatni ko'rsatish uchun).
 * Qaytaradi: `{ [userId]: qoldiq }`.
 */
export async function carryFor(users, period, { skipOwn = false } = {}) {
  const out = Object.fromEntries(users.map((u) => [u.id, 0]));
  if (!users.length) return out;

  const ids = users.map((u) => u.id);
  const IN = ids.map(() => '?').join(',');

  // Har xodim uchun tanlangan oygacha (o'zi ham) eng so'nggi tuzatish
  const fixes = await q(
    `SELECT c.user_id, c.period, c.amount FROM salary_carry c
      JOIN (SELECT user_id, MAX(period) AS p FROM salary_carry
             WHERE period ${skipOwn ? '<' : '<='} ? AND user_id IN (${IN}) GROUP BY user_id) m
        ON m.user_id = c.user_id AND m.p = c.period`, [period, ...ids]);
  const fixOf = Object.fromEntries(fixes.map((f) => [f.user_id, f]));

  const first = (await one('SELECT MIN(period) AS p FROM salary_entries'))?.p;
  const last = shiftPeriod(period, -1);

  // Oylar kesimidagi yig'indilar — har xodimning boshlanish oyi turlicha
  // bo'lgani uchun qaysi oylar kirishi pastda JS'da tanlanadi
  const rows = await q(
    `SELECT e.user_id, e.period, ${SUMS()} FROM salary_entries e
      WHERE e.period < ? AND e.user_id IN (${IN})
      GROUP BY e.user_id, e.period`, [period, ...ids]);

  for (const u of users) {
    const fix = fixOf[u.id];
    if (fix && fix.period === period) { out[u.id] = Number(fix.amount) || 0; continue; }

    let start;
    if (fix) start = fix.period;
    else {
      if (!first || first >= period) continue;
      const joined = u.start_date ? String(u.start_date).slice(0, 7) : null;
      start = joined && joined > first ? joined : first;
    }
    const end = u.dismissed_period && u.dismissed_period < last ? u.dismissed_period : last;

    let months = 0;
    for (let p = start; p <= end; p = shiftPeriod(p, 1)) months += 1;

    const sums = { avans: 0, tolov: 0, bonus: 0, jarima: 0 };
    for (const r of rows) {
      if (r.user_id !== u.id || r.period < start) continue;
      for (const k of Object.keys(sums)) sums[k] += Number(r[k]) || 0;
    }
    const e = calc(sums, 0);
    out[u.id] = (fix ? Number(fix.amount) || 0 : 0) + months * (Number(u.salary) || 0) + e.accrued - e.paid;
  }
  return out;
}

/**
 * `calc` natijasiga qoldiqni qo'shadi.
 *   `month_remaining` — faqat SHU oyning qolgani;
 *   `carry`           — o'tgan oylardan qolgani (manfiy — ortiqcha olingan);
 *   `remaining`       — jami berilishi kerak = ikkalasining yig'indisi.
 * `due` — shu oy bilan birga jami to'lanishi kerak bo'lgan summa (progress uchun).
 */
export const withCarry = (s, carry = 0) => ({
  ...s,
  carry,
  month_remaining: s.remaining,
  remaining: s.remaining + carry,
  due: s.accrued + carry,
});

/**
 * Xodimlarning belgilangan oylik summasi — kompaniyaning oylik doimiy yuki.
 *
 * `nofaol` xodim hisobga KIRMAYDI: ishdan bo'shatilgan yoki bloklangan odamga
 * oylik to'lanmaydi, uni chiqim deb ko'rsatish esa hisobotni shishirib yuboradi.
 * Admin ham kirmaydi — `salary_entries` va maosh sahifasi ham faqat `xodim`
 * rolini hisoblaydi, shuning uchun ikkalasi bir xil to'plamda qoladi.
 */
export const payrollBase = () => one(
  `SELECT COUNT(*) AS staff, COALESCE(SUM(salary), 0) AS salary
     FROM users WHERE role = 'xodim' AND status <> 'nofaol'`);

/**
 * Bir oydagi umumiy ish haqi.
 *
 * Bonus va jarima esa `nofaol` xodimniki ham hisobga olinadi: agar shu oyda unga
 * bonus berilgan bo'lsa, pul haqiqatan chiqib ketgan.
 *
 * MUHIM: oylik miqdori tarixiy emas — `users.salary` HOZIRGI qiymat. Ya'ni
 * o'tgan oylar joriy oyliklar asosida qayta hisoblanadi. Bu maosh sahifasidagi
 * «oxirgi 6 oy» ro'yxati bilan bir xil yondashuv, mijozda ham shunday izohlanadi.
 */
export async function payrollFor(period) {
  const base = await payrollBase();
  const row = await one(
    `SELECT
       COALESCE(SUM(CASE WHEN kind = 'bonus'  THEN amount END), 0) AS bonus,
       COALESCE(SUM(CASE WHEN kind = 'jarima' THEN amount END), 0) AS jarima,
       COALESCE(SUM(CASE WHEN kind = 'avans'  THEN amount END), 0) AS avans,
       COALESCE(SUM(CASE WHEN kind = 'tolov'  THEN amount END), 0) AS tolov
     FROM salary_entries e
     WHERE e.period = ? AND e.user_id IN (SELECT id FROM users WHERE role = 'xodim')`,
    [period]);

  return { staff: Number(base?.staff) || 0, ...calc(row || {}, base?.salary, 5) };
}
