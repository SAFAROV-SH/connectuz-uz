/**
 * Kuryer balansi — nomlanish va yordamchilar. BITTA joyda.
 *
 * Bu ro'yxat serverdagi `KINDS` (`server/src/lib/courier.js`) bilan bir xil
 * bo'lishi SHART: yangi tur qo'shilsa ikkala joyga ham yoziladi. Noma'lum tur
 * kelsa `xarajat` ga tushadi, shuning uchun sahifa hech qachon buzilmaydi.
 *
 * `sign` — balansga ta'siri (+1 oshiradi, −1 kamaytiradi). Server bilan bir xil
 * qoidaning mijozdagi takrori: ro'yxatda «+» yoki «−» chiziladi va ko'z bilan
 * ham darhol ko'rinadi.
 *
 * `self` — kuryer o'zi yoza oladimi (server: `isSelfKind`). Balans berishdan
 * boshqasining hammasi ochiq.
 *
 * `action` — TUGMA matni. `label` dan ataylab ajratilgan: tarixdagi qator
 * «Xarajat» degan ot bilan yozilishi kerak, tugma esa amalni aytadi —
 * «Pulni ishlatish». Ikkalasi bitta matn bo'lsa biri albatta g'alati chiqadi.
 *
 * `unit` — SONI shu so'z bilan o'qiladi: «7 ta tezkor zakaz».
 */

import {
  HandCoins, ShoppingCart, ArrowDownToLine, Undo2, CreditCard, Banknote, Building2, Receipt,
} from 'lucide-react';
import { EXPENSE_COLORS } from './utils.js';

export const COURIER_KINDS = {
  berildi: {
    label: 'Balans berildi', short: 'Berildi', action: 'Balans berish',
    sign: +1, lead: true, self: false, icon: HandCoins,
    hint: 'Buxgalteriya kuryerga pul berdi', unit: 'ta berish',
    chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    dot: 'bg-emerald-500', bar: 'from-emerald-400 to-emerald-600', text: 'text-emerald-600 dark:text-emerald-400',
  },
  xarajat: {
    label: 'Xarajat', short: 'Xarajat', action: 'Pulni ishlatish',
    sign: -1, lead: false, self: true, icon: ShoppingCart,
    hint: 'Hamkorga to‘landi yoki boshqa xarajatga ketdi', unit: 'ta xarajat',
    chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    dot: 'bg-rose-500', bar: 'from-rose-400 to-rose-600', text: 'text-rose-600 dark:text-rose-400',
  },
  tushum: {
    label: 'Tezkor zakaz tushumi', short: 'Tushum', action: 'Zakaz tushumi',
    sign: +1, lead: false, self: true, icon: ArrowDownToLine,
    hint: 'Mijozdan olingan pul kuryer qo‘lida qoldi', unit: 'ta tezkor zakaz',
    chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
    dot: 'bg-brand-500', bar: 'from-brand-400 to-brand-600', text: 'text-brand-600 dark:text-brand-400',
  },
  qaytardi: {
    label: 'Buxgalteriyaga topshirildi', short: 'Topshirdi', action: 'Pulni topshirish',
    sign: -1, lead: true, self: true, icon: Undo2,
    hint: 'Kuryer pulni buxgalteriyaga qaytardi', unit: 'ta topshirish',
    chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    dot: 'bg-amber-500', bar: 'from-amber-400 to-amber-600', text: 'text-amber-600 dark:text-amber-400',
  },
};

/** Hisobotlarda va tanlovlarda shu tartibda ko'rsatiladi */
export const KIND_ORDER = ['berildi', 'xarajat', 'tushum', 'qaytardi'];

export const kindOf = (k) => COURIER_KINDS[k] || COURIER_KINDS.xarajat;

/** Kuryer o'zi yoza oladigan turlar — server bilan bir xil qoida (`isSelfKind`) */
export const isSelfKind = (k) => Boolean(COURIER_KINDS[k]?.self);

/**
 * XARAJAT IKKI XIL — server bilan bir xil ro'yxat (`EXPENSE_TARGETS`,
 * `server/src/lib/courier.js`):
 *
 *   hamkor — hamkorga to'lov; hamkor ro'yxatdan tanlanadi, izoh ixtiyoriy;
 *   boshqa — ro'yxatdan tashqari xarajat (yo'l kirasi, kutilmagan xarid…);
 *            hamkor yo'q, shuning uchun izoh MAJBURIY (server: `noteRequired`).
 *
 * Turi alohida saqlanmaydi — `partner_id` dan chiqadi (`targetOf`).
 * `unit` — soni shu so'z bilan o'qiladi, `countLabel` dagi kabi.
 */
