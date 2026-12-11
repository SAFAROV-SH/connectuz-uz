import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { AppError } from './lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_ROOT = path.resolve(__dirname, '..', process.env.UPLOAD_DIR || '../uploads');

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

/** Yuklash papkasini kerak bo'lganda yaratish */
function ensureDir(folder) {
  const dir = path.join(UPLOAD_ROOT, folder);
  if (!dir.startsWith(UPLOAD_ROOT)) throw new AppError('Yaroqsiz papka');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** `products` yoki `partners` papkasiga yozadigan multer instansiyasi */
export function uploader(folder) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, ensureDir(folder)),
      filename: (_req, file, cb) => {
        const ext = EXT[file.mimetype] || 'jpg';
        cb(null, `${crypto.randomBytes(8).toString('hex')}_${Date.now()}.${ext}`);
      },
    }),
    limits: { fileSize: Number(process.env.MAX_IMG_SIZE || 5 * 1024 * 1024), files: 10 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED.has(file.mimetype)) {
        return cb(new AppError('Faqat JPG, PNG, WEBP yoki GIF rasm yuklash mumkin'));
      }
      return cb(null, true);
    },
  });
}

/** Bazaga yoziladigan ommaviy URL — eski yozuvlar bilan bir xil shaklda */
export const publicPath = (folder, filename) =>
  `${process.env.PUBLIC_URL || ''}/uploads/${folder}/${filename}`;

/** Yozuv o'chirilganda diskdagi faylni ham tozalash */
export function removeUpload(storedPath) {
  if (!storedPath) return;
  const marker = '/uploads/';
  const idx = storedPath.indexOf(marker);
  if (idx === -1) return;
  const rel = storedPath.slice(idx + marker.length);
  const abs = path.join(UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT)) return;
  fs.promises.unlink(abs).catch(() => {});
}
