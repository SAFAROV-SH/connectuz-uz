/**
 * MySQL ulanishi.
 *
 * Buxgalteriya jurnali o'z bazasida (`DB_NAME`, odatda `bugalter`). Vazifa
 * jadvallari (kuryer hamyoni, chiqimlar, maosh, xodimlar) xuddi shu serverda —
 * ularga `V('courier_entries')` kabi to'liq nom bilan murojaat qilinadi.
 *
 * Bitta ulanish ikkala bazaga ham yoza oladi, ya'ni "kuryerga balans berish"
 * (vazifa.courier_entries) va uning jurnal yozuvi (bugalter.ledger_*) BITTA
 * InnoDB tranzaksiyasida yaratiladi — TZ 6-bo'lim: "Saqlash ikki hisobni bitta
 * atomar operatsiyada yangilaydi".
 */
import mysql from 'mysql2/promise';
import { TZ_OFFSET } from './time.js';

export const DB = process.env.DB_NAME || 'bugalter';
export const VDB = process.env.VAZIFA_DB || 'vazifa';

/** Vazifa jadvali to'liq nomi: V('users') → `vazifa`.`users` */
export const V = (t) => `\`${VDB}\`.\`${t}\``;

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: DB,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4_unicode_ci',
  timezone: TZ_OFFSET,
  dateStrings: true,
  // BIGINT summalar Number bo'lib kelsin (so'mda 2^53 ga yetmaydi)
  supportBigNumbers: true,
  bigNumberStrings: false,
  decimalNumbers: true,
});

pool.on('connection', (conn) => {
  conn.query(`SET time_zone = '${TZ_OFFSET}'`);
});

/** `runner` — pool yoki tranzaksiyadagi ulanish */
export async function q(sql, params = [], runner = pool) {
  const [rows] = await runner.query(sql, params);
  return rows;
}

export async function one(sql, params = [], runner = pool) {
  const rows = await q(sql, params, runner);
  return rows[0] || null;
}

/**
 * Tranzaksiya: fn(conn) ichidagi hamma yozuv yoki birga saqlanadi, yoki
 * birortasi ham saqlanmaydi.
 */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    try { await conn.rollback(); } catch {}
    throw e;
  } finally {
    conn.release();
  }
}

export const holders = (arr) => (arr.length ? arr.map(() => '?').join(',') : 'NULL');
