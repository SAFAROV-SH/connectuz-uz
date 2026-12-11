/**
 * OMBOR: ombor va kuryerdagi sotilmagan tovar; saqlangan tannarx, kirim va chiqim (TZ 2).
 *
 * Tovarga xarid qilish XARAJAT EMAS (TZ 5): u "Tovar qoldig'i" ga kiradi va
 * faqat mijozga topshirilganda tannarx sifatida xarajatga o'tadi.
 * Kirim: kuryer hamkordan olgan tovar (vazifa) + hamkordan qarzga kirim.
 * Chiqim: sotilgan mahsulot tannarxi + hamkorga qaytarish.
 */
import { Router } from 'express';
import { q, V } from '../lib/db.js';
import { wrap } from '../lib/auth.js';
import { rangeOf } from '../lib/time.js';
import { balances, sumBy } from '../lib/books.js';
import { int } from '../lib/rules.js';

const r = Router();

r.get('/', wrap(async (req, res) => {
  const R = rangeOf(req.query);
  const open = await balances({ like: 'inventory', untilExcl: R.from });
  const close = await balances({ like: 'inventory', untilExcl: R.toExcl });
  const mv = await q(`SELECT e.source_system, REPLACE(e.event_type, ':rev', '') ev, l.account,
      SUM(CASE WHEN l.amount > 0 THEN l.amount ELSE 0 END) inn, SUM(CASE WHEN l.amount < 0 THEN -l.amount ELSE 0 END) outt, COUNT(*) n
    FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
    WHERE l.account LIKE 'inventory%' AND e.accounting_date >= ? AND e.accounting_date < ?
    GROUP BY e.source_system, ev, l.account`, [R.from, R.toExcl]);
  const LBL = {
    'vazifa_courier:xarajat': 'Kuryer hamkordan oldi (to‘langan)', 'bugalter:partner_kirim': 'Hamkordan kirim (qarzga)',
    'bugalter:partner_qaytarish': 'Hamkorga qaytarildi', 'mongo_order:sale': 'Sotildi (tannarx)',
    'bugalter:manual': 'Qo‘lda tuzatish',
  };
  const moves = mv.map((x) => ({ ...x, inn: int(x.inn), outt: int(x.outt), label: `${LBL[`${x.source_system}:${x.ev}`] || x.ev}${x.account === 'inventory:packaging' ? ' — qadoq' : ''}` }));

  // Kirim tafsiloti: kuryer xaridlaridagi mahsulotlar va hamkor kirimlari
  const bought = await q(`SELECT i.name, SUM(i.qty) qty, SUM(i.qty * i.price) total, COUNT(DISTINCT e.id) n
    FROM ${V('courier_items')} i JOIN ${V('courier_entries')} e ON e.id = i.entry_id
    WHERE e.kind = 'xarajat' AND e.partner_id IS NOT NULL AND e.entry_date >= ? AND e.entry_date < ?
    GROUP BY i.name ORDER BY total DESC LIMIT 200`, [R.from, R.toExcl]);
  const purchases = await q(`SELECT e.id, e.entry_date, e.amount, e.note, p.name partner, u.full_name courier,
      (SELECT COUNT(*) FROM ${V('courier_items')} i WHERE i.entry_id = e.id) items
    FROM ${V('courier_entries')} e LEFT JOIN ${V('partners')} p ON p.id = e.partner_id LEFT JOIN ${V('users')} u ON u.id = e.courier_id
    LEFT JOIN courier_meta m ON m.courier_entry_id = e.id
    WHERE e.kind = 'xarajat' AND e.partner_id IS NOT NULL AND COALESCE(m.classify,'tovar') = 'tovar'
      AND e.entry_date >= ? AND e.entry_date < ? ORDER BY e.entry_date DESC, e.id DESC LIMIT 300`, [R.from, R.toExcl]);
  // Chiqim tafsiloti: sotilgan mahsulotlar (saqlangan tannarx bilan)
  const sold = await q(`SELECT i.product_id, MAX(i.title) title, SUM(i.qty) qty,
      SUM(CASE WHEN c.unit_cost IS NOT NULL THEN c.unit_cost * c.qty ELSE 0 END) cost,
      SUM(CASE WHEN c.unit_cost IS NULL THEN i.qty ELSE 0 END) missing
    FROM src_orders o JOIN src_order_items i ON i.order_id = o.order_id
    LEFT JOIN order_costs c ON c.order_id = i.order_id AND c.idx = i.idx
    WHERE o.status = 'delivered' AND o.delivered_day >= ? AND o.delivered_day < ?
    GROUP BY i.product_id ORDER BY cost DESC LIMIT 300`, [R.from, R.toExcl]);
  res.json({
    range: R,
    opening: { goods: sumBy(open, (a) => a === 'inventory'), packaging: sumBy(open, (a) => a === 'inventory:packaging') },
    closing: { goods: sumBy(close, (a) => a === 'inventory'), packaging: sumBy(close, (a) => a === 'inventory:packaging') },
    moves, bought, purchases, sold: sold.map((x) => ({ ...x, qty: int(x.qty), cost: int(x.cost), missing: int(x.missing) })),
    note: 'Manfiy qoldiq — sotilgan tovarning xaridi tizimga hali kiritilmaganini bildiradi (masalan, kuryer xaridi yoki hamkor kirimi yozilmagan).',
  });
}));

export default r;
