/**
 * Do'kon bazasi (MongoDB `connect-store`) — QAT'IY FAQAT O'QISH.
 *
 * Bu jonli do'konning bazasi. Buxgalteriya undan buyurtma, to'lov, mahsulot va
 * pochta xarajatini o'qiydi, lekin hech qachon yozmaydi. `/search` dagi kabi
 * modul yuklanishi bilan drayverning barcha yozuv metodlari o'chiriladi —
 * xato chaqiruv so'rovni serverga yubormaydi, darhol Error tashlaydi.
 * Bu yerda HECH QANDAY istisno (tor eshik) yo'q.
 *
 * Bazaning to'liq tavsifi: /var/www/connectuz.uz/search/db.txt
 */
import './env.js';
import { MongoClient, Collection, Db, ObjectId } from 'mongodb';

const BANNED_COLLECTION = [
  'insertOne', 'insertMany', 'updateOne', 'updateMany', 'replaceOne',
  'deleteOne', 'deleteMany', 'findOneAndUpdate', 'findOneAndReplace',
  'findOneAndDelete', 'bulkWrite', 'drop', 'rename', 'createIndex',
  'createIndexes', 'dropIndex', 'dropIndexes', 'createSearchIndex',
  'createSearchIndexes', 'dropSearchIndex', 'updateSearchIndex',
  'initializeOrderedBulkOp', 'initializeUnorderedBulkOp',
];
const BANNED_DB = ['dropDatabase', 'createCollection', 'dropCollection', 'renameCollection', 'createIndex'];

function lock(proto, names, where) {
  for (const name of names) {
    if (typeof proto[name] !== 'function') continue;
    Object.defineProperty(proto, name, {
      configurable: false,
      writable: false,
      value() { throw new Error(`MongoDB qulfi: ${where}.${name} taqiqlangan — buxgalteriya do'kon bazasini faqat o'qiydi`); },
    });
  }
}

let locked = false;
export function lockWrites() {
  if (locked) return;
  lock(Collection.prototype, BANNED_COLLECTION, 'Collection');
  lock(Db.prototype, BANNED_DB, 'Db');
  locked = true;
}
lockWrites();

let client = null;
let connecting = null;
export const mongoState = { connected: false, lastError: null, connectedAt: null };

export async function getDb() {
  const uri = process.env.MONGO_URI;
  const name = process.env.MONGO_DB || 'connect-store';
  if (!uri) throw new Error('MONGO_URI sozlanmagan');
  if (client) return client.db(name);
  if (connecting) return connecting;
  connecting = (async () => {
    const c = new MongoClient(uri, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 60000,
      maxPoolSize: 4,
      appName: 'connect-bugalter',
      readPreference: 'secondaryPreferred',
    });
    c.on('close', () => { mongoState.connected = false; client = null; });
    try {
      await c.connect();
      await c.db(name).command({ ping: 1 });
      client = c;
      Object.assign(mongoState, { connected: true, lastError: null, connectedAt: new Date().toISOString() });
      return c.db(name);
    } catch (e) {
      Object.assign(mongoState, { connected: false, lastError: String(e.message).slice(0, 200) });
      try { await c.close(); } catch {}
      throw e;
    }
  })();
  try { return await connecting; } finally { connecting = null; }
}

export async function closeMongo() {
  if (client) { try { await client.close(); } catch {} client = null; }
}

export { ObjectId };
