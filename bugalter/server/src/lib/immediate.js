/**
 * Foydalanuvchi amali bilan BIR TRANZAKSIYADA jurnal yozuvi.
 *
 * Masalan "kuryerga balans berish": vazifa.courier_entries qatori, uning
 * buxgalteriya belgisi (qaysi hisobdan) va jurnal yozuvi bitta tranzaksiyada
 * yaratiladi — biri saqlanib, ikkinchisi qolib ketishi mumkin emas.
 * Sinxron keyin xuddi shu qoida (`postings.js`) bilan tekshiradi va hash bir
 * xil bo'lgani uchun hech narsa qayta yozmaydi.
 */
import { q, one, V } from './db.js';
import { applyDesired, closedPeriods } from './ledger.js';
import { getSettings } from './settings.js';
import { SRC, courierDesired, expenseDesired, salaryPaymentDesired } from './postings.js';
import { userCcMap, logisticsCcId } from './sync.js';

async function apply(conn, system, d, key, user) {
  const ctx = { closed: await closedPeriods(conn), blocked: [], reason: `Tahrir — ${user?.full_name || ''}` };
  const r = await applyDesired(conn, { source_system: system, ...key },
    d ? { ...d, source_system: system, created_by: user?.id, created_by_name: user?.full_name } : null, ctx);
  if (r === 'blocked') {
    throw Object.assign(new Error('Sana yopilgan hisob davriga tushadi — ochiq davr sanasini tanlang'), { status: 400 });
  }
  return r;
}

export async function postCourierEntry(conn, entryId, user) {
  const e = await one(`SELECT e.*, m.account_id, m.order_id AS m_order_id, m.classify FROM ${V('courier_entries')} e
    LEFT JOIN courier_meta m ON m.courier_entry_id = e.id WHERE e.id = ?`, [entryId], conn);
  if (!e) return null;
  const s = await getSettings();
  const d = courierDesired(e, { account_id: e.account_id, order_id: e.m_order_id, classify: e.classify }, s, { logisticsCc: await logisticsCcId() });
  return apply(conn, SRC.courier, d, { source_id: String(e.id), event_type: e.kind }, user);
}

export async function postExpense(conn, id, user) {
  const x = await one(`SELECT x.*, m.department_id, m.account_id, m.accounting_period, m.paid_amount FROM ${V('expenses')} x
    LEFT JOIN expense_meta m ON m.expense_id = x.id WHERE x.id = ?`, [id], conn);
  // Manba o'chirilgan — jurnalda teskari yozuv bilan yopiladi
  if (!x) return apply(conn, SRC.expense, null, { source_id: String(id), event_type: 'expense' }, user);
  const s = await getSettings();
  return apply(conn, SRC.expense, expenseDesired(x, x, s), { source_id: String(id), event_type: 'expense' }, user);
}

export async function postSalaryPayment(conn, id, user) {
  const e = await one(`SELECT e.*, m.account_id, u.full_name FROM ${V('salary_entries')} e
    LEFT JOIN salary_meta m ON m.salary_entry_id = e.id LEFT JOIN ${V('users')} u ON u.id = e.user_id WHERE e.id = ?`, [id], conn);
  if (!e) return null;
  if (e.kind !== 'avans' && e.kind !== 'tolov') return 'accrual';
  const s = await getSettings();
  const cc = (await userCcMap()).get(e.user_id) || null;
  return apply(conn, SRC.salary, salaryPaymentDesired(e, e, s, cc, e.full_name), { source_id: String(id), event_type: 'salary_pay' }, user);
}

/** Vazifa'ga bildirishnoma (push bilan) — ichki endpoint orqali, javobni kutmaydi */
export function notifyVazifa(userId, payload) {
  const url = process.env.VAZIFA_URL;
  const secret = process.env.PORTAL_SECRET;
  if (!url || !secret || !userId) return;
  fetch(`${url}/api/portal/notify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-portal-secret': secret },
    body: JSON.stringify({ user_id: userId, ...payload }),
    signal: AbortSignal.timeout(5000),
  }).catch((e) => console.error('[notify]', e.message));
}

export const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`;
void q;
