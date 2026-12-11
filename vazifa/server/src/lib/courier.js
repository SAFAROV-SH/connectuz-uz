/**
 * Kuryer balansi (hamyoni) — hisob-kitob qoidalari BITTA joyda.
 *
 * MODEL. Kuryerning balansi alohida ustunda SAQLANMAYDI — u har safar
 * `courier_entries` jurnalidan hisoblanadi. Sabab tizimning qolgan qismidagi
 * bilan bir xil (chat a'zoligi ham hisoblanadi, ish haqi ham bitta formuladan
 * chiqadi): saqlangan qiymat bir kun kelib jurnaldagi yozuvlarga ZID bo'lib
 * qoladi va qaysi biri to'g'ri ekanini hech kim ayta olmaydi. Hisoblanadigan
 * balansda bunday holat MUMKIN EMAS.
 *
 * TO'RT XIL HARAKAT bor va ularning ikkitasi balansni oshiradi, ikkitasi
 * kamaytiradi:
 *
 *   berildi  (+)  buxgalter kuryerga pul berdi (kartaga yoki naqd)
 *   tushum   (+)  tezkor zakazda mijozdan pul olindi — kuryer qo'lida qoldi
 *   xarajat  (−)  kuryer hamkorga to'ladi (Bravo Mobile, SP Phone…)
 *   qaytardi (−)  buxgalter kuryerdan pulni qaytarib oldi
 *
 * IKKI CHO'NTAK. Har bir yozuv `karta` yoki `naqd` bo'ladi, shuning uchun
 * balans ham ikkiga bo'lingan holda chiqadi:
 *
 *   Kuryer balansi: 59 000
 *     · Kartada: 20 000
 *     · Naqt pul: 39 000
 *
 * Bu ataylab: kuryerdan naqd pulni qo'lma-qo'l olish kerak, kartadagisini esa
 * o'tkazma bilan yopish kerak — ikkalasi bitta raqamga qo'shib yuborilsa,
 * buxgalter kuryerdan nima olishi kerakligini bilmay qoladi.
 *
 * BALANS — DAVRSIZ. Oy tanlagich faqat TARIXNI va kesimni filtrlaydi; balans
 * esa har doim BUTUN tarix bo'yicha hisoblanadi. Hamyondagi pul oy almashgani
 * uchun nolga tushmaydi — 1-sentabrda kuryer qo'lida avgustdan qolgan pul
 * turgan bo'lsa, u o'sha yerda turaveradi.
 */

import { q, one } from './db.js';

/**
 * Harakat turlari. Mijozdagi ro'yxat (`client/src/lib/utils.js` — `COURIER_KINDS`)
 * shu bilan bir xil bo'lishi SHART: yangi tur qo'shilsa ikkala joyga ham yoziladi.
 *
 * `sign` — balansga ta'siri.
 * `lead` — pul BUXGALTER bilan qo'lma-qo'l o'tadi, ya'ni ikkinchi tomon bu
 *          haqda bildirishnoma oladi.
 * `self` — kuryer buni O'ZI yoza oladimi.
 *
 * Ikkala belgi ataylab ajratilgan. Kuryer pulni ishlatadi, tezkor zakaz
 * tushumini yozadi va pulni buxgalteriyaga topshiradi — bularning hammasi
 * uning o'z ishi. Lekin BALANS BERISH unga yopiq: aks holda kuryer o'ziga
 * o'zi pul yozib qo'yardi va hisobning ma'nosi qolmasdi.
 */
export const KINDS = {
  berildi: { sign: +1, lead: true, self: false, label: 'Balans berildi' },
  tushum: { sign: +1, lead: false, self: true, label: 'Tezkor zakaz tushumi' },
  xarajat: { sign: -1, lead: false, self: true, label: 'Xarajat' },
  qaytardi: { sign: -1, lead: true, self: true, label: 'Buxgalteriyaga topshirildi' },
};

export const KIND_LIST = Object.keys(KINDS);
export const METHODS = ['karta', 'naqd'];

