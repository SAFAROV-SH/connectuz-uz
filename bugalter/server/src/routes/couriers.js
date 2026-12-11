/**
 * KURYERLAR — buxgalter uchun moliyaviy nazorat sahifasi (TZ 6).
 *
 * Bu yerda FAQAT: balans berish, pul olish, hozirgi qoldiq (naqd/karta),
 * tezkor buyurtmalardan yig'ilgan pul va ichki o'tkazmalar tarixi.
 * Mahsulot tanlash, xarid kiritish va kuryer ish paneli bu sahifaga
 * qo'shilmaydi — kuryer ular uchun vazifa'dagi "Balansim" sahifasini ishlatadi.
 *
 * Kuryer hamyoni bitta joyda — vazifa.courier_entries. Bu sahifadan berilgan
 * balans kuryer telefonida (vazifa) shu zahoti ko'rinadi.
 */
import { Router } from 'express';
import { q, one, V, tx, holders } from '../lib/db.js';
import { wrap, bookkeeper, audit } from '../lib/auth.js';
import { rangeOf, okDate, okTime, today } from '../lib/time.js';
import { cashBalance, courierPocket } from '../lib/books.js';
import { postCourierEntry, notifyVazifa, money } from '../lib/immediate.js';
import { refreshIssues } from '../lib/sync.js';
import { int } from '../lib/rules.js';

const r = Router();
const SIGN = "CASE WHEN e.kind IN ('berildi','tushum') THEN e.amount ELSE -e.amount END";

/**
 * Kuryerlar: kuryer bo'limi a'zolari + hamyonida yozuvi borlar.
 * Moliya bo'limida ham turgan odam BUXGALTER hisoblanadi va hamyoni yo'q —
 * vazifa'dagi qoida bilan bir xil (`courierOf`, vazifa/server/src/lib/auth.js).
 */
