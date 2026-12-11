/**
 * Chap menyuning YAGONA konfiguratsiyasi.
 *
 * Yangi bo'lim qo'shish uchun shu massivga bitta qator yoziladi — nomi,
 * ikonkasi va izohi bir joyda turadi. Menyu bandlari komponent ichida
 * qo'lda yozilsa, nomni o'zgartirish uchun bir nechta faylni qidirish
 * kerak bo'lardi va bittasi albatta esdan chiqardi.
 *
 * Ishlamaydigan, "keyin qilamiz" degan bandlar ATAYLAB qo'shilmagan:
 * bosilganda hech narsa ochmaydigan menyu operatorni chalg'itadi va
 * panel tugallanmagandek ko'rinadi.
 */
import { faAddressBook, faBell, faCartPlus, faCommentDots, faComments, faSquarePollVertical, faTableColumns, faTruckFast } from '@fortawesome/free-solid-svg-icons';

export const MENU = [
  {
    key: 'crm',
    label: 'CRM',
    hint: 'Qo‘ng‘iroq taxtasi',
    icon: faTableColumns,
  },
  {
    key: 'tracking',
    label: 'Pochtalar',
    hint: 'BTS va UzPost jo‘natmalari',
    icon: faTruckFast,
  },
  {
    /**
     * ── BU BO'LIM JONLI DO'KONGA YOZADI ──────────────
     *
     * Yangi buyurtma ombor qoldig'ini kamaytiradi, promokodni yoqadi va
     * mijozga bildirishnoma yuboradi. Tartib foydalanuvchi talabi bilan
     * (2026-11-03): CRM → Pochtalar → Buyurtma yaratish → …
     */
    key: 'new-order',
    label: 'Buyurtma yaratish',
    hint: 'Telefon orqali qabul qilingan',
    icon: faCartPlus,
  },
  {
    key: 'support',
    label: 'Support',
    hint: 'Jonli chat: AI + operator',
    icon: faComments,
    // Bu bo'limda javob kutayotgan suhbatlar soni yon menyuda ko'rinadi.
    // Operator Support bo'limini ochmasdan turib yangi savol
    // kelganini bilishi kerak.
    badge: 'support',
  },
  {
    key: 'reminders',
    label: 'Eslatmalar',
    hint: 'Mijozlar bilan bog‘liq vazifalar',
    icon: faBell,
    // Menga tegishli (yoki biriktirilmagan) va muddati bugun / o'tib
    // ketgan eslatmalar soni — vazifa mas'ulga shu belgi orqali yetadi.
    badge: 'reminders',
  },
  {
    key: 'feedback',
    label: 'Mijozlar fikri',
    hint: 'Xariddan keyingi so‘rovnoma',
    icon: faSquarePollVertical,
    badge: 'feedback',
  },
  {
    key: 'comments',
    label: 'Izohlar',
    hint: 'Mahsulot izohlari: tasdiq va javob',
    icon: faCommentDots,
    // Tasdiq kutayotgan izohlar saytda KO'RINMAYDI — ular soni yon
    // menyuda turadi, aks holda mijoz izohi haftalab navbatda qolardi
    // (bazada 2026-09-06 dan beri kutayotgan izoh bor edi).
    badge: 'comments',
  },
  {
    key: 'partners',
    label: 'Hamkorlar',
    hint: 'Kontaktlar, filiallar va qoidalar',
    icon: faAddressBook,
  },
];

/** Panel ochilganda tanlangan bo'lim. */
export const DEFAULT_MENU = 'crm';
