// Product designer agentining vositalari.
// MUHIM: bu yerda bazaga YOZISH YO'Q. Vositalar faqat QORALAMA yaratadi (data/designs/<id>/).
// Mahsulot rasmlarini bazada almashtirish — faqat foydalanuvchi sahifada "Tasdiqlash"
// tugmasini bosganda, server.js dagi /api/designs/:id/approve orqali.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getDb, ObjectId, productColors, normColor } = require('./db');
const D = require('./design');

const newId = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const b64 = (buf) => buf.toString('base64');
const metaFile = (id) => path.join(D.DESIGNS, id, 'meta.json');
const readMeta = (id) => { try { return JSON.parse(fs.readFileSync(metaFile(id), 'utf8')); } catch { return null; } };
const writeMeta = (m) => { fs.writeFileSync(metaFile(m.id) + '.tmp', JSON.stringify(m, null, 2)); fs.renameSync(metaFile(m.id) + '.tmp', metaFile(m.id)); };
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Navbat (ko'p mahsulot: har safar BITTA, "Davom etish" bosilganda keyingisi) ──
const queueFile = (chatId) => path.join(D.DESIGNS, `queue-${String(chatId).replace(/[^a-z0-9]/g, '')}.json`);
const readQueue = (chatId) => { try { return JSON.parse(fs.readFileSync(queueFile(chatId), 'utf8')); } catch { return { items: [] }; } };
const writeQueue = (chatId, q) => fs.writeFileSync(queueFile(chatId), JSON.stringify(q, null, 2));
function markQueue(chatId, productId, status, draftId) {
  if (!chatId) return;
  const q = readQueue(chatId);
  const it = q.items.find((x) => x.id === String(productId));
  if (it) { it.status = status; if (draftId) it.draftId = draftId; writeQueue(chatId, q); }
}

async function findProducts({ query, category, ids, limit = 20, only_active = true }) {
  const db = await getDb();
  const lim = Math.max(1, Math.min(Number(limit) || 20, 100));
  const match = {};
  if (only_active !== false) match.status = true;
  if (Array.isArray(ids) && ids.length) match._id = { $in: ids.filter((x) => ObjectId.isValid(String(x))).map((x) => new ObjectId(String(x))) };
  if (query) {
    const words = String(query).trim().split(/\s+/).filter(Boolean).slice(0, 6);
    match.$and = words.map((w) => ({ $or: [{ title: { $regex: escRe(w), $options: 'i' } }, { searchKeywords: { $regex: '^' + escRe(w.toLowerCase()) } }] }));
  }
  if (category) {
    const cats = await db.collection('categories').find({ name: { $regex: escRe(category), $options: 'i' } }, { projection: { _id: 1, name: 1 } }).toArray();
    const children = await db.collection('categories').find({ parent: { $in: cats.map((c) => c._id) } }, { projection: { _id: 1 } }).toArray();
    match.category = { $in: [...cats, ...children].map((c) => c._id) };
  }
  const rows = await db.collection('products').aggregate([
    { $match: match },
    { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', pipeline: [{ $project: { name: 1 } }], as: 'cat' } },
    { $lookup: { from: 'brands', localField: 'brand', foreignField: '_id', pipeline: [{ $project: { title: 1 } }], as: 'br' } },
    { $lookup: { from: 'orders', let: { pid: '$_id' }, pipeline: [{ $match: { status: { $ne: 'canceled' } } }, { $unwind: '$products' }, { $match: { $expr: { $eq: ['$products.productId', '$$pid'] } } }, { $group: { _id: null, q: { $sum: '$products.count' } } }], as: 'sold' } },
    { $project: { title: 1, images: 1, colorImages: 1, colors: { $setUnion: [{ $filter: { input: '$variants.colorLabel', cond: { $gt: [{ $strLenCP: { $ifNull: ['$$this', ''] } }, 0] } } }, []] }, status: 1, workflowStage: 1, discount: 1, category: { $first: '$cat.name' }, brand: { $first: '$br.title' },
      price: { $min: '$variants.price' }, stock: { $sum: '$variants.stock' }, sold: { $ifNull: [{ $first: '$sold.q' }, 0] }, updatedAt: 1 } },
    { $sort: { sold: -1, updatedAt: -1 } }, { $limit: lim },
  ], { maxTimeMS: 30000 }).toArray();
  return { count: rows.length, products: rows.map((p) => ({ ...p, _id: String(p._id), imageCount: (p.images || []).length })) };
}

async function viewImage({ src, max = 1024 }) {
  const buf = await D.loadImage(String(src));
  const info = await D.inspect(buf);
  const prev = await D.previewJpeg(buf, Math.max(256, Math.min(Number(max) || 1024, 1400)));
  return { src, ...info, note: 'plainBackground=true — fon bir xil (oson qirqiladi). Rasm infografika/tayyor dizayn bo\'lsa — 2–4 uchun yaramaydi, xom foto kerak.', __images: [{ data: b64(prev), mime: 'image/jpeg' }] };
}

async function cutoutPreview({ src }) {
  const cut = await D.cutout(String(src));
  const prev = await D.previewJpeg(cut, 768, true);
  return { src, note: "Kulrang fon — qirqilgan qism ko'rinsin deb. Chetlar yirtiq, mahsulot qismi yo'qolgan yoki fon qoldig'i bo'lsa — bu manbani 'keep' rejimida ishlat yoki boshqa rasm tanla.", __images: [{ data: b64(prev), mime: 'image/jpeg' }] };
}

// Oxirgi qoralamalar uslubi — dizayn takrorlanmasin
function recentStyles(limit = 8) {
  let dirs = [];
  try { dirs = fs.readdirSync(D.DESIGNS).filter((d) => fs.existsSync(metaFile(d))); } catch {}
  return dirs.map(readMeta).filter(Boolean).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit)
    .map((m) => {
      const h = m.hero || (m.images || []).find((x) => x.kind === 'ad') || {};
      return { product: m.productTitle, count: m.count || 4, theme: m.heroInfo?.theme || h.theme || null, bg_style: m.heroInfo?.bg_style || null,
        layout: h.layout || 'center', font: h.font || 'onest', bg: h.palette?.bg_top || null, accent: m.heroInfo?.accent || h.accent || null,
        decor: (h.decor || []).map((d) => d.shape).slice(0, 6), props: (h.props || []).length, background_image: !!h.background_image, status: m.status };
    });
}

async function palette({ src }) {
  const r = await D.paletteStudy(String(src));
  return {
    src, product: r.product, palettes: r.palettes, bg_styles: D.BG_STYLES, recent: recentStyles(),
    note: "Rasmda chapdan o'ngga palitralar namunasi (mahsulot shu fonda qanday ko'rinadi). contrast ≥ 2 — mahsulot yaqqol ajraladi. " +
      "Eng yaxshisini tanla (yoki bg_top/bg_bottom/accent ni o'zing moslab ber) va hero.palette ga qo'y. recent — oxirgi dizaynlar: ulardagi palitra, bg_style va layout ni TAKRORLAMA.",
    __images: [{ data: b64(r.sheet), mime: 'image/jpeg' }],
  };
}

async function pageImages({ url }) { return D.pageImages(String(url)); }

async function createDesign({ productId, images, hero, originals, color, reuse_draft }) {
  if (!ObjectId.isValid(String(productId))) throw new Error("productId noto'g'ri");
  // Rang: berilsa — to'plam shu rang guruhiga (colorImages) tushadi; mahsulot variantlarida bo'lishi shart
  let target = null;
  if (color != null && normColor(color)) {
    const { colors } = await productColors(productId);
    const c = colors.find((x) => x.toLowerCase() === normColor(color).toLowerCase());
    if (!c) throw new Error(`"${color}" rangi variantlarda yo'q. Mavjud ranglar: ${colors.join(', ') || "yo'q (rangsiz mahsulot — color bermang)"}`);
    target = c;
  }
  const db = await getDb();
  const prod = await db.collection('products').findOne({ _id: new ObjectId(String(productId)) }, { projection: { title: 1, images: 1 } });
  if (!prod) throw new Error('Mahsulot topilmadi');
  // Tayyor to'plamni qayta chizmasdan boshqa rangga (yoki umumiy rasmlarga) yangi qoralama sifatida berish
  if (reuse_draft) {
    const src = readMeta(String(reuse_draft));
    if (!src) throw new Error('reuse_draft: qoralama topilmadi');
    if (src.productId !== String(productId)) throw new Error("reuse_draft boshqa mahsulotniki");
    const id = newId(), dir = path.join(D.DESIGNS, id), from = path.join(D.DESIGNS, src.id);
    fs.mkdirSync(dir, { recursive: true });
    const n = src.count || 4;
    for (let i = 1; i <= n; i++) for (const ext of ['png', 'webp']) fs.copyFileSync(path.join(from, `${i}.${ext}`), path.join(dir, `${i}.${ext}`));
    fs.copyFileSync(path.join(from, 'sheet.jpg'), path.join(dir, 'sheet.jpg'));
    const chatId = process.env.AN_CHAT_ID || null;
    writeMeta({ id, productId: String(productId), productTitle: prod.title, currentImages: prod.images || [], chatId, status: 'draft', createdAt: new Date().toISOString(),
      color: target, count: n, kinds: src.kinds, images: src.images, hero: src.hero, originals: src.originals, sizes: src.sizes, heroInfo: src.heroInfo, infos: src.infos, reusedFrom: src.id });
    return { draftId: id, productTitle: prod.title, color: target || 'umumiy (images)', reusedFrom: src.id, count: n,
      next: `Javob oxirida \`\`\`design\n{"id":"${id}"}\n\`\`\` blokini qo'y.`, __images: [{ data: b64(fs.readFileSync(path.join(dir, 'sheet.jpg'))), mime: 'image/jpeg' }] };
  }
  // Eski ko'rinish (hero + originals) ham qabul qilinadi
  let items = Array.isArray(images) && images.length ? images
    : [...(hero ? [{ kind: 'ad', ...hero }] : []), ...(Array.isArray(originals) ? originals.map((o) => ({ kind: 'photo', ...o })) : [])];
  items = items.map((it) => ({ ...it, kind: it.kind === 'photo' || (!it.kind && it.src && !it.product_image) ? 'photo' : 'ad' }));
  if (items.length < 1 || items.length > 8) throw new Error('images: 1 dan 8 tagacha rasm');
  for (const [i, it] of items.entries()) {
    if (it.kind === 'ad' && !it.product_image) throw new Error(`${i + 1}-rasm (ad): product_image kerak`);
    if (it.kind === 'photo' && !it.src) throw new Error(`${i + 1}-rasm (photo): src kerak`);
  }
  const firstPal = items.find((it) => it.kind === 'ad' && it.palette)?.palette;

  const id = newId();
  const dir = path.join(D.DESIGNS, id);
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  const bufs = [], infos = [];
  for (const [i, it] of items.entries()) {
    try {
      if (it.kind === 'ad') { const h = await D.renderHero(it); bufs.push(h.buf); infos.push({ n: i + 1, kind: 'ad', ...h.info }); }
      else { bufs.push(await D.renderClean(String(it.src), { mode: it.mode || 'white', scale: it.scale, shadow: it.shadow || 'soft', tint: it.tint || firstPal?.bg_top })); infos.push({ n: i + 1, kind: 'photo', mode: it.mode || 'white' }); }
    } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw new Error(`${i + 1}-rasm: ${e.message}`); }
  }
  const sizes = [];
  for (let i = 0; i < bufs.length; i++) sizes.push(await D.saveVariant(bufs[i], dir, i + 1));
  const sheet = await D.contactSheet(bufs, bufs.length > 4 ? 300 : 360);
  fs.writeFileSync(path.join(dir, 'sheet.jpg'), sheet);
  const chatId = process.env.AN_CHAT_ID || null;
  writeMeta({ id, productId: String(productId), productTitle: prod.title, currentImages: prod.images || [], chatId, status: 'draft',
    createdAt: new Date().toISOString(), color: target, count: bufs.length, kinds: items.map((it) => it.kind), images: items, sizes, heroInfo: infos.find((x) => x.kind === 'ad') || null, infos });
  markQueue(chatId, productId, 'drafted', id);
  const warnings = infos.filter((x) => x.warning).map((x) => `${x.n}-rasm: ${x.warning}`);
  return {
    draftId: id, productTitle: prod.title, color: target || "umumiy (images)", ms: Date.now() - t0, count: bufs.length, images: infos, warnings,
    sizes: sizes.map((s, i) => ({ n: i + 1, pngKB: Math.round(s.png / 1024), webpKB: Math.round(s.webp / 1024) })),
    next: `Natijani ko'rib baholadingmi?${warnings.length ? ' OGOHLANTIRISHLAR bor — tuzat.' : ''} Yaxshi bo'lsa javob oxirida alohida qatorda \`\`\`design\n{"id":"${id}"}\n\`\`\` blokini qo'y — foydalanuvchi shu yerda tasdiqlaydi. Kamchilik bo'lsa — spec'ni tuzatib pd_design'ni qayta chaqir.`,
    __images: [{ data: b64(sheet), mime: 'image/jpeg' }],
  };
}