const IN_DEPT = (flag) => `SELECT ud.user_id FROM ${V('user_departments')} ud JOIN ${V('departments')} d ON d.id = ud.department_id WHERE d.${flag} = 1`;
async function courierList() {
  return q(`SELECT u.id, u.full_name, u.phone, u.avatar, u.status,
      (u.id IN (${IN_DEPT('courier')}) AND u.id NOT IN (${IN_DEPT('finance')})) AS in_dept
    FROM ${V('users')} u
    WHERE (u.id IN (${IN_DEPT('courier')}) AND u.id NOT IN (${IN_DEPT('finance')}))
       OR u.id IN (SELECT DISTINCT courier_id FROM ${V('courier_entries')})
    ORDER BY u.full_name`);
}

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const list = await courierList();
  const ids = list.map((c) => c.id);
  if (!ids.length) return res.json({ range: R, rows: [], totals: {} });

  const bal = await q(`SELECT e.courier_id,
      COALESCE(SUM(CASE WHEN e.method='naqd' THEN ${SIGN} END),0) naqd,
      COALESCE(SUM(CASE WHEN e.method='karta' THEN ${SIGN} END),0) karta,
      COALESCE(SUM(CASE WHEN e.entry_date < ? THEN ${SIGN} END),0) opening
    FROM ${V('courier_entries')} e WHERE e.courier_id IN (${holders(ids)}) GROUP BY e.courier_id`, [R.from, ...ids]);
  const per = await q(`SELECT e.courier_id, e.kind, COUNT(*) n, SUM(e.amount) s,
      SUM(CASE WHEN e.kind='xarajat' AND e.partner_id IS NOT NULL THEN e.amount ELSE 0 END) hamkor
    FROM ${V('courier_entries')} e WHERE e.courier_id IN (${holders(ids)}) AND e.entry_date >= ? AND e.entry_date < ?
    GROUP BY e.courier_id, e.kind`, [...ids, R.from, R.toExcl]);

  // Do'kon bazasidagi tezkor tushum (kuryer naqd yig'gan) — davr bo'yicha
  const links = await q('SELECT mongo_user_id, vazifa_user_id, name FROM courier_links');
  const byV = new Map(); for (const l of links) if (l.vazifa_user_id) { if (!byV.has(l.vazifa_user_id)) byV.set(l.vazifa_user_id, []); byV.get(l.vazifa_user_id).push(l.mongo_user_id); }
  const tez = await q(`SELECT o.courier_mongo_id, COUNT(*) n, SUM(p.amount) s,
      SUM(LEAST(p.amount, o.total_amount - o.discount_amount)) product, SUM(GREATEST(p.amount - (o.total_amount - o.discount_amount), 0)) delivery
    FROM src_payments p JOIN src_orders o ON o.order_id = p.order_id
    WHERE p.state = 'paid' AND p.provider = 'cash' AND o.delivery_type = 'tezkor' AND p.paid_day >= ? AND p.paid_day < ?
    GROUP BY o.courier_mongo_id`, [R.from, R.toExcl]);
  const clearing = await q(`SELECT l.account, SUM(l.amount) b FROM ledger_lines l WHERE l.account LIKE 'clearing:courier:%' GROUP BY l.account`);
  const clr = Object.fromEntries(clearing.map((x) => [x.account.split(':')[2], Number(x.b) || 0]));

  const rows = list.map((c) => {
    const b = bal.find((x) => x.courier_id === c.id) || {};
    const k = (kind) => per.find((x) => x.courier_id === c.id && x.kind === kind) || {};
    const mongoIds = byV.get(c.id) || [];
    const t = tez.filter((x) => mongoIds.includes(x.courier_mongo_id));
    const naqd = int(b.naqd); const karta = int(b.karta);
    const given = int(k('berildi').s); const taken = int(k('qaytardi').s);
    const recorded = int(k('tushum').s); const spent = int(k('xarajat').s);
    return {
      ...c, in_dept: !!c.in_dept, linked: mongoIds.length > 0,
      balance: { naqd, karta, total: naqd + karta },
      opening: int(b.opening),
      given, given_n: int(k('berildi').n), taken, taken_n: int(k('qaytardi').n),
      recorded, recorded_n: int(k('tushum').n),
      spent, spent_n: int(k('xarajat').n), spent_partner: int(k('xarajat').hamkor),
      tezkor: {
        n: t.reduce((a, x) => a + int(x.n), 0), total: t.reduce((a, x) => a + int(x.s), 0),
        product: t.reduce((a, x) => a + int(x.product), 0), delivery: t.reduce((a, x) => a + int(x.delivery), 0),
      },
      // Do'kon "kuryer oldi" degan, lekin hamyonga hali yozilmagan pul (butun tarix)
      unrecorded: clr[String(c.id)] || 0,
    };
  });
  for (const x of rows) x.closing = x.opening + x.given + x.recorded - x.spent - x.taken;
  const totals = rows.reduce((a, x) => {
    for (const key of ['given', 'taken', 'recorded', 'spent', 'unrecorded', 'opening', 'closing']) a[key] = (a[key] || 0) + x[key];
    a.naqd = (a.naqd || 0) + x.balance.naqd; a.karta = (a.karta || 0) + x.balance.karta; a.balance = (a.balance || 0) + x.balance.total;
    a.tezkor = (a.tezkor || 0) + x.tezkor.total; a.tezkor_n = (a.tezkor_n || 0) + x.tezkor.n;
    return a;
  }, {});
  const unlinked = links.filter((l) => !l.vazifa_user_id);
  res.json({ range: R, rows, totals, links, unlinked });
}));

