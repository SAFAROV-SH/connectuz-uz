/**
 * MANBA HODISASI → JURNAL YOZUVI (TZ 3 — "Voqealar bo'yicha hisob").
 *
 * Har bir funksiya bitta hodisaning "kerakli" yozuvini quradi. Ular ham
 * sinxronlashda (`sync.js`), ham foydalanuvchi amalida (masalan kuryerga balans
 * berish — `routes/couriers.js`) ishlatiladi, shuning uchun qoida ikki joyda
 * alohida yozilmaydi.
 *
 * Belgilar: P — chegirmadan keyingi mahsulot savdosi, T — saqlangan tannarx,
 * D — mijoz dostavka to'lovi, A — haqiqiy dostavka xarajati, C — komissiya,
 * B — bank xarajati, Q — qadoq.
 */
import { A } from './chart.js';
import { int, paymentCharges, taxOf } from './rules.js';
import { lastDayOf } from './time.js';

export const SRC = {
  order: 'mongo_order',
  payment: 'mongo_payment',
  courier: 'vazifa_courier',
  expense: 'vazifa_expense',
  salary: 'vazifa_salary',
  native: 'bugalter',
};

/** Kompaniya hisobi: belgilangan → sozlamadagi sukut → "Tekshirish kerak" */
export const moneyAccount = (accountId, fallbackId) => {
  if (accountId) return A.cash(accountId);
  if (fallbackId) return A.cash(fallbackId);
  return A.suspense;
};

/** Buyurtmaning P, D va T qiymatlari (T — barcha qatorlar ma'lum bo'lsagina) */
export function orderAmounts(o, costs = []) {
  const P = int(o.total_amount) - int(o.discount_amount);
  const D = int(o.delivery_fee);
  let T = 0; let known = 0; let confirmed = 0;
  for (const c of costs) {
    if (c.unit_cost === null || c.unit_cost === undefined) continue;
    T += int(c.unit_cost) * int(c.qty || 1);
    known += 1;
    if (c.confirmed) confirmed += 1;
  }
  const complete = costs.length > 0 && known === costs.length;
  return { P, D, T: complete ? T : null, T_known: T, costs_total: costs.length, costs_known: known, costs_confirmed: confirmed };
}

/**
 * MIJOZGA TOPSHIRILDI — savdo va tannarx foyda hisobotiga tushadi, tovar
 * qoldig'i kamayadi. Faqat `status = delivered` bo'lsa. Bekor qilingan,
 * topshirilmagan buyurtma savdo daromadiga kirmaydi.
 *
 * Mijoz to'lovi bu yerda EMAS — u alohida hodisa (`paymentDesired`): sotuv
 * va pul tushumi bir-birini ikki marta yozmasligi uchun "mijozdan olinadigan"
 * (ar:customer) hisobi orqali bog'lanadi.
 */
export function saleDesired(o, costs, s) {
  if (o.status !== 'delivered' || !o.delivered_day) return null;
  const { P, D, T_known } = orderAmounts(o, costs);
  const Q = int(s.packaging_cost);
  const tax = taxOf({ P, D }, s);
  const lines = [
    { account: A.arCustomer, amount: P + D },
    { account: A.revSales, amount: -P },
    { account: A.revDelivery, amount: -D },
    // Tannarx — faqat ma'lum qatorlar. Noma'lum qator 0 deb olinmaydi: buyurtma
    // natijasi "vaqtinchalik" bo'lib qoladi va Tekshirish kerak ro'yxatiga tushadi.
    { account: A.cogs, amount: T_known },
    { account: A.inventory, amount: -T_known },
    { account: A.expPackaging, amount: Q },
    { account: A.packaging, amount: -Q },
    { account: A.expTax, amount: tax },
    { account: A.taxPayable, amount: -tax },
  ];
  return {
    source_id: o.order_id,
    event_type: 'sale',
    accounting_date: o.delivered_day,
    order_id: o.order_id,
    memo: `${o.order_number} — mijozga topshirildi`,
    lines,
  };
}

/**
 * API HAQIQIY DOSTAVKA NARXINI BERDI. A null bo'lsa yozuv YO'Q (0 emas).
 * Bekor qilingan, lekin jo'natilgan buyurtmaning ham haqiqiy xarajati saqlanadi.
 */
