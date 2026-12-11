/**
 * Rasm tayyorlash — avatarlar uchun.
 *
 * Telefondan kelgan rasm 1–5 MB bo'ladi, ekranda esa avatar eng katta holatda
 * 96 px. Ya'ni asl fayl kerak emas, lekin SIQIB tiniqlikni yo'qotib ham
 * bo'lmaydi — retina ekranda darhol bilinadi. Shu sababli:
 *
 *   • o'lcham 512 px — eng katta ko'rinishdan ~5 barobar zichroq, hech qayerda
 *     bulanmaydi (kichik rasm KATTALASHTIRILMAYDI — `withoutEnlargement`);
 *   • format WebP, sifat 90 — JPEG'ning shu sifatidan ~3 barobar kichik;
 *   • kichraytirishdan keyin yengil `sharpen` — har qanday kichraytirish rasmni
 *     biroz yumshatadi, bu uni asl holidagidek tiniq qaytaradi;
 *   • `rotate()` EXIF burchagini hisobga oladi — telefonda olingan rasm
 *     yonboshlab qolmaydi.
 *
 * Vazifaga biriktirilgan fayllarga TEGILMAYDI: ular ish natijasi (dizayn,
 * hujjat) va asl sifatida yuklab olinishi kerak.
 */

import sharp from 'sharp';

/** Avatar tomoni — eng katta ko'rinish (96 px) uchun ortig'i bilan yetadi */
export const AVATAR_SIZE = 512;

/**
 * Avatar rasmini tayyorlaydi. Kirish — bayt massivi, chiqish — WebP bayti.
 * Rasm buzuq bo'lsa xato tashlaydi (yuqorida ushlanadi).
 */
export async function processAvatar(buffer) {
  return sharp(buffer, { failOn: 'none' })
    .rotate()                                   // EXIF burchagi
    .resize(AVATAR_SIZE, AVATAR_SIZE, {
      fit: 'cover',                             // kvadratga kesiladi — avatar doira
      position: 'attention',                    // yuz odatda shu yerda qoladi
      withoutEnlargement: true,                 // kichik rasm cho'zilmaydi
    })
    .sharpen({ sigma: 0.6 })                    // kichraytirishdan keyingi yumshoqlikni qaytaradi
    .webp({ quality: 90, smartSubsample: true, effort: 5 })
    .toBuffer();
}

/** Rasm o'lchamlari va formati — tekshirish va hisobot uchun */
export const imageInfo = async (input) => {
  const { format, width, height } = await sharp(input).metadata();
  return { format, width, height };
};
