import { Router } from 'express';
import { q } from '../db.js';
import { wrap } from '../lib.js';

const router = Router();

/**
 * Sotuvdagi mahsulotlar ochiq eksporti.
 * Bu endpoint eski `export.php` o'rnini bosadi — tashqi xizmatlar
 * (bot / vitrina) ishlashda davom etishi uchun ochiq qoldirilgan.
 *
 * Bu marshrut AVTORIZATSIYASIZ, ya'ni javobdagi har bir maydon internetga
 * chiqadi. Shuning uchun ustunlar `SELECT p.*` bilan emas, quyidagi OQ RO'YXAT
 * bilan olinadi: yangi ustun qo'shilsa u o'z-o'zidan tashqariga chiqib
 * ketmaydi, bu yerga ataylab yozilishi kerak.
 *
 * Ataylab chiqarilmaydi:
 *   buy_price          — kompaniya foydasi hisoblanib qolardi
 *   imei, serial       — qurilma identifikatorlari, firibgarlikda ishlatiladi
 *   note               — xodimlarning ichki izohi
 *   self_sold, sold_at — ichki savdo holati
 *   partner_phone      — hamkorning shaxsiy raqami (eski PHP versiyasi chiqarardi)
 */
const PUBLIC_COLS = `
  p.id, p.category, p.emoji, p.name, p.condition, p.battery, p.cycle,
  p.price, p.currency, p.description, p.region, p.screen, p.body, p.box, p.verified,
  p.sim, p.face_id, p.touch_id,
  p.buttons, p.buttons_note, p.camera, p.camera_note, p.true_tone,
  p.speaker, p.speaker_note, p.keyboard, p.ports, p.ports_note, p.charger,
  p.status, p.partner_id, p.created_at`;

router.get('/', wrap(async (req, res) => {
  const rows = await q(
    `SELECT ${PUBLIC_COLS},
            pt.name AS partner_name, pt.color AS partner_color,
            GROUP_CONCAT(pi.path ORDER BY pi.is_main DESC, pi.sort_order, pi.id SEPARATOR '|') AS images
     FROM products p
     LEFT JOIN partners       pt ON pt.id = p.partner_id
     LEFT JOIN product_images pi ON pi.product_id = p.id
     WHERE p.status = 'Sotuvda'
     GROUP BY p.id
     ORDER BY p.created_at DESC`,
  );

  const products = rows.map((r) => ({
    ...r,
    images: r.images ? r.images.split('|') : [],
    price: Number(r.price),
    battery: r.battery === null ? null : Number(r.battery),
    cycle: r.cycle === null ? null : Number(r.cycle),
    box: Boolean(r.box),
    verified: Boolean(r.verified),
    partner_id: r.partner_id === null ? null : Number(r.partner_id),
  }));

  const payload = {
    success: true,
    status: 'Sotuvda',
    description: 'Sotilmagan va band qilinmagan mahsulotlar',
    count: products.length,
    exported_at: new Date().toISOString(),
    products,
  };

  if (req.query.download) {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    res.setHeader('Content-Disposition', `attachment; filename="products_sotuvda_${stamp}.json"`);
  }
  if (req.query.pretty || req.query.download) res.set('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(payload, null, 2));
  else res.json(payload);
}));

export default router;
