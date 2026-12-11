// ════════════════════════════════════════════════════════════════
//  Connect Mobile — Mini App serveri
//
//  Bitta jarayon ikki ish qiladi:
//    1) `/bot/api/*` — do'konning butun API si;
//    2) `dist/` — yig'ilgan React ilovasi (SPA).
//
//  Telegram boti ALOHIDA jarayonda (`src/bot/index.js`, pm2:
//  ConnectBot) — API qayta ishga tushganda polling uzilmasin.
// ════════════════════════════════════════════════════════════════
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { PORT, TZ, ROOT } from './env.js';
import { pool } from './db.js';
import { session } from './session.js';
import { serveThumb } from './thumb.js';

import catalogRoutes from './routes/catalog.js';
import cartRoutes    from './routes/cart.js';
import orderRoutes   from './routes/orders.js';
import accountRoutes from './routes/account.js';
import bannerRoutes  from './routes/banners.js';

process.env.TZ = TZ;

const app = express();
const DIST = path.join(ROOT, 'dist');

app.set('trust proxy', 1);          // nginx orqasida — haqiqiy IP kerak
app.disable('x-powered-by');

app.use(helmet({
  // Sahifa Telegram Mini App ichida iframe bo'lib ochiladi va
  // rasm/shrift tashqi manzillardan keladi — CSP ni Vite yig'gan
  // sahifa uchun o'zimiz sozlamaymiz, nginx darajasida qoladi.
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// ── Rasm kichiklashtirgich ──────────────────────────────────────
// Odatda nginx keshdan o'zi beradi; bu yerga faqat fayl hali
// yasalmagan bo'lsa keladi.
app.get(/^\/bot\/thumb\/(.+)$/, serveThumb);

// ── Bannerlarning yuklangan rasmlari ────────────────────────────
app.use('/bot/uploads', express.static(path.join(ROOT, 'uploads'), {
  maxAge: '30d', index: false, redirect: false,
}));

// ── API ─────────────────────────────────────────────────────────
const api = express.Router();
api.use(session);

api.get('/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// So'rov yuborish — bir sessiyadan ketma-ket urinishlarni cheklaymiz
// (asosiy himoya bazada: bir raqamdan 2 daqiqada bitta so'rov)
api.use('/orders', rateLimit({
  windowMs: 60_000,
  limit: (req) => (req.method === 'POST' ? 10 : 120),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Juda ko'p urinish. Biroz kuting." },
}));

api.use(catalogRoutes);
api.use(cartRoutes);
api.use(orderRoutes);
api.use(accountRoutes);
api.use(bannerRoutes);

api.use((req, res) => res.status(404).json({ success: false, message: "Noma'lum so'rov" }));

// Xatolar mijozga ichki tafsilotsiz ketadi, jurnalga to'liq yoziladi
api.use((err, req, res, _next) => {
  console.error('[api]', req.method, req.originalUrl, err);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ success: false, message: 'Fayl juda katta (max 5MB)' });
  }
  res.status(500).json({ success: false, message: 'Server xatosi' });
});

app.use('/bot/api', api);

// ── Yig'ilgan frontend ──────────────────────────────────────────
app.use('/bot', express.static(DIST, {
  index: false,
  // Vite fayl nomiga xesh qo'shadi — ularni uzoq keshlash mumkin
  setHeaders(res, file) {
    if (file.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  },
}));

// SPA: qolgan hamma yo'l `index.html` ga (sahifani yangilash ishlasin)
app.get(/^\/bot(\/.*)?$/, (req, res) => {
  res.sendFile(path.join(DIST, 'index.html'));
});

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Connect Mobile do'kon ${PORT} portda ishga tushdi ✅`);
});

// ── Toza yopilish ───────────────────────────────────────────────
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
    // Ochiq ulanishlar osilib qolsa ham jarayon abadiy turmasin
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