/** Kuryer hamyoni tarixi (vazifa yozuvlari + buxgalteriya belgisi) */
r.get('/:uid/history', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const rows = await q(`SELECT e.*, TIME_FORMAT(e.entry_time, '%H:%i') entry_time, p.name partner, a.name account_name, m.account_id, m.order_id, m.classify, cu.full_name author,
      o.order_number
    FROM ${V('courier_entries')} e
    LEFT JOIN ${V('partners')} p ON p.id = e.partner_id
    LEFT JOIN ${V('users')} cu ON cu.id = e.created_by
    LEFT JOIN courier_meta m ON m.courier_entry_id = e.id
    LEFT JOIN accounts a ON a.id = m.account_id
    LEFT JOIN src_orders o ON o.order_id = m.order_id
    WHERE e.courier_id = ? AND e.entry_date >= ? AND e.entry_date < ?
    ORDER BY e.entry_date DESC, COALESCE(e.entry_time, TIME(e.created_at)) DESC, e.id DESC`, [Number(req.params.uid), R.from, R.toExcl]);
  const ids = rows.map((x) => x.id);
  const items = ids.length ? await q(`SELECT entry_id, name, qty, price FROM ${V('courier_items')} WHERE entry_id IN (${holders(ids)})`, ids) : [];
  res.json({ range: R, rows: rows.map((x) => ({ ...x, items: items.filter((i) => i.entry_id === x.id) })) });
}));

/**
 * Balans berish / pul olish.
 * Maydonlar (TZ 6): kuryer, kompaniya hisobi, kuryerning naqd yoki karta hisobi,
 * summa, sana va soat, izoh, kiritgan foydalanuvchi. Musbat summa; manba hisobda pul
 * yetarli bo'lishi tekshiriladi; ikki hisob bitta atomar operatsiyada yangilanadi.
 */
async function transfer(req, res, kind) {
  const uid = Number(req.params.uid);
  const b = req.body || {};
  // Pulni beradigan odam bilan oladigan odam bir kishi bo'lmasin
  if (uid === req.user.id) return res.status(403).json({ error: 'O‘z hamyoningizga yozuv qila olmaysiz' });
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' });
  const method = b.method === 'karta' ? 'karta' : 'naqd';
  const accountId = Number(b.account_id);
  const acc = await one('SELECT * FROM accounts WHERE id = ? AND active = 1', [accountId]);
  if (!acc) return res.status(400).json({ error: 'Kompaniya hisobini tanlang' });
  const courier = (await courierList()).find((c) => c.id === uid);
  if (!courier) return res.status(404).json({ error: 'Kuryer topilmadi' });
  if (kind === 'berildi' && !courier.in_dept) return res.status(400).json({ error: 'Bu xodim kuryerlar bo‘limida emas' });
  const date = okDate(b.date);
  const time = okTime(b.time);
  const note = String(b.note || '').trim().slice(0, 255);

  const out = await tx(async (conn) => {
    // Manba hisobni qulflab tekshiramiz — ikki buxgalter bir vaqtda bitta pulni bermasin
    await conn.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [accountId]);
    if (kind === 'berildi') {
      const have = await cashBalance(accountId, conn);
      if (have < amount) throw Object.assign(new Error(`"${acc.name}" hisobida pul yetarli emas: qoldiq ${money(have)}`), { status: 400 });
    } else {
      await conn.query(`SELECT id FROM ${V('users')} WHERE id = ? FOR UPDATE`, [uid]);
      const have = await courierPocket(uid, method, conn);
      if (have < amount) throw Object.assign(new Error(`Kuryerning ${method === 'karta' ? 'kartasida' : 'naqd'} puli yetarli emas: ${money(have)}`), { status: 400 });
    }
    const [rs] = await conn.query(
      `INSERT INTO ${V('courier_entries')} (courier_id, kind, method, amount, partner_id, note, entry_date, entry_time, created_by)
       VALUES (?,?,?,?,NULL,?,?,?,?)`, [uid, kind, method, amount, note || (kind === 'berildi' ? `Buxgalteriya: ${acc.name}` : `Qabul: ${acc.name}`), date, time, req.user.id]);
    await conn.query('INSERT INTO courier_meta (courier_entry_id, account_id, created_by) VALUES (?,?,?)', [rs.insertId, accountId, req.user.id]);
    await postCourierEntry(conn, rs.insertId, req.user);
    return rs.insertId;
  });
  await audit(req.user, kind === 'berildi' ? 'kuryerga_berildi' : 'kuryerdan_olindi', String(out), { uid, amount, method, accountId, date, time });
  notifyVazifa(uid, {
    actor_id: req.user.id, type: 'balans',
    title: kind === 'berildi' ? 'Balansingiz to‘ldirildi' : 'Balansingizdan pul yechildi',
    body: kind === 'berildi'
      ? `${money(amount)} ${method === 'karta' ? 'kartaga' : 'naqd'} berildi — ${req.user.full_name}`
      : `${money(amount)} (${method}) buxgalteriyaga topshirildi — ${req.user.full_name}`,
    url: '/kuryer',
  });
  res.status(201).json({ ok: true, entry_id: out });
}

