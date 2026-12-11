/* ══════════════════════════════════════════════════════════════
   Formatlash — server bilan BIR XIL qoidalar.

   Narx va rasm manzili ikki joyda hisoblanadi: serverda (ro'yxat
   birinchi marta kelganda) va shu yerda (JS filtr/qidiruvdan
   keyin). Qoidalar mos bo'lishi shart, aks holda bitta mahsulot
   ikki xil narx ko'rsatib qoladi.
   ══════════════════════════════════════════════════════════════ */

export const PLACEHOLDER = 'https://placehold.co/300x375/e2e8f0/94a3b8?text=Rasm';

/** Valyutasiga qarab narx: USD → $1,200 | UZS → 1 200 000 so'm */
export function fmtPrice(n, currency = 'USD') {
  const num = Number(n) || 0;
  if (String(currency).toUpperCase() === 'UZS') {
    return `${num.toLocaleString('en-US', { maximumFractionDigits: 0 }).replace(/,/g, ' ')} so'm`;
  }
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** { USD: 1310, UZS: 4747 } → "$1,310 + 4 747 so'm" */
export function fmtTotals(totals) {
  const parts = Object.entries(totals ?? {})
    .filter(([, sum]) => Number(sum))
    .map(([cur, sum]) => fmtPrice(sum, cur));
  return parts.length ? parts.join(' + ') : fmtPrice(0, 'USD');
}

/** Bitta rasm manzilini kichik nusxaga o'girish */
export function thumb(url, w = 400) {
  if (!url) return PLACEHOLDER;
  const i = String(url).indexOf('/uploads/');
  if (i === -1) return url;

  const rel = String(url).slice(i + 9).replace(/\.(jpe?g|png|webp|gif)$/i, '');
  if (!rel || rel.includes('..')) return url;
  return `/bot/thumb/${w}/${rel}.webp`;
}

/** To'liq o'lchamdagi rasmlar (mahsulot galereyasi uchun) */
export function images(p) {
  const imgs = Array.isArray(p?.images) ? p.images.slice() : [];
  if (!imgs.length && p?.image) imgs.push(p.image);
  return imgs.length ? imgs : [PLACEHOLDER];
}

/**
 * Ro'yxatlar uchun kichiklashtirilgan rasmlar.
 * Server tayyor `thumbs` beradi; bermagan bo'lsa manzildan yasaymiz.
 */
export function thumbs(p, w = 400) {
  if (Array.isArray(p?.thumbs) && p.thumbs.length) return p.thumbs;
  return images(p).map((u) => thumb(u, w));
}

/** Rasm yuklanmasa o'rniga kulrang plashka */
export function onImgError(e, src = PLACEHOLDER) {
  if (e.currentTarget.src !== src) e.currentTarget.src = src;
}

/** MySQL sanasi ("2026-09-01 11:20:00") — brauzer tushunadigan holga */
export function parseDate(v) {
  return new Date(String(v ?? '').replace(' ', 'T'));
}

/** "d.m.Y H:i" */
export function fmtDateTime(v) {
  const d = parseDate(v);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "d.m.Y" */
export function fmtDate(v) {
  const d = parseDate(v);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** "2 soat oldin", "Kecha", "01.09.2026" */
export function timeAgo(v) {
  const then = parseDate(v);
  if (Number.isNaN(then.getTime())) return '';

  const mins = Math.max(0, Math.floor((Date.now() - then.getTime()) / 60000));
  if (mins < 60) return `${mins} daqiqa oldin`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} soat oldin`;

  const days = Math.floor(hours / 24);
  if (days === 1) return 'Kecha';
  if (days < 7)  return `${days} kun oldin`;
  return fmtDate(v);
}

/** +998 dan keyingi qismni "95 975 20 08" ko'rinishida yozadi */
export function fmtPhoneInput(value) {
  const v = String(value).replace(/\D/g, '').slice(0, 9);
  if (v.length > 7) return `${v.slice(0, 2)} ${v.slice(2, 5)} ${v.slice(5, 7)} ${v.slice(7)}`;
  if (v.length > 5) return `${v.slice(0, 2)} ${v.slice(2, 5)} ${v.slice(5)}`;
  if (v.length > 2) return `${v.slice(0, 2)} ${v.slice(2)}`;
  return v;
}
