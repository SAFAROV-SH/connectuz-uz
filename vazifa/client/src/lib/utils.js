export const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const WEEKDAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];

/**
 * Ilova vaqt zonasi — Toshkent (UTC+5).
 *
 * Server barcha sanalarni Toshkent «devor vaqtida» beradi ("2026-08-25 18:00:00"),
 * brauzer esa boshqa zonada bo'lishi mumkin. Shu sababli sanalar hech qachon
 * brauzerning o'z zonasida o'qilmaydi ham, ko'rsatilmaydi ham: matn Toshkent
 * vaqti deb o'qiladi va yana Toshkent kalendarida chiqariladi. Natijada muddat
 * xodim qayerda bo'lishidan qat'i nazar bir xil ko'rinadi.
 */
export const TZ_MINUTES = 5 * 60;

/** MySQL matnini Toshkent vaqti deb o'qib, haqiqiy (absolyut) Date qaytaradi */
export const toDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) { const d = new Date(s); return isNaN(d) ? null : d; }
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ_MINUTES * 60000);
};

/**
 * Toshkent kalendaridagi bo'laklarni o'qish uchun siljitilgan Date.
 * Undan FAQAT `getUTC*` bilan o'qiladi — shunda brauzer zonasi ta'sir qilmaydi.
 */
const tz = (d) => new Date(d.getTime() + TZ_MINUTES * 60000);

const pad = (n) => String(n).padStart(2, '0');

/** Toshkent bo'yicha {y, mo, d, h, mi} — barcha formatlash shu orqali */
const parts = (v) => {
  const d = toDate(v); if (!d) return null;
  const t = tz(d);
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
};

/** Toshkent kuni — "2026-08-25" (kunlarni solishtirish uchun) */
const dayKey = (v) => { const p = parts(v); return p ? `${p.y}-${pad(p.mo + 1)}-${pad(p.d)}` : ''; };

export const fmtDate = (v) => { const p = parts(v); return p ? `${p.d}-${MONTHS[p.mo]}, ${p.y}` : '—'; };
export const fmtShort = (v) => { const p = parts(v); return p ? `${pad(p.d)}.${pad(p.mo + 1)}.${p.y}` : '—'; };
export const fmtDateTime = (v) => { const p = parts(v); return p ? `${p.d}-${MONTHS[p.mo]}, ${pad(p.h)}:${pad(p.mi)}` : '—'; };
export const fmtTime = (v) => (v ? String(v).slice(0, 5) : '—');

/**
 * "20:15" — sana-vaqtdan faqat SOAT.
 *
 * `fmtTime` dan farqi bor: u TIME ustuni ("10:00:00") uchun, bu esa DATETIME
 * uchun va Toshkent kalendarida o'qiladi (`parts`), ya'ni brauzer zonasi
 * boshqa bo'lsa ham soat siljib ketmaydi.
 */
export const fmtHm = (v) => { const p = parts(v); return p ? `${pad(p.h)}:${pad(p.mi)}` : '—'; };

/** Ikki sana Toshkent bo'yicha bir kunmi */
export const isSameDay = (a, b) => !!a && !!b && dayKey(a) === dayKey(b);

export const relative = (v) => {
  const d = toDate(v); if (!d) return '—';
  const p = parts(d);
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'hozir';
  if (diff < 3600) return `${Math.floor(diff / 60)} daqiqa oldin`;
  const time = `${pad(p.h)}:${pad(p.mi)}`;
  if (dayKey(d) === dayKey(new Date())) return `bugun ${time}`;
  if (dayKey(d) === dayKey(new Date(Date.now() - 86400000))) return `kecha ${time}`;
  return fmtDateTime(d);
};

