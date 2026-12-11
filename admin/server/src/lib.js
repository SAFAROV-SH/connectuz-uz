import { q } from './db.js';

/** Route handler'larni try/catch bilan o'rash */
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Boshqariladigan xato — global handler uni statusi bilan qaytaradi */
export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const fail = (msg, status = 400) => {
  throw new AppError(msg, status);
};

/** Bo'sh bo'lmagan matn talab qilish */
export function required(value, name) {
  const v = typeof value === 'string' ? value.trim() : value;
  if (v === undefined || v === null || v === '') fail(`${name} kiritilishi shart`);
  return v;
}

export const toInt = (v, def = 0) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};

export const toNum = (v, def = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : def;
};

/** null bo'lishi mumkin bo'lgan butun son (battery, cycle uchun) */
export const toIntOrNull = (v) => {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
};

/** Faqat ruxsat etilgan qiymatlardan birini qaytarish */
export const oneOf = (v, allowed, def) => (allowed.includes(v) ? v : def);

/**
 * Faqat ruxsat etilgan ustunlardan UPDATE ... SET qismini yasash.
 * Ustun nomlari kod ichidagi ro'yxatdan olinadi — SQL injection bo'lmaydi.
 */
export function buildUpdate(data, fields) {
  const sets = [];
  const vals = [];
  for (const [key, cast] of Object.entries(fields)) {
    if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
    sets.push(`\`${key}\` = ?`);
    const raw = data[key];
    if (cast === 'i') vals.push(toInt(raw));
    else if (cast === 'i?') vals.push(toIntOrNull(raw));
    else if (cast === 'd') vals.push(toNum(raw));
    else if (cast === 'b') vals.push(raw ? 1 : 0);
    else vals.push(raw === null || raw === undefined ? '' : String(raw));
  }
  return { sets, vals };
}

/** Sanani 'dd.mm.yyyy HH:ii' ko'rinishida */
export function uzDate(dt) {
  if (!dt || String(dt).startsWith('0000')) return '—';
  const s = String(dt).replace(' ', 'T');
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(dt);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Kategoriya prefiksidan mahsulot ID yasash: IPH-A1B2C3D4 */
export async function generateProductId(category) {
  let prefix = 'PRD';
  const row = await q('SELECT prefix FROM categories WHERE name = ? LIMIT 1', [category]);
  if (row[0]?.prefix) prefix = row[0].prefix;

  for (let i = 0; i < 10; i++) {
    const rand = Math.random().toString(16).slice(2, 10).toUpperCase();
    const id = `${prefix}-${rand}`;
    const dup = await q('SELECT id FROM products WHERE id = ? LIMIT 1', [id]);
    if (!dup.length) return id;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}

/** Yil bo'yicha ketma-ket buyurtma raqami: ORD-2026-00042 */
export async function generateOrderId(conn) {
  const runner = asRunner(conn);
  const year = new Date().getFullYear();
  for (let i = 0; i < 10; i++) {
    const [rows] = await runner.query(
      'SELECT COUNT(*) AS c FROM orders WHERE YEAR(created_at) = ?',
      [year],
    );
    const next = Number(rows[0].c) + 1 + i;
    const id = `ORD-${year}-${String(next).padStart(5, '0')}`;
    const [dup] = await runner.query('SELECT id FROM orders WHERE id = ? LIMIT 1', [id]);
    if (!dup.length) return id;
  }
  return `ORD-${year}-${Date.now().toString(36).toUpperCase()}`;
}

/** `conn` berilmasa oddiy pool orqali ishlaydigan bir xil interfeys */
const asRunner = (conn) => conn ?? { query: (sql, p) => q(sql, p).then((r) => [r]) };

/**
 * Mahsulot holatini o'zgartiradi va `sold_at` ni birga yangilaydi.
 * Sotilgan sana faqat shu joydan yoziladi — hisob-kitobdagi sana filtri
 * shunga tayanadi, shuning uchun holat o'zgarishi va sana hech qachon
 * bir-biridan ajralib qolmasligi kerak.
 */
export async function setProductStatus(conn, productId, status) {
  await asRunner(conn).query(
    `UPDATE products SET status = ?, sold_at = ${status === 'Sotildi' ? 'NOW()' : 'NULL'}
     WHERE id = ?`,
    [status, productId],
  );
}

/**
 * Mahsulot holati o'zgarganini tasmaga yozadi — bildirishnomalar shundan
 * o'qiladi. Mahsulot nomi `detail` ga nusxalanadi, shunda yozuv keyinchalik
 * mahsulot o'chirilsa ham ma'noli qoladi.
 */
export async function recordEvent(conn, {
  productId, partnerId = null, status, source = 'admin', adminId = null, detail = '',
}) {
  try {
    await asRunner(conn).query(
      `INSERT INTO product_events (product_id, partner_id, status, source, admin_id, detail)
       VALUES (?,?,?,?,?,?)`,
      [productId, partnerId, status, source, adminId, String(detail ?? '').slice(0, 255)],
    );
  } catch {
    /* tasma xatosi asosiy amalni buzmasligi kerak */
  }
}

/** Audit jurnaliga yozish — hech qachon asosiy amalni buzmaydi */
export async function writeLog(req, action, entity = '', entityId = '', detail = '') {
  try {
    const ip = req.headers['cf-connecting-ip'] || req.ip || '';
    await q(
      'INSERT INTO logs (admin_id, action, entity, entity_id, detail, ip) VALUES (?,?,?,?,?,?)',
      [req.user?.id ?? null, action, entity, String(entityId), detail, String(ip).slice(0, 45)],
    );
  } catch {
    /* jurnal xatosi asosiy jarayonga ta'sir qilmaydi */
  }
}