export const okKind = (k) => (KIND_LIST.includes(String(k)) ? String(k) : null);
export const okMethod = (m) => (METHODS.includes(String(m)) ? String(m) : 'naqd');

/** Summa — butun son, manfiy bo'lmaydi (kamayish `kind` orqali bildiriladi) */
export const okAmount = (v) => Math.max(0, Math.round(Number(v) || 0));

/** Pul buxgalter bilan qo'lma-qo'l o'tadimi — ikkinchi tomonga xabar ketadi */
export const isLeadKind = (k) => Boolean(KINDS[k]?.lead);

/**
 * Kuryer buni o'zi yoza oladimi.
 *
 * `berildi` dan boshqasining hammasi — ha. Chegara aynan shu yerda, bitta
 * joyda: yozuv qo'shishda ham (`POST /api/courier/:userId/entries`),
 * tahrirlash huquqida ham (`canEditEntry`) shu funksiya so'raladi.
 */
export const isSelfKind = (k) => Boolean(KINDS[k]?.self);

/**
 * Xarajatda izoh MAJBURIYmi.
 *
 * Hamkor tanlangan bo'lsa pul kimga ketgani allaqachon ma'lum — izoh ixtiyoriy.
 * «Boshqa» tanlangan bo'lsa (hamkor yo'q) esa yozuvda pul qayerga ketgani
 * haqida hech qanday ma'lumot qolmaydi, shuning uchun izoh so'raladi.
 */
export const noteRequired = (kind, partnerId) => kind === 'xarajat' && !partnerId;

/**
 * XARAJAT IKKI XIL bo'ladi:
 *
 *   hamkor — hamkorga to'lov (Bravo Mobile, SP Phone…);
 *   boshqa — ro'yxatdan tashqari xarajat (yo'l kirasi, kutilmagan xarid…).
 *
 * Turi alohida ustunda SAQLANMAYDI — `partner_id` dan chiqadi: hamkor bor
 * bo'lsa `hamkor`, yo'q bo'lsa `boshqa`. Aks holda ustun bilan hamkor bir kun
 * kelib bir-biriga zid bo'lib qolardi («boshqa» deb belgilangan, lekin hamkori
 * bor yozuv). Mijozdagi `EXPENSE_TARGETS` shu ro'yxatning takrori.
 */
export const EXPENSE_TARGETS = ['hamkor', 'boshqa'];

/** Oylik yig'indida turlar va xarajatning ikki bo'lagi yonma-yon turadi */
export const MONTH_KEYS = [...KIND_LIST, ...EXPENSE_TARGETS];

/* ————————————————— Balans (SQL) ————————————————— */

/**
 * Bitta yozuvning balansga ta'siri — ishorasi bilan.
 * Ishora SQL ichida shu yerda va faqat shu yerda beriladi; `KINDS[].sign`
 * mijoz uchun xuddi shu qoidaning takrori.
 */
export const SIGNED = (t = 'e') =>
  `CASE WHEN ${t}.kind IN ('berildi','tushum') THEN ${t}.amount ELSE -${t}.amount END`;

/**
 * Cho'ntaklar kesimidagi balans — `SELECT` ichiga qo'yiladigan bo'lak.
 * `karta + naqd = balance` har doim, chunki uchalasi ham bitta ustundan chiqadi.
 */
export const BALANCE = (t = 'e') => `
  COALESCE(SUM(CASE WHEN ${t}.method = 'karta' THEN ${SIGNED(t)} END), 0) AS karta,
  COALESCE(SUM(CASE WHEN ${t}.method = 'naqd'  THEN ${SIGNED(t)} END), 0) AS naqd,
  COALESCE(SUM(${SIGNED(t)}), 0)                                          AS balance`;

/** Bir davr ichidagi harakatlar yig'indisi — tur bo'yicha */
export const KIND_SUMS = (t = 'e') => KIND_LIST
  .map((k) => `COALESCE(SUM(CASE WHEN ${t}.kind = '${k}' THEN ${t}.amount END), 0) AS ${k}`)
  .join(',\n  ');

