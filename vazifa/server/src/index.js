import express from 'express';
import compression from 'compression';
import path from 'path';
import fs from 'fs';
import { ROOT } from './lib/db.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import taskRoutes from './routes/tasks.js';
import warningRoutes from './routes/warnings.js';
import annRoutes from './routes/announcements.js';
import dashRoutes from './routes/dashboard.js';
import salaryRoutes from './routes/salary.js';
import departmentRoutes from './routes/departments.js';
import notificationRoutes from './routes/notifications.js';
import expenseRoutes from './routes/expenses.js';
import courierRoutes from './routes/courier.js';
import portalRoutes from './routes/portal.js';
import chatRoutes from './routes/chat.js';
import ipadRoutes from './routes/ipad.js';
import { ensureRooms } from './lib/chat.js';
import { startDeadlineWatcher } from './lib/deadlines.js';

process.env.TZ = process.env.TZ || 'Asia/Tashkent';

const app = express();
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/warnings', warningRoutes);
app.use('/api/announcements', annRoutes);
app.use('/api/dashboard', dashRoutes);
app.use('/api/salary', salaryRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/chat', chatRoutes);
// Kuryer balansi — buxgalteriya va kuryerlar uchun (`server/src/routes/courier.js`)
app.use('/api/courier', courierRoutes);
// iPad do'koni — savdo, marja, kassa va do'kon xarajatlari (`server/src/routes/ipad.js`)
app.use('/api/ipad', ipadRoutes);
// Tashqi panel (/search) uchun kirish tekshiruvi — `x-portal-secret` bilan himoyalangan
app.use('/api/portal', portalRoutes);
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: Date.now() }));

app.use('/uploads', express.static(path.join(ROOT, process.env.UPLOAD_DIR || 'uploads'), {
  maxAge: '7d',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

const dist = path.join(ROOT, 'client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, {
    maxAge: '1y',
    index: false,
    /**
     * `assets/*` fayllari nomida hash bor — ularni bir yil keshlash xavfsiz.
     * Lekin service worker va manifest NOMI o'zgarmaydi: ular keshda qolib ketsa
     * bildirishnoma kodi yangilanmaydi va ilova eski holida qotib qoladi.
     * Shuning uchun bu ikkitasi har safar qaytadan tekshiriladi.
     */
    setHeaders: (res, filePath) => {
      const name = path.basename(filePath);
      if (name === 'sw.js' || name === 'manifest.webmanifest') {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((req, res) => res.status(404).json({ error: 'Topilmadi' }));
app.use((err, _req, res, _next) => {
  console.error('[xato]', err);
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Fayl hajmi juda katta' });
  res.status(500).json({ error: 'Serverda xatolik yuz berdi' });
});

const PORT = Number(process.env.PORT || 3400);
app.listen(PORT, '127.0.0.1', () => {
  console.log(`Connect Vazifa → http://127.0.0.1:${PORT}`);

  // Chat xonalari (umumiy + har bir bo'lim uchun bittadan) — bir necha marta
  // chaqirsa ham xavfsiz. Ilova ko'tarilishi xonalar yaratilishiga bog'lanib
  // qolmasin, shuning uchun xatosi faqat jurnalga yoziladi.
  ensureRooms().catch((e) => console.error('[chat] xonalar:', e.message));

  // Muddat eslatmalari — har daqiqada tekshiradi (`lib/deadlines.js`)
  startDeadlineWatcher();
});
