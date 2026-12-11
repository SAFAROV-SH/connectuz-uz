/**
 * Eslatmalar uchun vaqt yordamchilari va ranglar.
 *
 * Hamma hisob BRAUZERNING MAHALLIY vaqtida (operatorlar Toshkentda):
 * «Bugun», «Ertaga» chegarasi mahalliy yarim tundan. `new Date(y, m, d)`
 * — mahalliy; `new Date('2026-11-04')` esa UTC bo'lardi (README §10).
 */
export const BRAND = 'oklch(0.52 0.13 256)';
export const OK = 'oklch(0.55 0.13 155)';
export const WARN = 'oklch(0.62 0.15 70)';
export const BAD = 'oklch(0.55 0.19 25)';
export const soft = (c, p = 12) => `color-mix(in oklch, ${c} ${p}%, transparent)`;

const OYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const KUNLAR = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const p2 = (n) => String(n).padStart(2, '0');

const kunBoshi = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const kunFarqi = (t, now) => Math.round((kunBoshi(t) - kunBoshi(now)) / 86400e3);
const soat = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

/** Sana: «4-noyabr». */
export const sana = (d) => `${d.getDate()}-${OYLAR[d.getMonth()]}`;

/** Muddat yozuvi: «11:00», «Ertaga, 09:00», «Juma, 10:00», «12-noyabr, 09:00». */
export function whenLabel(iso, now = Date.now()) {
  const d = new Date(iso);
  const k = kunFarqi(d.getTime(), now);
  if (k === 0) return soat(d);
  if (k === 1) return `Ertaga, ${soat(d)}`;
  if (k === -1) return `Kecha, ${soat(d)}`;
  if (k > 1 && k < 7) return `${KUNLAR[d.getDay()]}, ${soat(d)}`;
  return `${sana(d)}, ${soat(d)}`;
}

/** To'liq: «4-noyabr, 09:00» (+ yil, agar boshqa yil bo'lsa). */
export function fullWhen(iso) {
  const d = new Date(iso);
  const yil = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  return `${sana(d)}${yil}, ${soat(d)}`;
}

/** Kechikish matni: «1 soat kechikdi», «2 kun kechikdi». */
export function lateText(iso, now = Date.now()) {
  const daq = Math.max(1, Math.round((now - Date.parse(iso)) / 60000));
  if (daq < 60) return `${daq} daqiqa kechikdi`;
  if (daq < 1440) return `${Math.floor(daq / 60)} soat kechikdi`;
  return `${Math.floor(daq / 1440)} kun kechikdi`;
}

/** Ro'yxat guruhi: late | today | next. */
export function groupOf(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (t < now) return 'late';
  return kunFarqi(t, now) === 0 ? 'today' : 'next';
}

export const GROUPS = [
  { key: 'late', label: 'Kechikkan', color: BAD },
  { key: 'today', label: 'Bugun', color: BRAND },
  { key: 'next', label: 'Keyingi', color: 'var(--text-dim)' },
];

const at = (base, dayPlus, h, m = 0) => {
  const d = new Date(base);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayPlus, h, m);
};

/** Kelasi dushanba 09:00 (bugun dushanba bo'lsa — bir haftadan keyin). */
const nextMonday = (now) => {
  const d = new Date(now);
  const plus = ((8 - d.getDay()) % 7) || 7;
  return at(now, plus, 9);
};

/** Yaxlit vaqt: 1 soatdan keyin → keyingi 15 daqiqaga yaxlitlanadi. */
const keyin = (now, ms) => {
  const t = now + ms;
  return new Date(Math.ceil(t / 900e3) * 900e3);
};

/** Tezkor tanlovlar — forma va «Keyinga surish» uchun. */
export function quickTimes(now = Date.now()) {
  const list = [
    { key: 'h1', label: '1 soatdan keyin', at: keyin(now, 3600e3) },
    { key: 'h3', label: '3 soatdan keyin', at: keyin(now, 3 * 3600e3) },
  ];
  const kech = at(now, 0, 17);
  if (kech.getTime() - now > 3600e3) list.push({ key: 'today17', label: 'Bugun 17:00', at: kech });
  list.push(
    { key: 'tomorrow9', label: 'Ertaga 09:00', at: at(now, 1, 9) },
    { key: 'tomorrow14', label: 'Ertaga 14:00', at: at(now, 1, 14) },
  );
  const dush = nextMonday(now);
  if (kunFarqi(dush.getTime(), now) > 1) list.push({ key: 'monday', label: 'Dushanba 09:00', at: dush });
  return list;
}

/** `<input type="datetime-local">` qiymati (mahalliy) ↔ ISO. */
export const toInput = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}T${p2(x.getHours())}:${p2(x.getMinutes())}`;
};
export const fromInput = (v) => {
  if (!v) return null;
  const d = new Date(v);            // `YYYY-MM-DDTHH:mm` — brauzer mahalliy deb o'qiydi
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function initials(name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean);
  return p.length ? (p[0][0] + (p[1]?.[0] || '')).toUpperCase() : '?';
}
