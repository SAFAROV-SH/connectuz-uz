// Analitika hisobotlari — `connect-store` bazasidan, FAQAT O'QISH.
//
// ── Bazaning haqiqiy tuzilishi (jonli o'rganilgan) ────────────────
//
// Ko'rsatkichlar mahsulot hujjatida SAQLANMAYDI — ular uchta alohida
// kolleksiyada yotadi va har safar hisoblanadi:
//
//   products         851   narx va qoldiq `variants[]` massivi ichida
//   orders           188   products[] = {productId, count}; status: canceled|in_transit|delivered
//   product_views  2 751   har (user, product) juftligi uchun bitta hujjat, `viewCount` to'planadi
//   carts            442   har foydalanuvchiga bitta hujjat, `items[]` = {productId, count}
//   favourites        87   har foydalanuvchiga bitta hujjat, `products[]` = [ObjectId]
//
// Muhim qarorlar:
//
//  • NARX — bitta mahsulotda bir nechta variant bo'ladi (26 tagacha), har
//    birining o'z narxi va qoldig'i bor. Jadvalda `variants.price` ning ENG
//    KICHIGI ko'rsatiladi ("dan boshlab" narxi), qoldiq esa barcha
//    variantlar YIG'INDISI.
//
//  • SOTILGAN — buyurtmalarning 90 tasi `canceled`. Bekor qilingan buyurtma
//    sotuv emas, shuning uchun u hisobga OLINMAYDI. Yetkazilgani (`delivered`)
//    alohida ustunda turadi, chunki `in_transit` hali yakunlanmagan.
//
//  • TUSHUM — buyurtma qatorida o'sha paytdagi narx saqlanmagan (faqat
//    butun buyurtma summasi bor). Shuning uchun mahsulot kesimidagi tushum
//    JORIY narx bo'yicha taxminiy hisoblanadi va shundayligi aytiladi.
//
//  • TASHRIF — `product_views` da har foydalanuvchi uchun alohida hujjat,
//    ichida `viewCount` to'plangan. Jami tashrif = viewCount yig'indisi,
//    noyob tashrifchi = hujjatlar soni.
//
// Ma'lumot kichik (851 mahsulot), shuning uchun ko'rsatkichlar bir marta
// yig'ilib xotirada birlashtiriladi va 5 daqiqa keshlanadi. Keyingi
// so'rovlarda filtr, saralash va sahifalash keshdan bajariladi — jonli
// bazaga har bosishda so'rov ketmaydi.
import { ObjectId } from 'mongodb';
import { getDb } from './mongo.js';
import { CONFIG } from './config.js';

const CACHE_TTL = CONFIG.mongo.cacheTtlMs;

// Bekor qilingan buyurtma sotuv hisoblanmaydi
const CANCELED = 'canceled';
const DELIVERED = 'delivered';

let snapshot = null;   // {at, products:[...], categories:Map, brands:Map, totals:{}}

