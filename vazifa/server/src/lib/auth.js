import jwt from 'jsonwebtoken';
import { one } from './db.js';
import { manages, canExpenses, canCourier, canSalary, canIpad } from './perm.js';
import { DEPTS_JSON, FINANCE_OF, COURIER_OF, IPAD_OF, deptsOf, deptIdsOf, numList } from './depts.js';
import { dismissalPayload } from './discipline.js';

export const sign = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES || '30d' });

/**
 * Foydalanuvchini bo'limlari va u boshqaradigan bo'limlar bilan birga oladigan so'rov.
 * `led_ids` — shu odam mas'ul qilingan bo'limlar (vergul bilan), `ledOf` uni massivga aylantiradi.
 */
export const USER_FIELDS = `u.*, ${DEPTS_JSON()} AS departments_json,
  (SELECT GROUP_CONCAT(x.id) FROM departments x WHERE x.director_id = u.id) AS led_ids,
  ${FINANCE_OF()} AS finance_depts,
  ${COURIER_OF()} AS courier_depts,
  ${IPAD_OF()} AS ipad_depts`;

export const USER_FROM = 'FROM users u';

/** Qo'shimcha maydonsiz oddiy so'rov */
export const USER_SELECT = `SELECT ${USER_FIELDS} ${USER_FROM}`;

export const ledOf = (u) => (Array.isArray(u?.led) ? u.led : numList(u?.led_ids));

/**
 * Xodim moliya bo'limining a'zosimi — Chiqimlar bo'limi shu belgiga qarab ochiladi.
 * Qiymat har so'rovda bazadan olinadi (`USER_FIELDS`), shuning uchun bo'limdan
 * chiqarilgan odam eski token bilan ham ichkariga o'tolmaydi.
 */
export const financeOf = (u) => (typeof u?.finance === 'boolean' ? u.finance : Number(u?.finance_depts) > 0);

/**
 * Xodim KURYER bo'limining a'zosimi — o'z balansi (hamyoni) shu belgiga qarab
 * ochiladi. Qiymat `financeOf` bilan bir xil yo'ldan keladi: har so'rovda
 * bazadan (`USER_FIELDS`), ya'ni bo'limdan chiqarilgan odam huquqini
 * shu zahoti yo'qotadi.
 */
export const courierOf = (u) => (typeof u?.courier === 'boolean'
  ? u.courier
  // Buxgalter kuryer bo'limida tursa ham kuryer emas — `canCourierAdmin` (perm.js)
  : Number(u?.courier_depts) > 0 && !financeOf(u));

/** Xodim iPad do'koni bo'limining a'zosimi — iPad bo'limi shu belgiga qarab ochiladi */
export const ipadOf = (u) => (typeof u?.ipad === 'boolean' ? u.ipad : Number(u?.ipad_depts) > 0);

const dept = (u) => {
  const list = deptsOf(u);
  return {
    departments: list,
    department_ids: list.map((d) => d.id),
    // Ro'yxat va kartalarda ko'rsatish uchun tayyor matn: "Media, Marketing"
    department_names: list.map((d) => d.name).join(', ') || null,
  };
};

export const publicUser = (u) => u && ({
  id: u.id, full_name: u.full_name, username: u.username, role: u.role,
  position: u.position, phone: u.phone, email: u.email, avatar: u.avatar,
  start_date: u.start_date, work_from: u.work_from, work_to: u.work_to,
  status: u.status, duties: parseDuties(u.duties), created_at: u.created_at,
  salary: Number(u.salary) || 0, payday: Number(u.payday) || 5,
  dismissed_at: u.dismissed_at || null, dismissed_period: u.dismissed_period || null,
  ...dept(u), led: ledOf(u), is_director: u.role !== 'admin' && ledOf(u).length > 0,
  // Chiqimlar menyusi shu belgiga qarab ko'rsatiladi (admin — har doim)
  can_expenses: u.role === 'admin' || financeOf(u),
  // Maoshlar — admin va buxgalteriya barcha xodimlarning oyligini yuritadi
  can_salary: canSalary({ role: u.role, finance: financeOf(u) }),
  // Kuryer balansi: `is_courier` — o'z hamyoni bormi, `can_courier` — bo'limni
  // umuman ko'radimi (buxgalter hamma kuryerni ko'radi, o'zi kuryer bo'lmasa ham)
  is_courier: courierOf(u),
  can_courier: canCourier({ role: u.role, finance: financeOf(u), courier: courierOf(u) }),
  // iPad do'koni — buxgalteriya hammasini, iPad bo'limi a'zolari o'z savdosini yuritadi
  can_ipad: canIpad({ role: u.role, finance: financeOf(u), ipad: ipadOf(u) }),
});

// Xodim boshqa xodimning faqat ochiq ma'lumotlarini ko'radi:
// ism, lavozim, bo'limi, rasm, ish boshlagan sana, ish vaqti va telefon.
//
// `led` — qaysi bo'limlarga rahbarligi. Bu maxfiy ma'lumot emas (bo'lim va uning
// mas'uli ro'yxati hammaga ochiq), lekin usiz mijozda «boshliq» belgisi turib,
// QAYSI bo'lim boshlig'i ekani ko'rinmay qolardi.
export const briefUser = (u) => u && ({
  id: u.id, full_name: u.full_name, position: u.position, avatar: u.avatar,
  start_date: u.start_date, work_from: u.work_from, work_to: u.work_to,
  phone: u.phone, ...dept(u), led: ledOf(u),
  is_director: u.role !== 'admin' && ledOf(u).length > 0, limited: true,
});

