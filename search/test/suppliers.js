// «Yetkazib beruvchilar» bo'limi testlari:  npm run test:suppliers
//
// Do'kon bazasiga FAQAT O'QISH uchun ulanadi. Karta fayli vaqtinchalik
// papkaga yoziladi (`SUPPLIERS_STATE_DIR`) — haqiqiy `.state/suppliers.json`
// ga tegilmaydi. Oxirida bazadagi hujjatlar soni o'zgarmaganini tekshiradi.
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(tmpdir(), 'suppliers-test-'));
process.env.SUPPLIERS_STATE_DIR = TMP;

const S = await import('../src/suppliers.js');
const { getDb, closeMongo, __readonlyGuard } = await import('../src/mongo.js');

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.log(`  ✗ ${name} ${extra}`); }
};
const rejects = async (fn, re) => {
  try { await fn(); return false; } catch (e) { return re.test(e.message); }
};

console.log('\n─── 1. Bazaga yozuv yo\'q ───');
ok('qulf yoqilgan', __readonlyGuard.isLocked());
ok('yozuv eshiklari soni o\'zgarmagan (5)', __readonlyGuard.WRITE_ALLOW.length === 5);
const src = readFileSync(new URL('../src/suppliers.js', import.meta.url), 'utf8');
ok('modul hech bir yozuv eshigini chaqirmaydi',
  !/Writer\(|insertOne|updateOne|updateMany|deleteOne|replaceOne|bulkWrite/.test(src.replace(/\/\/.*$/gm, '')));

console.log('\n─── 2. Kiritmani tozalash ───');
ok('9 xonali raqam +998 bilan', S.normalizePhone('90 123 45 67') === '+998 90 123 45 67');
ok('998 bilan 12 xonali', S.normalizePhone('+998901234567') === '+998 90 123 45 67');
ok('xorijiy raqam', S.normalizePhone('+7 912 345 67 89') === '+79123456789');
ok('yaroqsiz raqam rad etiladi', await rejects(() => S.normalizePhone('12345'), /Telefon/));
ok('telegram: t.me havolasi', S.normalizeTelegram('https://t.me/bravo_mobile') === '@bravo_mobile');
ok('telegram: @ siz', S.normalizeTelegram('bravo_mobile') === '@bravo_mobile');
ok('telegram: yaroqsiz', await rejects(() => S.normalizeTelegram('a b'), /Telegram/));
const c = S.cleanCard({ contactName: '  Ali  ', phones: ['901234567', '+998 90 123 45 67'], lat: '41,31', long: '69.27', status: 'x', hack: 'y' });
ok('bo\'shliq kesiladi', c.contactName === 'Ali');
ok('takror telefon bitta bo\'ladi', c.phones.length === 1);
ok('vergulli koordinata o\'qiladi', c.lat === 41.31);
ok('noma\'lum holat -> active', c.status === 'active');
ok('noma\'lum maydon tashlanadi', !('hack' in c));
ok('bitta koordinata rad etiladi', await rejects(() => S.cleanCard({ lat: 41 }), /kenglik ham/));
ok('chegaradan tashqari kenglik', await rejects(() => S.cleanCard({ lat: 91, long: 1 }), /Kenglik/));
ok('juda uzun izoh rad etiladi', await rejects(() => S.cleanCard({ note: 'x'.repeat(1001) }), /juda uzun/));
ok('6 ta telefon rad etiladi', await rejects(() => S.cleanCard({ phones: ['901111111', '901111112', '901111113', '901111114', '901111115', '901111116'] }), /5 ta/));
ok('massiv tana rad etiladi', await rejects(() => S.cleanCard([]), /kutilgan/));

console.log('\n─── 3. Hisob (soxta ma\'lumot) ───');
const id = (n) => n.toString(16).padStart(24, '0');
const snap = {
  at: Date.now(),
  locations: [{ _id: id(1), name: 'A', address: 'X' }, { _id: id(2), name: 'a', address: 'Y' }, { _id: id(3), name: 'B', address: 'hdfgfdghdfg' }],
  brands: [{ _id: id(10), title: 'Wiwu' }, { _id: id(11), title: 'Xiaomi' }, { _id: id(12), title: 'xiaomi ' }],
  categories: [{ _id: id(20), name: 'Kabel' }],
  products: [
    { _id: id(100), location: id(1), brand: id(10), category: id(20), status: true, variants: [{ price: 100, stock: 2 }, { price: 200, stock: 1, colorLabel: 'Oq' }] },
    { _id: id(101), location: id(2), brand: id(11), status: false, variants: [{ price: 50, stock: 0 }] },
    { _id: id(102), location: id(3), brand: id(12), status: true, variants: [{ price: 10, stock: 5 }] },
    { _id: id(103), location: null, status: true, variants: [] },
  ],
  orders: [
    { status: 'delivered', products: [{ productId: id(100), count: 2, colorLabel: 'Oq' }], collectedLocations: [id(1)] },
    { status: 'in_transit', products: [{ productId: id(100), count: 1 }] },
    { status: 'canceled', products: [{ productId: id(101), count: 4 }] },
  ],
  views: [{ _id: id(100), n: 7 }],
};
let m = S.buildModel(snap, {});
const A = m.rows.find((r) => r.id === id(1));
ok('3 ta hamkor', m.rows.length === 3);
ok('biriktirilmagan mahsulot sanaladi', m.overview.unassigned === 1);
ok('qoldiq qiymati = narx × qoldiq', A.stockValue === 100 * 2 + 200 * 1);
ok('sotuv tanlangan variant narxida', A.sold === 2 && A.soldSum === 400);
ok('yo\'ldagi va bekor alohida', A.transit === 1 && m.rows.find((r) => r.id === id(2)).canceled === 4);
ok('ko\'rish va kuryer', A.views === 7 && A.pickups === 1);
ok('bir xil nomli brend bitta', m.brands.filter((b) => b.title.toLowerCase().startsWith('xiaomi')).length === 1 && m.overview.dupBrands.length === 1);
ok('takror nom muammo sifatida', A.issues.some((x) => x.code === 'dup'));
ok('ma\'nosiz manzil aniqlanadi', m.rows.find((r) => r.id === id(3)).issues.some((x) => x.code === 'junkaddr'));
ok('telefonsiz — jiddiy muammo', A.issues.some((x) => x.code === 'phone' && x.level === 'bad'));

m = S.buildModel(snap, { [id(2)]: { mergeInto: id(1) }, [id(1)]: { phones: ['+998 90 123 45 67'], lat: 41, long: 69 } });
const AA = m.rows.find((r) => r.id === id(1));
ok('biriktirilgandan keyin 2 ta hamkor', m.rows.length === 2);
ok('mahsulotlar yig\'iladi', AA.products === 2 && AA.members.length === 1);
ok('biriktirilganda takror muammosi yo\'qoladi', !AA.issues.some((x) => x.code === 'dup'));
ok('telefon kiritilgach muammo yo\'q', !AA.issues.some((x) => x.code === 'phone'));
m = S.buildModel(snap, { [id(1)]: { mergeInto: id(2) }, [id(2)]: { mergeInto: id(1) } });
ok('aylana biriktirish e\'tiborsiz qoladi', m.rows.length === 3);
m = S.buildModel(snap, { [id(1)]: { mergeInto: id(99) } });
ok('mavjud bo\'lmagan nuqtaga havola e\'tiborsiz', m.rows.length === 3);

console.log('\n─── 4. Jonli baza (faqat o\'qish) + karta fayli ───');
const db = await getDb();
const before = await db.collection('locations').find({}).toArray();
const prodBefore = await db.collection('products').countDocuments();
const st = await S.supplierStats();
ok('hamkorlar soni = locations', st.rows.length + st.rows.reduce((s, r) => s + r.members.length, 0) === before.length);
ok('mahsulotlar yig\'indisi to\'g\'ri', st.overview.products + st.overview.unassigned === prodBefore);

const [x, y] = st.rows;
ok('noto\'g\'ri id rad etiladi', await rejects(() => S.saveSupplier('abc', {}), /identifikator/));
ok('bazada yo\'q id rad etiladi', await rejects(() => S.saveSupplier('0'.repeat(24), {}), /yo'q/));
ok('o\'ziga biriktirish rad etiladi', await rejects(() => S.saveSupplier(x.id, { mergeInto: x.id }), /o'ziga/));

const r1 = await S.saveSupplier(x.id, { phones: ['901234567'], contactName: 'Test' }, 'tester');
ok('karta saqlandi', r1.changed && existsSync(path.join(TMP, 'suppliers.json')));
const r2 = await S.saveSupplier(x.id, { phones: ['+998 90 123 45 67'], contactName: 'Test' }, 'tester');
ok('bir xil karta — o\'zgarish yo\'q', r2.changed === false);
const d1 = await S.supplierDetail(x.id);
ok('karta tahlilga qo\'shildi', d1.supplier.card.phones[0] === '+998 90 123 45 67' && d1.supplier.card.updatedBy === 'tester');
ok('tarix yozildi', d1.history.length === 1 && d1.history[0].by === 'tester');
ok('mahsulotlar ro\'yxati', d1.products.length === x.products);

await S.saveSupplier(y.id, { mergeInto: x.id }, 'tester');
ok('asosiy hamkorni biriktirib bo\'lmaydi', await rejects(() => S.saveSupplier(x.id, { mergeInto: y.id }), /biriktirilgan/));
const d2 = await S.supplierDetail(y.id);
ok('biriktirilgan nuqta asosiyga yo\'naltiradi', d2.mergedInto === x.id);
ok('mahsulotlar qo\'shildi', d2.supplier.products === x.products + y.products);
await S.unmergeSupplier(y.id, 'tester');
ok('ajratish ishlaydi', (await S.supplierDetail(y.id)).mergedInto === null);

const after = await db.collection('locations').find({}).toArray();
ok('locations bazada o\'zgarmadi', JSON.stringify(before) === JSON.stringify(after));
ok('products soni o\'zgarmadi', (await db.collection('products').countDocuments()) === prodBefore);

await closeMongo();
rmSync(TMP, { recursive: true, force: true });
console.log(`\n${pass} ta o'tdi, ${fail} ta yiqildi\n`);
process.exit(fail ? 1 : 0);
