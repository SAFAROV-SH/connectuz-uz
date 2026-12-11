// AI tegmasligi kerak bo'lgan kategoriyalar — AFZALLIKLAR bo'limi uchun.
//
// Mexanizm `src/skipStore.js` da: nega ro'yxat diskda saqlanadi, qayerda
// tekshiriladi va nima uchun ikki joyda takrorlanadi — hammasi o'sha yerda.
//
// Ro'yxat KALIT SO'ZLAR bo'limi bilan bo'linmaydi: kalit so'zlari qo'lda
// yozilgan kategoriyaning afzalliklari ham qo'lda yozilgan bo'lishi shart
// emas. Bitta ro'yxat bo'lganda bir bo'limdagi himoya ikkinchisida
// kutilmaganda ishlab, «nega bu kategoriya chetlab o'tildi?» degan savol
// tug'ilardi.
import { createSkipStore } from './skipStore.js';

const store = createSkipStore('benefit-skip.json');

export const getSkip = store.getSkip;
export const skipSet = store.skipSet;
export const isSkipped = store.isSkipped;
export const saveSkip = store.saveSkip;
export const skipMeta = store.skipMeta;