// ── Ko'rsatkichlarni yig'ish ─────────────────────────────────────
async function buildSnapshot() {
  const db = await getDb();

  const [orderRows, viewRows, cartRows, favRows, cats, brands, products] = await Promise.all([
    // Sotuv: bekor qilinmaganlar bo'yicha
    db.collection('orders').aggregate([
      { $match: { status: { $ne: CANCELED } } },
      { $unwind: '$products' },
      { $group: {
        _id: '$products.productId',
        sold: { $sum: { $ifNull: ['$products.count', 0] } },
        orders: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ['$status', DELIVERED] }, { $ifNull: ['$products.count', 0] }, 0] } },
        lastOrderAt: { $max: '$createdAt' },
      } },
    ]).toArray(),

    // Tashrif
    db.collection('product_views').aggregate([
      { $group: {
        _id: '$productId',
        views: { $sum: { $ifNull: ['$viewCount', 0] } },
        viewers: { $sum: 1 },
        durationMs: { $sum: { $ifNull: ['$totalDurationMs', 0] } },
        lastViewedAt: { $max: '$lastViewedAt' },
      } },
    ]).toArray(),

    // Savat (joriy holat)
    db.collection('carts').aggregate([
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', cart: { $sum: { $ifNull: ['$items.count', 0] } }, cartUsers: { $sum: 1 } } },
    ]).toArray(),

    // Sevimlilar
    db.collection('favourites').aggregate([
      { $unwind: '$products' },
      { $group: { _id: '$products', fav: { $sum: 1 } } },
    ]).toArray(),

    db.collection('categories').find({}, { projection: { name: 1, isActive: 1 } }).toArray(),
    db.collection('brands').find({}, { projection: { title: 1, status: 1 } }).toArray(),

    // Mahsulotlar — og'ir maydonlar (description, about) ATAYLAB olinmaydi
    db.collection('products').aggregate([
      { $project: {
        title: 1, category: 1, brand: 1, status: 1, discount: 1,
        createdAt: 1, updatedAt: 1, workflowStage: 1, isOriginal: 1,
        rating: '$rating_average', reviews: '$rating_count',
        image: { $arrayElemAt: [{ $ifNull: ['$images', []] }, 0] },
        price: { $min: '$variants.price' },
        maxPrice: { $max: '$variants.price' },
        stock: { $sum: { $ifNull: ['$variants.stock', 0] } },
        variants: { $size: { $ifNull: ['$variants', []] } },
      } },
    ]).toArray(),
  ]);

  const byId = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const soldM = byId(orderRows), viewM = byId(viewRows), cartM = byId(cartRows), favM = byId(favRows);

  const catName = new Map(cats.map((c) => [String(c._id), c.name || '(nomsiz)']));
  const brandName = new Map(brands.map((b) => [String(b._id), b.title || '(nomsiz)']));

  const list = products.map((p) => {
    const id = String(p._id);
    const s = soldM.get(id), v = viewM.get(id), c = cartM.get(id), f = favM.get(id);
    const views = v?.views || 0;
    const sold = s?.sold || 0;
    const price = p.price ?? 0;
    return {
      _id: id,
      title: p.title || '(nomsiz)',
      image: p.image || null,
      category: p.category ? catName.get(String(p.category)) || '(o\'chirilgan kategoriya)' : '(kategoriyasiz)',
      categoryId: p.category ? String(p.category) : '',
      brand: p.brand ? brandName.get(String(p.brand)) || '(o\'chirilgan brend)' : '(brendsiz)',
      brandId: p.brand ? String(p.brand) : '',
      price,
      maxPrice: p.maxPrice ?? 0,
      variants: p.variants || 0,
      stock: p.stock || 0,
      discount: p.discount || 0,
      status: p.status === true,
      workflowStage: p.workflowStage || '—',
      rating: p.rating || 0,
      reviews: p.reviews || 0,
      sold,
      delivered: s?.delivered || 0,
      orders: s?.orders || 0,
      // Joriy narx bo'yicha TAXMINIY tushum (buyurtmada o'sha paytdagi narx yo'q)
      revenue: sold * price,
      views,
      viewers: v?.viewers || 0,
      avgSec: v?.viewers ? Math.round((v.durationMs / v.viewers) / 1000) : 0,
      cart: c?.cart || 0,
      cartUsers: c?.cartUsers || 0,
      fav: f?.fav || 0,
      // Konversiya: tashrifning necha foizi sotuvga aylangan
      cr: views > 0 ? Math.round((sold / views) * 1000) / 10 : null,
      createdAt: p.createdAt || null,
      lastOrderAt: s?.lastOrderAt || null,
      lastViewedAt: v?.lastViewedAt || null,
    };
  });

  return {
    at: Date.now(),
    products: list,
    categories: cats.map((c) => ({ value: String(c._id), label: c.name || '(nomsiz)' })),
    brands: brands.map((b) => ({ value: String(b._id), label: b.title || '(nomsiz)' })),
  };
}

async function getSnapshot({ fresh = false } = {}) {
  if (snapshot && !fresh && Date.now() - snapshot.at < CACHE_TTL) return snapshot;
  snapshot = await buildSnapshot();
  return snapshot;
}

export function clearAnalyticsCache() { snapshot = null; }

