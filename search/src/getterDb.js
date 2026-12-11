// `getter` bazasiga (MySQL) ulanish — QAT'IY FAQAT O'QISH.
//
// Bu modul «Linklar» bo'limi uchun `getter` bazasidagi `refs` jadvalini
// o'qiydi. Jadvalni PHP hisoblagichi to'ldiradi
// (`/var/www/connectuz.uz/getter/index.php`) — har bir `?r=<nom>` so'rovi
// bitta atomar `INSERT … ON DUPLICATE KEY UPDATE` bilan `soni` ni oshiradi.
//
// XAVFSIZLIK. Panel bu bazaga HECH QACHON yozmasligi kerak: hisoblagich
// jonli va uni faqat o'sha PHP oshiradi. Bizning bitta noto'g'ri so'rovimiz
// statistikani qaytarib bo'lmaydigan qilib buzardi — `soni` da tarix yo'q,
// u shunchaki son. Shuning uchun:
//
//   · tashqariga FAQAT `select()` chiqariladi — pool ham, `query` ham emas;
//   · `select()` SQL matni `SELECT` bilan boshlanishini talab qiladi;
//   · `multipleStatements` ATAYLAB o'chirilgan (drayverda ham sukut shu,
//     lekin bu yerda u qoidaning O'ZI: yoqilgan bo'lsa `SELECT 1; DELETE …`
//     yuqoridagi prefiks tekshiruvidan bemalol o'tib ketardi);
//   · SQL matnlari faqat KODDA yoziladi, qiymatlar esa `?` orqali
//     bog'lanadi — chaqiruvchi so'rov matnini shakllantirmaydi.
//
// Mongo qulfi (`src/mongo.js`) kabi drayver prototiplarini yopish bu yerda
// kerak emas: u yerda o'nlab kolleksiya va yozuv metodi bor, bu yerda esa
// bitta chiqish nuqtasi — undan o'tmasdan bazaga umuman yetib bo'lmaydi.
//
// ── VAQT ZONASI ─────────────────────────────────────────────────
//
// `refs.created_at` / `updated_at` — MySQL `DATETIME`, ya'ni zonasiz. Ular
// server soati bo'yicha yoziladi va u UTC (tekshirilgan: `NOW()` =
// `UTC_TIMESTAMP()`). Drayverga `timezone: 'Z'` beriladi, ya'ni qiymat
// UTC deb o'qiladi — server zonasi keyinchalik o'zgarsa ham sanalar
// siljib ketmaydi. Ekranda ular Toshkent vaqtiga o'giriladi (interfeys
// tomonida, `web/src/lib/format.js`).
import mysql from 'mysql2/promise';
import { CONFIG } from './config.js';

const G = CONFIG.getter;

let pool = null;
const status = {
  configured: Boolean(G.user && G.password),
  connected: false,
  lastError: null,
  connectedAt: null,
  db: G.db,
  host: `${G.host}:${G.port}`,
  readonly: true,
};

/** Pool bir marta ochiladi va qayta ishlatiladi. Tashqariga CHIQMAYDI. */
function getPool() {
  if (pool) return pool;
  if (!status.configured) {
    throw new Error('Getter bazasi sozlanmagan (GETTER_MYSQL_USER / GETTER_MYSQL_PASSWORD)');
  }
  pool = mysql.createPool({
    host: G.host,
    port: G.port,
    database: G.db,
    user: G.user,
    password: G.password,
    charset: 'utf8mb4_unicode_ci',
    connectionLimit: G.poolSize,
    connectTimeout: G.connectTimeoutMs,
    waitForConnections: true,
    // Qulfning ASOSI: bitta so'rovda bitta buyruq. Yoqilgan bo'lsa
    // pastdagi "SELECT bilan boshlansin" tekshiruvi ma'nosiz bo'lardi.
    multipleStatements: false,
    // `DATETIME` UTC deb o'qilsin — yuqoridagi izohga qarang.
    timezone: 'Z',
    // `bigint unsigned soni` JS soniga o'giriladi. Qiymatlar hisoblagich,
    // ya'ni Number.MAX_SAFE_INTEGER dan uzoq — matn qilib qaytarish
    // shart emas va faqat formatlashni chalkashtirardi.
    supportBigNumbers: true,
    bigNumberStrings: false,
  });
  return pool;
}

/**
 * Faqat o'qish so'rovi. Bu — moduldan tashqariga chiqadigan YAGONA yo'l.
 *
 * @param {string} sql    faqat KODDA yozilgan SELECT matni
 * @param {Array}  params `?` o'rniga qo'yiladigan qiymatlar
 */
export async function select(sql, params = []) {
  if (typeof sql !== 'string' || !/^\s*select\s/i.test(sql)) {
    throw new Error('Getter bazasi faqat o\'qish uchun — SELECT dan boshqa so\'rov yuborilmaydi');
  }
  try {
    const [rows] = await getPool().execute(sql, params);
    if (!status.connected) {
      status.connected = true;
      status.connectedAt = new Date().toISOString();
      console.log(`[getter] ulandi — ${G.db} (faqat o'qish)`);
    }
    status.lastError = null;
    return rows;
  } catch (e) {
    status.connected = false;
    status.lastError = (e.message || String(e)).slice(0, 200);
    throw new Error(hint(e));
  }
}

/** Xatoni foydalanuvchi tushunadigan maslahatga aylantiradi. */
function hint(e) {
  const m = e.message || String(e);
  if (/ECONNREFUSED/i.test(m)) {
    return `Getter bazasi ulanishni rad etdi (${status.host}) — MySQL ishlayotganini tekshiring.`;
  }
  if (/ETIMEDOUT|timeout/i.test(m)) {
    return `Getter bazasi javob bermadi (${status.host}) — so'rov vaqti tugadi.`;
  }
  if (/ER_ACCESS_DENIED|Access denied/i.test(m)) {
    return 'Getter bazasi login/parolni qabul qilmadi — GETTER_MYSQL_USER va GETTER_MYSQL_PASSWORD ni tekshiring.';
  }
  if (/ER_BAD_DB_ERROR|Unknown database/i.test(m)) {
    return `Getter bazasi topilmadi (${G.db}).`;
  }
  if (/ER_NO_SUCH_TABLE/i.test(m)) {
    return `Getter bazasida "${G.table}" jadvali yo'q.`;
  }
  return m.slice(0, 200);
}

/** `/api/health` uchun qisqa holat. */
export const getterStatus = () => ({ ...status });

/** Ulanishni yopish (SIGTERM da). */
export async function closeGetter() {
  const p = pool;
  pool = null;
  status.connected = false;
  if (p) { try { await p.end(); } catch {} console.log('[getter] yopildi'); }
}
