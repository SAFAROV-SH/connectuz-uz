// ── BANNERLAR ───────────────────────────────────────────────────
// Bannerlar do'konning O'Z jadvalida (`bot_banners`) — panelning
// mahsulot rasmlariga aloqasi yo'q. Ro'yxat hammaga ochiq,
// boshqaruv esa `.botenv` dagi ADMIN_TG_IDS ro'yxatidagilarga.
import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { query, one, run } from '../db.js';
import { requireUser } from '../session.js';
import { ADMIN_TG_IDS, BOT_UPLOADS_DIR, WEBAPP_URL } from '../env.js';

const r = Router();

/** Faqat ADMIN_TG_IDS ro'yxatidagi Telegram id lari */
async function requireAdmin(req, res, next) {
  const u = await one('SELECT tg_id FROM bot_users WHERE id = ? LIMIT 1', [req.uid]);
  if (!u || !ADMIN_TG_IDS.includes(String(u.tg_id))) {
    return res.status(403).json({ success: false, message: "Bu sahifaga ruxsat yo'q" });
  }
  next();
}

// Rasm xotirada qabul qilinadi, tekshirilgach diskka yoziladi
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },   // 5MB
});

/** Yuklangan faylni `uploads/` ga yozadi va ochiq manzilini qaytaradi */
async function saveUpload(file) {
  if (!file) return '';

  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) return '';

  await fs.mkdir(BOT_UPLOADS_DIR, { recursive: true });

  // Asl nomni saqlaymiz, lekin xavfsiz qilamiz
  const base = path.basename(file.originalname, path.extname(file.originalname))
    .replace(/[^a-zA-Z0-9_-]/g, '_');

  // Shu nom band bo'lsa raqam qo'shamiz
  let name = `${base}.${ext}`;
  for (let i = 1; ; i++) {
    try {
      await fs.access(path.join(BOT_UPLOADS_DIR, name));
      name = `${base}_${i}.${ext}`;
    } catch { break; }
  }

  await fs.writeFile(path.join(BOT_UPLOADS_DIR, name), file.buffer);
  return `${WEBAPP_URL.replace(/\/+$/, '')}/uploads/${name}`;
}

/** Tanlangan turdan to'liq havola yasaydi */
function buildLink(type, val) {
  const base = WEBAPP_URL.replace(/\/+$/, '');
  if (!val) return '';
  if (type === 'catalog') return `${base}/katalog?cat=${encodeURIComponent(val)}`;
  if (type === 'product') return `${base}/product/${encodeURIComponent(val)}`;
  if (type === 'custom')  return String(val);
  return '';
}

/** Bosh sahifadagi faol bannerlar — ochiq */
r.get('/banners', async (req, res) => {
  res.json({
    success: true,
    data: await query('SELECT * FROM bot_banners WHERE is_active=1 ORDER BY sort_order ASC, id ASC'),
  });
});

// ── Boshqaruv ───────────────────────────────────────────────────
r.use('/admin/banners', requireUser, requireAdmin);

r.get('/admin/banners', async (req, res) => {
  res.json({
    success: true,
    data: await query('SELECT * FROM bot_banners ORDER BY sort_order ASC, id ASC'),
  });
});

r.post('/admin/banners', upload.single('banner_file'), async (req, res) => {
  const img = (await saveUpload(req.file)) || String(req.body.image_url ?? '').trim();
  if (!img) return res.json({ success: false, message: 'Rasm yoki URL kerak' });

  await run('INSERT INTO bot_banners (image_url, link, sort_order) VALUES (?,?,?)', [
    img,
    buildLink(req.body.link_type, req.body.link_val),
    Number(req.body.sort_order) || 0,
  ]);
  res.json({ success: true, message: "Banner qo'shildi" });
});

r.put('/admin/banners/:id', upload.single('banner_file'), async (req, res) => {
  const id = Number(req.params.id) || 0;
  const img = (await saveUpload(req.file)) || String(req.body.image_url ?? '').trim();
  if (!img) return res.json({ success: false, message: 'Rasm yoki URL kerak' });

  await run('UPDATE bot_banners SET image_url=?, link=?, sort_order=?, is_active=? WHERE id=?', [
    img,
    buildLink(req.body.link_type, req.body.link_val),
    Number(req.body.sort_order) || 0,
    req.body.is_active === '0' || req.body.is_active === false ? 0 : 1,
    id,
  ]);
  res.json({ success: true, message: 'Banner yangilandi' });
});

/** Faol/nofaol — ro'yxatdan o'chirmasdan vaqtincha yashirish */
r.post('/admin/banners/:id/toggle', async (req, res) => {
  await run('UPDATE bot_banners SET is_active = 1 - is_active WHERE id = ?', [Number(req.params.id) || 0]);
  res.json({ success: true });
});

r.delete('/admin/banners/:id', async (req, res) => {
  await run('DELETE FROM bot_banners WHERE id = ?', [Number(req.params.id) || 0]);
  res.json({ success: true, message: "Banner o'chirildi" });
});

export default r;