r.post('/:uid/give', bookkeeper, wrap((req, res) => transfer(req, res, 'berildi')));
r.post('/:uid/take', bookkeeper, wrap((req, res) => transfer(req, res, 'qaytardi')));

/**
 * PUT /api/couriers/entries/:id { amount, date, time, note }
 * Berilgan balans (yoki olingan pul) yozuvining summasi, sanasi va soatini
 * tahrirlash. Yozuv turi, kuryer, cho'ntak va kompaniya hisobi o'zgarmaydi.
 *
 * vazifa.courier_entries qatori va jurnal BITTA tranzaksiyada yangilanadi:
 * eski jurnal yozuvi teskari yozuv bilan yopiladi, yangi versiya yoziladi
 * (yozuv o'chirilmaydi — TZ 7). Yopiq davrdagi yozuv yoki yopiq davr sanasi
 * tanlansa — rad etiladi (`immediate.js → apply`).
 *
 * Summa o'zgarsa farq tekshiriladi: balans oshirilsa — kompaniya hisobida pul
 * yetarlimi; kamaytirilsa — kuryer cho'ntagida shuncha pul qolganmi
 * (kuryer uni allaqachon sarflagan bo'lishi mumkin).
 */
r.put('/entries/:id', bookkeeper, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const amount = Math.round(Number(b.amount));
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Summa musbat bo‘lishi kerak' });
  const date = okDate(b.date, null);
  if (!date) return res.status(400).json({ error: 'Sanani tanlang' });
  const time = okTime(b.time);

  const out = await tx(async (conn) => {
    const cur = await one(`SELECT e.*, DATE_FORMAT(e.entry_date, '%Y-%m-%d') d, TIME_FORMAT(e.entry_time, '%H:%i') t, m.account_id, a.name account_name
      FROM ${V('courier_entries')} e
      LEFT JOIN courier_meta m ON m.courier_entry_id = e.id
      LEFT JOIN accounts a ON a.id = m.account_id
      WHERE e.id = ? FOR UPDATE`, [id], conn);
    if (!cur) throw Object.assign(new Error('Yozuv topilmadi'), { status: 404 });
    if (!['berildi', 'qaytardi'].includes(cur.kind)) throw Object.assign(new Error('Bu yerda faqat berilgan balans va olingan pul tahrirlanadi'), { status: 400 });
    if (cur.courier_id === req.user.id) throw Object.assign(new Error('O‘z hamyoningizdagi yozuvni tahrirlay olmaysiz'), { status: 403 });

    const note = b.note === undefined ? cur.note : String(b.note || '').trim().slice(0, 255);
    // Kuryer hamyoni qanchaga o'zgaradi (kompaniya hisobi — teskarisiga)
    const walletDelta = (cur.kind === 'berildi' ? 1 : -1) * (amount - Number(cur.amount));
    if (walletDelta < 0) {
      await conn.query(`SELECT id FROM ${V('users')} WHERE id = ? FOR UPDATE`, [cur.courier_id]);
      const have = await courierPocket(cur.courier_id, cur.method, conn);
      if (have + walletDelta < 0) {
        throw Object.assign(new Error(`Kuryerning ${cur.method === 'karta' ? 'kartasida' : 'naqd'} puli yetarli emas: qoldiq ${money(have)}, kamaytirish ${money(-walletDelta)}`), { status: 400 });
      }
    } else if (walletDelta > 0 && cur.account_id) {
      await conn.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [cur.account_id]);
      const have = await cashBalance(cur.account_id, conn);
      if (have < walletDelta) {
        throw Object.assign(new Error(`"${cur.account_name}" hisobida pul yetarli emas: qoldiq ${money(have)}, qo‘shimcha ${money(walletDelta)}`), { status: 400 });
      }
    }

    await conn.query(`UPDATE ${V('courier_entries')} SET amount = ?, entry_date = ?, entry_time = ?, note = ? WHERE id = ?`,
      [amount, date, time, note, id]);
    await postCourierEntry(conn, id, req.user);
    return cur;
  });

  const before = { amount: Number(out.amount), date: out.d, time: out.t };
  const changed = before.amount !== amount || before.date !== date || before.time !== time;
  await audit(req.user, 'kuryer_yozuv_tahrir', String(id), { uid: out.courier_id, kind: out.kind, before, after: { amount, date, time } });
  if (changed) {
    const what = before.amount !== amount ? `${money(before.amount)} → ${money(amount)}` : `sana ${date}${time ? ` ${time}` : ''}`;
    notifyVazifa(out.courier_id, {
      actor_id: req.user.id, type: 'balans',
      title: out.kind === 'berildi' ? 'Berilgan balans tahrirlandi' : 'Olingan pul yozuvi tahrirlandi',
      body: `${what} — ${req.user.full_name}`,
      url: '/kuryer',
    });
  }
  res.json({ ok: true });
}));

