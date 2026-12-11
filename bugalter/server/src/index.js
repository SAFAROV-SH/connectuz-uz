/**
 * Connect Mobile — BUXGALTERIYA (TZ v1.0). connectuz.uz/bugalter
 *
 * Express API + React (client/dist). Manbalar: do'kon bazasi (MongoDB, faqat
 * o'qish), vazifa (MySQL — kuryer hamyoni, chiqim, maosh) va buxgalteriyaning
 * o'z jurnali (MySQL `bugalter`).
 */
import './lib/env.js';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { ROOT } from './lib/env.js';
import { auth, fullView } from './lib/auth.js';
import { migrate } from './lib/migrate.js';
import { startSyncLoop } from './lib/sync.js';
import authRoutes from './routes/auth.js';
import systemRoutes from './routes/system.js';
import reportRoutes from './routes/reports.js';
import orderRoutes from './routes/orders.js';
import courierRoutes from './routes/couriers.js';
import deliveryRoutes from './routes/delivery.js';
import accountRoutes from './routes/accounts.js';
import partnerRoutes from './routes/partners.js';
import staffRoutes from './routes/staff.js';
import expenseRoutes from './routes/expenses.js';
import aiRoutes from './routes/ai.js';
import stockRoutes from './routes/stock.js';
import departmentRoutes from './routes/departments.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));
app.use('/api/auth', authRoutes);

// Quyidagilarning hammasi kirishni talab qiladi
app.use('/api', auth);
// Bo'lim rahbari faqat o'z kesimini ko'radi
app.use('/api/departments', departmentRoutes);
app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));
app.use('/api', fullView);
app.use('/api', systemRoutes);
app.use('/api', reportRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/couriers', courierRoutes);
app.use('/api/delivery', deliveryRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api', aiRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Topilmadi' }));

const dist = path.join(ROOT, 'client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1y' }));
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[xato]', err);
  res.status(status).json({ error: status >= 500 ? 'Serverda xatolik yuz berdi' : err.message });
});

const PORT = Number(process.env.PORT || 3700);
await migrate({ quiet: true });
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Connect Buxgalteriya → http://127.0.0.1:${PORT}`);
  startSyncLoop();
});
