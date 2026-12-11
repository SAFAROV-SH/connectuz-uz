import { Router } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { q, one, V } from '../lib/db.js';
import { wrap, auth, loadPrincipal, setSession, clearSession, audit } from '../lib/auth.js';

const r = Router();

/**
 * POST /api/auth/sso { ticket }
 *
 * Chipta — vazifa imzolagan qisqa muddatli JWT (60 s, `aud: bugalter`).
 * Bir martalik: `jti` ishlatilgach `sso_used` ga yoziladi — URL tarixidan
 * yoki jurnaldan olingan chipta bilan ikkinchi marta kirib bo'lmaydi.
 */
r.post('/sso', wrap(async (req, res) => {
  const ticket = String(req.body?.ticket || '');
  const secret = process.env.SSO_SECRET;
  if (!secret) return res.status(503).json({ error: 'Avtomatik kirish sozlanmagan' });
  let p;
  try {
    p = jwt.verify(ticket, secret, { audience: 'bugalter', issuer: 'vazifa', algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Kirish chiptasi yaroqsiz yoki eskirgan — vazifa’dan qayta oching' });
  }
  if (!/^[a-f0-9]{32}$/.test(String(p.jti || ''))) return res.status(401).json({ error: 'Chipta noto‘g‘ri' });
  const [rs] = await (await import('../lib/db.js')).pool.query('INSERT IGNORE INTO sso_used (jti) VALUES (?)', [p.jti]);
  if (!rs.affectedRows) return res.status(401).json({ error: 'Bu chipta allaqachon ishlatilgan' });
  await q('DELETE FROM sso_used WHERE used_at < NOW() - INTERVAL 1 DAY');

  const pr = await loadPrincipal(Number(p.sub));
  if (pr.error) return res.status(pr.status).json({ error: pr.error });
  setSession(res, pr.user);
  await audit(pr.user, 'kirish_sso');
  res.json({ user: pr.user });
}));

/** POST /api/auth/login — vazifa login/paroli bilan (zaxira yo'l) */
const fails = new Map();
r.post('/login', wrap(async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const key = `${req.ip}|${username}`;
  const f = fails.get(key);
  if (f && f.n >= 10 && Date.now() < f.until) return res.status(429).json({ error: 'Juda ko‘p urinish. 15 daqiqadan keyin urinib ko‘ring' });
  const u = await one(`SELECT id, password_hash FROM ${V('users')} WHERE username = ?`, [username]);
  if (!u || !bcrypt.compareSync(password, u.password_hash)) {
    const cur = f && Date.now() < f.until ? f : { n: 0, until: Date.now() + 15 * 60000 };
    cur.n += 1; fails.set(key, cur);
    return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
  }
  fails.delete(key);
  const pr = await loadPrincipal(u.id);
  if (pr.error) return res.status(pr.status).json({ error: pr.error });
  setSession(res, pr.user);
  await audit(pr.user, 'kirish_parol');
  res.json({ user: pr.user });
}));

r.post('/logout', (req, res) => { clearSession(res); res.json({ ok: true }); });
r.get('/me', auth, (req, res) => res.json({ user: req.user }));

export default r;
