// Sharh rasmlarini shu serverda saqlash.
//
// NEGA base64, `multer` emas. Rasm brauzerdan JSON tanasida `data:` satri
// sifatida keladi va shu yerda faylga yoziladi. Sabab — multipart uchun
// yangi bog'liqlik kerak bo'lardi, sharh rasmi esa bittadan va kichik.
// Bitta so'rov = bitta sharh + uning rasmi, ya'ni yarim yozilgan holat
// (rasm yuklandi, sharh yozilmadi) umuman yuzaga kelmaydi.
//
// NEGA sehrli baytlar tekshiriladi. Kengaytmaga yoki `data:` sarlavhasidagi
// MIME turiga ishonib bo'lmaydi — ikkalasini ham yuboruvchi yozadi. Fayl
// mazmunining o'zi tekshiriladi: HTML yoki skript rasm niqobida o'tib
// ketmasin (u bizning domendan berilardi).
//
// DIQQAT: bu yerdagi manzil jonli do'kon bazasiga yoziladi va do'kon
// ilovasida ochiladi. Shuning uchun u MUTLAQ (`https://connectuz.uz/...`)
// va fayl nomi TAXMIN QILIB BO'LMAYDIGAN bo'lishi kerak.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from './config.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Barcha yuklamalar bitta ildiz ostida: `uploads/comments/`, `uploads/users/`.
// Server shu ildizni bitta statik yo'l bilan beradi.
export const UPLOAD_ROOT = path.join(ROOT, CONFIG.uploads.root);
export const FOLDERS = CONFIG.uploads.folders;      // { comments, users }

/**
 * Ruxsat etilgan turlar — fayl BOSHIDAGI baytlar bo'yicha.
 * `test` faqat mazmunni ko'radi, nomga ham, MIME'ga ham qaramaydi.
 */
const KINDS = [
  { ext: 'jpg',  mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png',  mime: 'image/png',  test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', mime: 'image/webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
  { ext: 'gif',  mime: 'image/gif',  test: (b) => /^GIF8[79]a$/.test(b.subarray(0, 6).toString('latin1')) },
];

const mb = (n) => `${Math.round((n / 1048576) * 10) / 10} MB`;

/**
 * `data:image/...;base64,....` satrini faylga yozadi.
 *
 * @param {string} dataUrl  brauzerdan kelgan `data:` satri
 * @param {string} folder   `FOLDERS.comments` yoki `FOLDERS.users`
 * @returns {{url:string, file:string, folder:string, bytes:number, mime:string}}
 */
export function saveImage(dataUrl, folder) {
  if (!Object.values(FOLDERS).includes(folder)) {
    // Papka nomi chaqiruvchidan kelmasin: aks holda `../` bilan boshqa
    // joyga yozib yuborish mumkin bo'lardi.
    throw new Error(`Noma'lum yuklama papkasi: ${folder}`);
  }
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(String(dataUrl || '').trim());
  if (!m) throw new Error("Rasm formati noto'g'ri — `data:` ko'rinishida kutilgan");

  let buf;
  try { buf = Buffer.from(m[2], 'base64'); }
  catch { throw new Error("Rasmni o'qib bo'lmadi (buzuq base64)"); }

  if (!buf.length) throw new Error("Rasm bo'sh");
  if (buf.length > CONFIG.uploads.maxImageBytes) {
    throw new Error(`Rasm juda katta: ${mb(buf.length)} — ruxsat ${mb(CONFIG.uploads.maxImageBytes)}`);
  }

  // Mazmunning o'zi qanday tur ekanini aytadi
  const kind = KINDS.find((k) => k.test(buf));
  if (!kind) throw new Error('Bu fayl rasm emas (JPG, PNG, WEBP yoki GIF kutilgan)');

  // Do'kon o'z rasmlarini shunday nomlaydi: <vaqt>-<uuid>.<kengaytma>
  const file = `${Date.now()}-${randomUUID()}.${kind.ext}`;
  const dir = path.join(UPLOAD_ROOT, folder);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, file), buf);

  return {
    file,
    folder,
    bytes: buf.length,
    mime: kind.mime,
    url: `${CONFIG.publicUrl}${CONFIG.basePath}/${CONFIG.uploads.root}/${folder}/${file}`,
  };
}

/** Sharh rasmi (qisqa yo'l). */
export const saveReviewImage = (dataUrl) => saveImage(dataUrl, FOLDERS.comments);

/** Mijoz rasmi (qisqa yo'l). */
export const saveUserImage = (dataUrl) => saveImage(dataUrl, FOLDERS.users);

/**
 * Yozilgan faylni o'chiradi.
 *
 * Sharh bazaga tushmasa (masalan tekshiruvdan o'tmasa) diskda egasiz rasm
 * qolmasligi kerak. Xatolik bu yerda YUTILADI: asosiy xato — sharh
 * yozilmagani, tozalash muvaffaqiyatsizligi uni yashirib qo'ymasin.
 */
export function removeImage(saved) {
  if (!saved?.file || !saved?.folder) return;
  try {
    rmSync(path.join(UPLOAD_ROOT, saved.folder, path.basename(saved.file)), { force: true });
  } catch {}
}
