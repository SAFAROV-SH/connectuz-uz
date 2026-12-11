import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(ROOT, '.env') });

// .env o'qilgandan keyin — TZ_OFFSET shu yerdan sozlanadi
const { TZ_OFFSET } = await import('./time.js');

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4_unicode_ci',
  // Date obyekti yozilganda Toshkent vaqtida formatlansin
  timezone: TZ_OFFSET,
  dateStrings: ['DATE', 'DATETIME', 'TIMESTAMP'],
});

/**
 * Har bir yangi ulanish Toshkent zonasiga o'tkaziladi.
 *
 * Bu SHART: driverdagi `timezone` faqat JS ↔ matn o'girishiga ta'sir qiladi,
 * MySQL ning o'z sessiyasiga emas. Sessiya `SYSTEM` (server OS = UTC) bo'lib
 * qolsa NOW(), CURDATE() va CURRENT_TIMESTAMP 5 soat orqada ishlaydi —
 * «bugungi vazifalar», «kechikkan» va «bugun bajarildi» hammasi noto'g'ri chiqadi.
 * TIMESTAMP ustunlari MySQL ichida UTC saqlanadi, shuning uchun bu sozlama
 * eski yozuvlarni ham to'g'ri (Toshkent vaqtida) ko'rsatadi.
 */
pool.on('connection', (conn) => {
  conn.query(`SET time_zone = '${TZ_OFFSET}'`, (err) => {
    if (err) console.error('[db] time_zone o‘rnatilmadi:', err.message);
  });
});

export async function q(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

export async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0] || null;
}
