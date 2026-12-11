// Afzallik promptlari — kategoriya bo'yicha, diskda saqlanadi.
//
// Mexanizm `src/promptStore.js` da. Bu yerda faqat SHU bo'limga tegishli
// namuna turadi va u kalit so'z namunasidan butunlay boshqacha: u yerda
// xaridor QIDIRADIGAN so'z kerak edi, bu yerda esa xaridor O'QIYDIGAN
// jumla.
import { createPromptStore } from './promptStore.js';

/**
 * Boshlang'ich namuna.
 *
 * Ataylab TO'LIQ EMAS — bu foydalanuvchi yozadigan promptning shakli,
 * mazmuni emas. Uni o'zgartirish kutiladi.
 */
export const SAMPLE_PROMPT = `Sen telefon aksessuarlariga mahsulot kartasidagi afzalliklar ro'yxatini yozayapsan.

Har bir qator — bitta afzallik. Xaridor kartani bir qarashda o'qiydi,
shuning uchun qator qisqa va aniq bo'lsin (60-90 belgi).

Qanday yoz:
- har qator mos emoji bilan boshlansin (🛡️ himoya, ⚡ quvvat, 🔋 batareya,
  📱 moslik, 💎 material, 📦 to'plam, 📏 o'lcham)
- FOYDANI yoz, xususiyatni emas: "9H shisha" emas, "9H shisha tirnalishdan
  himoya qiladi"
- raqam va aniq ma'lumot bo'lsa ishlat (quvvat, sig'im, uzunlik, model)
- moslik qatori oxirida tursin: qaysi modellarga to'g'ri keladi

Bunday yozma:
- "sifatli", "ishonchli", "eng yaxshi" kabi bo'sh maqtov
- narx, yetkazib berish, kafolat haqida gap
- tavsifdagi jumlani ko'chirib qo'yish`;

const store = createPromptStore('benefit-prompts.json', SAMPLE_PROMPT);

export const getPrompt = store.getPrompt;
export const savePrompt = store.savePrompt;
export const promptedCategories = store.promptedCategories;