async function queue({ action, productIds }) {
  const chatId = process.env.AN_CHAT_ID;
  if (!chatId) throw new Error('Suhbat aniqlanmadi');
  if (action === 'set') {
    const ids = (Array.isArray(productIds) ? productIds : []).filter((x) => ObjectId.isValid(String(x))).slice(0, 100);
    if (!ids.length) throw new Error('productIds kerak');
    const db = await getDb();
    const ps = await db.collection('products').find({ _id: { $in: ids.map((x) => new ObjectId(String(x))) } }, { projection: { title: 1 } }).toArray();
    const byId = Object.fromEntries(ps.map((p) => [String(p._id), p.title]));
    writeQueue(chatId, { createdAt: new Date().toISOString(), items: ids.map((x) => ({ id: String(x), title: byId[String(x)] || '?', status: 'pending' })) });
  } else if (action === 'skip') {
    const q = readQueue(chatId);
    const it = q.items.find((x) => x.status === 'pending' || x.status === 'drafted');
    if (it) { it.status = 'skipped'; writeQueue(chatId, q); }
  }
  const q = readQueue(chatId);
  const next = q.items.find((x) => x.status === 'pending');
  return { total: q.items.length, pending: q.items.filter((x) => x.status === 'pending').length, next: next || null, items: q.items };
}