// Deadline'ni odam tiliga o'giradi: "Bugun 18:00", "2 kun kechikdi" va h.k.
export const deadlineInfo = (v, done = false) => {
  const d = toDate(v);
  if (!d) return { text: 'Muddatsiz', tone: 'muted', overdue: false };
  const now = new Date();
  // Kun farqi ham Toshkent kalendarida sanaladi — «bugun/ertaga» to'g'ri chiqishi uchun
  const midnight = (x) => { const k = parts(x); return Date.UTC(k.y, k.mo, k.d); };
  const days = Math.round((midnight(d) - midnight(now)) / 86400000);
  const p = parts(d);
  const time = `${pad(p.h)}:${pad(p.mi)}`;
  if (!done && d < now) {
    const late = Math.abs(days);
    return { text: late === 0 ? `Muddati o‘tdi (${time})` : `${late} kun kechikdi`, tone: 'danger', overdue: true };
  }
  if (days === 0) return { text: `Bugun ${time}`, tone: done ? 'muted' : 'warn', overdue: false };
  if (days === 1) return { text: `Ertaga ${time}`, tone: done ? 'muted' : 'warn', overdue: false };
  return { text: `${p.d}-${MONTHS[p.mo]}, ${time}`, tone: 'muted', overdue: false };
};