/**
 * Harakatlar SONI — tur bo'yicha (`<tur>_n`).
 *
 * Summaning o'zi yetarli emas: tezkor zakazda «necha marta» degan savol
 * «qancha pul» degan savoldan kam emas — kuryer kuniga nechta zakaz
 * topshirgani shu raqamdan ko'rinadi.
 */
export const KIND_COUNTS = (t = 'e') => KIND_LIST
  .map((k) => `COALESCE(SUM(CASE WHEN ${t}.kind = '${k}' THEN 1 ELSE 0 END), 0) AS ${k}_n`)
  .join(',\n  ');

/**
 * Xarajatning ikki bo'lagi — summa (`hamkor`, `boshqa`) va soni (`hamkor_n`, `boshqa_n`).
 * `hamkor + boshqa = xarajat` har doim: ikkalasi ham o'sha yozuvlarni
 * `partner_id` bo'yicha ikkiga bo'ladi, boshqa hech narsa qo'shilmaydi.
 */
export const TARGET_SUMS = (t = 'e') => EXPENSE_TARGETS.map((k) => {
  const hit = `${t}.kind = 'xarajat' AND ${t}.partner_id IS ${k === 'hamkor' ? 'NOT NULL' : 'NULL'}`;
  return `COALESCE(SUM(CASE WHEN ${hit} THEN ${t}.amount END), 0) AS ${k},
  COALESCE(SUM(CASE WHEN ${hit} THEN 1 ELSE 0 END), 0)    AS ${k}_n`;
}).join(',\n  ');

/** Qatordagi raqamlarni songa keltiradi (mysql2 BIGINT'ni matn qilib berishi mumkin) */
export const nums = (row, keys) => Object.fromEntries(keys.map((k) => [k, Number(row?.[k]) || 0]));

export const balanceOf = (row) => nums(row, ['karta', 'naqd', 'balance']);

/**
 * Bir oydagi summalar va ular yonida SONI —
 * `{ xarajat: 90000, hamkor: 70000, boshqa: 20000, counts: { xarajat: 3, hamkor: 2, boshqa: 1 } }`
 */
export const kindsOf = (row) => ({
  ...nums(row, MONTH_KEYS),
  counts: Object.fromEntries(MONTH_KEYS.map((k) => [k, Number(row?.[`${k}_n`]) || 0])),
});

/** Bo'sh oy — har safar YANGI obyekt (bittasi bo'lsa hammaga umumiy bo'lib qolardi) */
export const emptyMonth = () => ({
  ...Object.fromEntries(MONTH_KEYS.map((k) => [k, 0])),
  counts: Object.fromEntries(MONTH_KEYS.map((k) => [k, 0])),
});

/* ————————————————— Tezkor zakazlar sanog'i ————————————————— */

/**
 * «Tezkor zakazlar soni» — kuryer nechta zakaz topshirgani.
 *
 * Sanoq HAR BIR `tushum` yozuvidan chiqadi: kuryer mijozdan pul olganda bitta
 * yozuv qo'shadi, demak yozuvlar soni zakazlar soniga teng. Alohida hisoblagich
 * ustuni YO'Q — balans qanday jurnaldan hisoblansa, sanoq ham shundan. Saqlangan
 * raqam bir kun kelib yozuvlarga zid bo'lib qolardi va qaysi biri to'g'ri ekanini
 * hech kim ayta olmasdi.
 *
 * TO'RT ORALIQ bor va ular ataylab birga keladi: «bugun nechta» va «umuman
 * nechta» — ikki xil savol, ikkalasi ham kerak. Kunlik raqam kuryerning kuni
 * qanday o'tganini aytadi, umumiysi esa uning umumiy hissasini.
 *
 * `umumiy` — DAVRSIZ, xuddi balans kabi: oy tanlagich unga ta'sir qilmaydi.
 * Qolgan uchtasi `[from, to)` oralig'i bilan kesiladi; oraliq chegarasi
 * `lib/time.js` dan keladi va hafta DUSHANBADAN boshlanadi.
 */
