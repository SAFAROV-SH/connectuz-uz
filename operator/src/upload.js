/**
 * Support suhbatiga rasm yuklash.
 *
 * ── HAVOLA MUTLAQ BO'LISHI SHART ─────────────────────────────────
 *
 * Yuklangan rasmning manzili jonli do'kon bazasiga (`supportmessages
 * .imageUrl`) yoziladi va uni MIJOZNING ILOVASI yuklaydi. Ilova bizning
 * saytda emas, shuning uchun `/operator/uploads/...` ko'rinishidagi nisbiy
 * havola u yerda hech qachon ochilmasdi. Manzil `CONFIG.publicUrl` bilan
 * mutlaq qilib yoziladi.
 *
 * ── FAYLLAR OCHIQ BERILADI ───────────────────────────────────────
 *
 * `/operator/uploads/` panelning qolgan qismidan farqli o'laroq seans
 * talab qilmaydi — aks holda mijozning ilovasi rasmni yuklay olmasdi
 * (unda bizning cookie yo'q). Fayl nomida tasodifiy 16 baytlik qism bor,
 * ya'ni manzilni topib olib bo'lmaydi.
 *
 * ── NEGA WebP ────────────────────────────────────────────────────
 *
 * Bazadagi mavjud support rasmlari ham `.webp` (asosiy backend shunday
 * saqlaydi), ya'ni format bir xil qoladi. Bundan tashqari telefondan
 * kelgan 3-5 MB li rasm chatda 1-2 MB ga tushadi: operator ham, mijoz
 * ham uni mobil internetda kutib o'tirmaydi.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import sharp from 'sharp';
import { CONFIG } from './config.js';
import { ApiError } from './orders.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Rasmlar shu yerda yotadi. Nginx ham shu papkadan beradi. */
export const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'support');

/**
 * Fayl diskka EMAS, xotiraga olinadi.
 *
 * Sabab: har bir rasm `sharp` orqali qayta yoziladi, ya'ni multer saqlagan
 * asl fayl darhol keraksiz bo'lib qolardi. Diskka yozib, keyin o'chirish —
 * ortiqcha ish va tashlandiq fayllar manbai.
 *
 * `fileSize` — multer darajasidagi chegara. Usiz 100 MB lik fayl to'liq
 * xotiraga o'qilib, keyin rad etilardi.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    // Faqat rasm. Tekshiruv MIME bo'yicha: kengaytma foydalanuvchi
    // yozadigan narsa, unga ishonib bo'lmaydi.
    if (!/^image\/(jpeg|png|webp|gif|heic|heif)$/i.test(file.mimetype)) {
      return cb(new ApiError(400, 'Faqat rasm yuborish mumkin (JPG, PNG, WebP, HEIC)'));
    }
    return cb(null, true);
  },
});

/** Express uchun oraliq qatlam — `image` nomli bitta fayl. */
export const imageUpload = upload.single('image');

/**
 * Multer xatolarini o'zbekcha xabarga aylantiradi.
 *
 * Multer o'z xatolarini inglizcha kodlar bilan tashlaydi
 * (`LIMIT_FILE_SIZE`), ular operator ekraniga chiqsa hech narsa demasdi.
 */
export function uploadErrorHandler(err) {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return new ApiError(400, 'Rasm juda katta — 12 MB gacha bo‘lgan rasm yuboring');
  }
  if (err?.code === 'LIMIT_FILE_COUNT') {
    return new ApiError(400, 'Bir vaqtda bitta rasm yuborish mumkin');
  }
  return err;
}

/**
 * Rasmni WebP ga o'giradi, saqlaydi va MUTLAQ havolasini qaytaradi.
 *
 * `rotate()` — EXIF burchagini hisobga oladi, aks holda telefonda olingan
 * rasm chatda yonboshlab turardi.
 *
 * `withoutEnlargement` — kichik rasm KATTALASHTIRILMAYDI: skrinshot yoki
 * chek rasmi cho'zilib, o'qib bo'lmaydigan holga kelmasin.
 */
export async function saveImage(file) {
  if (!file?.buffer?.length) throw new ApiError(400, 'Rasm yuklanmadi — qaytadan tanlang');

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  // Nom: vaqt + tasodifiy qism. Vaqt fayllarni tartibda saqlaydi,
  // tasodifiy qism esa manzilni taxmin qilishning oldini oladi.
  const nom = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}.webp`;

  try {
    await sharp(file.buffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(UPLOAD_DIR, nom));
  } catch {
    // `sharp` ocholmagan fayl — buzilgan yoki rasm emas. MIME turi
    // to'g'ri ko'rsatilgan bo'lishi mumkin, chunki uni yuboruvchi yozadi.
    throw new ApiError(400, 'Rasmni o‘qib bo‘lmadi — boshqa rasm tanlang');
  }

  return `${CONFIG.publicUrl}${CONFIG.basePath}/uploads/support/${nom}`;
}
