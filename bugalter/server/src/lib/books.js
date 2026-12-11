/**
 * Hisobot uchun umumiy so'rovlar: hisob qoldiqlari, davr aylanmalari, nomlar.
 * Barcha raqamlar jurnaldan (ledger_lines) olinadi — sahifalar alohida hisob
 * yuritmaydi (TZ 1).
 */
import { q, one, V, tx } from './db.js';
import { labelOf, groupOf, displaySign } from './chart.js';
import { applyDesired, closedPeriods } from './ledger.js';
import { SRC } from './postings.js';

/** Nomlar xaritasi — hisob kodlarini odam o'qiydigan qilish uchun */
export async function names() {
  const [accounts, users, partners, cats, ccs] = await Promise.all([
    q('SELECT id, name FROM accounts'),
    q(`SELECT id, full_name FROM ${V('users')}`),
    q(`SELECT id, name FROM ${V('partners')}`),
    q(`SELECT id, name FROM ${V('expense_categories')}`),
    q('SELECT id, name FROM cost_centers'),
  ]);
  const m = (rows, k = 'name') => Object.fromEntries(rows.map((r) => [r.id, r[k]]));
  return { accounts: m(accounts), users: m(users, 'full_name'), partners: m(partners), cats: m(cats), ccs: m(ccs) };
}

export const label = (code, nm) => labelOf(code, nm);

/**
 * Hisoblar qoldig'i `untilExcl` sanasigacha (o'zi kirmaydi). `like` — prefiks(lar).
 * Qaytaradi: [{ account, balance }]
 */
export async function balances({ like = null, untilExcl = null } = {}) {
  const conds = []; const params = [];
  if (like) {
    const arr = Array.isArray(like) ? like : [like];
    conds.push(`(${arr.map(() => 'l.account LIKE ?').join(' OR ')})`);
    params.push(...arr.map((x) => `${x}%`));
  }
  if (untilExcl) { conds.push('e.accounting_date < ?'); params.push(untilExcl); }
  return (await q(`SELECT l.account, SUM(l.amount) balance FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''} GROUP BY l.account`, params))
    .map((r) => ({ account: r.account, balance: Number(r.balance) || 0 }));
}

/** Davr aylanmasi: [from, toExcl) oralig'idagi hisob bo'yicha yig'indi (bo'lim bilan) */
export async function turnover({ from, toExcl, like = null, byDept = false }) {
  const params = [from, toExcl];
  let w = '';
  if (like) {
    const arr = Array.isArray(like) ? like : [like];
    w = ` AND (${arr.map(() => 'l.account LIKE ?').join(' OR ')})`;
    params.push(...arr.map((x) => `${x}%`));
  }
  return (await q(`SELECT l.account${byDept ? ', l.department_id' : ''}, SUM(l.amount) amount, COUNT(*) n
    FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE e.accounting_date >= ? AND e.accounting_date < ?${w}
    GROUP BY l.account${byDept ? ', l.department_id' : ''}`, params))
    .map((r) => ({ ...r, amount: Number(r.amount) || 0, n: Number(r.n) || 0 }));
}

/** Qatorlar yig'indisi — aylanma (`amount`) yoki qoldiq (`balance`) qatorlari uchun */
export const sumBy = (rows, pred) => rows.filter((r) => pred(r.account)).reduce((s, r) => s + (r.amount ?? r.balance ?? 0), 0);

/** Kompaniya hisobining qoldig'i (boshlang'ich qoldiq ham jurnalda) */
export async function cashBalance(accountId, runner) {
  const r = await one(`SELECT COALESCE(SUM(amount),0) b FROM ledger_lines WHERE account = ?`, [`cash:${accountId}`], runner);
  return Number(r?.b) || 0;
}

/** Kuryer cho'ntagi qoldig'i — vazifa jurnalidan (vazifa `lib/courier.js` dagi BALANCE bilan bir xil) */
export async function courierPocket(userId, method, runner) {
  const r = await one(`SELECT COALESCE(SUM(CASE WHEN kind IN ('berildi','tushum') THEN amount ELSE -amount END),0) b
    FROM ${V('courier_entries')} WHERE courier_id = ? AND method = ?`, [userId, method], runner);
  return Number(r?.b) || 0;
}

/**
 * Hisobning boshlang'ich qoldig'i — jurnalda "opening" hodisasi
 * (Dr hisob / Cr boshlang'ich kapital). O'zgartirilsa yangi versiya yoziladi.
 */
export async function postOpening(account, user) {
  return tx(async (conn) => {
    const ctx = { closed: await closedPeriods(conn), blocked: [], reason: 'Boshlang‘ich qoldiq o‘zgartirildi' };
    const amt = Number(account.opening_balance) || 0;
    const date = account.opening_date || '2026-01-01';
    const d = amt ? {
      source_system: SRC.native, source_id: `acc:${account.id}`, event_type: 'opening',
      accounting_date: String(date).slice(0, 10), memo: `${account.name} — boshlang‘ich qoldiq`,
      created_by: user?.id, created_by_name: user?.full_name,
      lines: [{ account: `cash:${account.id}`, amount: amt }, { account: 'equity:opening', amount: -amt }],
    } : null;
    const r = await applyDesired(conn, { source_system: SRC.native, source_id: `acc:${account.id}`, event_type: 'opening' }, d, ctx);
    if (r === 'blocked') throw Object.assign(new Error('Boshlang‘ich qoldiq sanasi yopiq davrda — o‘zgartirib bo‘lmaydi'), { status: 400 });
    return r;
  });
}

export const decorate = (rows, nm) => rows.map((r) => ({
  ...r, label: labelOf(r.account, nm), group: groupOf(r.account), display: (r.balance ?? r.amount) * displaySign(r.account),
}));