export function shipmentDesired(o, s) {
  const isPost = o.delivery_type === 'uzpost' || o.delivery_type === 'bts';
  let cost = null;
  if (isPost) {
    if (o.shipment_cost === null || o.shipment_cost === undefined) return null;
    // Hali jo'natilmagan va yetkazilmagan buyurtmada API narxi faqat taxmin
    if (!o.handed_off_at && o.status !== 'delivered') return null;
    cost = int(o.shipment_cost);
  } else if (o.delivery_type === 'tezkor') {
    if (o.status !== 'delivered' || !int(s.tezkor_cost)) return null;
    cost = int(s.tezkor_cost);
  } else return null;
  if (!cost) return null;
  const day = o.delivered_day || (o.handed_off_at ? String(o.handed_off_at).slice(0, 10) : null) || o.created_day;
  return {
    source_id: o.order_id,
    event_type: 'shipment',
    accounting_date: day,
    order_id: o.order_id,
    memo: `${o.order_number} — ${o.delivery_type} haqiqiy dostavka`,
    lines: [
      { account: A.expDelivery(o.delivery_type), amount: cost },
      { account: A.apCarrier(o.delivery_type), amount: -cost },
    ],
  };
}

/**
 * MIJOZ TO'LADI.
 *   click         → Click'dan olinadigan; Click 2% komissiya
 *   naqd + pochta → EKOM: pochtadan olinadigan; UzPost 2% / BTS 3%
 *   naqd + tezkor → kuryer qo'lida (tezkor tushum, kuryer hamyoniga yozilguncha
 *                   "yozilmagan tushum" hisobida turadi)
 * Daromad bu yerda yozilmaydi — u topshirishda (sale). Shuning uchun pul bankka
 * tushganda ham savdo ikkinchi marta yozilmaydi.
 */
export function paymentDesired(p, o, s, courierKey) {
  if (p.state !== 'paid' || !o) return null;
  const ch = paymentCharges({ provider: p.provider, deliveryType: o.delivery_type, gross: p.amount }, s);
  const day = p.paid_day || String(p.created_at).slice(0, 10);
  const lines = [{ account: A.arCustomer, amount: -ch.gross }];
  if (ch.rule) {
    lines.push({ account: A.arProvider(ch.rule), amount: ch.gross });
    lines.push({ account: A.expCommission(ch.rule), amount: ch.fee });
    lines.push({ account: A.arProvider(ch.rule), amount: -ch.fee });
    lines.push({ account: A.expCommission('bank'), amount: ch.bank });
    lines.push({ account: A.arProvider(ch.rule), amount: -ch.bank });
  } else {
    // Tezkor naqd: kuryer yig'di
    lines.push({ account: A.clearing(courierKey || 'm0'), amount: ch.gross });
  }
  return {
    source_id: p.payment_id,
    event_type: 'payment',
    accounting_date: day,
    paid_date: day,
    order_id: o.order_id,
    memo: `${o.order_number} — to‘lov (${p.provider}${ch.rule && ch.rule !== 'click' ? ' / EKOM' : ''})`,
    lines,
  };
}

/**
 * KURYER HAMYONI HARAKATI (vazifa.courier_entries).
 *   berildi  — kompaniya hisobidan kuryerga: pul faqat joyini o'zgartiradi
 *   qaytardi — kuryerdan kompaniya hisobiga
 *   tushum   — tezkor buyurtma puli kuryer hamyoniga yozildi
 *   xarajat  — hamkorga (tovar xaridi → tovar qoldig'i) yoki boshqa xarajat
 */
