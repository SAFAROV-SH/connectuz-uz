// ════════════════════════════════════════════════════════════════
//  KATALOG QATLAMI — do'konning mahsulot bilan ishlaydigan YAGONA joyi
//
//  Mahsulotlar admin panelining `products` jadvalidan o'qiladi.
//  Do'kon faqat SOTUVDAGI mahsulotni ko'rsatadi: mahsulot band
//  qilinsa yoki sotilsa, panelda holati o'zgaradi va shu zahoti
//  do'kondan yo'qoladi. Alohida nusxa yo'q, demak eskirgan narx
//  ham bo'lmaydi.
//
//  Xususiyatlar ro'yxati panelning `client/src/lib/specs.js` fayli
//  bilan bir xil: qaysi kategoriyada qaysi maydon ko'rinishi shu
//  yerda va o'sha faylda BIR XIL yozilgan.
// ════════════════════════════════════════════════════════════════
import { query, one } from './db.js';

/** Kategoriya nomidan barqaror slug: "MacBook" → "macbook" */
export function catSlug(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[’'ʻ‘]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Barcha kategoriyalar (slug bilan).
 * Qisqa keshlanadi: bitta sahifa yuklanishida bir necha marta
 * kerak bo'ladi, lekin panelda o'zgarsa 30 soniyada yetib keladi.
 */
let catCache = { at: 0, rows: null };
export async function catAll() {
  if (catCache.rows && Date.now() - catCache.at < 30_000) return catCache.rows;

  const rows = await query(
    'SELECT id, name, icon, color, sort_order FROM categories ORDER BY sort_order ASC, id ASC',
  );
  const cats = rows.map((c) => ({ ...c, id: Number(c.id), slug: catSlug(c.name) }));
  catCache = { at: Date.now(), rows: cats };
  return cats;
}

/** Slug bo'yicha kategoriya (topilmasa null) */
export async function catBySlug(slug) {
  return (await catAll()).find((c) => c.slug === slug) ?? null;
}

// ── Mahsulot so'rovi ────────────────────────────────────────────
//  `condition` — MySQL da zahiralangan so'z, shuning uchun backtick.
//  Rasm ro'yxati GROUP_CONCAT bilan bitta so'rovda olinadi (yo'llarda
//  `|` belgisi uchramaydi), asosiy rasm esa har doim birinchi turadi.
export const PROD_SELECT = `
    SELECT p.id, p.category, p.emoji, p.name, p.price, p.currency, p.status,
           p.\`condition\`, p.battery, p.cycle, p.region, p.screen, p.body,
           p.box, p.verified, p.sim, p.face_id, p.touch_id, p.buttons,
           p.camera, p.true_tone, p.speaker, p.keyboard, p.ports, p.charger,
           p.description, p.created_at,
           c.id AS category_id, c.icon AS cat_icon, c.color AS cat_color,
           pt.name AS partner_name, pt.color AS partner_color,
           (SELECT GROUP_CONCAT(path ORDER BY is_main DESC, sort_order ASC, id ASC SEPARATOR '|')
              FROM product_images WHERE product_id = p.id) AS images_raw
      FROM products p
      LEFT JOIN categories c ON c.name = p.category
      LEFT JOIN partners  pt ON pt.id  = p.partner_id
`;

/** HTML belgilarini ochish — eski yozuvlarda `&#039;` saqlanib qolgan */
const ENTITIES = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
  '&#039;': "'", '&#39;': "'", '&apos;': "'", '&nbsp;': ' ',
};

/**
 * Matnni ko'rsatishga tayyorlash. Eski yozuvlarda HTML belgilari
 * (`&#039;`) saqlanib qolgan — ularni ochamiz, aks holda ekranda
 * "yo&#039;q" ko'rinardi. React chiqarishda o'zi qayta xavfsiz qiladi.
 */
export function cleanText(v) {
  return String(v ?? '')
    .replace(/&(amp|lt|gt|quot|#0?39|apos|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .trim();
}

/**
 * Rasmning kichiklashtirilgan (WebP) manzili.
 * `https://connectuz.uz/admin/uploads/products/x.png` → `/bot/thumb/400/products/x.webp`
 * Boshqa manzillar (placeholder va h.k.) o'zgarishsiz qaytadi.
 * Faylni birinchi so'rovda server yasaydi, keyin nginx diskdan beradi.
 */
export function thumbUrl(url, w = 400) {
  const s = String(url ?? '');
  const i = s.indexOf('/uploads/');
  if (i === -1) return s;

  let rel = s.slice(i + '/uploads/'.length);
  if (!rel || rel.includes('..')) return s;

  rel = rel.replace(/\.(jpe?g|png|webp|gif)$/i, '');
  return `/bot/thumb/${w}/${rel}.webp`;
}

/** Bitta qatorni do'kon kutgan ko'rinishga keltirish */
export function prodShape(r) {
  if (!r) return null;

  const out = { ...r };
  for (const k of ['name', 'description', 'condition', 'region', 'sim', 'screen', 'body',
    'face_id', 'touch_id', 'buttons', 'camera', 'true_tone', 'speaker',
    'keyboard', 'ports', 'charger']) {
    if (out[k] !== undefined && out[k] !== null) out[k] = cleanText(out[k]);
  }

  const imgs = String(out.images_raw ?? '').split('|').filter(Boolean);
  delete out.images_raw;

  out.id          = String(out.id);
  out.category_id = Number(out.category_id ?? 0);
  out.cat_slug    = catSlug(out.category);
  out.price       = Number(out.price);
  out.currency    = out.currency || 'USD';
  out.box         = Number(out.box ?? 0);
  out.verified    = Number(out.verified ?? 0);
  out.battery     = out.battery === null || out.battery === undefined ? null : Number(out.battery);
  out.cycle       = out.cycle   === null || out.cycle   === undefined ? null : Number(out.cycle);
  out.images      = imgs;
  out.image       = imgs[0] ?? '';
  // Ro'yxatlar uchun kichik nusxalar — telefonda 100 barobar yengil
  out.thumbs      = imgs.map((u) => thumbUrl(u, 400));
  out.thumb       = out.thumbs[0] ?? '';
  out.price_fmt   = fmtPrice(out.price, out.currency);
  return out;
}

/**
 * Sotuvdagi mahsulotlar ro'yxati.
 * f: category (slug), search, condition, verified, min_price, max_price,
 *    sort, limit, offset
 * Qaytaradi: { items, total }
 */
export async function prodList(f = {}) {
  const where = ["p.status = 'Sotuvda'"];
  const params = [];

  const slug = String(f.category ?? '').trim();
  if (slug && slug !== 'all') {
    const cat = await catBySlug(slug);
    if (!cat) return { items: [], total: 0 };
    where.push('p.category = ?');
    params.push(cat.name);
  }

  const search = String(f.search ?? '').trim();
  if (search) {
    where.push('(p.name LIKE ? OR p.category LIKE ? OR p.description LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  // Holat (A+/A/A-) — panelda `condition` ustuni
  const cond = String(f.condition ?? '').trim();
  if (cond) { where.push('p.`condition` = ?'); params.push(cond); }

  // Faqat xodim o'z ko'zi bilan tekshirgan qurilmalar
  if (f.verified) where.push('p.verified = 1');

  if (f.min_price !== undefined && f.min_price !== null && f.min_price !== '') {
    where.push('p.price >= ?'); params.push(Number(f.min_price));
  }
  if (f.max_price !== undefined && f.max_price !== null && f.max_price !== '') {
    where.push('p.price <= ?'); params.push(Number(f.max_price));
  }

  const order = {
    price_asc:  'p.price ASC',
    price_desc: 'p.price DESC',
    name:       'p.name ASC',
  }[f.sort] ?? 'p.created_at DESC, p.id DESC';

  const w = where.join(' AND ');
  const limit  = Math.max(1, Math.min(50, Number(f.limit ?? 24) || 24));
  const offset = Math.max(0, Number(f.offset ?? 0) || 0);

  // Umumiy son — sahifalash uchun
  const cnt = await one(`SELECT COUNT(*) AS t FROM products p WHERE ${w}`, params);
  const total = Number(cnt?.t ?? 0);

  // LIMIT/OFFSET ni parametr qilib bo'lmaydi (mysql2 `execute` da matn
  // sifatida ketadi va sintaksis xatosi beradi) — shuning uchun son
  // ekaniga ishonch hosil qilib, to'g'ridan qo'yamiz.
  const rows = await query(
    `${PROD_SELECT} WHERE ${w} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
    params,
  );

  return { items: rows.map(prodShape), total };
}

/** Bitta mahsulot. onlyOnSale=false — so'rov tarixidan ochilganda kerak */
export async function prodOne(id, onlyOnSale = true) {
  const row = await one(
    `${PROD_SELECT} WHERE p.id = ?${onlyOnSale ? " AND p.status = 'Sotuvda'" : ''} LIMIT 1`,
    [String(id)],
  );
  return prodShape(row);
}

/** Shu kategoriyadagi boshqa mahsulotlar */
export async function prodRelated(p, limit = 6) {
  const rows = await query(
    `${PROD_SELECT} WHERE p.status = 'Sotuvda' AND p.category = ? AND p.id <> ?
      ORDER BY p.created_at DESC LIMIT ${Math.max(1, Math.min(24, Number(limit) || 6))}`,
    [p.category, String(p.id)],
  );
  return rows.map(prodShape);
}

/** Sotuvdagi mahsulotlarning narx oralig'i (filtr uchun) */
export async function prodPriceRange() {
  const r = await one("SELECT MIN(price) mn, MAX(price) mx FROM products WHERE status='Sotuvda'");
  return { min: Number(r?.mn ?? 0), max: Number(r?.mx ?? 0) };
}

/** Sotuvda uchraydigan holat qiymatlari — filtr chiplarini shundan yasaymiz */
export async function prodConditions(categorySlug = 'all') {
  const sql = "SELECT DISTINCT `condition` c FROM products WHERE status='Sotuvda' AND `condition` <> ''";

  if (categorySlug && categorySlug !== 'all') {
    const cat = await catBySlug(categorySlug);
    if (!cat) return [];
    const rows = await query(`${sql} AND category = ? ORDER BY c`, [cat.name]);
    return rows.map((r) => r.c);
  }
  const rows = await query(`${sql} ORDER BY c`);
  return rows.map((r) => r.c);
}

/** Kategoriyalardagi sotuvdagi mahsulotlar soni: { "iPhone": 3, ... } */
export async function prodCounts() {
  const rows = await query("SELECT category, COUNT(*) c FROM products WHERE status='Sotuvda' GROUP BY category");
  return Object.fromEntries(rows.map((r) => [r.category, Number(r.c)]));
}

/**
 * Bosh sahifa uchun: har bir kategoriya + undagi so'nggi mahsulotlar.
 * BITTA so'rovda hammasi olinadi — avval har kategoriyaga alohida
 * so'rov ketardi va sahifa telefonda sezilarli kechikardi.
 */
export async function homeSections(perCat = 8) {
  const n = Math.max(1, Math.min(24, Number(perCat) || 8));

  // Kategoriya ichida raqamlab, har biridan faqat birinchi n tasini olamiz
  const rows = await query(`
    SELECT * FROM (
        SELECT p.*, c.id AS category_id, c.icon AS cat_icon, c.color AS cat_color,
               c.sort_order AS cat_sort,
               (SELECT GROUP_CONCAT(path ORDER BY is_main DESC, sort_order ASC, id ASC SEPARATOR '|')
                  FROM product_images WHERE product_id = p.id) AS images_raw,
               ROW_NUMBER() OVER (PARTITION BY p.category ORDER BY p.created_at DESC, p.id DESC) AS rn
          FROM products p
          LEFT JOIN categories c ON c.name = p.category
         WHERE p.status = 'Sotuvda'
    ) t
    WHERE rn <= ${n}
    ORDER BY cat_sort, category_id, rn`);

  const byCat = {};
  for (const row of rows) {
    const p = prodShape(row);
    (byCat[p.category] ??= []).push(p);
  }

  // Kategoriya tartibi panelnikiga mos bo'lsin, bo'shlari tushib qolsin
  const counts = await prodCounts();
  const out = [];
  for (const c of await catAll()) {
    if (!byCat[c.name]?.length) continue;
    out.push({ ...c, items: byCat[c.name], count: counts[c.name] ?? 0 });
  }
  return out;
}

// ── Xususiyatlar ────────────────────────────────────────────────
/**
 * Kategoriya bo'yicha ko'rsatiladigan maydonlar — panelning
 * `specs.js` fayli bilan bir xil tartib va bir xil yorliqlar.
 * [ustun, yorliq] juftliklari; `box` alohida "Bor/Yo'q" ga aylanadi.
 */
export function specFields(category) {
  const iphone = [
    ['condition', 'Holat'], ['battery', 'Batareya'], ['box', 'Karobka'],
    ['region', 'Region'], ['sim', 'Sim'], ['screen', 'Ekran'],
    ['body', 'Korpus'], ['face_id', 'Face ID'], ['buttons', 'Barcha tugmalar'],
    ['camera', 'Kamera'], ['true_tone', 'True tone'],
  ];
  const ipad = [
    ['condition', 'Holat'], ['battery', 'Batareya'], ['box', 'Karobka'],
    ['region', 'Region'], ['screen', 'Ekran'], ['face_id', 'Face ID / Touch ID'],
    ['speaker', 'Dinamik'], ['camera', 'Kamera'], ['buttons', 'Barcha tugmalar'],
    ['true_tone', 'True tone'],
  ];
  const macbook = [
    ['condition', 'Holat'], ['box', 'Karobka'], ['battery', 'Batareya'],
    ['region', 'Region'], ['screen', 'Ekran'], ['keyboard', 'Klaviatura'],
    ['touch_id', 'Touch ID'], ['ports', 'Portlar'], ['charger', 'Zaryadlovchi'],
    ['body', 'Umumiy holati'],
  ];
  // Ro'yxati kelishilmagan kategoriyalar uchun — bo'sh bo'lmagani chiqadi
  const legacy = [
    ['condition', 'Holat'], ['battery', 'Batareya'], ['cycle', 'Sikllar'],
    ['region', 'Region'], ['screen', 'Ekran'], ['body', 'Korpus'],
    ['sim', 'SIM'], ['face_id', 'Face ID'], ['touch_id', 'Touch ID'],
    ['true_tone', 'True Tone'], ['buttons', 'Tugmalar'], ['camera', 'Kamera'],
    ['speaker', 'Dinamik'], ['keyboard', 'Klaviatura'], ['ports', 'Portlar'],
    ['charger', 'Zaryadlovchi'], ['box', 'Karobka'],
  ];

  switch (category) {
    case 'iPhone':       return iphone;
    case 'iPad':         return ipad;
    case 'MacBook':      return macbook;
    case 'Aksessuarlar': return [];   // aksessuarda faqat tavsif bo'ladi
    default:             return legacy;
  }
}

/**
 * Mahsulotning to'ldirilgan xususiyatlari: [{label, value}]
 * Bo'sh maydon ro'yxatga tushmaydi — mijoz bo'sh qatorni ko'rmasligi kerak.
 */
export function prodSpecs(p) {
  const out = [];
  const empty = (v) => v === null || v === undefined || String(v).trim() === '';

  for (const [key, label] of specFields(String(p.category ?? ''))) {
    const v = p[key];

    if (key === 'box') {
      // 0 ham javob ("Yo'q"), shuning uchun NULL dan farqlanadi
      if (empty(v)) continue;
      out.push({ label, value: Number(v) ? 'Bor' : "Yo'q" });
      continue;
    }
    if (key === 'battery') {
      if (empty(v) || Number(v) === 0) continue;
      out.push({ label, value: `${Number(v)}%` });
      continue;
    }
    if (key === 'cycle') {
      if (empty(v) || Number(v) === 0) continue;
      out.push({ label, value: String(Number(v)) });
      continue;
    }
    if (empty(v)) continue;
    out.push({ label, value: String(v).trim() });
  }
  return out;
}

// ── Narx ────────────────────────────────────────────────────────
/** Valyutasiga qarab narx: USD → $1,200 | UZS → 1 200 000 so'm */
export function fmtPrice(n, currency = 'USD') {
  const num = Number(n) || 0;
  if (String(currency).toUpperCase() === 'UZS') {
    return `${num.toLocaleString('en-US', { maximumFractionDigits: 0 }).replace(/,/g, ' ')} so'm`;
  }
  const frac = Number.isInteger(num) ? 0 : 2;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: frac, maximumFractionDigits: frac })}`;
}

/**
 * Valyuta bo'yicha yig'indi: { USD: 1310, UZS: 4747 }.
 * Ikkita valyuta aralashib ketmasligi uchun ular QO'SHILMAYDI —
 * har biri alohida ko'rsatiladi.
 */
export function sumByCurrency(rows) {
  const t = {};
  for (const r of rows) {
    const c = String(r.currency ?? 'USD').toUpperCase();
    t[c] = (t[c] ?? 0) + Number(r.price ?? 0);
  }
  return t;
}

/** { USD: 1310, UZS: 4747 } → "$1,310 + 4 747 so'm" */
export function fmtTotals(totals) {
  const parts = Object.entries(totals ?? {})
    .filter(([, sum]) => Number(sum))
    .map(([cur, sum]) => fmtPrice(sum, cur));
  return parts.length ? parts.join(' + ') : fmtPrice(0, 'USD');
}