export const ORDER_RANGES = ['kun', 'hafta', 'oy', 'umumiy'];

/** Sanoqli oraliqlar — `umumiy` dan boshqasi, ya'ni sana bilan kesiladiganlari */
const DATED_RANGES = ORDER_RANGES.filter((r) => r !== 'umumiy');

/**
 * Sanoq va summani BITTA so'rovda beradigan `SELECT` bo'lagi.
 *
 * Har bir oraliq uchun ikkita ustun chiqadi — `<oraliq>_n` (nechta zakaz) va
 * `<oraliq>_sum` (qancha pul). Ular yonma-yon turishi shart: «7 ta zakazdan
 * 560 000» degan gap ikkita raqamsiz tugallanmaydi.
 *
 * O'rin belgilari tartibi `ORDER_PARAMS` bilan bir xil bo'lishi SHART —
 * ikkalasi ham `DATED_RANGES` ni aynan shu ketma-ketlikda aylanadi.
 */
export const ORDER_COUNTS = (t = 'e') => ORDER_RANGES.map((r) => {
  const hit = r === 'umumiy'
    ? `${t}.kind = 'tushum'`
    : `${t}.kind = 'tushum' AND ${t}.entry_date >= ? AND ${t}.entry_date < ?`;
  return `COALESCE(SUM(CASE WHEN ${hit} THEN 1 END), 0)          AS ${r}_n,
  COALESCE(SUM(CASE WHEN ${hit} THEN ${t}.amount END), 0) AS ${r}_sum`;
}).join(',\n  ');

/**
 * `ORDER_COUNTS` uchun parametrlar. `ranges` — `{ kun: [from, to], … }`.
 * Har bir oraliq ikki marta ishlatiladi (soni va summasi), shuning uchun
 * sanalar ham ikki marta yuboriladi.
 */
export const ORDER_PARAMS = (ranges) => DATED_RANGES.flatMap((r) => {
  const [a, b] = ranges[r];
  return [a, b, a, b];
});

export const ordersOf = (row) => Object.fromEntries(ORDER_RANGES.map((r) => [r, {
  count: Number(row?.[`${r}_n`]) || 0,
  total: Number(row?.[`${r}_sum`]) || 0,
}]));

/** Bo'sh sanoq — har safar YANGI obyekt (`emptyMonth` bilan bir xil sabab) */
export const emptyOrders = () => Object.fromEntries(ORDER_RANGES.map((r) => [r, { count: 0, total: 0 }]));

/** Bir nechta kuryerning sanog'ini qo'shadi — buxgalterning umumiy kartasi uchun */
export const sumOrders = (list) => list.reduce((a, o) => {
  for (const r of ORDER_RANGES) {
    a[r].count += o?.[r]?.count || 0;
    a[r].total += o?.[r]?.total || 0;
  }
  return a;
}, emptyOrders());

/* ————————————————— Mahsulotlar ————————————————— */

/**
 * Xaridga biriktirilgan mahsulotlar: «10 ta g'alofka × 15 000».
 *
 * Ro'yxat bo'sh bo'lishi ham mumkin — u holda summa qo'lda kiritiladi
 * (masalan yo'l kirasi uchun chek yo'q). Ro'yxat to'ldirilsa esa summa
 * ULARDAN hisoblanadi (`itemsTotal`) va qo'lda kiritilgani e'tiborga
 * olinmaydi: aks holda «3 ta × 10 000» yozilib, summaga 25 000 kiritilishi
 * mumkin bo'lardi va hisobot qaysi biriga ishonishni bilmay qolardi.
 */
export const cleanItems = (v) => (Array.isArray(v) ? v : [])
  .map((x) => ({
    name: String(x?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 160),
    qty: Math.min(100000, Math.max(1, Math.round(Number(x?.qty) || 1))),
    price: Math.max(0, Math.round(Number(x?.price) || 0)),
  }))
  .filter((x) => x.name)
  .slice(0, 50);