export function courierDesired(e, meta, s, { logisticsCc = null } = {}) {
  const wallet = A.courier(e.courier_id, e.method);
  const amt = int(e.amount);
  if (!amt) return null;
  const acc = moneyAccount(meta?.account_id, s.default_accounts?.courier);
  let lines; let memo;
  switch (e.kind) {
    case 'berildi':
      lines = [{ account: wallet, amount: amt }, { account: acc, amount: -amt }];
      memo = 'Kuryerga balans berildi';
      break;
    case 'qaytardi':
      lines = [{ account: acc, amount: amt }, { account: wallet, amount: -amt }];
      memo = 'Kuryerdan pul olindi';
      break;
    case 'tushum':
      lines = [{ account: wallet, amount: amt }, { account: A.clearing(e.courier_id), amount: -amt }];
      memo = 'Tezkor tushum kuryer hamyoniga yozildi';
      break;
    case 'xarajat': {
      const goods = e.partner_id && meta?.classify !== 'xarajat';
      lines = goods
        ? [{ account: A.inventory, amount: amt }, { account: wallet, amount: -amt }]
        : [{ account: A.expCourierOther, amount: amt, department_id: logisticsCc }, { account: wallet, amount: -amt }];
      memo = goods ? 'Kuryer hamkordan tovar oldi' : 'Kuryer — boshqa xarajat';
      break;
    }
    default: return null;
  }
  return {
    source_id: String(e.id),
    event_type: e.kind,
    accounting_date: String(e.entry_date).slice(0, 10),
    paid_date: String(e.entry_date).slice(0, 10),
    order_id: meta?.order_id || null,
    memo: `${memo}${e.note ? ` — ${e.note}` : ''}`,
    lines,
  };
}

/**
 * CHIQIM (vazifa.expenses). Hisob davri va to'langan sana alohida (TZ 5):
 * `accounting_period` berilsa xarajat o'sha oyga yoziladi. To'lanmagan qism
 * "boshqa to'lanmagan xarajat" (qarz) bo'lib turadi.
 */
export function expenseDesired(x, meta, s) {
  const amt = int(x.amount);
  if (!amt) return null;
  const spend = String(x.spend_date).slice(0, 10);
  const per = meta?.accounting_period;
  const accDate = per && per !== spend.slice(0, 7) ? (per < spend.slice(0, 7) ? lastDayOf(per) : `${per}-01`) : spend;
  const paid = meta?.paid_amount === null || meta?.paid_amount === undefined ? amt : Math.min(amt, Math.max(0, int(meta.paid_amount)));
  const dept = meta?.department_id || null;
  return {
    source_id: String(x.id),
    event_type: 'expense',
    accounting_date: accDate,
    paid_date: spend,
    memo: `Chiqim${x.note ? ` — ${x.note}` : ''}`,
    lines: [
      { account: A.expCat(x.category_id), amount: amt, department_id: dept },
      { account: moneyAccount(meta?.account_id, s.default_accounts?.expense), amount: -paid },
      { account: A.apOther, amount: -(amt - paid), department_id: dept },
    ],
  };
}

/**
 * OYLIK HISOBLANDI — hisoblangan oyida xarajat (oyning oxirgi kuni).
 * accrued = oylik + bonus − jarima (vazifa `lib/payroll.js` bilan bir xil).
 */
export function accrualDesired(u, per, accrued, cc) {
  const amt = int(accrued);
  if (!amt) return null;
  return {
    source_id: `${u.id}:${per}`,
    event_type: 'accrual',
    accounting_date: lastDayOf(per),
    memo: `${u.full_name} — ${per} oyligi hisoblandi`,
    lines: [
      { account: A.expSalary, amount: amt, department_id: cc },
      { account: A.apSalary(u.id), amount: -amt, department_id: cc },
    ],
  };
}

/**
 * OYLIK TO'LANDI (avans yoki to'lov). Bu xarajat EMAS — oylik qarzini
 * kamaytiradi. Shuning uchun avans oylik xarajati bilan ikki marta sanalmaydi.
 */
export function salaryPaymentDesired(e, meta, s, cc, name) {
  const amt = int(e.amount);
  if (!amt || (e.kind !== 'avans' && e.kind !== 'tolov')) return null;
  const day = String(e.entry_date).slice(0, 10);
  return {
    source_id: String(e.id),
    event_type: 'salary_pay',
    accounting_date: day,
    paid_date: day,
    memo: `${name || 'Xodim'} — ${e.kind === 'avans' ? 'avans' : 'oylik to‘lovi'} (${e.period})${e.note ? ` — ${e.note}` : ''}`,
    lines: [
      { account: A.apSalary(e.user_id), amount: amt, department_id: cc },
      { account: moneyAccount(meta?.account_id, s.default_accounts?.salary), amount: -amt },
    ],
  };
}
