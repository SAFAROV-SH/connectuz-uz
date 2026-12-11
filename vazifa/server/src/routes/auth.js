import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { q, one } from '../lib/db.js';
import { sign, auth, publicUser, wrap, USER_SELECT } from '../lib/auth.js';
import { dismissalPayload } from '../lib/discipline.js';

const r = Router();

r.post('/login', wrap(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!username || !password) return res.status(400).json({ error: 'Login va parolni kiriting' });
  // USER_SELECT bo'lim va boshqaradigan bo'limlarni ham oladi — aks holda kirgan zahoti
  // `led` bo'sh kelib, bo'lim boshlig'i oddiy xodim ko'rinishida qolib ketadi.
  const user = await one(`${USER_SELECT} WHERE u.username = ?`, [username]);
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: 'Login yoki parol noto‘g‘ri' });
  // Ishdan bo'shatilgan xodim — parol to'g'ri bo'lsa ham kira olmaydi.
  // Javobda nechta ogohlantirish olgani va qaysi oy ekani boradi: mijoz shu
  // ma'lumot bilan «ishdan bo'shatildingiz» ekranini chizadi.
  if (user.dismissed_at) return res.status(403).json(await dismissalPayload(user));
  if (user.status === 'nofaol') return res.status(403).json({ error: 'Hisob bloklangan. Admin bilan bog‘laning' });
  res.json({ token: sign(user), user: publicUser(user) });
}));

r.get('/me', auth, wrap(async (req, res) => res.json({ user: publicUser(req.user) })));

r.post('/password', auth, wrap(async (req, res) => {
  const { current, next } = req.body;
  if (!bcrypt.compareSync(String(current || ''), req.user.password_hash))
    return res.status(400).json({ error: 'Joriy parol noto‘g‘ri' });
  if (String(next || '').length < 6) return res.status(400).json({ error: 'Yangi parol kamida 6 ta belgi bo‘lsin' });
  await q('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(next, 10), req.user.id]);
  res.json({ ok: true });
}));

export default r;