// ── Hisobotlar ───────────────────────────────────────────────────
//
// Har biri: qaysi mahsulotlar kiradi (`where`), qanday tartibda (`sort`) va
// qaysi ustun asosiy ko'rsatkich (`focus` — jadvalda ajratib ko'rsatiladi).
export const REPORTS = [
  { id: 'all', name: 'Barcha mahsulotlar', icon: 'package', focus: null,
    desc: 'Bazadagi barcha mahsulotlar — filtr va saralash bilan',
    sort: ['createdAt', -1] },

  { id: 'top-sold', name: "Eng ko'p sotilgan", icon: 'trophy', focus: 'sold',
    desc: 'Bekor qilinmagan buyurtmalar bo\'yicha eng ko\'p sotilganlar',
    sort: ['sold', -1], where: (p) => p.sold > 0 },

  { id: 'top-revenue', name: 'Eng ko\'p tushum', icon: 'wallet', focus: 'revenue',
    desc: 'Taxminiy tushum bo\'yicha (sotilgan dona × joriy narx)',
    sort: ['revenue', -1], where: (p) => p.revenue > 0 },

  { id: 'never-sold', name: 'Sotilmayotgan', icon: 'ban', focus: 'views',
    desc: 'Hech qachon sotilmagan — tashrif soni bo\'yicha tartiblangan',
    sort: ['views', -1], where: (p) => p.sold === 0 },

  { id: 'top-viewed', name: "Ko'p kirilgan", icon: 'eye', focus: 'views',
    desc: 'Eng ko\'p tashrif olgan mahsulotlar',
    sort: ['views', -1], where: (p) => p.views > 0 },

  { id: 'low-viewed', name: 'Kam kirilgan', icon: 'eye-off', focus: 'views',
    desc: 'Tashrifi bor, lekin juda kam — e\'tiborga muhtoj',
    sort: ['views', 1], where: (p) => p.views > 0 },

  { id: 'no-views', name: "Umuman ko'rilmagan", icon: 'ghost', focus: 'views',
    desc: 'Bironta ham tashrif bo\'lmagan mahsulotlar',
    sort: ['createdAt', -1], where: (p) => p.views === 0 },

  { id: 'top-cart', name: "Ko'p savatga solingan", icon: 'shopping-cart', focus: 'cart',
    desc: 'Hozir foydalanuvchilar savatida turgan mahsulotlar',
    sort: ['cart', -1], where: (p) => p.cart > 0 },

  { id: 'cart-no-sale', name: 'Savatda qolgan', icon: 'cart-off', focus: 'cart',
    desc: 'Savatga solingan, lekin sotib olinmagan — konversiya muammosi',
    sort: ['cart', -1], where: (p) => p.cart > 0 && p.sold === 0 },

  { id: 'low-cr', name: 'Past konversiya', icon: 'trending-down', focus: 'cr',
    desc: 'Ko\'p ko\'rilgan, lekin kam sotilgan (kamida 20 ta tashrif)',
    sort: ['views', -1], where: (p) => p.views >= 20 && (p.cr ?? 0) < 2 },

  { id: 'out-of-stock', name: "Omborda yo'q", icon: 'package-x', focus: 'stock',
    desc: 'Qoldiq tugagan, lekin hali ham katalogda turganlar',
    sort: ['views', -1], where: (p) => p.stock <= 0 },

  { id: 'favourites', name: 'Sevimlilarga qo\'shilgan', icon: 'heart', focus: 'fav',
    desc: 'Foydalanuvchilar sevimlilar ro\'yxatiga qo\'shgan mahsulotlar',
    sort: ['fav', -1], where: (p) => p.fav > 0 },

  { id: 'inactive', name: 'Nofaol mahsulotlar', icon: 'eye-off', focus: null,
    desc: 'status = false — saytda ko\'rinmaydi',
    sort: ['views', -1], where: (p) => !p.status },

  { id: 'categories', name: 'Kategoriyalar', icon: 'layers', group: 'category',
    desc: 'Kategoriya kesimida sotuv, tashrif va narx ko\'rsatkichlari',
    sort: ['sold', -1] },

  { id: 'low-categories', name: 'Kam kirilgan kategoriyalar', icon: 'trending-down', group: 'category',
    desc: 'Eng kam tashrif olayotgan kategoriyalar',
    sort: ['views', 1] },

  { id: 'brands', name: 'Brendlar', icon: 'tag', group: 'brand',
    desc: 'Brend kesimida sotuv va tashrif ko\'rsatkichlari',
    sort: ['sold', -1] },
];

