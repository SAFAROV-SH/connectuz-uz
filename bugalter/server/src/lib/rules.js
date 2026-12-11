/**
 * HISOB QOIDALARI — TZ 4- va 5-bo'limlari. Faqat sof funksiyalar: bazaga
 * tegmaydi, shuning uchun qabul sinovlari (test/rules.test.js) to'g'ridan-to'g'ri
 * shu fayl ustida ishlaydi.
 *
 * PUL — har doim butun so'm (Number, butun). Float bilan hisoblanmaydi:
 * foiz stavkalari "bazis punkt"da saqlanadi (2% = 200 bp) va natija
 * `Math.round` bilan yaxlitlanadi — yaxlitlash qoidasi provayder bo'yicha
 * sozlamada (`rounding`).
 */

/** Sukut sozlamalari. Bazadagi `settings` jadvali ularni ustidan yozadi. */
export const DEFAULT_SETTINGS = {
  // TZ 4: yetkazish tariflari. `free` — bepul chegara (qat'iy ">"), null — chegara yo'q.
  tariffs: {
    tezkor: { label: 'Tezkor Toshkent', fee: 35000, free: null },
    uzpost_pickup: { label: 'UzPost punkt', fee: 15000, free: 70000 },
    uzpost_home: { label: 'UzPost uygacha', fee: 29000, free: null },
    bts_pickup: { label: 'BTS punkt', fee: 29000, free: 200000 },
    bts_home: { label: 'BTS uygacha', fee: 48000, free: null },
  },
  // Bepul chegara qaysi summadan solishtiriladi: chegirmagacha ('total') yoki
  // chegirmadan keyin ('after_discount'). TZ: ishga tushirishdan oldin tasdiqlanadi.
  free_threshold_base: 'total',
  min_order: 5000,
  // TZ 5: komissiyalar (bazis punktda). Click / UzPost EKOM / BTS EKOM bitta
  // to'lovga birgalikda qo'shilmaydi — to'lov provayderiga qarab BITTASI tanlanadi.
  fees: {
    click: { label: 'Click', bp: 200 },
    uzpost: { label: 'UzPost EKOM', bp: 200 },
    bts: { label: 'BTS EKOM', bp: 300 },
    bank: { label: 'Aloqabank', bp: 100 },
  },
  // Aloqabank 1% QAYSI operatsiyaga tegishli — aniqlashtirilguncha hech biriga
  // qo'llanmaydi ('none'). Variantlar: 'none' | 'click' | 'ekom' | 'all'.
  bank_fee_applies: 'none',
  // Soliq 1%: baza aniqlashtirilguncha hisoblanmaydi ('none').
  // 'sales' — mahsulot savdosi (P), 'sales_delivery' — P + D.
  tax: { bp: 100, base: 'none' },
  rounding: 'round',
  // Q — bitta buyurtma qadog'i (so'm). Mongo app_settings: finance.packaging.cost
  packaging_cost: 3000,
  // Tezkor yetkazishning haqiqiy xarajati (A). Kuryer ish haqi va kuryer
  // sarflari umumiy xarajatda turadi, shuning uchun sukut 0 — ikki marta
  // ayirilmasin. Boshqacha kelishilsa shu yerda summa qo'yiladi.
  tezkor_cost: 0,
  // Manbasi ko'rsatilmagan vazifa yozuvlari qaysi hisobga tushsin. null —
  // "Tekshirish kerak" (suspense) ga tushadi.
  default_accounts: { courier: null, expense: null, salary: null },
  // Komissiya API narxi ICHIDAmi (TZ 8). true bo'lsa alohida ayirilmaydi.
  commission_in_api_cost: { uzpost: false, bts: false },
};

const ROUND = { round: Math.round, floor: Math.floor, ceil: Math.ceil };

/** Butun so'mga keltirish (manfiy bo'lishi mumkin) */
export const int = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
};

/** base × bp / 10000, provayder yaxlitlash qoidasi bilan */
export const feeOf = (base, bp, rounding = 'round') => {
  const b = int(base); const r = int(bp);
  if (!b || !r) return 0;
  return (ROUND[rounding] || Math.round)((b * r) / 10000);
};

/** Mongo deliveryType + pickupType → tarif kaliti */
export const serviceOf = (deliveryType, pickupType) => {
  if (deliveryType === 'tezkor') return 'tezkor';
  if (deliveryType === 'uzpost' || deliveryType === 'bts') {
    return `${deliveryType}_${pickupType === 'home' ? 'home' : 'pickup'}`;
  }
  return null;
};

/**
 * Tarif bo'yicha kutilgan mijoz dostavkasi. "Oshsa" qoidasi qat'iy ">":
 * aynan 70 000 yoki 200 000 ga yetishning o'zi bepul emas.
 */
