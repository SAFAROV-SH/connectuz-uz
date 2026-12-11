/**
 * TZ 9 — qabul sinovlari: jurnal oqimlari JONLI bazada, lekin har bir test
 * tranzaksiya ichida va oxirida ROLLBACK qilinadi — haqiqiy ma'lumotga hech
 * narsa yozilmaydi (vazifa.courier_entries ham, bugalter jurnali ham).
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { pool, V } from '../server/src/lib/db.js';
import { postEntry, applyDesired, reverseEntry, normLines } from '../server/src/lib/ledger.js';
import { courierDesired, SRC, paymentDesired, saleDesired } from '../server/src/lib/postings.js';
import { DEFAULT_SETTINGS as S } from '../server/src/lib/rules.js';

after(() => pool.end());

/** Test tranzaksiyasi — oxirida har doim ROLLBACK */
async function sandbox(fn) {
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try { await fn(conn); } finally { await conn.rollback(); conn.release(); }
}
const bal = async (conn, like) => {
  const [[r]] = await conn.query('SELECT COALESCE(SUM(amount),0) s FROM ledger_lines WHERE account LIKE ?', [like]);
  return Number(r.s);
};
const money = (conn) => Promise.all([bal(conn, 'cash:%'), bal(conn, 'courier:%')]).then(([a, b]) => a + b);
const profit = async (conn) => -(await bal(conn, 'rev:%')) - (await bal(conn, 'exp:%'));
const ctx = () => ({ closed: new Set(), blocked: [] });
const TEST_ACC = 999001;

async function fundAccount(conn, amount) {
  await postEntry(conn, { source_system: 'test', source_id: 'fund', event_type: 'opening', accounting_date: '2026-10-01',
    lines: [{ account: `cash:${TEST_ACC}`, amount }, { account: 'equity:opening', amount: -amount }] });
}
async function courierId(conn) {
  const [[c]] = await conn.query(`SELECT u.id FROM ${V('users')} u JOIN ${V('user_departments')} ud ON ud.user_id = u.id JOIN ${V('departments')} d ON d.id = ud.department_id WHERE d.courier = 1 LIMIT 1`);
  return c.id;
}
async function courierOp(conn, uid, kind, amount, method = 'naqd') {
  const [rs] = await conn.query(`INSERT INTO ${V('courier_entries')} (courier_id, kind, method, amount, note, entry_date) VALUES (?,?,?,?, 'TEST', '2026-10-14')`, [uid, kind, method, amount]);
  const e = { id: rs.insertId, courier_id: uid, kind, method, amount, entry_date: '2026-10-14', note: 'TEST' };
  const d = courierDesired(e, { account_id: TEST_ACC }, S);
  await applyDesired(conn, { source_system: SRC.courier, source_id: String(e.id), event_type: kind }, { ...d, source_system: SRC.courier }, ctx());
  return e;
}

test('Kuryerga 100 000 balans: manba −100 000, kuryer +100 000; jami pul va foyda o‘zgarmaydi', () => sandbox(async (conn) => {
  await fundAccount(conn, 500000);
  const uid = await courierId(conn);
  const m0 = await money(conn); const p0 = await profit(conn);
  const c0 = await bal(conn, `courier:${uid}:naqd`);
  await courierOp(conn, uid, 'berildi', 100000);
  assert.equal(await bal(conn, `cash:${TEST_ACC}`), 400000);
  assert.equal(await bal(conn, `courier:${uid}:naqd`) - c0, 100000);
  assert.equal(await money(conn), m0);
  assert.equal(await profit(conn), p0);
}));

