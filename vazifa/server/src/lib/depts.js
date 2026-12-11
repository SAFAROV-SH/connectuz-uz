/**
 * Bo'lim a'zoligi — yordamchilar.
 *
 * A'zolik `user_departments` jadvalida saqlanadi: bir xodim bir vaqtda bir nechta
 * bo'limning a'zosi bo'la oladi (va `departments.director_id` orqali bir nechtasiga
 * rahbar ham bo'la oladi). Shu sababli kodda hech qayerda «xodimning bo'limi»
 * degan yagona qiymat yo'q — har doim ro'yxat.
 *
 * Bu fayl `auth.js` va `perm.js` ning ikkalasiga ham kerak, shuning uchun alohida
 * turadi — aks holda ular bir-birini aylanma import qilib qolardi.
 */

/** Xodimning bo'limlari — `[{id, name}]` ko'rinishida */
export const DEPTS_JSON = (a = 'u') => `(SELECT JSON_ARRAYAGG(JSON_OBJECT('id', dd.id, 'name', dd.name))
  FROM user_departments ud JOIN departments dd ON dd.id = ud.department_id WHERE ud.user_id = ${a}.id)`;

/** Faqat id'lar (vergul bilan) — huquq tekshiruvi uchun yetarli va arzon */
export const DEPT_IDS = (a = 'u') => `(SELECT GROUP_CONCAT(ud.department_id)
  FROM user_departments ud WHERE ud.user_id = ${a}.id)`;

/**
 * Xodim MOLIYA bo'limlaridan birortasining a'zosimi — 0 yoki undan katta son.
 *
 * Moliya bo'limi — `departments.finance = 1` qo'yilgani (odatda Buxgalteriya).
 * Uning a'zolari Chiqimlar bo'limini ko'radi va yuritadi. Belgi bo'lim NOMIGA
 * emas, alohida ustunga bog'langan: bo'lim keyin qayta nomlansa ham huquq
 * joyida qoladi va kerak bo'lsa boshqa bo'limga ham berish mumkin.
 */
export const FINANCE_OF = (a = 'u') => `(SELECT COUNT(*)
  FROM user_departments ud JOIN departments fd ON fd.id = ud.department_id
  WHERE ud.user_id = ${a}.id AND fd.finance = 1)`;

/**
 * Xodim KURYER bo'limlaridan birortasining a'zosimi — 0 yoki undan katta son.
 *
 * Kuryer bo'limi — `departments.courier = 1` qo'yilgani. Uning a'zolarida
 * balans (kuryer hamyoni) bo'ladi: buxgalter ularga pul beradi, ular hamkorlarga
 * sarflaydi. Belgi moliya belgisi bilan bir xil yo'lda ishlaydi — alohida rol
 * ochilmaydi, bo'lim NOMIGA ham bog'lanmaydi, shuning uchun bo'limni qayta
 * nomlash huquqni jimgina uzib qo'ymaydi.
 */
export const COURIER_OF = (a = 'u') => `(SELECT COUNT(*)
  FROM user_departments ud JOIN departments cd ON cd.id = ud.department_id
  WHERE ud.user_id = ${a}.id AND cd.courier = 1)`;

/**
 * Xodim iPad DO'KONI bo'limlaridan birortasining a'zosimi — 0 yoki undan katta son.
 * `departments.ipad = 1` qo'yilgan bo'lim a'zolari iPad savdosi, kassa va do'kon
 * xarajatlarini yuritadi. Moliya va kuryer belgilari bilan bir xil yo'l.
 */
export const IPAD_OF = (a = 'u') => `(SELECT COUNT(*)
  FROM user_departments ud JOIN departments idp ON idp.id = ud.department_id
  WHERE ud.user_id = ${a}.id AND idp.ipad = 1)`;

/** Bo'lim a'zolari (adminsiz) — boshliq ko'radigan to'plam uchun ichki so'rov */
export const MEMBERS_OF = (placeholders) =>
  `SELECT ud.user_id FROM user_departments ud JOIN users m ON m.id = ud.user_id
   WHERE ud.department_id IN (${placeholders}) AND m.role <> 'admin'`;

/** "1,2,3" yoki massiv → [1,2,3] */
export const numList = (v) => (Array.isArray(v)
  ? v.map(Number).filter(Number.isFinite)
  : String(v ?? '').split(',').filter(Boolean).map(Number).filter(Number.isFinite));

/** Xodimning bo'limlari — nomi bo'yicha tartiblangan `[{id, name}]` */
export const deptsOf = (u) => {
  if (Array.isArray(u?.departments)) return u.departments;
  let raw = u?.departments_json;
  if (!raw) return [];
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { return []; } }
  return Array.isArray(raw)
    ? raw.map((d) => ({ id: Number(d.id), name: String(d.name || '') }))
      .sort((a, b) => a.name.localeCompare(b.name, 'uz'))
    : [];
};

/**
 * Xodim qaysi bo'limlarda — id massivi.
 * Qator qaysi so'rovdan kelganiga qarab `depts`, `department_ids` (GROUP_CONCAT)
 * yoki `departments_json` maydonlaridan o'qiydi.
 */
export const deptIdsOf = (u) => {
  if (Array.isArray(u?.depts)) return u.depts;
  if (u?.department_ids !== undefined && u.department_ids !== null) return numList(u.department_ids);
  return deptsOf(u).map((d) => d.id);
};
