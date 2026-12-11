import mysql from 'mysql2/promise';

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: '+05:00',
  dateStrings: ['DATE', 'DATETIME'],
  supportBigNumbers: true,
  decimalNumbers: true,
});

/** SELECT — qatorlar massivi */
export async function q(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** SELECT — birinchi qator yoki null */
export async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0] ?? null;
}

/** INSERT/UPDATE/DELETE — ResultSetHeader */
export async function exec(sql, params = []) {
  const [res] = await pool.query(sql, params);
  return res;
}

/** Tranzaksiya ichida ishlash */
export async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Har bir ulanish Toshkent vaqtida ishlashi uchun */
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+05:00'");
});