/**
 * Vazifa'da yozilgan (manbasi ko'rsatilmagan) yozuvga kompaniya hisobini
 * yoki xarid turini biriktirish. Jurnal shu zahoti yangi versiyaga o'tadi.
 */
r.put('/entries/:id/meta', bookkeeper, wrap(async (req, res) => {
  const id = Number(req.params.id);
  const e = await one(`SELECT id, kind FROM ${V('courier_entries')} WHERE id = ?`, [id]);
  if (!e) return res.status(404).json({ error: 'Yozuv topilmadi' });
  const accountId = req.body?.account_id ? Number(req.body.account_id) : null;
  if (accountId && !(await one('SELECT id FROM accounts WHERE id = ?', [accountId]))) return res.status(400).json({ error: 'Hisob topilmadi' });
  const classify = ['tovar', 'xarajat'].includes(req.body?.classify) ? req.body.classify : null;
  await tx(async (conn) => {
    await conn.query(`INSERT INTO courier_meta (courier_entry_id, account_id, classify, created_by) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE account_id = VALUES(account_id), classify = VALUES(classify)`, [id, accountId, classify, req.user.id]);
    await postCourierEntry(conn, id, req.user);
  });
  await audit(req.user, 'kuryer_belgi', String(id), req.body);
  refreshIssues().catch(() => {});
  res.json({ ok: true });
}));

/* ————— Tezkor tushumlar ————— */

/**
 * Tezkor tushum ro'yxati (TZ 6): buyurtma ID, kuryer, to'lov sanasi, mahsulot
 * to'lovi, dostavka to'lovi, jami olingan pul, naqd yoki karta, payment_id.
 * Click orqali kompaniya hisobiga tushgan pul kuryer yig'gan pulga KIRMAYDI.
 */
r.get('/tezkor', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const rows = await q(`SELECT p.payment_id, p.provider, p.amount, p.paid_day, p.paid_at, o.order_id, o.order_number,
      o.total_amount - o.discount_amount AS product, o.delivery_fee, o.courier_mongo_id, l.vazifa_user_id, l.name courier_name,
      m.courier_entry_id recorded_entry
    FROM src_payments p JOIN src_orders o ON o.order_id = p.order_id
    LEFT JOIN courier_links l ON l.mongo_user_id = o.courier_mongo_id
    LEFT JOIN courier_meta m ON m.order_id = o.order_id
    WHERE p.state = 'paid' AND o.delivery_type = 'tezkor' AND p.paid_day >= ? AND p.paid_day < ?
    ORDER BY p.paid_at DESC`, [R.from, R.toExcl]);
  const out = rows.map((x) => {
    const product = Math.min(int(x.amount), int(x.product));
    return {
      ...x, product, delivery: int(x.amount) - product,
      method: x.provider === 'click' ? 'click' : 'naqd',
      to_courier: x.provider !== 'click',
    };
  });
  const sum = (f) => out.filter(f).reduce((a, x) => a + int(x.amount), 0);
  res.json({
    range: R, rows: out,
    totals: {
      courier: sum((x) => x.to_courier), click: sum((x) => !x.to_courier),
      recorded: sum((x) => x.to_courier && x.recorded_entry), unrecorded: sum((x) => x.to_courier && !x.recorded_entry),
    },
  });
}));

