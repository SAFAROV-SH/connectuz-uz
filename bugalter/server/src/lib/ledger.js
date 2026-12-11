/**
 * JURNAL DVIGATELI.
 *
 * Qoidalar (TZ 7 — texnik invariantlar):
 *   · har bir yozuv qatorlari yig'indisi 0 (ikki tomonlama yozuv);
 *   · summa — butun so'm;
 *   · yozuv o'chirilmaydi: xato teskari yozuv (reversal) + sabab bilan tuzatiladi;
 *   · `source_system + source_id + event_type + version` — takroriy kirim to'siladi;
 *   · yopilgan davrga avtomatik o'zgarish YOZILMAYDI — u "Tekshirish kerak"
 *     ro'yxatiga tushadi va vakolatli tuzatish bilan kiritiladi (TZ 8).
 *
 * MANBADAN KELADIGAN yozuvlar (Mongo buyurtma/to'lov, vazifa kuryer/chiqim/maosh)
 * "kerakli holat" sifatida quriladi: `applyDesired` hozirgi yozuv bilan
 * solishtiradi (hash), farq bo'lsa eskisini teskari yozuv bilan yopadi va
 * yangi versiyani yozadi. Shu sababli API xabari qayta kelsa takroriy xarajat
 * yaratilmaydi, kech kelgan dostavka narxi esa buyurtma natijasini yangilaydi.
 */
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { today, period as periodOf } from './time.js';

export class LedgerError extends Error {}

/** Nol bo'lmagan, butun summali qatorlar; bir xil (hisob, bo'lim) birlashtiriladi */
export function normLines(lines) {
  const map = new Map();
  for (const l of lines || []) {
    if (!l || !l.account) continue;
    const amt = Math.round(Number(l.amount));
    if (!Number.isFinite(amt)) throw new LedgerError(`Noto‘g‘ri summa: ${l.account}`);
    if (!amt) continue;
    const key = `${l.account}|${l.department_id ?? ''}`;
    const cur = map.get(key);
    if (cur) cur.amount += amt;
    else map.set(key, { account: String(l.account), amount: amt, department_id: l.department_id ?? null, memo: l.memo || '' });
  }
  return [...map.values()].filter((l) => l.amount !== 0);
}

export const balanced = (lines) => lines.reduce((s, l) => s + l.amount, 0) === 0;

export function hashOf(d) {
  const lines = normLines(d.lines)
    .map((l) => `${l.account}|${l.department_id ?? ''}|${l.amount}`)
    .sort();
  const body = JSON.stringify([d.accounting_date, d.paid_date || null, d.order_id || null, d.memo || '', lines]);
  return crypto.createHash('sha1').update(body).digest('hex');
}

/* ————————————— Davrlar ————————————— */

export async function closedPeriods(runner) {
  const rows = await q("SELECT period FROM periods WHERE status = 'yopiq'", [], runner);
  return new Set(rows.map((r) => r.period));
}

/** Sana yopiq davrga tushsa — birinchi ochiq kun (bugun). Yozuv yopiq davrga tushmaydi. */
export const openDate = (date, closed) => (closed.has(periodOf(date)) ? today() : date);

/* ————————————— Yozish ————————————— */

/**
 * Yangi jurnal yozuvi. `conn` — tranzaksiya ichidagi ulanish.
 * @returns entry id
 */
