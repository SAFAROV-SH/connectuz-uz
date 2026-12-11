/**
 * Matn ko'rinishiga keltirish.
 *
 * Hammasi shu yerda: bir joyda "18.09.2026", boshqasida "2026-09-18"
 * chiqib qolmasin.
 */

/**
 * Summa: `573 000 so'm`.
 *
 * Ajratuvchi sifatida ODATDAGI probel emas, uzilmaydigan probel ( )
 * ishlatiladi — aks holda tor ekranda summa "573" va "000 so'm" bo'lib
 * ikki qatorga bo'linib ketardi.
 */
export const money = (n) => {
  const son = Number(n) || 0;
  return `${son.toLocaleString('uz-UZ').replace(/\s/g, ' ')} so'm`;
};

/** Faqat son: `573 000`. */
export const number = (n) => (Number(n) || 0).toLocaleString('uz-UZ').replace(/\s/g, ' ');

const p2 = (n) => String(n).padStart(2, '0');

/** To'liq sana-vaqt: `18.09.2026 14:32`. */
export function dateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/**
 * Nisbiy vaqt: `2 soat oldin`.
 *
 * Operator uchun "qancha vaqt o'tgani" aniq soatdan muhimroq: navbatda
 * uzoq turgan kartani darhol ko'rish kerak. Shuning uchun ikkalasi ham
 * ko'rsatiladi — aniq sana va yonida nisbiy vaqt.
 */
export function relative(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';

  const sek = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sek < 0) return 'hozir';
  if (sek < 60) return 'hozirgina';

  const daq = Math.floor(sek / 60);
  if (daq < 60) return `${daq} daqiqa oldin`;

  const soat = Math.floor(daq / 60);
  if (soat < 24) return `${soat} soat oldin`;

  const kun = Math.floor(soat / 24);
  if (kun < 30) return `${kun} kun oldin`;

  const oy = Math.floor(kun / 30);
  if (oy < 12) return `${oy} oy oldin`;
  return `${Math.floor(oy / 12)} yil oldin`;
}

/**
 * Kelajakdagi vaqtgacha qancha qolgani: `1 soat 12 daqiqadan keyin`.
 *
 * ── NEGA ALOHIDA, `relative` DAN FOYDALANMAY ─────────────────────
 *
 * `relative` o'tmish uchun yozilgan va u daqiqalarni tashlab yuboradi
 * ("1 soat oldin"). Qo'ng'iroq rejasida esa aynan daqiqalar muhim:
 * "1 soatdan keyin" deb turgan karta 59 daqiqa ham, 1 daqiqa ham
 * bo'lishi mumkin edi va operator qaysi biriga tayyorlanishini
 * bilmasdi.
 *
 * Vaqt o'tib ketgan bo'lsa qancha KECHIKKANI qaytadi — navbatning
 * boshidagi karta qanchalik kutib qolganini ko'rsatish uchun.
 */
export function countdown(value, hozir = Date.now()) {
  if (!value) return null;
  const t = new Date(value).getTime();
  if (!Number.isFinite(t)) return null;

  const kechikdi = t <= hozir;
  const daq = Math.max(1, Math.round(Math.abs(t - hozir) / 60000));

  const matn = daq < 60
    ? `${daq} daqiqa`
    : daq < 60 * 24
      // Soat va daqiqa birga: "2 soat" deb yaxlitlash 2:59 ni ham,
      // 2:01 ni ham bir xil ko'rsatardi.
      ? `${Math.floor(daq / 60)} soat${daq % 60 ? ` ${daq % 60} daqiqa` : ''}`
      : `${Math.floor(daq / (60 * 24))} kun`;

  return {
    kechikdi,
    matn: kechikdi ? `${matn} kechikdi` : `${matn}dan keyin`,
    qisqa: matn,
  };
}

/** `Yaratildi: 18.09.2026 14:32 · 2 soat oldin` */
export const stamp = (label, value) => `${label}: ${dateTime(value)} · ${relative(value)}`;

/**
 * Telefon: `+998 90 123 45 67`.
 *
 * Bazada raqam ikki xil yozilgan — probelli ham, probelsiz ham. Operator
 * uni ko'z bilan o'qiydi va telefonga teradi, shuning uchun ko'rinish
 * bir xil bo'lishi kerak.
 */
export function phone(raw) {
  if (!raw) return '';
  const s = String(raw).replace(/[^\d+]/g, '');
  const m = s.match(/^\+?998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  if (!m) return String(raw);
  return `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}`;
}

/** `tel:` havolasi uchun — faqat raqam va `+`. */
export const telHref = (raw) => `tel:${String(raw || '').replace(/[^\d+]/g, '')}`;

/** Mijoz ismi: qabul qiluvchi bo'lsa u ustun — qo'ng'iroq aynan unga ketadi. */
export function customerName(order) {
  if (order.recipientName) return order.recipientName;
  const u = order.user;
  const ism = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
  return ism || 'Ism ko‘rsatilmagan';
}

/** Mijoz telefoni: qabul qiluvchi raqami ustun. */
export const customerPhone = (order) => order.recipientPhone || order.user?.phoneNumber || '';

/** Kartadagi dona soni. */
export const totalCount = (order) =>
  (order.products || []).reduce((s, p) => s + (Number(p.count) || 0), 0);
