// ════════════════════════════════════════════════════════════════
//  Baza ulanishi.
//
//  Do'kon O'Z bazasida emas, ADMIN PANELI bilan bitta bazada
//  ishlaydi: mahsulot, kategoriya va rasmlar panelning
//  jadvallaridan to'g'ridan-to'g'ri o'qiladi — nusxa ham,
//  sinxronizatsiya ham yo'q. Do'konning o'z ma'lumotlari
//  (savat, sevimlilar, so'rovlar) `bot_` prefiksli jadvallarda.
//
//  Baza foydalanuvchisi `connectbot` panel jadvallariga faqat
//  o'qish huquqiga ega — bu yerdan `orders`/`products` ga
//  yozib bo'lmaydi va yozilmaydi ham.
// ════════════════════════════════════════════════════════════════
import mysql from 'mysql2/promise';
import { DB } from './env.js';

export const pool = mysql.createPool({
  ...DB,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4_general_ci',
  // Narx va sana hisob-kitobi panel bilan bir xil mintaqada bo'lsin
  timezone: '+05:00',
  dateStrings: ['DATE', 'DATETIME'],
  namedPlaceholders: false,
});

/** SELECT — qatorlar massivi */
export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/** Bitta qator yoki null */
export async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** INSERT/UPDATE/DELETE — `insertId` va `affectedRows` bilan */
export async function run(sql, params = []) {
  const [res] = await pool.execute(sql, params);
  return res;
}

/**
 * Tranzaksiya. Callback ichida xato bo'lsa hammasi qaytariladi.
 * Callback ga ulanish beriladi: `conn.execute(...)`.
 */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