// ── Jadval ustunlari ─────────────────────────────────────────────
const PRODUCT_COLUMNS = [
  { key: 'title',    label: 'Mahsulot',   type: 'product' },
  { key: 'category', label: 'Kategoriya', type: 'text' },
  { key: 'price',    label: 'Narx',       type: 'sum',  sortable: true },
  { key: 'sold',     label: 'Sotilgan',   type: 'num',  sortable: true },
  { key: 'revenue',  label: 'Tushum',     type: 'sum',  sortable: true, hint: 'Taxminiy: sotilgan dona × joriy narx' },
  { key: 'views',    label: "Ko'rilgan",  type: 'num',  sortable: true },
  { key: 'cart',     label: 'Savatda',    type: 'num',  sortable: true },
  { key: 'fav',      label: 'Sevimli',    type: 'num',  sortable: true },
  { key: 'cr',       label: 'CR',         type: 'pct',  sortable: true, hint: 'Konversiya: sotuv / tashrif' },
  { key: 'stock',    label: 'Qoldiq',     type: 'num',  sortable: true },
];

const GROUP_COLUMNS = (what) => [
  { key: 'title',    label: what === 'brand' ? 'Brend' : 'Kategoriya', type: 'text' },
  { key: 'products', label: 'Mahsulot',  type: 'num', sortable: true },
  { key: 'sold',     label: 'Sotilgan',  type: 'num', sortable: true },
  { key: 'revenue',  label: 'Tushum',    type: 'sum', sortable: true },
  { key: 'views',    label: "Ko'rilgan", type: 'num', sortable: true },
  { key: 'cart',     label: 'Savatda',   type: 'num', sortable: true },
  { key: 'avgPrice', label: "O'rtacha narx", type: 'sum', sortable: true },
  { key: 'stock',    label: 'Qoldiq',    type: 'num', sortable: true },
  { key: 'cr',       label: 'CR',        type: 'pct', sortable: true },
];

// ── Filtr ────────────────────────────────────────────────────────
function applyFilters(list, p) {
  let out = list;
  if (p.q) {
    const needle = p.q.toLowerCase();
    out = out.filter((x) => x.title.toLowerCase().includes(needle));
  }
  if (p.category) out = out.filter((x) => x.categoryId === p.category);
  if (p.brand)    out = out.filter((x) => x.brandId === p.brand);
  if (p.minPrice != null) out = out.filter((x) => x.price >= p.minPrice);
  if (p.maxPrice != null) out = out.filter((x) => x.price <= p.maxPrice);
  if (p.stock === 'in')  out = out.filter((x) => x.stock > 0);
  if (p.stock === 'out') out = out.filter((x) => x.stock <= 0);
  if (p.status === 'active')   out = out.filter((x) => x.status);
  if (p.status === 'inactive') out = out.filter((x) => !x.status);
  if (p.discount) out = out.filter((x) => x.discount > 0);
  return out;
}

const cmp = (key, dir) => (a, b) => {
  const av = a[key] ?? -Infinity, bv = b[key] ?? -Infinity;
  if (typeof av === 'string' || typeof bv === 'string') {
    return String(av).localeCompare(String(bv)) * dir;
  }
  return (av - bv) * dir || String(a.title).localeCompare(String(b.title));
};