export async function postEntry(conn, e) {
  const lines = normLines(e.lines);
  if (!lines.length) throw new LedgerError('Yozuvda summa yo‘q');
  if (!balanced(lines)) {
    throw new LedgerError(`Yozuv muvozanatda emas (${e.source_system}/${e.source_id}/${e.event_type}): ${lines.reduce((s, l) => s + l.amount, 0)}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.accounting_date || ''))) throw new LedgerError('Hisob sanasi noto‘g‘ri');

  const [rs] = await conn.query(
    `INSERT INTO ledger_entries
       (source_system, source_id, event_type, version, accounting_date, paid_date, order_id, memo,
        created_by, created_by_name, reversal_of, reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [e.source_system, String(e.source_id), e.event_type, e.version || 1, e.accounting_date,
      e.paid_date || null, e.order_id || null, String(e.memo || '').slice(0, 255),
      e.created_by || null, String(e.created_by_name || '').slice(0, 120), e.reversal_of || null,
      String(e.reason || '').slice(0, 255)]);
  const id = rs.insertId;
  await conn.query(
    'INSERT INTO ledger_lines (entry_id, account, amount, department_id, memo) VALUES ?',
    [lines.map((l) => [id, l.account, l.amount, l.department_id, String(l.memo || '').slice(0, 255)])]);
  return id;
}

/**
 * Teskari yozuv: asl yozuvning qatorlari teskari ishora bilan. Asl yozuv
 * joyida qoladi (`reversed_by` bilan belgilanadi) — tarix yo'qolmaydi.
 */
export async function reverseEntry(conn, entryId, { reason, userId = null, userName = '', date = null, closed = null }) {
  const orig = await one('SELECT * FROM ledger_entries WHERE id = ? FOR UPDATE', [entryId], conn);
  if (!orig) throw new LedgerError('Yozuv topilmadi');
  if (orig.reversed_by) throw new LedgerError('Bu yozuv allaqachon bekor qilingan');
  if (orig.reversal_of) throw new LedgerError('Teskari yozuvni bekor qilib bo‘lmaydi — yangi yozuv kiriting');
  const lines = await q('SELECT account, amount, department_id, memo FROM ledger_lines WHERE entry_id = ?', [entryId], conn);
  const cl = closed || await closedPeriods(conn);
  const when = openDate(date || orig.accounting_date, cl);
  const [[{ v }]] = await conn.query(
    'SELECT COALESCE(MAX(version), 0) + 1 v FROM ledger_entries WHERE source_system = ? AND source_id = ? AND event_type = ?',
    [orig.source_system, orig.source_id, `${orig.event_type}:rev`]);
  const id = await postEntry(conn, {
    source_system: orig.source_system,
    source_id: orig.source_id,
    event_type: `${orig.event_type}:rev`,
    version: v,
    accounting_date: when,
    paid_date: orig.paid_date,
    order_id: orig.order_id,
    memo: `Bekor: ${orig.memo}`.slice(0, 255),
    created_by: userId,
    created_by_name: userName,
    reversal_of: orig.id,
    reason: reason || 'Tuzatish',
    lines: lines.map((l) => ({ ...l, amount: -Number(l.amount) })),
  });
  await conn.query('UPDATE ledger_entries SET reversed_by = ? WHERE id = ?', [id, orig.id]);
  return id;
}

/* ————————————— Manbadan kelgan holat ————————————— */

/**
 * Bitta manba hodisasini kerakli holatga keltiradi.
 * `desired` — { source_system, source_id, event_type, accounting_date, paid_date,
 *               order_id, memo, lines } yoki null (hodisa endi yo'q — bekor qilinadi).
 * `key` — desired null bo'lganda qaysi hodisa ekanini bildiradi.
 *
 * Qaytaradi: 'same' | 'new' | 'changed' | 'removed' | 'blocked'
 */
export async function applyDesired(conn, key, desired, ctx) {
  const cur = await one(
    'SELECT * FROM postings WHERE source_system = ? AND source_id = ? AND event_type = ? FOR UPDATE',
    [key.source_system, String(key.source_id), key.event_type], conn);
  const closed = ctx.closed;

  if (!desired) {
    if (!cur) return 'same';
    const e = await one('SELECT accounting_date FROM ledger_entries WHERE id = ?', [cur.entry_id], conn);
    if (e && closed.has(periodOf(e.accounting_date))) {
      ctx.blocked.push({ ...key, reason: 'Manbadagi yozuv o‘chirilgan, lekin u yopiq davrda' });
      return 'blocked';
    }
    await reverseEntry(conn, cur.entry_id, { reason: ctx.reason || 'Manbada o‘chirildi yoki shart bajarilmaydi', closed });
    await conn.query('DELETE FROM postings WHERE source_system = ? AND source_id = ? AND event_type = ?',
      [key.source_system, String(key.source_id), key.event_type]);
    return 'removed';
  }

  const lines = normLines(desired.lines);
  const d = { ...desired, lines };
  if (!lines.length) return applyDesired(conn, key, null, ctx);
  const h = hashOf(d);
  if (cur && cur.hash === h) return 'same';

  if (cur) {
    const e = await one('SELECT accounting_date FROM ledger_entries WHERE id = ?', [cur.entry_id], conn);
    if ((e && closed.has(periodOf(e.accounting_date))) || closed.has(periodOf(d.accounting_date))) {
      ctx.blocked.push({ ...key, reason: 'Manba o‘zgardi, lekin yozuv yopiq davrda — tuzatish kerak' });
      return 'blocked';
    }
    await reverseEntry(conn, cur.entry_id, { reason: ctx.reason || 'Manba qiymati o‘zgardi — yangi versiya', closed });
  } else if (closed.has(periodOf(d.accounting_date))) {
    // Yopiq davrga yangi yozuv — kech kelgan ma'lumot. Avtomatik yozilmaydi.
    ctx.blocked.push({ ...key, reason: 'Yopiq davrga tegishli yangi manba yozuvi — tuzatish kerak' });
    return 'blocked';
  }

  // Versiya jurnaldan olinadi: hodisa o'chirilib (postings'da yo'q), keyin qayta
  // paydo bo'lsa eski versiya raqami takrorlanib uq_event ga urilmasin.
  const [[{ v: version }]] = await conn.query(
    'SELECT COALESCE(MAX(version), 0) + 1 v FROM ledger_entries WHERE source_system = ? AND source_id = ? AND event_type = ?',
    [key.source_system, String(key.source_id), key.event_type]);
  const id = await postEntry(conn, { ...d, version, created_by_name: d.created_by_name || 'sinxron' });
  await conn.query(
    `INSERT INTO postings (source_system, source_id, event_type, entry_id, version, hash) VALUES (?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE entry_id = VALUES(entry_id), version = VALUES(version), hash = VALUES(hash)`,
    [key.source_system, String(key.source_id), key.event_type, id, version, h]);
  return cur ? 'changed' : 'new';
}

/**
 * Butun manba tizimini sinxronlash: `desiredList` dagi har bir hodisa
 * kerakli holatga keltiriladi; postings'da bor, lekin ro'yxatda yo'q
 * hodisalar (o'chgan, bekor qilingan) teskari yozuv bilan yopiladi.
 * `scope(key)` berilsa — faqat shu shartga mos mavjud yozuvlar tekshiriladi.
 */
export async function syncSource(conn, sourceSystem, desiredList, ctx, scope = null) {
  const stats = { same: 0, new: 0, changed: 0, removed: 0, blocked: 0 };
  const want = new Map();
  for (const d of desiredList) want.set(`${d.source_id}|${d.event_type}`, d);
  const existing = await q('SELECT source_id, event_type FROM postings WHERE source_system = ?', [sourceSystem], conn);
  for (const d of want.values()) {
    const r = await applyDesired(conn, { source_system: sourceSystem, source_id: d.source_id, event_type: d.event_type }, { ...d, source_system: sourceSystem }, ctx);
    stats[r] += 1;
  }
  for (const ex of existing) {
    if (want.has(`${ex.source_id}|${ex.event_type}`)) continue;
    if (scope && !scope(ex)) continue;
    const r = await applyDesired(conn, { source_system: sourceSystem, source_id: ex.source_id, event_type: ex.event_type }, null, ctx);
    stats[r] += 1;
  }
  return stats;
}
