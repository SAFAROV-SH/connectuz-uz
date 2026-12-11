/**
 * Mijozlar fikri — `connectuz.uz/client-feedback` so'rovnomasining javoblari.
 *
 * ── MANBA ────────────────────────────────────────────────────────
 *
 * So'rovnomaning o'zi PHP'da (`/var/www/connectuz.uz/client-feedback`) va
 * javoblarni MySQL `client_feedback.feedback` jadvaliga yozadi. Bu panel
 * o'sha jadvalni FAQAT O'QIYDI — eski `admin.php` dagi hamma narsa
 * (statistika, filtr, ro'yxat, CSV) shu yerga ko'chirilgan, so'rovnoma
 * esa o'z holicha qoladi.
 *
 * ── NEGA FAQAT O'QISH ────────────────────────────────────────────
 *
 * Eski adminkada ham yozuv amali yo'q edi. Himoya ikki qavat:
 *
 *   · kodda faqat `SELECT` bor;
 *   · har ulanish `SET SESSION TRANSACTION READ ONLY` bilan ochiladi —
 *     ya'ni kelajakda kimdir bu yerga `UPDATE` qo'shsa ham MySQL uni
 *     rad etadi. Eng to'g'risi — `CF_DB_USER` ga faqat `SELECT` huquqi
 *     berilgan alohida foydalanuvchi qo'yish (README §17).
 *
 * ── VAQT ─────────────────────────────────────────────────────────
 *
 * `created_at` MySQL'ning `CURRENT_TIMESTAMP` i bilan yoziladi, server esa
 * UTC'da. Drayver `timezone: 'Z'` bilan sozlangan, ya'ni sana brauzerga
 * to'g'ri lahza bo'lib boradi va u yerda Toshkent vaqtida ko'rsatiladi.
 * (Eski adminka UTC'ni xom ko'rsatardi — vaqt 5 soat orqada edi.)
 */
import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { CONFIG } from './config.js';
import { ApiError } from './orders.js';

const C = CONFIG.feedback;

// ── Javob variantlari — `client-feedback/inc/db.php` bilan AYNAN bir xil ──
// Jadvalda `enum`, ya'ni yangi variant qo'shilsa uchala joy (so'rovnoma,
// jadval, shu yer) birga o'zgaradi.
export const QUALITY = { alo: "A'lo", ortacha: "O'rtacha", yomon: 'Yomon' };
export const TIMES = { '1-3': '1–3 kunda', '3-5': '3–5 kunda', '6-7': '6–7 kunda', kech: 'Kech qoldi' };
export const PICKUP = { oson: 'Oson va qulay', qiynaldim: 'Biroz qiynaldim' };

const COLS = { product_quality: QUALITY, delivery_time: TIMES, pickup_ease: PICKUP };

/**
 * So'rovnomadagi tayyor mavzu tugmalari (`client-feedback/index.php`, `.chip`).
 * Tugma bosilganda matnga `Mavzu: ` qatori qo'shiladi — mavzu shu
 * prefiks bo'yicha taniladi. Tugma qo'shilsa, shu ro'yxatga ham yoziladi.
 */
export const TOPICS = ['Tezroq yetkazish', 'Qadoqlash', 'Mahsulot tanlovi', 'Narxlar', 'Operator xizmati'];

/** `LIKE` uchun maxsus belgilarni qochiradi. */
const likeEsc = (s) => s.replace(/[\\%_]/g, (m) => `\\${m}`);
const topicLike = (t) => `%${likeEsc(t)}:%`;

// Toshkent — UTC+5, yozgi vaqt yo'q. "Bugun" shu bo'yicha sanaladi.
const TZ_OFFSET_MS = 5 * 60 * 60 * 1000;

let pool = null;

/**
 * Ulanish ma'lumotlari.
 *
 * `CF_DB_USER` berilgan bo'lsa — o'sha (alohida, faqat SELECT huquqli
 * foydalanuvchi uchun). Aks holda so'rovnomaning O'Z sozlamasi
 * (`client-feedback/inc/config.php`) o'qiladi: parol ikki joyda
 * takrorlanmaydi va u yerda almashtirilsa panel ham o'zi ergashadi.
 */
