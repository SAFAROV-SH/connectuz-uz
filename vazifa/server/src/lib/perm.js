/**
 * Rollar va ko'rish chegaralari — bitta joyda.
 *
 * Tizimda uch xil huquq bor:
 *   admin    — hamma narsa: xodimlar, maoshlar, bo'limlar, barcha vazifa va e'lonlar.
 *   boshliq  — o'z bo'limi a'zolariga vazifa beradi, ogohlantiradi va e'lon chiqaradi.
 *              Xodim ma'lumotlariga va maoshga umuman tegmaydi — ko'ra ham olmaydi.
 *   xodim    — faqat o'ziga tegishlisi.
 *
 * «Boshliq» alohida rol EMAS: `departments.director_id` shu foydalanuvchini
 * ko'rsatsa, u o'sha bo'limning boshlig'i. Shu sababli rol va bo'lim hech qachon
 * bir-biriga zid bo'lib qolmaydi — bir xodimni bo'limga mas'ul qilish uchun
 * yagona joy o'zgaradi.
 *
 * `req.user.led` — shu odam boshqaradigan bo'limlar id'lari (`auth()` to'ldiradi).
 */

import { deptIdsOf, MEMBERS_OF } from './depts.js';

export const isAdmin = (u) => u?.role === 'admin';

/** Admin bo'lmagan, kamida bitta bo'limga mas'ul qilingan xodim */
export const isDirector = (u) => !isAdmin(u) && Array.isArray(u?.led) && u.led.length > 0;

/** Vazifa/ogohlantirish/e'lon bera oladiganlar */
export const canAssign = (u) => isAdmin(u) || isDirector(u);

/**
 * Chiqimlar bo'limini ko'radi va yuritadimi.
 *
 * Admin — har doim. Undan tashqari MOLIYA bo'limi (`departments.finance = 1`,
 * odatda Buxgalteriya) a'zolari: chiqimni kim yozib borsa, o'sha ko'rishi kerak.
 * `u.finance` har so'rovda bazadan yangilanadi (`auth()`), shuning uchun
 * bo'limdan chiqarilgan xodim huquqini shu zahoti yo'qotadi.
 *
 * Bo'lim boshlig'i bo'lish bu yerda hech nima bermaydi: Marketing boshlig'i
 * kompaniya chiqimlarini ko'rmasligi kerak. Buxgalterga Chiqimlar, Maoshlar va
 * Kuryer balansi ochiq; xodimlar va bo'limlarni boshqarish esa adminda qoladi.
 */
export const canExpenses = (u) => isAdmin(u) || !!u?.finance;

/**
 * Maoshlar bo'limi (`/maosh`) — barcha xodimlarning oyligini ko'radi, belgilaydi
 * va avans/to'lov/bonus/jarima kiritadi. Admin va MOLIYA bo'limi a'zolari:
 * ish haqini buxgalteriya yuritadi. Qolganlar faqat o'z maoshini ko'radi.
 */
export const canSalary = (u) => isAdmin(u) || !!u?.finance;

/**
 * KURYER HISOBI (`/kuryer`) — kim nima qila oladi.
 *
 * Uch xil ishtirokchi bor va ular ATAYLAB bir-biridan ajratilgan:
 *
 *   buxgalter (`canCourierAdmin`) — admin va MOLIYA bo'limi a'zolari.
 *       Barcha kuryerlarni ko'radi, balans beradi, kuryerdan pul oladi,
 *       hamkorlar hamda kuryerlar ro'yxatini yuritadi va istalgan yozuvni
 *       to'g'irlaydi.
 *   kuryer (`isCourier`) — KURYER bo'limi (`departments.courier = 1`) a'zosi.
 *       FAQAT o'z balansini va o'z tarixini ko'radi: pulni ishlatadi, tezkor
 *       zakaz tushumini yozadi va pulni buxgalteriyaga topshiradi.
 *   qolganlar — bu bo'limni umuman ko'rmaydi.
 *
 * Ikkala belgi ham (`u.finance`, `u.courier`) har so'rovda bazadan o'qiladi
 * (`auth()`), shuning uchun bo'limdan chiqarilgan odam eski token bilan ham
 * ichkariga o'tolmaydi.
 *
 * Bu yerda BOSHLIQLIK hech nima bermaydi: kuryerlar bo'limining boshlig'i ham
 * boshqalarning pulini ko'rmaydi — pul hisobi buxgalteriya ishi.
 */

/** Shu odamning o'z balansi bormi (kuryer bo'limi a'zosi) */
export const isCourier = (u) => !!u?.courier;

/**
 * BUXGALTERLIK KURYERLIKDAN USTUN.
 *
 * Bir odam ham moliya, ham kuryer bo'limida tursa (masalan buxgalter kuryerlar
 * bo'limiga ham mas'ul), u BUXGALTER hisoblanadi: barcha amallarni qiladi,
 * lekin o'z hamyoni ochilmaydi — `courierOf` (`server/src/lib/auth.js`) va
 * kuryerlar ro'yxati (`IN_COURIER_DEPT`, `server/src/routes/courier.js`)
 * moliya a'zosini kuryer deb sanamaydi. Shu sababli pulni beradigan odam bilan
 * uni oladigan odam baribir bir kishi bo'lib qolmaydi: buxgalter o'ziga
 * balans bera olmaydi, chunki uning hamyoni yo'q.
 */
