// Baza xaritasi — analitika sahifasidagi «Baza tuzilishi» paneli uchun.
//
// Ilgari bu modul maydon nomlarini TAXMIN qilardi (`sold` / `soldCount` / …),
// chunki baza tuzilishi noma'lum edi. Endi baza jonli o'rganilgan va
// ko'rsatkichlar qayerdan olinishi aniq ma'lum, shuning uchun taxmin qilish
// keraksiz — bu modul faqat HAQIQIY holatni ko'rsatadi: qaysi kolleksiyada
// nechta hujjat bor va har bir ko'rsatkich qaysi manbadan hisoblanadi.
import { getDb } from './mongo.js';
import { CONFIG } from './config.js';

// Har bir ko'rsatkich qayerdan olinadi — panelda ochiq ko'rsatiladi, chunki
// "sotilgan 130 ta" degan raqamning qanday chiqqani tushunarli bo'lishi kerak.
export const SOURCES = [
  { metric: 'Sotilgan',   from: 'orders',        how: "products[].count yig'indisi, status ≠ canceled" },
  { metric: 'Yetkazilgan', from: 'orders',       how: 'status = delivered bo\'lganlari' },
  { metric: 'Tushum',     from: 'orders × products', how: 'sotilgan dona × joriy narx (taxminiy)' },
  { metric: "Ko'rilgan",  from: 'product_views', how: "viewCount yig'indisi" },
  { metric: 'Tashrifchi', from: 'product_views', how: 'hujjatlar soni (har foydalanuvchiga bitta)' },
  { metric: 'Savatda',    from: 'carts',         how: "items[].count yig'indisi (joriy holat)" },
  { metric: 'Sevimli',    from: 'favourites',    how: 'products[] ichida uchrashi' },
  { metric: 'Narx',       from: 'products',      how: 'variants[].price ning eng kichigi' },
  { metric: 'Qoldiq',     from: 'products',      how: "variants[].stock yig'indisi" },
  { metric: 'Kategoriya', from: 'categories',    how: 'products.category → categories.name' },
  { metric: 'Brend',      from: 'brands',        how: 'products.brand → brands.title' },
];

// Analitika ishlatadigan kolleksiyalar — panelda ajratib ko'rsatiladi
export const USED = new Set(['products', 'orders', 'product_views', 'carts', 'favourites', 'categories', 'brands']);

let cached = null;

export async function discover({ fresh = false } = {}) {
  if (cached && !fresh && Date.now() - cached.at < CONFIG.mongo.cacheTtlMs) return cached;

  const db = await getDb();
  const infos = await db.listCollections().toArray();

  const collections = [];
  for (const info of infos) {
    let count = null, indexes = 0;
    try { count = await db.collection(info.name).estimatedDocumentCount(); } catch {}
    try { indexes = (await db.collection(info.name).indexes()).length; } catch {}
    collections.push({
      name: info.name,
      type: info.type || 'collection',
      count,
      indexes,
      used: USED.has(info.name),
    });
  }
  collections.sort((a, b) => (b.count || 0) - (a.count || 0));

  cached = {
    at: Date.now(),
    db: CONFIG.mongo.db,
    collections,
    sources: SOURCES,
    totalDocs: collections.reduce((a, c) => a + (c.count || 0), 0),
  };
  return cached;
}

export function resetSchema() { cached = null; }
