import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { ROOT } from './db.js';

const UP = path.join(ROOT, process.env.UPLOAD_DIR || 'uploads');
for (const d of ['avatars', 'tasks', 'chat']) fs.mkdirSync(path.join(UP, d), { recursive: true });

const storage = (sub) => multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UP, sub)),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

export const UPLOAD_PATH = UP;
export const taskUpload = multer({ storage: storage('tasks'), limits: { fileSize: 25 * 1024 * 1024 } });

/**
 * Chatga biriktiriladigan fayllar. Vazifa fayllari bilan bir xil chegara (25 MB),
 * lekin ALOHIDA papkada: chat xabari o'chirilganda fayli ham o'chadi, vazifa fayllari
 * esa ish natijasi va ularga tegilmaydi — ikkalasi bir papkada yotsa, birini
 * tozalayotganda ikkinchisini adashib o'chirib yuborish oson bo'lardi.
 */
export const chatUpload = multer({ storage: storage('chat'), limits: { fileSize: 25 * 1024 * 1024 } });

/**
 * Avatar diskka TO'G'RIDAN yozilmaydi — xotirada ushlanadi, chunki u saqlashdan
 * oldin siqiladi (`lib/image.js`). Aks holda avval asl fayl yozilib, keyin uni
 * o'qib, qayta yozib, eskisini o'chirish kerak bo'lardi.
 *
 * Chegara 12 MB — zamonaviy telefon rasmi shuncha bo'lishi mumkin; saqlangan
 * fayl esa siqilgandan keyin odatda 50 KB atrofida qoladi.
 */
export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

/** Siqilgan avatar uchun fayl nomi — takrorlanmasligi kafolatlangan */
export const avatarName = () => `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;
export const AVATAR_DIR = path.join(UP, 'avatars');
export const fixName = (name) => Buffer.from(String(name), 'latin1').toString('utf8');