/** Mahsulotlar bo'yicha jami: Σ (soni × narxi) */
export const itemsTotal = (items) => items.reduce((s, i) => s + i.qty * i.price, 0);

/** Yozuvning oxirgi summasi — mahsulotlar bo'lsa ular hal qiladi */
export const finalAmount = (amount, items) => (items.length ? itemsTotal(items) : okAmount(amount));

/** Yozuv mahsulotlarini almashtiradi (tahrirlashda ham shu yo'l) */
export async function saveItems(entryId, items) {
  await q('DELETE FROM courier_items WHERE entry_id = ?', [entryId]);
  if (!items.length) return;
  await q(
    `INSERT INTO courier_items (entry_id, name, qty, price) VALUES ${items.map(() => '(?,?,?,?)').join(',')}`,
    items.flatMap((i) => [entryId, i.name, i.qty, i.price]));
}

/**
 * Yozuvlarga mahsulotlarni biriktiradi — BITTA so'rov bilan
 * (har bir yozuv uchun alohida so'rov yuborilsa N+1 bo'lib ketardi).
 */
export async function withItems(rows) {
  const list = rows.map((r) => ({ ...r, amount: Number(r.amount) || 0, items: [] }));
  if (!list.length) return list;

  const ids = list.map((r) => r.id);
  const items = await q(
    `SELECT id, entry_id, name, qty, price FROM courier_items
      WHERE entry_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ids);

  const by = new Map();
  for (const it of items) {
    const arr = by.get(it.entry_id) || [];
    arr.push({ id: it.id, name: it.name, qty: Number(it.qty) || 0, price: Number(it.price) || 0 });
    by.set(it.entry_id, arr);
  }
  for (const r of list) r.items = by.get(r.id) || [];
  return list;
}

/* ————————————————— Hamkorlar ————————————————— */

/**
 * Hamkor ranglari — kesim va ro'yxatdagi belgi rangi. Chiqimlar bo'limidagi
 * palitra bilan bir xil (`EXPENSE_COLORS`, `client/src/lib/utils.js`), shuning
 * uchun ikki bo'lim bir xil ko'rinishda qoladi.
 */
export const COLORS = ['brand', 'emerald', 'amber', 'rose', 'violet', 'cyan', 'orange', 'ink'];
export const okColor = (c) => (COLORS.includes(String(c)) ? String(c) : 'brand');

export const cleanName = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 120);

/**
 * Hamkorni id yoki nomi bo'yicha topadi, bo'lmasa YARATADI.
 *
 * Chiqimlardagi `resolveCategory` bilan bir xil naqsh: kuryer yo'lda turib
 * xarajat yozayotganda «avval hamkor qo'shish» degan ikkinchi qadam bo'lmasligi
 * kerak — u yangi do'kon nomini shu yerning o'zida yozadi.
 *
 * Nom katta-kichik harfidan qat'i nazar bir xil hisoblanadi
 * (`utf8mb4_unicode_ci`), ya'ni «Bravo Mobile» va «bravo mobile» ikkita
 * hamkor bo'lib ketmaydi va hisobot ikkiga bo'linmaydi.
 */
export async function resolvePartner({ partner_id, partner_name, partner_color }) {
  if (partner_id) {
    const found = await one('SELECT id FROM partners WHERE id = ?', [Number(partner_id)]);
    if (!found) return { ok: false, error: 'Hamkor topilmadi' };
    return { ok: true, id: found.id };
  }
  const name = cleanName(partner_name);
  if (!name) return { ok: true, id: null };   // hamkorsiz xarajat ham bo'ladi (yo'l kirasi va h.k.)

  const exists = await one('SELECT id FROM partners WHERE name = ?', [name]);
  if (exists) return { ok: true, id: exists.id };

  const rs = await q('INSERT INTO partners (name, color) VALUES (?,?)', [name, okColor(partner_color)]);
  return { ok: true, id: rs.insertId, created: true };
}