function credentials() {
  if (C.user) return { host: C.host, port: C.port, user: C.user, password: C.password, database: C.database };

  let php;
  try {
    php = fs.readFileSync(C.phpConfig, 'utf8');
  } catch (e) {
    console.error(`[fikr] ${C.phpConfig} o'qilmadi: ${e.message}`);
    throw new ApiError(503, 'Mijozlar fikri bazasi sozlanmagan — so‘rovnoma sozlamasi topilmadi');
  }
  const val = (key) => php.match(new RegExp(`'${key}'\\s*=>\\s*'((?:[^'\\\\]|\\\\.)*)'`))?.[1]?.replace(/\\(['\\])/g, '$1');
  const out = {
    host: val('db_host') || C.host,
    port: C.port,
    user: val('db_user'),
    password: val('db_pass'),
    database: val('db_name') || C.database,
  };
  if (!out.user) throw new ApiError(503, 'Mijozlar fikri bazasi sozlanmagan — so‘rovnoma sozlamasida login yo‘q');
  return out;
}

function db() {
  if (!pool) {
    pool = mysql.createPool({
      ...credentials(),
      charset: 'utf8mb4',
      timezone: 'Z',
      dateStrings: false,
      connectionLimit: 4,
    });
    // Har yangi ulanish faqat o'qiydi — yuqoridagi izohga qarang.
    pool.on('connection', (conn) => {
      conn.query('SET SESSION TRANSACTION READ ONLY');
    });
  }
  return pool;
}

async function q(sql, args) {
  try {
    const [rows] = await db().execute(sql, args);
    return rows;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error('[fikr] baza xatosi:', e.message);
    throw new ApiError(502, 'Mijozlar fikri bazasiga ulanib bo‘lmadi');
  }
}

/** ISO sanani tekshiradi; yaroqsizi — aniq xato, jim yutilmaydi. */
function sana(v, nom) {
  if (v == null || v === '') return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, `«${nom}» sanasi noto‘g‘ri`);
  return d;
}

/**
 * Filtrlardan `WHERE` quradi. Qiymatlar doim `?` orqali — qo'lda
 * birlashtirilgan SQL yo'q. Ro'yxat, statistika va CSV bitta filtrdan
 * foydalanadi: ekrandagi son bilan yuklab olingan fayl farq qilmasin.
 */
function buildWhere({ quality, time, pickup, topic, text, q: qidiruv, from, to } = {}) {
  const where = [];
  const args = [];
  if (QUALITY[quality]) { where.push('product_quality = ?'); args.push(quality); }
  if (TIMES[time]) { where.push('delivery_time = ?'); args.push(time); }
  if (PICKUP[pickup]) { where.push('pickup_ease = ?'); args.push(pickup); }
  if (TOPICS.includes(topic)) { where.push('suggestion LIKE ?'); args.push(topicLike(topic)); }
  if (text === '1' || text === 'true') where.push("suggestion IS NOT NULL AND suggestion <> ''");

  const s = String(qidiruv || '').trim().slice(0, 100);
  if (s) {
    where.push('(suggestion LIKE ? OR phone LIKE ?)');
    const like = `%${likeEsc(s)}%`;
    args.push(like, like);
  }

  const dFrom = sana(from, 'dan');
  const dTo = sana(to, 'gacha');
  if (dFrom && dTo && dFrom > dTo) throw new ApiError(400, 'Boshlanish sanasi tugash sanasidan keyin');
  if (dFrom) { where.push('created_at >= ?'); args.push(dFrom); }
  if (dTo) { where.push('created_at <= ?'); args.push(dTo); }

  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', args };
}

/** Toshkent bo'yicha bugungi kun boshlanishi (UTC lahza). */
function bugunBoshi() {
  const t = new Date(Date.now() + TZ_OFFSET_MS);
  t.setUTCHours(0, 0, 0, 0);
  return new Date(t.getTime() - TZ_OFFSET_MS);
}

const kunKaliti = (ms) => new Date(ms + TZ_OFFSET_MS).toISOString().slice(0, 10);

/**
 * Grafik oynasi: sana filtri bo'lsa — o'sha (oxirgi 92 kun bilan
 * cheklangan, aks holda ustunlar ko'rinmas darajada ingichka bo'lardi),
 * bo'lmasa — oxirgi 30 kun. Bo'sh kunlar ham ro'yxatda (0 bilan).
 */
function kunlarOraligi({ from, to }) {
  const end = sana(to, 'gacha') || new Date();
  let start = sana(from, 'dan') || new Date(end.getTime() - 29 * 864e5);
  if (end - start > 91 * 864e5) start = new Date(end.getTime() - 91 * 864e5);
  const days = [];
  for (let k = kunKaliti(start.getTime()), ms = start.getTime(); k <= kunKaliti(end.getTime()); ms += 864e5, k = kunKaliti(ms)) {
    days.push(k);
  }
  return { from: start, to: end, days };
}

const toRow = (r) => ({
  id: r.id,
  quality: r.product_quality,
  time: r.delivery_time,
  pickup: r.pickup_ease,
  suggestion: r.suggestion || '',
  phone: r.phone || '',
  createdAt: r.created_at,
});

/**
 * Ro'yxat + statistika — bitta javobda.
 *
 * Statistika FILTRLANGAN to'plam bo'yicha (eski adminkadagidek): operator
 * "faqat yomon baholar" ni tanlasa, ularning yetkazish muddati qanday
 * taqsimlanganini ko'radi.
 */
export async function listFeedback(query = {}) {
  const { sql, args } = buildWhere(query);
  const limit = Math.min(Math.max(Number(query.limit) || 30, 1), 200);
  const offset = Math.max(Number(query.offset) || 0, 0);

  const kunlar = kunlarOraligi(query);
  const topicSums = TOPICS.map((_, i) => `COALESCE(SUM(suggestion LIKE ?), 0) t${i}`).join(', ');

  const [[stat], rows, daily, ...groups] = await Promise.all([
    q(`SELECT COUNT(*) total,
              COALESCE(SUM(suggestion IS NOT NULL AND suggestion <> ''), 0) with_text,
              COALESCE(SUM(phone IS NOT NULL AND phone <> ''), 0) with_phone,
              COALESCE(SUM(created_at >= ?), 0) today,
              ${topicSums}
         FROM feedback ${sql}`, [bugunBoshi(), ...TOPICS.map(topicLike), ...args]),
    // LIMIT/OFFSET butun son bo'lib tekshirilgan — `execute` ularni `?`
    // sifatida qabul qilmaydi (MySQL 8 ning ma'lum cheklovi).
    q(`SELECT * FROM feedback ${sql} ORDER BY id DESC LIMIT ${limit} OFFSET ${offset}`, args),
    // Kunlik sanoq — Toshkent kuni bo'yicha. Sana filtri grafik oynasini
    // belgilaydi, qolgan filtrlar (baho, mavzu...) unga ham qo'llanadi.
    q(`SELECT DATE_FORMAT(created_at + INTERVAL 5 HOUR, '%Y-%m-%d') d, COUNT(*) n
         FROM feedback ${sql ? `${sql} AND` : 'WHERE'} created_at >= ? AND created_at <= ?
        GROUP BY d`, [...args, kunlar.from, kunlar.to]),
    ...Object.keys(COLS).map((col) => q(`SELECT ${col} k, COUNT(*) n FROM feedback ${sql} GROUP BY ${col}`, args)),
  ]);

  const counts = {};
  Object.entries(COLS).forEach(([col, opts], i) => {
    counts[col] = Object.fromEntries(Object.keys(opts).map((k) => [k, 0]));
    for (const g of groups[i]) counts[col][g.k] = Number(g.n);
  });

  return {
    total: Number(stat.total),
    stats: {
      total: Number(stat.total),
      withText: Number(stat.with_text),
      withPhone: Number(stat.with_phone),
      today: Number(stat.today),
    },
    counts,
    topics: TOPICS.map((name, i) => ({ name, n: Number(stat[`t${i}`]) })),
    daily: kunlar.days.map((d) => ({ day: d, n: Number(daily.find((r) => r.d === d)?.n || 0) })),
    data: rows.map(toRow),
  };
}

/** Bugun kelgan fikrlar soni — yon menyudagi belgi uchun. */
export async function todayCount() {
  const [r] = await q('SELECT COUNT(*) n FROM feedback WHERE created_at >= ?', [bugunBoshi()]);
  return Number(r.n);
}

// ── CSV ──────────────────────────────────────────────────────────
const csvCell = (v) => {
  let s = String(v ?? '');
  // Excel formulasi sifatida bajarilmasin (CSV injection). Telefon raqami
  // (`+998...`) bunga kirmaydi — u sof raqam, formula emas.
  if (/^[=+\-@\t\r]/.test(s) && !/^\+?\d+$/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const tashkent = (d) => {
  const t = new Date(new Date(d).getTime() + TZ_OFFSET_MS);
  return t.toISOString().slice(0, 16).replace('T', ' ');
};

/**
 * Filtrlangan to'plamni CSV qilib beradi — eski adminkadagi bilan bir xil
 * ustunlar, `;` ajratgich va UTF-8 BOM (Excel o'zbekcha harflarni buzmasin).
 */
export async function exportCsv(query = {}) {
  const { sql, args } = buildWhere(query);
  const rows = await q(`SELECT * FROM feedback ${sql} ORDER BY id DESC LIMIT 50000`, args);
  const lines = [
    ['ID', 'Sana (Toshkent)', 'Mahsulot sifati', 'Yetkazish muddati', 'Topshirish punkti', 'Talab va takliflar', 'Telefon'],
    ...rows.map((r) => [
      r.id, tashkent(r.created_at), QUALITY[r.product_quality], TIMES[r.delivery_time],
      PICKUP[r.pickup_ease], r.suggestion || '', r.phone || '',
    ]),
  ];
  return `﻿${lines.map((l) => l.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