test('Kuryerdan 50 000 olish: kuryer −50 000, qabul qilgan hisob +50 000; foyda o‘zgarmaydi', () => sandbox(async (conn) => {
  await fundAccount(conn, 500000);
  const uid = await courierId(conn);
  await courierOp(conn, uid, 'berildi', 100000);
  const p0 = await profit(conn); const m0 = await money(conn);
  const c0 = await bal(conn, `courier:${uid}:naqd`);
  await courierOp(conn, uid, 'qaytardi', 50000);
  assert.equal(await bal(conn, `courier:${uid}:naqd`) - c0, -50000);
  assert.equal(await bal(conn, `cash:${TEST_ACC}`), 450000);
  assert.equal(await profit(conn), p0);
  assert.equal(await money(conn), m0);
}));

test('Xarid 2 × 60 000 (hamkordan qarzga): tovar +120 000, qarz 120 000, xarajat emas', () => sandbox(async (conn) => {
  const p0 = await profit(conn); const inv0 = await bal(conn, 'inventory');
  await postEntry(conn, { source_system: 'test', source_id: 'buy', event_type: 'partner_kirim', accounting_date: '2026-10-14',
    lines: [{ account: 'inventory', amount: 120000 }, { account: 'ap:partner:999', amount: -120000 }] });
  assert.equal(await bal(conn, 'inventory') - inv0, 120000);
  assert.equal(await bal(conn, 'ap:partner:999'), -120000);
  assert.equal(await profit(conn), p0);
}));

test('API xabari qayta yuborildi — takroriy xarajat yaratilmaydi; narx o‘zgarsa yangi versiya', () => sandbox(async (conn) => {
  const key = { source_system: 'test_order', source_id: 'T1', event_type: 'shipment' };
  const d = (a) => ({ ...key, accounting_date: '2026-10-14', order_id: null, memo: 'TEST', lines: [{ account: 'exp:delivery:bts', amount: a }, { account: 'ap:carrier:bts', amount: -a }] });
  assert.equal(await applyDesired(conn, key, d(36000), ctx()), 'new');
  assert.equal(await applyDesired(conn, key, d(36000), ctx()), 'same');
  assert.equal(await applyDesired(conn, key, d(36000), ctx()), 'same');
  assert.equal(await bal(conn, 'exp:delivery:bts') - 0 >= 36000, true);
  const [[n1]] = await conn.query("SELECT COUNT(*) n FROM ledger_entries WHERE source_system = 'test_order'");
  assert.equal(Number(n1.n), 1);
  // Kech kelgan boshqa narx: eski versiya teskari yozuv bilan yopiladi, yangisi yoziladi
  assert.equal(await applyDesired(conn, key, d(40000), ctx()), 'changed');
  const [[s]] = await conn.query("SELECT SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.source_system = 'test_order' AND l.account = 'exp:delivery:bts'");
  assert.equal(Number(s.s), 40000);
  const [[n2]] = await conn.query("SELECT COUNT(*) n FROM ledger_entries WHERE source_system = 'test_order'");
  assert.equal(Number(n2.n), 3);   // asl + teskari + yangi versiya
}));

test('Pochta puli bankka tushdi: olinadigan kamayadi, bank oshadi, savdo ikkinchi marta yozilmaydi', () => sandbox(async (conn) => {
  const o = { order_id: 'T2', order_number: 'ORD-T2', status: 'delivered', delivery_type: 'uzpost', delivered_day: '2026-10-10', total_amount: 100000, discount_amount: 0, delivery_fee: 15000 };
  const sale = saleDesired(o, [{ idx: 0, qty: 1, unit_cost: 50000, confirmed: 1 }], S);
  await applyDesired(conn, { source_system: 'test_order', source_id: 'T2', event_type: 'sale' }, { ...sale, source_system: 'test_order' }, ctx());
  const pay = paymentDesired({ payment_id: 'P2', state: 'paid', provider: 'cash', amount: 115000, paid_day: '2026-10-10' }, o, S);
  await applyDesired(conn, { source_system: 'test_pay', source_id: 'P2', event_type: 'payment' }, { ...pay, source_system: 'test_pay' }, ctx());
  const rev0 = await bal(conn, 'rev:%'); const ar0 = await bal(conn, 'ar:uzpost'); const bank0 = await bal(conn, `cash:${TEST_ACC}`);
  // EKOM: 115 000 − 2% = 112 700 olinadigan
  await postEntry(conn, { source_system: 'test', source_id: 'settle', event_type: 'settlement', accounting_date: '2026-10-14',
    lines: [{ account: `cash:${TEST_ACC}`, amount: 112700 }, { account: 'ar:uzpost', amount: -112700 }] });
  assert.equal(await bal(conn, 'ar:uzpost') - ar0, -112700);
  assert.equal(await bal(conn, `cash:${TEST_ACC}`) - bank0, 112700);
  assert.equal(await bal(conn, 'rev:%'), rev0);
}));