// ── Hisobotni bajarish ───────────────────────────────────────────
export async function runReport(reportId, params = {}) {
  const report = REPORTS.find((r) => r.id === reportId) || REPORTS[0];
  const snap = await getSnapshot();

  const pageSize = Math.min(Math.max(Number(params.pageSize) || CONFIG.mongo.pageSize, 5), 200);
  const page = Math.max(Number(params.page) || 1, 1);

  const rows = report.group
    ? groupRows(snap, report, params)
    : applyFilters(snap.products, params).filter(report.where || (() => true));

  const columns = report.group ? GROUP_COLUMNS(report.group) : PRODUCT_COLUMNS;

  const [defKey, defDir] = report.sort;
  const valid = new Set(columns.filter((c) => c.sortable).map((c) => c.key).concat(['createdAt', 'title']));
  const sortKey = valid.has(params.sortKey) ? params.sortKey : defKey;
  const sortDir = params.sortDir === 'asc' ? 1 : params.sortDir === 'desc' ? -1 : defDir;

  const sorted = [...rows].sort(cmp(sortKey, sortDir));
  const total = sorted.length;

  return {
    available: true,
    report: report.id,
    name: report.name,
    desc: report.desc,
    // Guruhlangan hisobotda qator — mahsulot emas, kategoriya/brend kesimi.
    // Interfeys shunga qarab qatorni bosiladigan qiladi yoki qilmaydi.
    grouped: !!report.group,
    columns: columns.map((c) => ({ ...c, highlight: c.key === (report.focus || sortKey) })),
    rows: sorted.slice((page - 1) * pageSize, page * pageSize),
    // Butun hisobot (sahifa emas) bo'yicha jamlanma — pastki qatorda ko'rinadi
    summary: summarize(sorted),
    total, page, pageSize,
    pages: Math.max(Math.ceil(total / pageSize), 1),
    sortKey, sortDir: sortDir === 1 ? 'asc' : 'desc',
    cachedAt: new Date(snap.at).toISOString(),
  };
}

function summarize(rows) {
  const s = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const views = s('views'), sold = s('sold');
  return {
    count: rows.length,
    sold, views,
    revenue: s('revenue'),
    cart: s('cart'),
    stock: s('stock'),
    cr: views > 0 ? Math.round((sold / views) * 1000) / 10 : null,
  };
}

/** Kategoriya yoki brend kesimi. */
function groupRows(snap, report, params) {
  const key = report.group === 'brand' ? 'brand' : 'category';
  const base = applyFilters(snap.products, params);

  const map = new Map();
  for (const p of base) {
    const name = p[key];
    let g = map.get(name);
    if (!g) {
      g = { _id: p[`${key}Id`] || name, title: name, products: 0, sold: 0, revenue: 0,
            views: 0, cart: 0, stock: 0, priceSum: 0, priced: 0 };
      map.set(name, g);
    }
    g.products++;
    g.sold += p.sold; g.revenue += p.revenue; g.views += p.views;
    g.cart += p.cart; g.stock += p.stock;
    if (p.price > 0) { g.priceSum += p.price; g.priced++; }
  }

  return [...map.values()].map((g) => ({
    ...g,
    avgPrice: g.priced ? Math.round(g.priceSum / g.priced) : 0,
    cr: g.views > 0 ? Math.round((g.sold / g.views) * 1000) / 10 : null,
  }));
}

// ── Bitta mahsulotning to'liq ma'lumoti ─────────────────────────
//
// Jadvaldagi qatorga bosilganda ochiladigan modal uchun. Jadval faqat 10 ta
// ustunni ko'rsatadi, bu yerda esa mahsulot hujjatining O'ZI (tavsif,
// variantlar, rasmlar) va ko'rsatkichlar KELIB CHIQISHI bilan beriladi:
// qaysi buyurtmalardan, qaysi kunlarda.
//
// KO'RSATKICHLAR KESHDAN olinadi — jadvaldagi qator bilan bir xil raqam
// chiqishi shart. Aks holda modal 3 ta sotuv, jadval 4 ta ko'rsatib qolardi
// (kesh 5 daqiqa turadi) va qaysi biri to'g'ri ekani tushunarsiz bo'lardi.
//
// Bazaga faqat 4 ta yengil so'rov ketadi va ular MODAL OCHILGANDA, ya'ni
// foydalanuvchi so'raganda bajariladi — jadval yuklanishi sekinlashmaydi.

/** Buyurtmalar tarixida ko'rsatiladigan qatorlar soni. */
const ORDER_HISTORY_LIMIT = 12;

