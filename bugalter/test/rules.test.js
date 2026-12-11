// TZ 9 — qabul sinovlari: sof hisob qoidalari (bazasiz)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expectedDelivery, deliveryDiff, paymentCharges, orderResult, feeOf, DEFAULT_SETTINGS as S, mergeSettings, taxOf,
} from '../server/src/lib/rules.js';
import { orderAmounts, saleDesired, shipmentDesired } from '../server/src/lib/postings.js';
import { normLines, balanced } from '../server/src/lib/ledger.js';

test('UzPost punkt 70 000 va 70 001: mijoz 15 000 / 0', () => {
  assert.equal(expectedDelivery('uzpost_pickup', 70000), 15000);
  assert.equal(expectedDelivery('uzpost_pickup', 70001), 0);
});

test('BTS punkt 200 000 va 200 001: mijoz 29 000 / 0', () => {
  assert.equal(expectedDelivery('bts_pickup', 200000), 29000);
  assert.equal(expectedDelivery('bts_pickup', 200001), 0);
});

test('Uygacha va tezkor — bepul chegara yo‘q', () => {
  assert.equal(expectedDelivery('uzpost_home', 5_000_000), 29000);
  assert.equal(expectedDelivery('bts_home', 5_000_000), 48000);
  assert.equal(expectedDelivery('tezkor', 5_000_000), 35000);
});

test('TZ 4 jadvali: kompaniya qoplagan summa', () => {
  assert.equal(deliveryDiff(0, 22000).covered, 22000);       // UzPost, 95 000
  assert.equal(deliveryDiff(15000, 22000).covered, 7000);    // UzPost, 65 000
  assert.equal(deliveryDiff(0, 36000).covered, 36000);       // BTS, 250 000
  assert.equal(deliveryDiff(29000, 20000).excess, 9000);
  assert.equal(deliveryDiff(29000, 20000).result, 9000);
});

test('API xarajati null — 0 emas, natija yakuniy emas', () => {
  const d = deliveryDiff(15000, null);
  assert.equal(d.pending, true);
  assert.equal(d.covered, null);
  const r = orderResult({ P: 100000, T: 60000, D: 15000, A: null });
  assert.equal(r.value, null);
  assert.equal(r.final, false);
  assert.deepEqual(r.missing, ['dostavka']);
  // Yozuv ham yaratilmaydi
  const o = { order_id: 'x', order_number: 'ORD-X', delivery_type: 'uzpost', status: 'delivered', delivered_day: '2026-10-01', shipment_cost: null, handed_off_at: '2026-09-30 10:00:00' };
  assert.equal(shipmentDesired(o, S), null);
});

test('Click yoki EKOM — faqat tegishli komissiya', () => {
  const click = paymentCharges({ provider: 'click', deliveryType: 'uzpost', gross: 100000 }, S);
  assert.deepEqual([click.rule, click.fee, click.bank], ['click', 2000, 0]);
  const up = paymentCharges({ provider: 'cash', deliveryType: 'uzpost', gross: 100000 }, S);
  assert.deepEqual([up.rule, up.fee], ['uzpost', 2000]);
  const bts = paymentCharges({ provider: 'cash', deliveryType: 'bts', gross: 100000 }, S);
  assert.deepEqual([bts.rule, bts.fee], ['bts', 3000]);
  const tez = paymentCharges({ provider: 'cash', deliveryType: 'tezkor', gross: 100000 }, S);
  assert.deepEqual([tez.rule, tez.fee, tez.bank], [null, 0, 0]);
});

test('Aloqabank 1% hamma buyurtmaga avtomatik qo‘shilmaydi', () => {
  assert.equal(paymentCharges({ provider: 'click', deliveryType: 'bts', gross: 100000 }, S).bank, 0);
  const s2 = mergeSettings({ bank_fee_applies: 'ekom' });
  assert.equal(paymentCharges({ provider: 'click', deliveryType: 'bts', gross: 100000 }, s2).bank, 0);
  assert.equal(paymentCharges({ provider: 'cash', deliveryType: 'bts', gross: 100000 }, s2).bank, 1000);
});

test('Komissiya API narxi ichida bo‘lsa ikki marta ayirilmaydi', () => {
  const s2 = mergeSettings({ commission_in_api_cost: { bts: true } });
  assert.equal(paymentCharges({ provider: 'cash', deliveryType: 'bts', gross: 100000 }, s2).fee, 0);
});

test('Soliq bazasi foyda deb avtomatik olinmaydi', () => {
  assert.equal(taxOf({ P: 100000, D: 15000 }, S), 0);
  assert.equal(taxOf({ P: 100000, D: 15000 }, mergeSettings({ tax: { base: 'sales' } })), 1000);
});

test('Pul butun so‘mda, float emas', () => {
  assert.equal(feeOf(33333, 200), 667);
  assert.ok(Number.isInteger(feeOf(12345, 300)));
});

test('Buyurtma natijasi formulasi P − T + D − A − C − B − Q', () => {
  const r = orderResult({ P: 250000, T: 120000, D: 0, A: 36000, C: 7500, B: 0, Q: 3000 });
  assert.equal(r.value, 250000 - 120000 + 0 - 36000 - 7500 - 0 - 3000);
});

test('Xarid 2 × 60 000 — tannarx 120 000 snapshotdan; katalog o‘zgarsa ham o‘zgarmaydi', () => {
  const o = { order_id: 'o1', order_number: 'ORD-1', status: 'delivered', delivered_day: '2026-10-05', total_amount: 300000, discount_amount: 0, delivery_fee: 0 };
  const costs = [{ idx: 0, qty: 2, unit_cost: 60000, confirmed: 1 }];
  assert.equal(orderAmounts(o, costs).T, 120000);
  const sale = saleDesired(o, costs, S);
  const lines = normLines(sale.lines);
  assert.ok(balanced(lines));
  assert.equal(lines.find((l) => l.account === 'exp:cogs').amount, 120000);
  assert.equal(lines.find((l) => l.account === 'inventory').amount, -120000);
  // Tannarx noma'lum qator — T null, natija vaqtinchalik
  assert.equal(orderAmounts(o, [...costs, { idx: 1, qty: 1, unit_cost: null }]).T, null);
});

test('Bekor qilingan buyurtma savdo daromadiga kirmaydi, jo‘natilgan bo‘lsa dostavka xarajati qoladi', () => {
  const o = { order_id: 'o2', order_number: 'ORD-2', status: 'canceled', delivery_type: 'bts', delivered_day: null, created_day: '2026-10-01', handed_off_at: '2026-10-02 10:00:00', shipment_cost: 37000, total_amount: 100000, discount_amount: 0, delivery_fee: 29000 };
  assert.equal(saleDesired(o, [], S), null);
  const sh = shipmentDesired(o, S);
  assert.equal(normLines(sh.lines).find((l) => l.account === 'exp:delivery:bts').amount, 37000);
});