export const EXPENSE_TARGETS = {
  hamkor: {
    label: 'Hamkorlarga', short: 'Hamkorga', row: 'Hamkorga to‘lov', icon: Building2,
    hint: 'Ro‘yxatdagi hamkorga to‘landi', unit: 'ta to‘lov',
    chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    dot: 'bg-rose-500', bar: 'from-rose-400 to-rose-600',
  },
  boshqa: {
    label: 'Boshqa xarajatlar', short: 'Boshqa xarajat', row: 'Boshqa xarajat', icon: Receipt,
    hint: 'Yo‘l kirasi, ro‘yxatda yo‘q do‘kon va h.k.', unit: 'ta xarajat',
    chip: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
    dot: 'bg-violet-500', bar: 'from-violet-400 to-violet-600',
  },
};

export const TARGET_ORDER = ['hamkor', 'boshqa'];

/** Xarajat yozuvi qaysi bo'lakka tushadi — hamkori bor bo'lsa `hamkor` */
export const targetOf = (e) => (e?.partner_id ? 'hamkor' : 'boshqa');

/**
 * «7 ta tezkor zakaz» — harakatlar SONI.
 *
 * Nol bo'lsa ham YOZILADI. Ilgari o'sha joyda turning izohi turardi va sanoq
 * umuman ko'rinmasdi — kuryer nol zakaz bilan «sanoq yo'q» ni farqlay olmasdi.
 * «0 ta tezkor zakaz» degan qator esa savolga to'g'ridan-to'g'ri javob beradi.
 */
export const countLabel = (kind, n) =>
  `${Number(n) || 0} ${(EXPENSE_TARGETS[kind] || kindOf(kind)).unit}`;

/**
 * TEZKOR ZAKAZLAR SANOG'INING oraliqlari — server bilan bir xil ro'yxat
 * (`ORDER_RANGES`, `server/src/lib/courier.js`).
 *
 * `umumiy` ataylab oxirida va u DAVRSIZ: balans kabi butun tarix bo'yicha
 * sanaladi, oy tanlagich unga ta'sir qilmaydi. Qolgan uchtasi hamkorlar
 * kesimidagi oraliqlar bilan aynan bir xil kunga tayanadi.
 */
export const ORDER_RANGES = [
  { key: 'kun', label: 'Kunlik', empty: 'Bu kuni tezkor zakaz bo‘lmagan' },
  { key: 'hafta', label: 'Haftalik', empty: 'Bu haftada tezkor zakaz bo‘lmagan' },
  { key: 'oy', label: 'Oylik', empty: 'Bu oyda tezkor zakaz bo‘lmagan' },
  { key: 'umumiy', label: 'Umumiy', empty: 'Hali tezkor zakaz yozilmagan' },
];

export const emptyOrders = () =>
  Object.fromEntries(ORDER_RANGES.map((r) => [r.key, { count: 0, total: 0 }]));

/** Sanoq javobda bo'lmasa ham sahifa buzilmasin — bo'sh qiymat qaytadi */
export const orderStat = (orders, range) => orders?.[range] || { count: 0, total: 0 };

/**
 * Ikki cho'ntak. Ular ATAYLAB alohida sanaladi: naqd pulni qo'lma-qo'l olish
 * kerak, kartadagisini esa o'tkazma bilan yopish kerak — bitta raqamga qo'shib
 * yuborilsa, buxgalter kuryerdan nima olishi kerakligini bilmay qoladi.
 */
export const METHODS = {
  karta: {
    label: 'Kartada', short: 'Karta', icon: CreditCard,
    chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300',
    dot: 'bg-brand-500', bar: 'from-brand-400 to-brand-600',
  },
  naqd: {
    label: 'Naqt pul', short: 'Naqd', icon: Banknote,
    chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    dot: 'bg-amber-500', bar: 'from-amber-400 to-amber-600',
  },
};

export const METHOD_ORDER = ['karta', 'naqd'];
export const methodOf = (m) => METHODS[m] || METHODS.naqd;

/** Hamkor rangi — chiqimlar palitrasi bilan bir xil */
export const partnerColor = (c) => EXPENSE_COLORS[c] || EXPENSE_COLORS.brand;

/** Yozuvning balansga ta'siri — ishorasi bilan */
export const signedAmount = (e) => kindOf(e?.kind).sign * (Number(e?.amount) || 0);

/** Mahsulotlar bo'yicha jami: Σ (soni × narxi) — server bilan bir xil formula */
export const itemsTotal = (items = []) =>
  items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);

/**
 * Balans manfiy bo'lishi MUMKIN va bu xato emas: kuryer o'z pulidan sarflagan
 * bo'lsa, kompaniya unga qarzdor bo'ladi. Shuning uchun raqam ko'k/qizil emas,
 * ma'nosi bilan tushuntiriladi.
 */
export const balanceTone = (v) => {
  if (v > 0) return { tone: 'emerald', label: 'Kuryer qo‘lida' };
  if (v < 0) return { tone: 'rose', label: 'Kompaniya qarzdor' };
  return { tone: 'ink', label: 'Hisob yopiq' };
};