export async function productDetail(id) {
  if (!ObjectId.isValid(id)) throw new Error('Mahsulot identifikatori noto\'g\'ri');
  const oid = new ObjectId(id);
  const db = await getDb();

  // Ko'rsatkichlar keshdan — jadvaldagi qator bilan bir xil bo'lishi uchun
  const snap = await getSnapshot();
  const metrics = snap.products.find((p) => p._id === id) || null;

  const [doc, orders, daily, comments] = await Promise.all([
    db.collection('products').findOne({ _id: oid }),

    // Buyurtma tarixi. `products.$` — faqat SHU mahsulotning qatori qaytadi,
    // butun buyurtma savati emas (u boshqa mahsulotlarni ham o'z ichiga oladi).
    db.collection('orders').find(
      { 'products.productId': oid },
      { projection: { orderNumber: 1, status: 1, createdAt: 1, finalAmount: 1,
                      deliveryType: 1, paymentStatus: 1, 'products.$': 1 },
        sort: { createdAt: -1 }, limit: ORDER_HISTORY_LIMIT },
    ).toArray(),

    // Kunlik sotuv — modaldagi ustunli diagramma uchun.
    // Bekor qilinganlar bu yerda ham hisobga olinmaydi (jadval bilan bir xil qoida).
    db.collection('orders').aggregate([
      { $match: { 'products.productId': oid, status: { $ne: CANCELED } } },
      { $unwind: '$products' },
      { $match: { 'products.productId': oid } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: { $ifNull: ['$products.count', 0] } },
      } },
      { $sort: { _id: 1 } },
    ]).toArray(),

    // DIQQAT: `comments.product_id` — MATN, `orders.products.productId` esa
    // ObjectId. Baza shunday tuzilgan, shuning uchun bu yerda satr ishlatiladi.
    db.collection('comments').find(
      { product_id: id },
      { projection: { rating: 1, content: 1, createdAt: 1, reply: 1, is_verified: 1 },
        sort: { createdAt: -1 }, limit: 20 },
    ).toArray(),
  ]);

  if (!doc) throw new Error('Mahsulot topilmadi');

  const location = doc.location
    ? await db.collection('locations').findOne({ _id: doc.location }, { projection: { name: 1, address: 1 } })
    : null;

  // Variantlar. `costPrice` mahsulotlarning ~94 foizida bor va u eng qimmatli
  // maydon: uning yonida marja o'z-o'zidan hisoblanadi.
  const variants = (doc.variants || []).map((v) => {
    const price = Number(v.price) || 0;
    const cost = v.costPrice == null ? null : Number(v.costPrice);
    return {
      colorLabel: v.colorLabel || null,
      modelLabel: v.modelLabel || null,
      price,
      stock: Number(v.stock) || 0,
      costPrice: cost,
      profit: cost != null && price > 0 ? price - cost : null,
      margin: cost != null && price > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : null,
    };
  });

  const priced = variants.filter((v) => v.price > 0);
  const withCost = variants.filter((v) => v.margin != null);

  // Rasmlar: asosiylari + rang bo'yicha qo'shimchalari (takrorlanmasdan)
  const images = [...new Set([
    ...(doc.images || []),
    ...(doc.colorImages || []).flatMap((c) => c.images || []),
  ])].filter(Boolean);

  return {
    id,
    title: doc.title || '(nomsiz)',
    description: doc.description || null,
    about: doc.about || null,
    images,
    colorImages: (doc.colorImages || []).map((c) => ({ label: c.colorLabel || null, images: c.images || [] })),
    category: metrics?.category || null,
    brand: metrics?.brand || null,
    location: location ? { name: location.name || null, address: location.address || null } : null,
    status: doc.status === true,
    workflowStage: doc.workflowStage || null,
    discount: doc.discount || 0,
    vatPercent: doc.vatPercent ?? null,
    rating: doc.rating_average || 0,
    reviews: doc.rating_count || 0,
    searchKeywords: doc.searchKeywords || [],
    generatedBy: doc.generatedBy || null,
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,

    variants,
    price: priced.length ? Math.min(...priced.map((v) => v.price)) : 0,
    maxPrice: priced.length ? Math.max(...priced.map((v) => v.price)) : 0,
    stock: variants.reduce((a, v) => a + v.stock, 0),
    // O'rtacha marja — tan narxi BOR variantlar bo'yicha (yo'qlari buzmasin)
    avgMargin: withCost.length
      ? Math.round((withCost.reduce((a, v) => a + v.margin, 0) / withCost.length) * 10) / 10
      : null,

    // Jadvaldagi qator bilan bir xil ko'rsatkichlar
    metrics: metrics && {
      sold: metrics.sold, delivered: metrics.delivered, orders: metrics.orders,
      revenue: metrics.revenue, views: metrics.views, viewers: metrics.viewers,
      avgSec: metrics.avgSec, cart: metrics.cart, cartUsers: metrics.cartUsers,
      fav: metrics.fav, cr: metrics.cr,
      lastOrderAt: metrics.lastOrderAt, lastViewedAt: metrics.lastViewedAt,
    },

    orders: orders.map((o) => ({
      _id: String(o._id),
      orderNumber: o.orderNumber || null,
      status: o.status || null,
      count: o.products?.[0]?.count ?? null,
      colorLabel: o.products?.[0]?.colorLabel || null,
      modelLabel: o.products?.[0]?.modelLabel || null,
      finalAmount: o.finalAmount ?? null,
      deliveryType: o.deliveryType || null,
      paymentStatus: o.paymentStatus || null,
      createdAt: o.createdAt || null,
    })),
    ordersShown: orders.length,
    daily: daily.map((d) => ({ date: d._id, count: d.count })),

    comments: comments.map((c) => ({
      _id: String(c._id),
      rating: c.rating ?? null,
      content: c.content || '',
      reply: c.reply || null,
      verified: c.is_verified === 'checked',
      createdAt: c.createdAt || null,
    })),

    cachedAt: new Date(snap.at).toISOString(),
  };
}

