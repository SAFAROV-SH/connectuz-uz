/**
 * iPad do'koni — savdo, marja, kassa va xarajat qoidalari BITTA joyda.
 *
 * FORMULALAR (hech biri saqlanmaydi — har safar jurnaldan hisoblanadi):
 *   sotilgan narx = naqd + karta + o'tkazma        (mijoz to'lagan pul)
 *   sof foyda     = sotilgan narx − olingan narx   (har bir qurilma)
 *   marja         = sof foyda / sotilgan narx × 100
 *   oy foydasi    = Σ sof foyda − Σ do'kon xarajatlari
 *
 * KASSA uch cho'ntakda yuritiladi — naqd, karta (plastik) va o'tkazma
 * (perechisleniya). Har bir cho'ntak qoldig'i:
 *   + savdodan shu usulda tushgan pul
 *   − shu usulda to'langan xarajat
 *   + kassaga qo'yilgan pul (kirim)  − kassadan olib ketilgan pul (chiqim)
 * Qoldiq ham saqlanmaydi (kuryer balansi bilan bir xil sabab): saqlangan raqam
 * bir kun kelib yozuvlarga zid bo'lib qolardi.
 */

import { q } from './db.js';

/** To'lov usullari. Mijozdagi `IPAD_METHODS` (`client/src/lib/ipad.js`) shu bilan bir xil. */
export const METHODS = ['naqd', 'karta', 'otkazma'];
export const okMethod = (m) => (METHODS.includes(String(m)) ? String(m) : 'naqd');

/**
 * Do'kon xarajati turlari — ro'yxat qat'iy, chunki kesim shular bo'yicha
 * chiziladi va «Ijara» / «ijara puli» ikki qatorga bo'linib ketmasin.
 * «Boshqa» da nima olingani faqat izohdan ma'lum — izoh majburiy.
 */
export const EXPENSE_KINDS = ['ijara', 'yol', 'reklama', 'obed', 'kommunal', 'maosh', 'boshqa'];
export const okCategory = (c) => (EXPENSE_KINDS.includes(String(c)) ? String(c) : 'boshqa');

export const CASH_KINDS = ['kirim', 'chiqim'];
export const okCashKind = (k) => (CASH_KINDS.includes(String(k)) ? String(k) : null);

export const HOLAT = ['yangi', 'ishlatilgan'];
export const okHolat = (h) => (HOLAT.includes(String(h)) ? String(h) : 'yangi');

/** Summa — butun son, manfiy emas */
export const okAmount = (v) => Math.max(0, Math.round(Number(v) || 0));
export const clip = (v, n) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, n);

/** Sotilgan narx SQL'da — to'lovlar yig'indisi */
export const PRICE = (t = 's') => `(${t}.pay_naqd + ${t}.pay_karta + ${t}.pay_otkazma)`;
/** Sof foyda SQL'da */
export const PROFIT = (t = 's') => `(${PRICE(t)} - ${t}.buy_price)`;

const num = (v) => Number(v) || 0;

/** Savdo qatoriga hisoblangan maydonlarni qo'shadi */
export const saleView = (s) => {
  const price = num(s.pay_naqd) + num(s.pay_karta) + num(s.pay_otkazma);
  const buy = num(s.buy_price);
  const profit = price - buy;
  return {
    ...s,
    buy_price: buy,
    pay_naqd: num(s.pay_naqd), pay_karta: num(s.pay_karta), pay_otkazma: num(s.pay_otkazma),
    sell_price: price,
    profit,
    margin: price > 0 ? Math.round((profit / price) * 1000) / 10 : 0,
  };
};

/**
 * Kassa qoldig'i — cho'ntaklar kesimida. `before` berilsa, shu sanadan
 * OLDINGI holat (kun boshidagi qoldiq), berilmasa — hozirgi.
 */
export async function cashBalance(before = null) {
  const w = (col) => (before ? ` WHERE ${col} < ?` : '');
  const p = before ? [before] : [];

  const [[sales], [exps], [moves]] = await Promise.all([
    q(`SELECT COALESCE(SUM(pay_naqd),0) naqd, COALESCE(SUM(pay_karta),0) karta, COALESCE(SUM(pay_otkazma),0) otkazma
         FROM ipad_sales${w('sale_date')}`, p),
    q(`SELECT ${METHODS.map((m) => `COALESCE(SUM(CASE WHEN method='${m}' THEN amount END),0) ${m}`).join(', ')}
         FROM ipad_expenses${w('spend_date')}`, p),
    q(`SELECT ${METHODS.map((m) => `COALESCE(SUM(CASE WHEN method='${m}' THEN
           CASE WHEN kind='kirim' THEN amount ELSE -amount END END),0) ${m}`).join(', ')}
         FROM ipad_cash${w('entry_date')}`, p),
  ]);

  const out = {};
  for (const m of METHODS) out[m] = num(sales?.[m]) - num(exps?.[m]) + num(moves?.[m]);
  out.total = METHODS.reduce((s, m) => s + out[m], 0);
  return out;
}

/**
 * Bir kunlik kassa hisoboti: kun boshidagi qoldiq, kun davomidagi kirim/chiqim
 * va kun oxiridagi qoldiq — har bir cho'ntak uchun alohida.
 */
export async function cashDay(day, nextDay) {
  const empty = () => Object.fromEntries(METHODS.map((m) => [m, 0]));
  const [opening, [sales], exps, moves] = await Promise.all([
    cashBalance(day),
    q(`SELECT COUNT(*) n, COALESCE(SUM(pay_naqd),0) naqd, COALESCE(SUM(pay_karta),0) karta,
              COALESCE(SUM(pay_otkazma),0) otkazma
         FROM ipad_sales WHERE sale_date >= ? AND sale_date < ?`, [day, nextDay]),
    q(`SELECT method, COALESCE(SUM(amount),0) s, COUNT(*) n FROM ipad_expenses
        WHERE spend_date >= ? AND spend_date < ? GROUP BY method`, [day, nextDay]),
    q(`SELECT kind, method, COALESCE(SUM(amount),0) s FROM ipad_cash
        WHERE entry_date >= ? AND entry_date < ? GROUP BY kind, method`, [day, nextDay]),
  ]);

  const income = empty(); const spent = empty(); const cashIn = empty(); const cashOut = empty();
  for (const m of METHODS) income[m] = num(sales?.[m]);
  for (const e of exps) spent[e.method] = num(e.s);
  for (const c of moves) (c.kind === 'kirim' ? cashIn : cashOut)[c.method] = num(c.s);

  const closing = {};
  for (const m of METHODS) closing[m] = opening[m] + income[m] - spent[m] + cashIn[m] - cashOut[m];
  const sum = (o) => METHODS.reduce((s, m) => s + o[m], 0);

  return {
    day,
    sales_count: num(sales?.n),
    expenses_count: exps.reduce((s, e) => s + num(e.n), 0),
    opening: { ...opening },
    income: { ...income, total: sum(income) },
    spent: { ...spent, total: sum(spent) },
    cash_in: { ...cashIn, total: sum(cashIn) },
    cash_out: { ...cashOut, total: sum(cashOut) },
    closing: { ...closing, total: sum(closing) },
  };
}
