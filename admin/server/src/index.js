import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';

import { pool } from './db.js';
import { AppError } from './lib.js';
import { requireAuth } from './auth.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import zalogRoutes from './routes/zalogs.js';
import clientRoutes from './routes/clients.js';
import partnerRoutes from './routes/partners.js';
import adminRoutes from './routes/admins.js';
import submissionRoutes from './routes/submissions.js';
import miscRoutes from './routes/misc.js';
import exportRoutes from './routes/export.js';
import portalRoutes from './routes/portal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = process.env.APP_BASE || '/admin';
const PORT = Number(process.env.PORT || 3200);

const app = express();

// Nginx orqasida ishlaydi — rate-limit va req.ip to'g'ri IP ko'rishi uchun
app.set('trust proxy', 1);

app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(compression());
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// Umumiy so'rovlar chegarasi
app.use(`${BASE}/api`, rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Juda ko'p so'rov yuborildi, biroz kuting" },
}));

// ── OMMAVIY MARSHRUTLAR ──────────────────────────────────────────
app.use(`${BASE}/api/auth`, authRoutes);
app.use(`${BASE}/api/export`, exportRoutes);
// Hamkor kabineti — o'z sessiyasini o'zi tekshiradi (admin JWT'si bu yerga o'tmaydi)
app.use(`${BASE}/api/portal`, portalRoutes);
app.get(`${BASE}/api/health`, async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, status: 'ok', uptime: Math.round(process.uptime()) });
  } catch (e) {
    res.status(503).json({ success: false, status: 'db_down', error: e.message });
  }
});
// Eski tashqi integratsiyalar uchun moslik
app.get(`${BASE}/export.php`, (req, res) => res.redirect(301, `${BASE}/api/export${req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`));

// Yuklangan rasmlar
app.use(`${BASE}/uploads`, express.static(path.join(ROOT, 'uploads'), {
  maxAge: '30d', fallthrough: true, index: false,
}));

// ── HIMOYALANGAN MARSHRUTLAR ─────────────────────────────────────
// Bu yerdan keyingi hamma narsa yaroqli JWT talab qiladi
const api = express.Router();
api.use(requireAuth);
api.use('/dashboard', dashboardRoutes);
api.use('/products', productRoutes);
api.use('/orders', orderRoutes);
api.use('/zalogs', zalogRoutes);
api.use('/clients', clientRoutes);
api.use('/partners', partnerRoutes);
api.use('/admins', adminRoutes);
api.use('/submissions', submissionRoutes);
api.use('/', miscRoutes);
app.use(`${BASE}/api`, api);

// ── REACT SPA ────────────────────────────────────────────────────
const DIST = path.join(ROOT, 'dist');
if (fs.existsSync(DIST)) {
  app.use(BASE, express.static(DIST, { index: false, maxAge: '1y' }));
  // Har qanday API bo'lmagan yo'l React router'ga topshiriladi
  app.get(new RegExp(`^${BASE}(/(?!api/|uploads/).*)?$`), (_req, res) => {
    res.set('Cache-Control', 'no-store').sendFile(path.join(DIST, 'index.html'));
  });
}

// ── XATOLARNI QAYTA ISHLASH ──────────────────────────────────────
app.use(`${BASE}/api`, (_req, res) => {
  res.status(404).json({ success: false, error: 'Bunday endpoint mavjud emas' });
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? "Rasm hajmi 5MB dan oshmasligi kerak"
      : `Fayl yuklashda xato: ${err.message}`;
    return res.status(400).json({ success: false, error: msg });
  }
  const status = err instanceof AppError ? err.status : 500;
  if (status >= 500) console.error('[xato]', err);
  return res.status(status).json({
    success: false,
    error: status >= 500 ? 'Serverda kutilmagan xato yuz berdi' : err.message,
  });
});

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Connect Admin API — http://127.0.0.1:${PORT}${BASE}`);
});

// Systemd qayta ishga tushirganda ulanishlarni toza yopish
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
  });
}
