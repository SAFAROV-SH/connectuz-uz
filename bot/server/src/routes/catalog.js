// ── Mahsulot va kategoriya API si ───────────────────────────────
// Hammasi ochiq: kirmasdan ham do'konni ko'rish mumkin.
import { Router } from 'express';
import {
  prodList, prodOne, prodRelated, prodSpecs, prodConditions,
  prodPriceRange, prodCounts, catAll, homeSections,
} from '../catalog.js';

const r = Router();

/** Bosh sahifa: kategoriyalar + har biridan so'nggi mahsulotlar (1 so'rov) */
r.get('/home', async (req, res) => {
  res.json({ success: true, data: await homeSections(8) });
});

r.get('/products', async (req, res) => {
  const q = req.query;
  const out = await prodList({
    category:  q.category ?? '',
    search:    q.search ?? '',
    sort:      q.sort ?? 'newest',
    condition: q.condition ?? '',
    verified:  q.verified === '1' || q.verified === 'true',
    min_price: q.min_price,
    max_price: q.max_price,
    limit:     q.limit ?? 24,
    offset:    q.offset ?? 0,
  });
  res.json({ success: true, data: out.items, total: out.total });
});

/**
 * Bitta mahsulot. Sotilgan bo'lsa `sold` bayrog'i bilan qaytadi —
 * mijoz sababini bilib turishi kerak, quruq 404 dan ko'ra shu
 * tushunarli (o'xshash mahsulotlar ham beriladi).
 */
r.get('/products/:id', async (req, res) => {
  const p = await prodOne(req.params.id);

  if (!p) {
    const gone = await prodOne(req.params.id, false);
    if (!gone) return res.status(404).json({ success: false, message: 'Mahsulot topilmadi' });
    return res.json({
      success: false,
      sold: true,
      message: "Mahsulot sotib bo'lingan",
      data: { id: gone.id, name: gone.name, status: gone.status },
      related: await prodRelated(gone, 6),
    });
  }

  res.json({
    success: true,
    data: { ...p, specs: prodSpecs(p), related: await prodRelated(p) },
  });
});

r.get('/search', async (req, res) => {
  const out = await prodList({ search: req.query.q ?? '', limit: 20 });
  res.json({ success: true, data: out.items });
});

/** Har bir kategoriyada nechta mahsulot sotuvda turganini ham beramiz */
r.get('/categories', async (req, res) => {
  const counts = await prodCounts();
  const cats = (await catAll()).map((c) => ({ ...c, count: counts[c.name] ?? 0 }));
  res.json({ success: true, data: cats });
});

r.get('/price-range', async (req, res) => {
  res.json({ success: true, data: await prodPriceRange() });
});

// Filtr uchun: shu kategoriyada sotuvda turgan holatlar (A+, A, A-)
r.get('/conditions', async (req, res) => {
  res.json({ success: true, data: await prodConditions(req.query.category ?? 'all') });
});

export default r;
