// ── SAVAT VA SEVIMLILAR ─────────────────────────────────────────
// Ikkalasi ham sessiyaga bog'lanadi, shuning uchun kirmasdan ham
// ishlaydi. Har bir mahsulot bitta dona — "miqdor" tushunchasi yo'q:
// savatda yo bor, yo yo'q.
import { Router } from 'express';
import { query, one, run } from '../db.js';
import { PROD_SELECT, prodShape, prodOne, sumByCurrency, fmtTotals } from '../catalog.js';

const r = Router();

/** Savatdagi mahsulotlar soni — faqat hali SOTUVDA turganlari */
export async function cartCount(sid) {
  const row = await one(
    `SELECT COUNT(*) c FROM bot_cart bc
       JOIN products p ON p.id = bc.product_id AND p.status = 'Sotuvda'
      WHERE bc.session_id = ?`,
    [sid],
  );
  return Number(row?.c ?? 0);
}

/** Savat mazmuni — mahsulot ma'lumoti bilan */
async function cartItems(sid) {
  const rows = await query(
    `${PROD_SELECT} JOIN bot_cart bc ON bc.product_id = p.id
      WHERE bc.session_id = ? ORDER BY bc.id DESC`,
    [sid],
  );
  return rows.map((row) => {
    const p = prodShape(row);
    // Band bo'lib qolgan mahsulot savatda qoladi, lekin belgilanadi —
    // mijoz nima uchun buyurtma bermayotganini ko'rishi kerak
    p.available = p.status === 'Sotuvda';
    return p;
  });
}

r.get('/cart', async (req, res) => {
  const items  = await cartItems(req.sid);
  const onSale = items.filter((i) => i.available);
  const totals = sumByCurrency(onSale);
  res.json({
    success: true,
    data: items,
    count: onSale.length,
    totals,
    total_text: fmtTotals(totals),
  });
});

r.post('/cart', async (req, res) => {
  const pid = String(req.body.product_id ?? '').trim();
  if (!pid) return res.json({ success: false, message: 'Mahsulot tanlanmadi' });

  if (!(await prodOne(pid))) {
    return res.json({ success: false, message: 'Bu mahsulot allaqachon sotilgan' });
  }

  // UNIQUE (session_id, product_id) — ikkinchi marta bosilsa jim o'tadi
  await run('INSERT IGNORE INTO bot_cart (session_id, user_id, product_id) VALUES (?,?,?)',
    [req.sid, req.uid || null, pid]);

  res.json({ success: true, cart_count: await cartCount(req.sid) });
});

r.delete('/cart/:id', async (req, res) => {
  await run('DELETE FROM bot_cart WHERE session_id = ? AND product_id = ?',
    [req.sid, String(req.params.id)]);
  res.json({ success: true, cart_count: await cartCount(req.sid) });
});

r.delete('/cart', async (req, res) => {
  await run('DELETE FROM bot_cart WHERE session_id = ?', [req.sid]);
  res.json({ success: true, cart_count: 0 });
});

// ── SEVIMLILAR ──────────────────────────────────────────────────
r.get('/wishlist', async (req, res) => {
  const rows = await query(
    `${PROD_SELECT} JOIN bot_wishlist w ON w.product_id = p.id
      WHERE w.session_id = ? AND p.status = 'Sotuvda'
      ORDER BY w.id DESC`,
    [req.sid],
  );
  res.json({ success: true, data: rows.map(prodShape) });
});

/** Faqat id lar — kartochkadagi yurakni to'g'ri chizish uchun */
r.get('/wishlist/ids', async (req, res) => {
  const rows = await query('SELECT product_id FROM bot_wishlist WHERE session_id = ?', [req.sid]);
  res.json({ success: true, data: rows.map((x) => String(x.product_id)) });
});

r.post('/wishlist/toggle', async (req, res) => {
  const pid = String(req.body.product_id ?? '').trim();
  if (!pid) return res.json({ success: false, message: 'Mahsulot tanlanmadi' });

  const exists = await one(
    'SELECT id FROM bot_wishlist WHERE session_id = ? AND product_id = ? LIMIT 1',
    [req.sid, pid],
  );

  if (exists) {
    await run('DELETE FROM bot_wishlist WHERE session_id = ? AND product_id = ?', [req.sid, pid]);
    return res.json({ success: true, wishlisted: false });
  }

  await run('INSERT IGNORE INTO bot_wishlist (session_id, user_id, product_id) VALUES (?,?,?)',
    [req.sid, req.uid || null, pid]);
  res.json({ success: true, wishlisted: true });
});

export default r;
