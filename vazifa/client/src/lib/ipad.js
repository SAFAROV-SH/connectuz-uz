/**
 * iPad do'koni — mijozdagi ro'yxatlar. Serverdagi `server/src/lib/ipad.js`
 * (`METHODS`, `EXPENSE_KINDS`) bilan bir xil bo'lishi SHART: yangi tur
 * qo'shilsa ikkala joyga ham yoziladi.
 */
import {
  Banknote, CreditCard, Landmark, Store, Car, Megaphone, UtensilsCrossed, Zap, Users, Package,
} from 'lucide-react';

/** Pul qayerga tushdi — kassa shu uch cho'ntakda yuritiladi */
export const IPAD_METHODS = {
  naqd: { label: 'Naqd', long: 'Naqd pul', icon: Banknote, tone: 'emerald',
    chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', dot: 'bg-emerald-500' },
  karta: { label: 'Karta', long: 'Plastik karta', icon: CreditCard, tone: 'brand',
    chip: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300', dot: 'bg-brand-500' },
  otkazma: { label: 'O‘tkazma', long: 'Perechisleniya', icon: Landmark, tone: 'violet',
    chip: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', dot: 'bg-violet-500' },
};
export const METHOD_KEYS = Object.keys(IPAD_METHODS);

/** Do'kon xarajati turlari — «Boshqa» da izoh majburiy (serverda ham) */
export const IPAD_EXPENSES = {
  ijara: { label: 'Ijara', hint: 'Do‘kon ijarasi', icon: Store, color: 'violet' },
  yol: { label: 'Yo‘l kira', hint: 'Taksi, yetkazib berish, benzin', icon: Car, color: 'brand' },
  reklama: { label: 'Reklama', hint: 'Target, bloger, banner', icon: Megaphone, color: 'rose' },
  obed: { label: 'Obed', hint: 'Tushlik va choy', icon: UtensilsCrossed, color: 'amber' },
  kommunal: { label: 'Kommunal', hint: 'Svet, internet, suv', icon: Zap, color: 'cyan' },
  maosh: { label: 'Sotuvchi haqi', hint: 'Do‘kon xodimiga to‘lov', icon: Users, color: 'emerald' },
  boshqa: { label: 'Boshqa', hint: 'Izohda yozing', icon: Package, color: 'ink' },
};
export const expenseKind = (k) => IPAD_EXPENSES[k] || IPAD_EXPENSES.boshqa;

/** Tez tanlash uchun xotira hajmlari */
export const STORAGES = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];

/** Sotuvdagi to'lovlar yig'indisi — sotilgan narx (serverdagi `PRICE` ning takrori) */
export const salePrice = (s) => (Number(s?.pay_naqd) || 0) + (Number(s?.pay_karta) || 0) + (Number(s?.pay_otkazma) || 0);

/** Qaysi usullar bilan to'langan — ro'yxatda chip qilib ko'rsatish uchun */
export const paidWith = (s) => METHOD_KEYS.filter((m) => Number(s?.[`pay_${m}`]) > 0);

/** Marja foizi — sof foyda / sotilgan narx */
export const marginOf = (profit, price) => (price > 0 ? Math.round((profit / price) * 1000) / 10 : 0);