const PD_TOOLS = (S) => [
  { name: 'pd_products', description: "Mahsulotlarni topish (nom, kalit so'z yoki kategoriya bo'yicha; ids ham mumkin): id, nom, kategoriya, brend, narx, qoldiq, sotilgan, hozirgi rasmlar (images[]), ranglar (colors — variantlardagi colorLabel) va rang guruhlari rasmlari (colorImages[{colorLabel, images}]).",
    inputSchema: S({ query: { type: 'string' }, category: { type: 'string' }, ids: { type: 'array', items: { type: 'string' } }, limit: { type: 'integer' }, only_active: { type: 'boolean' } }), run: findProducts },
  { name: 'pd_view', description: "Rasmni KO'RISH (vision) + texnik ma'lumot: o'lcham, aniqlik, fon bir xilmi. src — URL, 'ref:<id>' (foydalanuvchi yuborgan referens rasm) yoki 'draft:<id>/<1-8>' (yaratilgan rasmni to'liq ko'rish).",
    inputSchema: S({ src: { type: 'string' }, max: { type: 'integer', description: 'default 1024' } }, ['src']), run: viewImage },
  { name: 'pd_cutout', description: "Rasmdan fonni olib tashlab (lokal neyron model) natijani ko'rsatadi — manba qirqishga yaroqlimi, tekshirish uchun.",
    inputSchema: S({ src: { type: 'string' } }, ['src']), run: cutoutPreview },
  { name: 'pd_palette', description: "Mahsulot RANGLARINI tahlil qiladi (fon qirqilgan holda): dominant ranglar, yorug'lik (tone: light/mid/dark), kalit rang va unga mos 5 ta palitra (tonal, complementary, analogous, studio...) — har birida mahsulot shu fonda qanday ko'rinishi namunasi va kontrast. Oxirgi dizaynlar uslubi (recent) ham qaytadi. Har hero'dan OLDIN chaqir.",
    inputSchema: S({ src: { type: 'string', description: 'hero uchun tanlangan mahsulot rasmi URL' } }, ['src']), run: palette },
  { name: 'pd_page_images', description: "Internet sahifasidagi rasmlar ro'yxati (og:image, img) — ishlab chiqaruvchi/do'kon sahifasidan mahsulotning asl, sifatli fotosini topish uchun. Keyin pd_view bilan ko'rib tanla.",
    inputSchema: S({ url: { type: 'string' } }, ['url']), run: pageImages },
  { name: 'pd_design', description: "1–8 ta marketplace rasmini yaratadi (3:4, 1200×1600, HD PNG + WebP) va QORALAMA sifatida saqlaydi (bazaga YOZMAYDI). Natija — kontakt varag'i (ko'rib bahola!) va har rasm bo'yicha info (contrast, warning).\n" +
      "images: [ ... ] — tartib bilan (1-rasm katalogda ko'rinadi). Har element ikki turdan biri:\n" +
      "A) kind:'ad' — reklama/sahna/infografika: {product_image (URL|ref:|draft: — fon avtomatik qirqiladi), extra_images?[≤3], cutout?,\n" +
      "   FON (bittasi): palette {bg_top,bg_bottom,accent,ink?} + bg_style (spotlight|diagonal|arc|podium|split|waves|minimal) | background_image {src, blur 0–60 (default 10), darken -0.7..0.8, saturation 0–2, tint?, tint_opacity?} (real sahna fotosi) | background_svg (o'zing chizgan SVG, <text>/<image> yo'q) | theme (light|dark|gaming|brand),\n" +
      "   decor? [≤30: {shape: sphere|ring|blob|capsule|cube|circle|dots|grid|streak|bokeh|arc|wave|sparkle, x,y (0–1, markaz), size (eniga nisbat, 0.01–1.6), color?, color2?, rotate?, opacity?, blur? (chuqurlik), layer: back|front, seed?}],\n" +
      "   props? [≤10: {src (internetdagi REAL obyekt rasmi: barg, muz, suv, tosh, gul, o'yin elementi...), x,y (0–1, markaz), w (eniga nisbat), rotate?, flip?, blur?, opacity?, layer: back|front, cutout? (default true)}],\n" +
      "   layout: center|left|bottom|side|none (side — matn chapda, mahsulot o'ngda; matnsiz bo'lsa avtomatik none), font: onest|montserrat|unbounded|playfair|bebas|manrope, font_body?,\n" +
      "   headline?, subline?, badges? [≤4], features? [≤5 qisqa xususiyat — infografika kartochkalari], corner_tag?, corner_tag_color?, ink? (matn rangi; default — fon yorug'ligiga qarab avtomatik), headline_color?, subline_color?, scrim? (matn ostida parda; foto/bezakli fonda default true),\n" +
      "   product_scale? 0.3–1.2, product_offset_x/y? (px), rotate? -30..30, shadow: soft|floor|none, glow? bool, glow_color?, headline_size? 44–150}\n" +
      "B) kind:'photo' — mahsulotning ASL fotosi: {src, mode: white|light|tint|keep|cover, tint?, scale? 0.5–0.95, shadow?}.",
    inputSchema: S({ productId: { type: 'string' }, images: { type: 'array', items: { type: 'object' }, description: '1–8 ta rasm' },
      reuse_draft: { type: 'string', description: "Mavjud qoralama id — rasmlarni QAYTA CHIZMASDAN yangi qoralama qilish (masalan tayyor to'plamni boshqa rangga bog'lash). Bunda images kerak emas" },
      color: { type: 'string', description: "Rangli mahsulotda: to'plam qaysi rang guruhiga (colorImages) tushadi — pd_products → colors dagi colorLabel aynan. Bermasang — umumiy images[]" } }, ['productId']), run: createDesign },
  { name: 'pd_queue', description: "Ko'p mahsulot navbati (shu suhbat uchun): action=set (productIds — tartib bilan), get (holat va navbatdagi), skip (joriysini o'tkazib yuborish). Har javobda FAQAT BITTA mahsulot ishlanadi; keyingisi foydalanuvchi 'Davom etish' bosganda.",
    inputSchema: S({ action: { type: 'string', enum: ['set', 'get', 'skip'] }, productIds: { type: 'array', items: { type: 'string' } } }, ['action']), run: queue },
];

module.exports = { PD_TOOLS, readMeta, writeMeta, readQueue, writeQueue, markQueue };