/**
 * Bo'lim boshlig'i o'z a'zosini shu ko'rinishda ko'radi: ochiq ma'lumotlar + holati.
 * Maosh, login va email bu yerda ATAYLAB yo'q — boshliq ularni ko'rmaydi ham.
 */
export const teamUser = (u) => u && ({
  ...briefUser(u), status: u.status, duties: parseDuties(u.duties),
  dismissed_at: u.dismissed_at || null, managed: true,
});

// O'zini va adminni to'liq, bo'lim a'zosini o'rtacha, boshqalarni qisqartirilgan ko'rinishda qaytaradi
export const viewUser = (u, viewer) => {
  if (!u) return u;
  if (viewer?.role === 'admin' || viewer?.id === u.id) return publicUser(u);
  return manages(viewer, u) ? teamUser(u) : briefUser(u);
};

/**
 * Majburiyat — `{ title, description }`: qisqa nomi va to'liq tushuntirishi.
 * Bazada JSON matn sifatida yotadi. Eski yozuvlar oddiy matnlar massivi bo'lgan
 * (`["Bannerlar tayyorlash", …]`) — ular tavsifsiz majburiyatga aylantiriladi,
 * shuning uchun migratsiya talab qilinmaydi.
 */
// Tavsif uzunligi cheklanmaydi — ustun LONGTEXT, xohlagancha yozish mumkin.
// Nom esa ro'yxatda bir qatorga sig'ishi kerak, shuning uchun 200 belgi bilan cheklangan.
const normDuty = (d) => (typeof d === 'string'
  ? { title: d.trim().slice(0, 200), description: '' }
  : {
    title: String(d?.title ?? '').trim().slice(0, 200),
    description: String(d?.description ?? '').trim(),
  });

/** Massiv, JSON matn yoki qatorli matnni bir xil ko'rinishga keltiradi */
export const parseDuties = (v) => {
  if (!v) return [];
  let raw = v;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = raw.split('\n'); }
  }
  if (!Array.isArray(raw)) return [];
  return raw.map(normDuty).filter((d) => d.title);
};

export async function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await one(`${USER_SELECT} WHERE u.id = ?`, [payload.id]);
    if (!user) return res.status(401).json({ error: 'Foydalanuvchi topilmadi' });
    // Ishdan bo'shatilgan xodim — token amal qilsa ham ichkariga o'tmaydi.
    // Javob `dismissed: true` bilan keladi: mijoz oddiy xatolik o'rniga
    // «ishdan bo'shatildingiz» ekranini ko'rsatadi.
    if (user.dismissed_at) return res.status(403).json(await dismissalPayload(user));
    if (user.status === 'nofaol') return res.status(403).json({ error: 'Hisob faol emas' });
    // Boshqaradigan bo'limlar har so'rovda bazadan olinadi — token eskirgan bo'lsa ham
    // huquqlar darhol amal qiladi (bo'limdan olingan odam shu zahoti huquqini yo'qotadi).
    user.led = ledOf(user);
    // A'zolik ham har so'rovda yangilanadi — bo'limga qo'shilgan odam darhol ko'radi
    user.depts = deptIdsOf(user);
    // Moliya bo'limi a'zoligi — Chiqimlar uchun (`financeOnly`)
    user.finance = financeOf(user);
    // Kuryer bo'limi a'zoligi — o'z balansi uchun (`courierOnly`)
    user.courier = courierOf(user);
    // iPad do'koni a'zoligi — savdo va kassa uchun (`ipadOnly`)
    user.ipad = ipadOf(user);
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Sessiya muddati tugagan, qaytadan kiring' });
  }
}

export const adminOnly = (req, res, next) =>
  req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Bu amal faqat admin uchun' });

/**
 * Chiqimlar bo'limi — admin yoki moliya bo'limi (Buxgalteriya) a'zosi.
 * Boshqa bo'lim boshlig'i ham, oddiy xodim ham bu ma'lumotni ko'rmaydi.
 */
export const financeOnly = (req, res, next) =>
  canExpenses(req.user) ? next() : res.status(403).json({ error: 'Chiqimlar faqat admin va buxgalteriya uchun' });

/** Maoshlarni yuritish — admin yoki moliya bo'limi (Buxgalteriya) a'zosi */
export const salaryOnly = (req, res, next) =>
  canSalary(req.user) ? next() : res.status(403).json({ error: 'Maoshlarni admin va buxgalteriya yuritadi' });

/**
 * Kuryer balansi bo'limi — buxgalter (admin/moliya) yoki kuryerning o'zi.
 * Ichkarida chegara yana ikkiga bo'linadi: kuryer FAQAT o'zinikini ko'radi
 * (`server/src/routes/courier.js`).
 */
export const courierOnly = (req, res, next) =>
  canCourier(req.user) ? next() : res.status(403).json({ error: 'Kuryer balansi buxgalteriya va kuryerlar uchun' });

/** iPad do'koni — buxgalteriya (admin/moliya) yoki iPad bo'limi a'zosi */
export const ipadOnly = (req, res, next) =>
  canIpad(req.user) ? next() : res.status(403).json({ error: 'iPad bo‘limi buxgalteriya va do‘kon xodimlari uchun' });

/** Admin yoki bo'lim boshlig'i — vazifa, ogohlantirish va e'lon uchun */
export const leadOnly = (req, res, next) =>
  (req.user?.role === 'admin' || req.user?.led?.length)
    ? next()
    : res.status(403).json({ error: 'Bu amal admin yoki bo‘lim boshlig‘i uchun' });

export { DEPTS_JSON, DEPT_IDS, deptsOf, deptIdsOf } from './depts.js';

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