test('Qaytarish/tuzatish: asl yozuv saqlanadi, teskari yozuv bilan tuzatiladi', () => sandbox(async (conn) => {
  const o = { order_id: 'T3', order_number: 'ORD-T3', status: 'delivered', delivery_type: 'bts', delivered_day: '2026-10-10', total_amount: 250000, discount_amount: 0, delivery_fee: 0 };
  const key = { source_system: 'test_order', source_id: 'T3', event_type: 'sale' };
  const costs = [{ idx: 0, qty: 1, unit_cost: 120000, confirmed: 1 }];
  await applyDesired(conn, key, { ...saleDesired(o, costs, S), source_system: 'test_order' }, ctx());
  const [[orig]] = await conn.query("SELECT id FROM ledger_entries WHERE source_system = 'test_order' AND source_id = 'T3'");
  const inv0 = await bal(conn, 'inventory');
  // Buyurtma qaytdi (holat endi delivered emas) → savdo va tannarx teskari
  assert.equal(await applyDesired(conn, key, null, ctx()), 'removed');
  const [[e]] = await conn.query('SELECT reversed_by FROM ledger_entries WHERE id = ?', [orig.id]);
  assert.ok(e.reversed_by, 'asl yozuv joyida, reversed_by belgilangan');
  assert.equal(await bal(conn, 'inventory') - inv0, 120000);   // qaytgan mahsulot tannarxi omborga
  const [[s]] = await conn.query("SELECT SUM(l.amount) s FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE e.source_system = 'test_order' AND e.source_id = 'T3' AND l.account = 'rev:sales'");
  assert.equal(Number(s.s), 0);
}));

test('Yopilgan davrga avtomatik o‘zgarish yozilmaydi', () => sandbox(async (conn) => {
  const key = { source_system: 'test_order', source_id: 'T4', event_type: 'shipment' };
  const c = { closed: new Set(['2026-09']), blocked: [] };
  const d = { ...key, accounting_date: '2026-09-20', memo: 'TEST', lines: [{ account: 'exp:delivery:bts', amount: 1 }, { account: 'ap:carrier:bts', amount: -1 }] };
  assert.equal(await applyDesired(conn, key, d, c), 'blocked');
  assert.equal(c.blocked.length, 1);
}));

test('Muvozanatsiz yozuv rad etiladi; teskari yozuvni bekor qilib bo‘lmaydi', () => sandbox(async (conn) => {
  await assert.rejects(() => postEntry(conn, { source_system: 'test', source_id: 'x', event_type: 'x', accounting_date: '2026-10-14', lines: [{ account: 'cash:1', amount: 5 }] }));
  const id = await postEntry(conn, { source_system: 'test', source_id: 'y', event_type: 'y', accounting_date: '2026-10-14', lines: [{ account: `cash:${TEST_ACC}`, amount: 5 }, { account: 'rev:other', amount: -5 }] });
  const rid = await reverseEntry(conn, id, { reason: 'test', closed: new Set() });
  await assert.rejects(() => reverseEntry(conn, rid, { reason: 'x', closed: new Set() }));
  await assert.rejects(() => reverseEntry(conn, id, { reason: 'x', closed: new Set() }));
  assert.equal(normLines([{ account: 'a', amount: 1 }, { account: 'a', amount: -1 }]).length, 0);
}));