export const canCourierAdmin = (u) => isAdmin(u) || !!u?.finance;

/** Kuryer bo'limini umuman ko'radimi — menyu va router shu belgiga qaraydi */
export const canCourier = (u) => canCourierAdmin(u) || isCourier(u);

/**
 * iPad DO'KONI (`/ipad`) — savdo, marja, kassa va do'kon xarajatlari.
 *
 *   buxgalter (`canIpadAdmin`) — admin va MOLIYA bo'limi a'zolari: hammasini
 *       ko'radi va istalgan yozuvni to'g'irlaydi;
 *   sotuvchi — iPad bo'limi (`departments.ipad = 1`) a'zosi: savdo, xarajat va
 *       kassa harakatini kiritadi, faqat O'ZI kiritganini tahrirlaydi.
 * `u.ipad` ham har so'rovda bazadan o'qiladi (`auth()`).
 */
export const canIpadAdmin = (u) => isAdmin(u) || !!u?.finance;
export const canIpad = (u) => canIpadAdmin(u) || !!u?.ipad;

/** `IN (?, ?, ?)` uchun o'rin belgilari. Ro'yxat bo'sh bo'lsa hech nimaga mos kelmaydi. */
export const holders = (ids) => (ids.length ? ids.map(() => '?').join(',') : 'NULL');

/**
 * Boshliq boshqaradigan bo'limlar a'zolarini beradigan ichki so'rov.
 *
 * Admin bu to'plamdan ATAYLAB tashqarida: u bo'limga a'zo bo'lishi mumkin
 * (ro'yxatda turadi, bo'lim e'lonlarini oladi), lekin boshliqqa bo'ysunmaydi —
 * unga vazifa ham, ogohlantirish ham bera olmaydi va vazifalarini ko'rmaydi.
 */
const membersOf = (led) => MEMBERS_OF(holders(led));

/**
 * Foydalanuvchi «ko'ra oladigan» xodimlar to'plami — SQL shart va parametrlar.
 * admin — hamma; boshliq — o'zi va bo'limi a'zolari; xodim — faqat o'zi.
 */
export const teamScope = (u, col = 'u.id') => {
  if (isAdmin(u)) return { sql: '1=1', params: [] };
  if (isDirector(u)) return { sql: `(${col} = ? OR ${col} IN (${membersOf(u.led)}))`, params: [u.id, ...u.led] };
  return { sql: `${col} = ?`, params: [u.id] };
};

/**
 * Vazifalar chegarasi. Xodim — o'ziniki; boshliq — o'ziniki va bo'limi a'zolariniki;
 * admin — hammasi. Boshliq o'zi bergan vazifani a'zo boshqa bo'limga ko'chsa ham ko'radi.
 */
export const taskScope = (u, t = 't') => {
  if (isAdmin(u)) return { sql: '1=1', params: [] };
  if (isDirector(u)) {
    return {
      sql: `(${t}.assignee_id = ? OR ${t}.creator_id = ? OR ${t}.assignee_id IN (${membersOf(u.led)}))`,
      params: [u.id, u.id, ...u.led],
    };
  }
  return { sql: `(${t}.assignee_id = ? OR ${t}.creator_id = ?)`, params: [u.id, u.id] };
};

/** Foydalanuvchi ko'radigan bo'limlar ro'yxati (a'zo bo'lganlari + boshqaradiganlari) */
export const visibleDepartments = (u) =>
  [...new Set([...deptIdsOf(u), ...(u?.led || [])].filter((x) => x != null).map(Number))];

/**
 * E'lon chegarasi: umumiy e'lon hammaga, bo'lim e'loni faqat o'sha bo'limga.
 * `a` — announcements jadvalining aliasi.
 */
export const annScope = (u, a = 'a') => {
  if (isAdmin(u)) return { sql: '1=1', params: [] };
  const ids = visibleDepartments(u);
  if (!ids.length) return { sql: `${a}.department_id IS NULL`, params: [] };
  return { sql: `(${a}.department_id IS NULL OR ${a}.department_id IN (${holders(ids)}))`, params: ids };
};

/**
 * Shu xodim ustidan boshqaruv huquqi bormi?
 * Admin — hammaga; boshliq — o'zi boshqaradigan bo'limlardan birortasining
 * a'zosiga (o'ziga emas). Xodim bir nechta bo'limda tursa, ULARDAN BITTASI
 * boshliqning bo'limi bo'lishi kifoya.
 *
 * `target` — users jadvalidagi qator; bo'limlari `departments_json` yoki
 * `department_ids` bilan birga o'qilgan bo'lishi kerak (`deptIdsOf` ikkalasini ham tushunadi).
 */
export const manages = (u, target) => {
  if (!target) return false;
  if (isAdmin(u)) return true;
  // Admin hech kimga bo'ysunmaydi — bo'limga a'zo bo'lsa ham
  if (target.role === 'admin') return false;
  if (!isDirector(u) || Number(target.id) === u.id) return false;
  return deptIdsOf(target).some((id) => u.led.includes(Number(id)));
};

/** Ma'lumotini to'liq ko'ra oladimi (o'zi, admin yoki bo'lim boshlig'i) */
export const canSee = (u, target) => Number(target?.id) === u.id || manages(u, target);

/** Boshliq shu bo'limga e'lon chiqara oladimi */
export const ownsDepartment = (u, id) => isAdmin(u) || (isDirector(u) && u.led.includes(Number(id)));