export const STATUS = {
  yangi: { label: 'Yangi', dot: 'bg-ink-400', chip: 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300', bar: 'from-ink-300 to-ink-400' },
  jarayonda: { label: 'Jarayonda', dot: 'bg-brand-500', chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300', bar: 'from-brand-400 to-brand-600' },
  tekshiruvda: { label: 'Tekshiruvda', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', bar: 'from-amber-400 to-amber-500' },
  bajarildi: { label: 'Bajarildi', dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', bar: 'from-emerald-400 to-emerald-500' },
};
export const STATUS_ORDER = ['yangi', 'jarayonda', 'tekshiruvda', 'bajarildi'];

export const PRIORITY = {
  past: { label: 'Past', chip: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300', dot: 'bg-sky-500' },
  orta: { label: 'O‘rta', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', dot: 'bg-amber-500' },
  muhim: { label: 'Muhim', chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', dot: 'bg-rose-500' },
};

export const USER_STATUS = {
  faol: { label: 'Faol', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  tatilda: { label: 'Ta’tilda', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  nofaol: { label: 'Nofaol', chip: 'bg-ink-100 text-ink-500 dark:bg-white/10 dark:text-ink-400' },
};

export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

// Ismdan barqaror rang — avatar placeholder'lari bir xil bo'lib qolmasligi uchun
const AV = ['from-brand-500 to-indigo-600', 'from-emerald-500 to-teal-600', 'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600', 'from-violet-500 to-purple-600', 'from-cyan-500 to-sky-600'];
export const avatarColor = (name = '') => {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AV[h % AV.length];
};

export const fileSize = (n) => {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB']; const i = Math.floor(Math.log(n) / Math.log(1024));
  return `${(n / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${u[i]}`;
};

export const greeting = () => {
  const h = parts(new Date()).h;
  if (h < 6) return 'Xayrli tun';
  if (h < 12) return 'Xayrli tong';
  if (h < 18) return 'Xayrli kun';
  return 'Xayrli kech';
};

export const todayLabel = () => {
  const t = tz(new Date());
  return `${WEEKDAYS[t.getUTCDay()]}, ${t.getUTCDate()}-${MONTHS[t.getUTCMonth()]}`;
};

/**
 * `<input type="datetime-local">` uchun qiymat — Toshkent vaqtida.
 * Formadan qaytgan matn serverga xuddi shundayligicha yuboriladi, ya'ni
 * foydalanuvchi yozgan soat aynan o'sha soat bo'lib saqlanadi.
 */
export const toLocalInput = (v) => {
  const p = parts(v); if (!p) return '';
  return `${p.y}-${pad(p.mo + 1)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
};

/** `<input type="date">` uchun bugungi sana — Toshkent kalendarida */
export const todayInput = () => {
  const p = parts(new Date());
  return `${p.y}-${pad(p.mo + 1)}-${pad(p.d)}`;
};

/** `<input type="time">` uchun hozirgi soat "HH:MM" — Toshkent vaqtida */
export const nowTimeInput = () => {
  const p = parts(new Date());
  return `${pad(p.h)}:${pad(p.mi)}`;
};

export const isImage = (mime = '') => /^image\//.test(mime);

/* ——— Maosh ——— */

export const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);

// 5000000 → "5 000 000"
export const fmtNum = (n) => (Number(n) || 0).toLocaleString('ru-RU').replace(/ /g, ' ');
export const fmtMoney = (n) => `${fmtNum(n)} so‘m`;

// "2026-08" → {year, month} ; noto'g'ri qiymatda joriy oy
export const parsePeriod = (p) => {
  const m = /^(\d{4})-(\d{2})$/.exec(String(p || ''));
  if (m) return { year: +m[1], month: +m[2] - 1 };
  const t = parts(new Date());
  return { year: t.y, month: t.mo };
};
export const toPeriod = (year, month) => {
  const d = new Date(year, month, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const thisPeriod = () => { const t = parts(new Date()); return toPeriod(t.y, t.mo); };
export const shiftPeriod = (p, delta) => { const { year, month } = parsePeriod(p); return toPeriod(year, month + delta); };

// "2026-08" → "Avgust 2026" ; short=true → "Avgust"
export const periodLabel = (p, short = false) => {
  const { year, month } = parsePeriod(p);
  return short ? cap(MONTHS[month]) : `${cap(MONTHS[month])} ${year}`;
};
export const periodShort = (p) => { const { year, month } = parsePeriod(p); return `${cap(MONTHS[month]).slice(0, 3)} ${String(year).slice(2)}`; };

// Oylik keyingi oyning belgilangan kunida beriladi: "2026-08" + 5 → "5-sentabr"
export const paydayLabel = (p, day = 5) => {
  const { year, month } = parsePeriod(p);
  const d = new Date(year, month + 1, Math.min(Math.max(day, 1), 31));
  return `${d.getDate()}-${MONTHS[d.getMonth()]}`;
};

/**
 * O'tgan oylardan qolgan summa (qoldiq) — server: `carryFor`, `lib/payroll.js`.
 * Musbat — xodimga hali berilmagan pul (bu oyga QO'SHILADI), manfiy — oylikdan
 * ortiqcha olingan (bu oydan AYIRILADI). Belgisi bilan yoziladi, shunda qaysi
 * tomonga ta'sir qilishi raqamning o'zidan ko'rinadi.
 */
export const carryLabel = (v) => (v < 0 ? 'Ortiqcha olingan' : 'O‘tgan oylardan qolgan');
export const fmtCarry = (v) => (v > 0 ? `+ ${fmtMoney(v)}` : v < 0 ? `− ${fmtMoney(-v)}` : fmtMoney(0));

export const SALARY_KIND = {
  avans: { label: 'Avans', short: 'Oldindan olingan', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', sign: -1 },
  tolov: { label: 'To‘lov', short: 'To‘langan', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', sign: -1 },
  bonus: { label: 'Bonus', short: 'Ustama', chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300', sign: 1 },
  jarima: { label: 'Jarima', short: 'Ushlanma', chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', sign: -1 },
};

/* ——— Chiqimlar ——— */

/**
 * Chiqim kategoriyasi ranglari.
 *
 * Kalitlar serverdagi `COLORS` (server/src/routes/expenses.js) bilan bir xil
 * bo'lishi kerak — yangi rang qo'shilsa ikkala joyga ham yoziladi. Noma'lum
 * rang kelsa `brand` ga tushadi, shuning uchun sahifa hech qachon buzilmaydi.
 *
 * Har bir rangda uchta ko'rinish bor: `chip` (belgi), `bar` (ustun gradienti)
 * va `dot` (nuqta) — ular kesim ro'yxati, grafik va ro'yxatda ishlatiladi.
 */
export const EXPENSE_COLORS = {
  brand: { label: 'Ko‘k', chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300', bar: 'from-brand-400 to-brand-600', dot: 'bg-brand-500' },
  emerald: { label: 'Yashil', chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', bar: 'from-emerald-400 to-emerald-600', dot: 'bg-emerald-500' },
  amber: { label: 'Sariq', chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', bar: 'from-amber-400 to-amber-600', dot: 'bg-amber-500' },
  rose: { label: 'Qizil', chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300', bar: 'from-rose-400 to-rose-600', dot: 'bg-rose-500' },
  violet: { label: 'Binafsha', chip: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', bar: 'from-violet-400 to-violet-600', dot: 'bg-violet-500' },
  cyan: { label: 'Moviy', chip: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300', bar: 'from-cyan-400 to-cyan-600', dot: 'bg-cyan-500' },
  orange: { label: 'To‘q sariq', chip: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300', bar: 'from-orange-400 to-orange-600', dot: 'bg-orange-500' },
  ink: { label: 'Kulrang', chip: 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300', bar: 'from-ink-300 to-ink-500', dot: 'bg-ink-400' },
};

export const expenseColor = (c) => EXPENSE_COLORS[c] || EXPENSE_COLORS.brand;

/* ——— Bo'limlar ——— */

/**
 * Xodimning bo'limlari — `[{id, name}]`. Server `departments` maydonida beradi.
 * Bir xodim bir vaqtda bir nechta bo'limda tura oladi.
 */
export const deptsOf = (u) => (Array.isArray(u?.departments) ? u.departments : []);

/** Bo'lim id'lari — huquq tekshiruvi uchun */
export const deptIdsOf = (u) => (Array.isArray(u?.department_ids)
  ? u.department_ids.map(Number)
  : deptsOf(u).map((d) => Number(d.id)));

/** Xodim shu boshliq boshqaradigan bo'limlardan birortasidami */
export const inLed = (u, led = []) => deptIdsOf(u).some((id) => led.includes(id));

/** Ro'yxatda ko'rsatish uchun tayyor matn: "Media, Marketing" */
export const deptLabel = (u) => u?.department_names || deptsOf(u).map((d) => d.name).join(', ') || '';

/**
 * Xodim RAHBARLIK qiladigan bo'limlar — `[{id, name}]`.
 *
 * `departments` — xodim A'ZO bo'lgan bo'limlar, `led` — u mas'ul qilinganlari.
 * Boshliq har doim o'z bo'limining a'zosi, shuning uchun `led` shu ro'yxat ichidan
 * ajratib olinadi. Bir odam bir nechta bo'limga rahbar bo'lishi mumkin.
 */
export const ledIdsOf = (u) => (Array.isArray(u?.led) ? u.led.map(Number) : []);

export const ledDepts = (u) => {
  const led = ledIdsOf(u);
  return led.length ? deptsOf(u).filter((d) => led.includes(Number(d.id))) : [];
};

/** "Marketing bo'limi, Media bo'limi" — rahbarlik qilinadigan bo'limlar nomi */
export const ledLabel = (u) => ledDepts(u).map((d) => d.name).join(', ');

/**
 * Foydalanuvchining tizimdagi o'rni — bitta joyda nomlanadi.
 * Boshliq uchun QAYSI bo'lim ekani ham aytiladi: «Marketing bo'limi boshlig'i».
 * Bo'lim nomi noma'lum bo'lsa (masalan ro'yxat hali yuklanmagan) — umumiy nom.
 */
export const roleLabel = (u) => {
  if (!u) return '—';
  if (u.role === 'admin') return 'Administrator';
  if (u.is_director) {
    const names = ledLabel(u);
    return names ? `${names} boshlig‘i` : 'Bo‘lim boshlig‘i';
  }
  return u.position || 'Xodim';
};

export const ROLE_CHIP = {
  admin: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
  director: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  xodim: 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300',
};
export const roleKey = (u) => (u?.role === 'admin' ? 'admin' : u?.is_director ? 'director' : 'xodim');

// E'lon manzili: bo'limsiz — butun kompaniya
export const annTarget = (a) => (a?.department_id ? a.department_name || 'Bo‘lim' : 'Butun kompaniya');

/**
 * Vazifa biriktirish mumkin bo'lgan xodimlar ro'yxati.
 * Admin — barcha faol xodim; bo'lim boshlig'i — faqat o'z bo'limi a'zolari (o'zi ham);
 * oddiy xodim — faqat O'ZI (u o'ziga vazifa qo'sha oladi, hamkasbiga yo'q).
 * Server ham shu chegarani qo'yadi — bu yerdagisi ro'yxatni toza ko'rsatish uchun.
 */
export const assignable = (list, { isAdmin, led = [], selfId = null }) => (list || []).filter((u) => {
  if (u.status === 'nofaol') return false;
  if (isAdmin) return true;
  // Boshliq emas — o'zidan boshqasiga vazifa bera olmaydi
  if (!led.length) return Number(u.id) === Number(selfId);
  // Boshliq adminni boshqarmaydi — a'zo bo'lsa ham ro'yxatga tushmaydi.
  // Xodim bir nechta bo'limda bo'lishi mumkin — bittasi boshliqniki bo'lsa kifoya.
  return u.role !== 'admin' && inLed(u, led);
});
