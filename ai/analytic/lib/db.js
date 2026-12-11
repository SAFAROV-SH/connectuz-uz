// connect-store (MongoDB) ga ulanish — QAT'IY FAQAT O'QISH.
//
// Bu baza — jonli ConnectMobile do'konining ma'lumoti va ulanish hisobi (admin)
// yozish huquqiga ega. Shuning uchun modul yuklanishi bilan drayverning BARCHA
// yozuv metodlari o'chiriladi: chaqirilsa so'rov serverga ketmaydi, darhol Error.
// Aggregatsiyada $out / $merge (yozadigan bosqichlar) va server tomonida JS
// bajaradigan operatorlar ($function, $accumulator, $where) ham bloklanadi.
const fs = require('fs');
const path = require('path');
const { MongoClient, Collection, Db, ObjectId, BSON } = require('mongodb');
const { EJSON } = BSON;

const ROOT = path.resolve(__dirname, '..');
for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] = m[2]; // .env ustun: ota jarayon (ConnectAI) PORT/MODEL meros qoldirmasin
}

const WRITE_METHODS = [
  'insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne', 'deleteOne', 'deleteMany',
  'findOneAndUpdate', 'findOneAndReplace', 'findOneAndDelete', 'bulkWrite', 'drop', 'rename',
  'createIndex', 'createIndexes', 'dropIndex', 'dropIndexes', 'createSearchIndex', 'createSearchIndexes',
  'dropSearchIndex', 'updateSearchIndex', 'initializeOrderedBulkOp', 'initializeUnorderedBulkOp',
  'insert', 'update', 'remove', 'save',
];
// Bitta TOR eshik uchun asl metod qulfdan OLDIN saqlanadi (pastda setProductImages)
const ORIGINAL_UPDATE_ONE = Collection.prototype.updateOne;
for (const m of WRITE_METHODS) {
  Collection.prototype[m] = function () { throw new Error(`Yozuv taqiqlangan: ${this.collectionName}.${m}`); };
}
for (const m of ['dropDatabase', 'createCollection', 'dropCollection', 'renameCollection', 'command', 'runCursorCommand']) {
  Db.prototype[m] = function () { throw new Error(`Yozuv taqiqlangan: db.${m}`); };
}

const FORBIDDEN_OPS = new Set(['$out', '$merge', '$function', '$accumulator', '$where']);
function assertReadOnly(value) {
  if (Array.isArray(value)) return value.forEach(assertReadOnly);
  if (value && typeof value === 'object' && !(value instanceof Date) && !value._bsontype) {
    for (const k of Object.keys(value)) {
      if (FORBIDDEN_OPS.has(k)) throw new Error(`${k} operatori taqiqlangan (faqat o'qish)`);
      assertReadOnly(value[k]);
    }
  }
}

// Javobga hech qachon chiqmaydigan maxfiy maydonlar
const SECRET_KEYS = new Set(['password', 'refreshToken', 'refreshTokenPrev', 'token', 'otp', 'code_hash']);

let clientPromise = null;
function getDb() {
  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGO_URI, {
      readPreference: 'secondaryPreferred',
      appName: 'connect-analytic',
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 5,
    });
    clientPromise = client.connect().catch((e) => { clientPromise = null; throw e; });
  }
  return clientPromise.then((c) => c.db(process.env.MONGO_DB || 'connect-store'));
}

// Model yuborgan JSON'ni BSON'ga: {"$oid": ".."} → ObjectId, {"$date": ".."} → Date.
// Oddiy hex matn ATAYIN aylantirilmaydi: comments.product_id kabi maydonlar STRING.
function parseJSON(v) {
  if (v === undefined || v === null || v === '') return v;
  const obj = typeof v === 'string' ? JSON.parse(v) : v;
  return EJSON.deserialize(obj, { relaxed: true });
}

// BSON → ixcham JSON (ObjectId → hex, Date → ISO), maxfiy maydonlar olib tashlanadi
function toPlain(v) {
  if (v === null || v === undefined) return v;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString();
  if (v instanceof ObjectId || v?._bsontype === 'ObjectId') return v.toHexString();
  if (v?._bsontype === 'Decimal128' || v?._bsontype === 'Long' || v?._bsontype === 'Double' || v?._bsontype === 'Int32') return Number(v.toString());
  if (Buffer.isBuffer(v) || v?._bsontype === 'Binary') return '[binary]';
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) if (!SECRET_KEYS.has(k)) o[k] = toPlain(x);
    return o;
  }
  return v;
}

