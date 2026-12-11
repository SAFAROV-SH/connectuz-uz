/**
 * Vaqt zonasi — bitta joyda.
 *
 * Server OS UTC da ishlashi mumkin, MySQL ham `SYSTEM` (ya'ni UTC) bo'lishi mumkin.
 * Shu sababli ilova hech qachon serverning o'z zonasiga tayanmaydi:
 *   • MySQL sessiyasi har ulanishda `TZ_OFFSET` ga o'tkaziladi (`db.js`) —
 *     NOW(), CURDATE(), CURRENT_TIMESTAMP hammasi Toshkent vaqtida bo'ladi;
 *   • Node tarafda sana kerak bo'lsa shu fayldagi `today()` ishlatiladi —
 *     `new Date().toISOString()` UTC sanasini beradi va yarim tundan keyin
 *     bir kun orqaga surib yuboradi.
 */

// Ataylab `process.env.TZ` dan EMAS: server OS yoki pm2 zonasi almashsa ham
// ilova hisob-kitobi Toshkent kalendarida qolishi kerak.
export const TZ = process.env.APP_TZ || 'Asia/Tashkent';

/** MySQL sessiyasi uchun ofset (`SET time_zone`) — nomlar jadvali kerak bo'lmasin */
export const TZ_OFFSET = process.env.DB_TZ || '+05:00';

/** Toshkent kalendari bo'yicha sana/vaqt bo'laklari */
const parts = (d = new Date()) => {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  return Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
};

/** "YYYY-MM-DD" — Toshkentdagi bugungi sana */
export const today = (d = new Date()) => {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}`;
};

/** "YYYY-MM-DD HH:mm:ss" — Toshkentdagi hozirgi vaqt (DATETIME ustunlari uchun) */
export const now = (d = new Date()) => {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
};

/** "YYYY-MM" — Toshkentdagi joriy oy (maosh va chiqim davri) */
export const period = (d = new Date()) => today(d).slice(0, 7);

/** Mijozdan kelgan davr — noto'g'ri bo'lsa joriy oy */
export const okPeriod = (p) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(p || '')) ? String(p) : period());

/** Mijozdan kelgan sana — noto'g'ri bo'lsa bugun */
export const okDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d) : today());

/** Mijozdan kelgan soat "HH:MM" — noto'g'ri yoki bo'sh bo'lsa null */
export const okTime = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || '')) ? String(t) : null);

/** "2026-08" + 1 → "2026-09" (yil chegarasini o'zi hal qiladi) */
export const shiftPeriod = (p, delta = 1) => {
  const [y, m] = String(p).split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Oy oralig'i — `[boshi, keyingi oy boshi)`.
 *
 * Hisob-kitob ATAYLAB shu ko'rinishda: `DATE_FORMAT(sana,'%Y-%m') = ?` yozilsa
 * MySQL har qatorda funksiyani hisoblab, sana indeksidan foydalana olmaydi.
 */
export const monthRange = (p) => [`${p}-01`, `${shiftPeriod(p, 1)}-01`];

/**
 * "2026-09-10" + n kun. Hisob `Date.UTC` bilan — `new Date(y, m, d)` server
 * zonasiga qarab bir kun surilib ketishi mumkin (mijozdagi kalendar bilan
 * bir xil qoida, `client/src/lib/utils.js`).
 */
export const shiftDate = (d, n = 1) => {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/** Shu sana turgan haftaning DUSHANBASI (hafta dushanbadan boshlanadi) */
export const weekStart = (d) => {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();   // 0 — yakshanba
  return shiftDate(d, -((wd + 6) % 7));
};

/** Kun oralig'i — `[kun, ertaga)` */
export const dayRange = (d) => [d, shiftDate(d, 1)];

/** Hafta oralig'i — `[dushanba, keyingi dushanba)`. Oy chegarasidan chiqishi MUMKIN:
 *  «shu hafta» 1-sentabrda ham 31-avgustdan boshlanadi — hafta shunday narsa. */
export const weekRange = (d) => { const s = weekStart(d); return [s, shiftDate(s, 7)]; };

/** Oyning oxirgi kuni — "2026-09" → "2026-09-30" */
export const lastDayOf = (p) => shiftDate(`${shiftPeriod(p, 1)}-01`, -1);