export const expectedDelivery = (service, productsAmount, tariffs = DEFAULT_SETTINGS.tariffs) => {
  const t = tariffs?.[service];
  if (!t) return null;
  if (t.free !== null && t.free !== undefined && int(productsAmount) > int(t.free)) return 0;
  return int(t.fee);
};

/**
 * Dostavka farqi. D — mijozdan olingan, A — API'dan kelgan haqiqiy xarajat.
 * A null bo'lsa natija ham null: 0 bilan almashtirish TAQIQLANGAN.
 */
export const deliveryDiff = (D, A) => {
  if (A === null || A === undefined) {
    return { pending: true, covered: null, excess: null, result: null };
  }
  const d = int(D); const a = int(A);
  return { pending: false, covered: Math.max(a - d, 0), excess: Math.max(d - a, 0), result: d - a };
};

/**
 * To'lov qaysi komissiya qoidasiga tushadi. Bitta to'lovga faqat BITTA qoida:
 *   click             → 'click'
 *   naqd + uzpost/bts → 'uzpost' | 'bts' (EKOM — mijoz pochtada to'laydi)
 *   naqd + tezkor     → null (kuryer naqd oldi, komissiya yo'q)
 */
export const feeRuleOf = (provider, deliveryType) => {
  if (provider === 'click') return 'click';
  if (provider === 'cash' && (deliveryType === 'uzpost' || deliveryType === 'bts')) return deliveryType;
  return null;
};

/** Aloqabank 1% shu to'lovga tegishlimi */
export const bankFeeApplies = (rule, setting) => {
  if (!rule || !setting || setting === 'none') return false;
  if (setting === 'all') return true;
  if (setting === 'click') return rule === 'click';
  if (setting === 'ekom') return rule === 'uzpost' || rule === 'bts';
  return false;
};

/**
 * To'lov ushlanmalari: { rule, fee, bank, net }.
 * `settings.fees[rule].bp` dan hisoblanadi; tasdiqlangan haqiqiy summa
 * (`actualFee`) berilsa — o'sha ishlatiladi (TZ 5).
 */
export const paymentCharges = ({ provider, deliveryType, gross, actualFee = null }, s = DEFAULT_SETTINGS) => {
  const rule = feeRuleOf(provider, deliveryType);
  const g = int(gross);
  let fee = 0;
  if (rule) {
    const inApi = (rule === 'uzpost' || rule === 'bts') && s.commission_in_api_cost?.[rule];
    fee = inApi ? 0 : (actualFee !== null && actualFee !== undefined ? int(actualFee) : feeOf(g, s.fees?.[rule]?.bp, s.rounding));
  }
  const bank = bankFeeApplies(rule, s.bank_fee_applies) ? feeOf(g, s.fees?.bank?.bp, s.rounding) : 0;
  return { rule, gross: g, fee, bank, net: g - fee - bank };
};

/** Soliq bazasi bo'yicha hisoblangan soliq (baza 'none' bo'lsa 0) */
export const taxOf = ({ P, D }, s = DEFAULT_SETTINGS) => {
  const base = s.tax?.base;
  if (base === 'sales') return feeOf(P, s.tax.bp, s.rounding);
  if (base === 'sales_delivery') return feeOf(int(P) + int(D), s.tax.bp, s.rounding);
  return 0;
};

/**
 * Buyurtmadan qolgan summa = P − T + D − A − C − B − Q (− soliq, agar
 * buyurtma kesimida taqsimlansa). T yoki A noma'lum (null) bo'lsa natija
 * VAQTINCHALIK: `final: false` va yetishmayotganlar ro'yxati qaytadi;
 * noma'lum qiymat 0 deb olinmaydi — `value` faqat ma'lum qismlardan.
 */
export const orderResult = ({ P, T, D, A, C = 0, B = 0, Q = 0, tax = 0 }) => {
  const missing = [];
  if (T === null || T === undefined) missing.push('tannarx');
  if (A === null || A === undefined) missing.push('dostavka');
  const value = int(P) - int(T ?? 0) + int(D) - int(A ?? 0) - int(C) - int(B) - int(Q) - int(tax);
  return { value: missing.length ? null : value, partial: value, final: missing.length === 0, missing };
};

/** Sozlamalarni sukut bilan birlashtirish (bir daraja chuqur) */
export const mergeSettings = (stored = {}) => {
  const out = structuredClone(DEFAULT_SETTINGS);
  for (const [k, v] of Object.entries(stored || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') {
      out[k] = { ...out[k], ...v };
      if (k === 'tariffs' || k === 'fees') {
        for (const [kk, vv] of Object.entries(v)) out[k][kk] = { ...(DEFAULT_SETTINGS[k][kk] || {}), ...vv };
      }
    } else out[k] = v;
  }
  return out;
};