// ── YAGONA YOZUV ESHIGI: mahsulot rasmlari ─────────────────────────
// Faqat server.js dagi "Tasdiqlash" endpoint'i chaqiradi (foydalanuvchi tugma bosganda).
// MCP/agent vositalariga BERILMAGAN. Filtr va operatorni o'zi quradi:
//   filtr — doim { _id: <bitta ObjectId> }; operator — doim $set { images, updatedAt }.
// Narx, qoldiq, status, variantlar, colorImages — hech biriga tegmaydi.
const URL_RE = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[^\s"'<>]+\.(webp|png|jpe?g)$/i;
async function setProductImages(productId, images) {
  if (!/[\\/]analytic[\\/]server\.js$/.test(require.main?.filename || '')) throw new Error('Yozuv faqat server tasdiqlash endpointidan mumkin');
  if (!ObjectId.isValid(String(productId))) throw new Error("productId noto'g'ri");
  if (!Array.isArray(images) || images.length < 1 || images.length > 12 || !images.every((u) => URL_RE.test(String(u)))) {
    throw new Error("images: 1–12 ta https rasm manzili bo'lishi kerak");
  }
  const col = (await getDb()).collection('products');
  const r = await ORIGINAL_UPDATE_ONE.call(col, { _id: new ObjectId(String(productId)) }, { $set: { images: images.map(String), updatedAt: new Date() } });
  if (r.matchedCount !== 1) throw new Error('Mahsulot topilmadi');
  return { matched: r.matchedCount, modified: r.modifiedCount };
}

// ── Rang guruhi rasmlari (products.colorImages[]: {colorLabel, images}) ──
// Xuddi shu qoidalar: faqat server.js "Tasdiqlash" endpointi; faqat BITTA mahsulot, faqat colorImages + updatedAt.
// colorLabel — mahsulot variantlaridagi mavjud rang bo'lishi SHART (yangi variant yaratilmaydi).
// Guruh bo'lmasa — yaratiladi, bo'lsa — faqat uning images'i almashtiriladi. images=[] — guruhni olib tashlash (qaytarish uchun).
// Poyga himoyasi: yozuv faqat colorImages o'qilgandan beri o'zgarmagan bo'lsa amalga oshadi.
const normColor = (s) => String(s ?? '').trim();
async function productColors(productId) {
  if (!ObjectId.isValid(String(productId))) throw new Error("productId noto'g'ri");
  const p = await (await getDb()).collection('products').findOne({ _id: new ObjectId(String(productId)) }, { projection: { variants: 1, colorImages: 1 }, readPreference: 'primary' });
  if (!p) throw new Error('Mahsulot topilmadi');
  const colors = [...new Set((p.variants || []).map((v) => normColor(v.colorLabel)).filter(Boolean))];
  return { colors, colorImages: p.colorImages || [], raw: p.colorImages };
}
async function setProductColorImages(productId, colorLabel, images) {
  if (!/[\\/]analytic[\\/]server\.js$/.test(require.main?.filename || '')) throw new Error('Yozuv faqat server tasdiqlash endpointidan mumkin');
  const color = normColor(colorLabel);
  if (!Array.isArray(images) || images.length > 12 || !images.every((u) => URL_RE.test(String(u)))) throw new Error("images: 0–12 ta https rasm manzili bo'lishi kerak");
  const { colors, colorImages, raw } = await productColors(productId);
  if (!colors.includes(color)) throw new Error(`"${color}" rangi bu mahsulot variantlarida yo'q (bor: ${colors.join(', ') || '—'})`);
  const prev = colorImages.find((g) => normColor(g.colorLabel) === color);
  let next = colorImages.map((g) => (normColor(g.colorLabel) === color ? { colorLabel: g.colorLabel, images: images.map(String) } : g));
  if (!prev) next.push({ colorLabel: color, images: images.map(String) });
  if (!images.length) next = next.filter((g) => normColor(g.colorLabel) !== color);
  const col = (await getDb()).collection('products');
  const r = await ORIGINAL_UPDATE_ONE.call(col, { _id: new ObjectId(String(productId)), colorImages: raw === undefined ? { $exists: false } : raw }, { $set: { colorImages: next, updatedAt: new Date() } });
  if (r.matchedCount !== 1) throw new Error("Mahsulot rang rasmlari shu orada o'zgardi — qayta urinib ko'ring");
  return { matched: r.matchedCount, modified: r.modifiedCount, created: !prev, prevImages: prev?.images || null };
}

// Asosiy rasmlarni (images) tozalash — faqat rangli mahsulotda va HAR rangda kamida 1 rasm bo'lsa (kartochka rasmsiz qolmasin).
// expected — UI ko'rgan joriy ro'yxat: shu orada o'zgargan bo'lsa yozilmaydi. images=[] qilinadi, boshqa maydonlarga tegilmaydi.
async function clearProductMainImages(productId, expected) {
  if (!/[\\/]analytic[\\/]server\.js$/.test(require.main?.filename || '')) throw new Error('Yozuv faqat server endpointidan mumkin');
  const { colors, colorImages } = await productColors(productId);
  if (!colors.length) throw new Error("Rangsiz mahsulot — asosiy rasmlarni tozalab bo'lmaydi");
  // splitByColor o'chiq bo'lsa ilova katalog kartochkasi va standart ko'rinish faqat images'dan rasm oladi — bo'shatish taqiqlanadi
  const sp = await (await getDb()).collection('products').findOne({ _id: new ObjectId(String(productId)) }, { projection: { splitByColor: 1 }, readPreference: 'primary' });
  if (!sp?.splitByColor) throw new Error("Mahsulotda «har rang alohida kartochka» (splitByColor) yoqilmagan — asosiy rasmlarsiz katalogda rasm ko'rinmaydi. Admin panelda yoqing yoki asosiyga birinchi rang to'plamini qo'ying.");
  const empty = colors.filter((c) => !colorImages.find((g) => normColor(g.colorLabel) === c)?.images?.length);
  if (empty.length) throw new Error(`Avval bu ranglarga rasm joylang: ${empty.join(', ')}`);
  const col = (await getDb()).collection('products');
  const r = await ORIGINAL_UPDATE_ONE.call(col, { _id: new ObjectId(String(productId)), images: expected }, { $set: { images: [], updatedAt: new Date() } });
  if (r.matchedCount !== 1) throw new Error("Asosiy rasmlar shu orada o'zgardi — sahifani yangilab qayta urinib ko'ring");
  return { matched: r.matchedCount, modified: r.modifiedCount };
}

// ── IKKINCHI TOR ESHIK: mahsulot og'irligi (products.weight, kg) ──
// Hisobotchi agentining set_weight vositasi chaqiradi (mcp.js jarayoni).
//   filtr — doim { _id: <bitta ObjectId> }; operator — doim $set { weight, updatedAt }.
// Boshqa hech bir maydonga tegmaydi. Har o'zgarish data/weight-log.jsonl ga yoziladi (eski qiymat bilan).
const WEIGHT_MAX_KG = 100;
async function setProductWeight(productId, weight) {
  if (!/[\\/]analytic[\\/](server|lib[\\/]mcp)\.js$/.test(require.main?.filename || '')) throw new Error("Og'irlik yozuvi faqat agent vositasidan mumkin");
  if (!ObjectId.isValid(String(productId))) throw new Error("productId noto'g'ri");
  let w = null;
  if (weight !== null) {
    w = Number(weight);
    if (!Number.isFinite(w) || w <= 0 || w > WEIGHT_MAX_KG) throw new Error(`weight: 0 dan katta, ${WEIGHT_MAX_KG} kg gacha son (kg) yoki null`);
    w = Math.round(w * 1000) / 1000;
  }
  const col = (await getDb()).collection('products');
  const _id = new ObjectId(String(productId));
  const prev = await col.findOne({ _id }, { projection: { title: 1, weight: 1 }, readPreference: 'primary' });
  if (!prev) throw new Error('Mahsulot topilmadi');
  const r = await ORIGINAL_UPDATE_ONE.call(col, { _id }, { $set: { weight: w, updatedAt: new Date() } });
  if (r.matchedCount !== 1) throw new Error('Mahsulot topilmadi');
  fs.appendFileSync(path.join(ROOT, 'data', 'weight-log.jsonl'), JSON.stringify({
    at: new Date().toISOString(), productId: String(productId), title: prev.title, prev: prev.weight ?? null, weight: w,
    agent: process.env.AN_AGENT || null, chatId: process.env.AN_CHAT_ID || null,
  }) + '\n');
  return { productId: String(productId), title: prev.title, prev: prev.weight ?? null, weight: w, modified: r.modifiedCount };
}

module.exports = { getDb, parseJSON, toPlain, assertReadOnly, ObjectId, ROOT, setProductImages, setProductWeight, setProductColorImages, productColors, normColor, clearProductMainImages };