/**
 * POST /api/couriers/tezkor/record { payment_ids }
 * Do'konda "kuryer naqd oldi" deb turgan tushumni kuryer hamyoniga yozish.
 * Bitta buyurtma bir marta yoziladi (courier_meta.order_id UNIQUE).
 */
r.post('/tezkor/record', bookkeeper, wrap(async (req, res) => {
  const ids = (req.body?.payment_ids || []).map(String).slice(0, 300);
  if (!ids.length) return res.status(400).json({ error: 'To‘lov tanlanmagan' });
  const rows = await q(`SELECT p.payment_id, p.amount, p.paid_day, o.order_id, o.order_number, l.vazifa_user_id
    FROM src_payments p JOIN src_orders o ON o.order_id = p.order_id
    LEFT JOIN courier_links l ON l.mongo_user_id = o.courier_mongo_id
    WHERE p.payment_id IN (${holders(ids)}) AND p.state = 'paid' AND p.provider = 'cash' AND o.delivery_type = 'tezkor'`, ids);
  const done = []; const skipped = [];
  for (const x of rows) {
    if (!x.vazifa_user_id) { skipped.push({ order: x.order_number, why: 'kuryer vazifa xodimiga bog‘lanmagan' }); continue; }
    try {
      await tx(async (conn) => {
        const [ex] = await conn.query('SELECT courier_entry_id FROM courier_meta WHERE order_id = ? FOR UPDATE', [x.order_id]);
        if (ex.length) throw Object.assign(new Error('allaqachon yozilgan'), { skip: true });
        const [rs] = await conn.query(
          `INSERT INTO ${V('courier_entries')} (courier_id, kind, method, amount, partner_id, note, entry_date, created_by)
           VALUES (?,'tushum','naqd',?,NULL,?,?,?)`,
          [x.vazifa_user_id, int(x.amount), `${x.order_number} — tezkor tushum (buxgalteriya)`, x.paid_day || today(), req.user.id]);
        await conn.query('INSERT INTO courier_meta (courier_entry_id, order_id, created_by) VALUES (?,?,?)', [rs.insertId, x.order_id, req.user.id]);
        await postCourierEntry(conn, rs.insertId, req.user);
      });
      done.push(x.order_number);
    } catch (e) {
      if (e.skip || e.code === 'ER_DUP_ENTRY') skipped.push({ order: x.order_number, why: 'allaqachon yozilgan' });
      else throw e;
    }
  }
  await audit(req.user, 'tezkor_yozildi', '', { done: done.length, skipped: skipped.length });
  res.json({ ok: true, done, skipped });
}));

/** Do'kon kuryerini vazifa xodimiga bog'lash (qo'lda) */
r.put('/links/:mongoId', bookkeeper, wrap(async (req, res) => {
  const vid = req.body?.vazifa_user_id ? Number(req.body.vazifa_user_id) : null;
  if (vid && !(await one(`SELECT id FROM ${V('users')} WHERE id = ?`, [vid]))) return res.status(400).json({ error: 'Xodim topilmadi' });
  const rs = await q('UPDATE courier_links SET vazifa_user_id = ?, auto = 0 WHERE mongo_user_id = ?', [vid, String(req.params.mongoId)]);
  if (!rs.affectedRows) return res.status(404).json({ error: 'Kuryer topilmadi' });
  await audit(req.user, 'kuryer_boglandi', String(req.params.mongoId), { vid });
  res.json({ ok: true, note: 'To‘lov yozuvlari keyingi sinxronda yangi kuryerga o‘tadi' });
}));

export default r;
