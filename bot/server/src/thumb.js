// ════════════════════════════════════════════════════════════════
//  RASM KICHIKLASHTIRGICH
//
//  Panelga yuklangan rasmlar katta (o'rtacha ~450 KB, ba'zisi 4 MB).
//  Ro'yxatda ularni to'liq holda berish telefonda sekin — shuning
//  uchun kerakli kenglikdagi WebP nusxasi yasalib diskka yoziladi.
//
//  Keyingi so'rovlar bu faylni nginx diskdan to'g'ridan beradi,
//  Node umuman ishga tushmaydi (`/bot/thumb/...` bloki).
//
//  Chaqirilishi:  GET /bot/thumb/400/products/xxx.webp
//  nginx fayl topilmasa shu yo'nalishga o'tkazadi.
// ════════════════════════════════════════════════════════════════
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { UPLOADS_DIR, THUMB_DIR, BOT_UPLOADS_DIR } from './env.js';

// Faqat shu o'lchamlar — cheksiz fayl yasalmasin
const WIDTHS = [200, 400, 800];
const EXTS   = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

/** Fayl bormi (va oddiy faylmi) */
async function statFile(p) {
  try {
    const st = await fs.stat(p);
    return st.isFile() ? st : null;
  } catch { return null; }
}

/**
 * Asl faylni topadi. Kesh nomi doim `.webp`, asl fayl esa
 * jpg/png/webp/gif bo'lishi mumkin — shuning uchun kengaytmalarni
 * navbat bilan sinab ko'ramiz.
 *
 * Ikkita joyga qaraydi: panelning yuklamalari va do'konning o'z
 * `uploads/` papkasi (banner rasmlari shu yerda).
 */
async function findSource(rel) {
  const base = rel.replace(/\.webp$/i, '');
  for (const root of [UPLOADS_DIR, BOT_UPLOADS_DIR]) {
    for (const ext of EXTS) {
      const p = path.join(root, `${base}.${ext}`);
      if (await statFile(p)) return p;
    }
    const asIs = path.join(root, rel);
    if (await statFile(asIs)) return asIs;
  }
  return null;
}

/**
 * Express ishlovchisi. `req.params[0]` — `400/products/xxx.webp`.
 * Yasab bo'lmasa aslini beradi: rasm umuman ko'rinmay qolgandan yaxshi.
 */
export async function serveThumb(req, res) {
  const m = /^(\d+)\/(.+)$/.exec(String(req.params[0] ?? ''));
  if (!m) return res.status(400).send("Yaroqsiz yo'l");

  const w = Number(m[1]);
  if (!WIDTHS.includes(w)) return res.status(400).send("Ruxsat etilmagan o'lcham");

  // Yo'lda `..` bo'lmasligi shart — papkadan chiqib ketmasin
  const rel = m[2].replace(/\\/g, '/').replace(/^\/+/, '');
  if (!rel || rel.includes('..') || !/^[A-Za-z0-9_./-]+$/.test(rel)) {
    return res.status(400).send("Yaroqsiz yo'l");
  }

  const source = await findSource(rel);
  if (!source) return res.status(404).send('Rasm topilmadi');

  const base  = rel.replace(/\.webp$/i, '');
  const cache = path.join(THUMB_DIR, String(w), `${base}.webp`);

  // Boshqa so'rov shu paytda yasab qo'ygan bo'lishi mumkin
  const cached = await statFile(cache);
  const src    = await statFile(source);
  if (cached && src && cached.mtimeMs >= src.mtimeMs) {
    return sendFile(req, res, cache, 'image/webp');
  }

  const made = await makeThumb(source, cache, w);
  if (!made) return sendFile(req, res, source);
  return sendFile(req, res, cache, 'image/webp');
}

/** Berilgan kenglikda WebP nusxa yasaydi (balandlik nisbatga qarab) */
async function makeThumb(src, dst, w) {
  // Avval vaqtinchalik faylga yozamiz: yarim yozilgan rasm keshda
  // qolib ketmasin (bir vaqtda ikkita so'rov kelsa)
  const tmp = `${dst}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await sharp(src)
      // Asl rasm allaqachon kichik bo'lsa kattalashtirmaymiz
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(tmp);
    await fs.rename(tmp, dst);
    return true;
  } catch (e) {
    console.error('[thumb]', src, e.message);
    await fs.rm(tmp, { force: true }).catch(() => {});
    return false;
  }
}

/** Faylni uzoq muddatli kesh sarlavhalari bilan berish */
async function sendFile(req, res, file, mime = null) {
  const st = await statFile(file);
  if (!st) return res.status(404).send('Rasm topilmadi');

  const etag = `"${crypto.createHash('md5').update(file + st.mtimeMs).digest('hex')}"`;

  res.set({
    'Cache-Control': 'public, max-age=31536000, immutable',
    ETag: etag,
    'Last-Modified': st.mtime.toUTCString(),
  });
  if (mime) res.type(mime);
  else res.type(path.extname(file) || 'image/jpeg');

  if ((req.headers['if-none-match'] ?? '').trim() === etag) return res.status(304).end();
  return res.sendFile(file);
}