// ── Umumiy ko'rsatkichlar ────────────────────────────────────────
export async function overview() {
  const snap = await getSnapshot();
  const P = snap.products;
  const s = (k) => P.reduce((a, r) => a + (Number(r[k]) || 0), 0);

  const views = s('views'), sold = s('sold'), cart = s('cart');
  const priced = P.filter((p) => p.price > 0);

  return {
    available: true,
    products: P.length,
    active: P.filter((p) => p.status).length,
    sold,
    delivered: s('delivered'),
    revenue: s('revenue'),
    views,
    viewers: s('viewers'),
    cart,
    fav: s('fav'),
    stock: s('stock'),
    avgPrice: priced.length ? Math.round(priced.reduce((a, p) => a + p.price, 0) / priced.length) : null,
    neverSold: P.filter((p) => p.sold === 0).length,
    noViews: P.filter((p) => p.views === 0).length,
    outOfStock: P.filter((p) => p.stock <= 0).length,
    inCart: P.filter((p) => p.cart > 0).length,
    // Konversiyalar
    viewToSale: views > 0 ? Math.round((sold / views) * 1000) / 10 : null,
    cartToSale: cart > 0 ? Math.round((sold / cart) * 100) : null,
    cachedAt: new Date(snap.at).toISOString(),
  };
}

/** Filtr ro'yxatlari. */
export async function facets() {
  const snap = await getSnapshot();
  const count = (field, id) => snap.products.filter((p) => p[field] === id).length;
  return {
    categories: snap.categories
      .map((c) => ({ ...c, count: count('categoryId', c.value) }))
      .filter((c) => c.count > 0).sort((a, b) => b.count - a.count),
    brands: snap.brands
      .map((b) => ({ ...b, count: count('brandId', b.value) }))
      .filter((b) => b.count > 0).sort((a, b) => b.count - a.count),
  };
}

/** CSV eksport — joriy hisobot va filtrlar bo'yicha (sahifalanmasdan). */
export async function reportCsv(reportId, params) {
  const data = await runReport(reportId, { ...params, page: 1, pageSize: 100000 });
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = data.columns.map((c) => c.label).join(';');
  const rows = data.rows.map((r) => data.columns.map((c) => esc(r[c.key])).join(';'));
  return '﻿' + [head, ...rows].join('\r\n');
}
