// Kalit so'z promptlari — kategoriya bo'yicha, diskda saqlanadi.
//
// Mexanizm `src/promptStore.js` da (nega saqlanadi, kategoriya bo'yicha
// qanday tanlanadi). Bu yerda faqat SHU bo'limga tegishli namuna turadi.
import { createPromptStore } from './promptStore.js';

/**
 * Boshlang'ich namuna.
 *
 * Ataylab TO'LIQ EMAS — bu foydalanuvchi yozadigan promptning shakli, mazmuni
 * emas. Uni o'zgartirish kutiladi.
 */
export const SAMPLE_PROMPT = `Sen telefon zaryadlash kabellariga qidiruv kalit so'zlarini yozayapsan.

Xaridor qanday so'z bilan qidirishini o'yla: ulagich turi, uzunligi, quvvati,
brendi va oddiy so'zlashuv nomlari.

Taxminan bunaqa yoz:
type-c kabel, type-c to type-c kabel, zaryadlash kabeli, tez zaryadlash kabeli,
usb kabel, telefon kabeli, 1 metr kabel, 60w kabel

Qisqartma va xalq tilidagi nomlarni ham qo'sh (masalan "shnur", "provod").
Ma'nosiz bo'laklarni yozma: "3", "0", "c", "va", "uchun".`;

const store = createPromptStore('keyword-prompts.json', SAMPLE_PROMPT);

export const getPrompt = store.getPrompt;
export const savePrompt = store.savePrompt;
export const promptedCategories = store.promptedCategories;
