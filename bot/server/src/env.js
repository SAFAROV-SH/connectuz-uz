// ════════════════════════════════════════════════════════════════
//  Sozlamalar — bitta joydan.
//
//  Fayl PHP davridagi `.botenv` ni O'ZGARISHSIZ o'qiydi: token,
//  baza paroli va guruh id si o'sha yerda qoladi, shuning uchun
//  ko'chirishda hech narsani ikki joyda saqlash kerak emas.
//  `server/.env` bo'lsa — u ustun turadi (faqat Node ga tegishli
//  sozlamalar: PORT, JWT_SECRET).
// ════════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Loyiha ildizi: .../bot */
export const ROOT = path.resolve(HERE, '../..');

/** KEY=VALUE fayllarini o'qish — izohlar (#) va bo'sh satrlar tashlanadi */
function readEnvFile(file) {
  const out = {};
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return out;
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line[0] === '#' || !line.includes('=')) continue;
    const i = line.indexOf('=');
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

const env = {
  ...readEnvFile(path.join(ROOT, '.botenv')),
  ...readEnvFile(path.join(HERE, '../.env')),
  ...process.env,
};

/** Sozlama qiymati (topilmasa `fallback`) */
export function cfg(key, fallback = '') {
  const v = env[key];
  return v === undefined || v === '' ? fallback : v;
}

export const TZ          = cfg('TZ', 'Asia/Tashkent');
export const PORT        = Number(cfg('PORT', '3300'));
export const BOT_TOKEN   = cfg('BOT_TOKEN');
export const WEBAPP_URL  = cfg('WEBAPP_URL', 'https://connectuz.uz/bot/');
export const PANEL_URL   = cfg('PANEL_URL', 'https://connectuz.uz/admin');
export const ADMIN_CHAT_ID = cfg('ADMIN_CHAT_ID');

/** Banner boshqaruviga kira oladigan Telegram id lari */
export const ADMIN_TG_IDS = cfg('ADMIN_TG_IDS')
  .split(',').map((s) => s.trim()).filter(Boolean);

/**
 * Sessiya imzosi. `.env` da berilmasa bot tokenidan hosil qilinadi —
 * shunda yangi sozlama qo'shmasdan ham imzo barqaror bo'ladi
 * (server qayta ishga tushsa foydalanuvchi tushib qolmaydi).
 */
export const JWT_SECRET = cfg('JWT_SECRET') || `connect-shop:${BOT_TOKEN}`;

/** Panelning yuklamalar papkasi — rasm kichiklashtirgich shundan o'qiydi */
export const UPLOADS_DIR = cfg('UPLOADS_DIR', '/var/www/connectuz.uz/admin/uploads');

/** Botning o'z yuklamalari (banner rasmlari) */
export const BOT_UPLOADS_DIR = path.join(ROOT, 'uploads');

/** Kichiklashtirilgan rasmlar keshi */
export const THUMB_DIR = path.join(ROOT, 'thumb');

export const DB = {
  host: cfg('DB_HOST', 'localhost'),
  user: cfg('DB_USER'),
  password: cfg('DB_PASS'),
  database: cfg('DB_NAME', 'admin'),
};
