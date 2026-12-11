/**
 * Kirish sahifasi.
 *
 * Ikki ustun: chapda brend va panel nima ish qilishi, o'ngda forma.
 * Tor ekranda chap ustun yig'ilib, faqat sarlavha bo'lib qoladi —
 * telefonda kirish uchun ortiqcha aylantirish kerak emas.
 *
 * Bu yerdagi ko'p mayda narsa ATAYLAB qo'yilgan, chunki "parol
 * ishlamayapti" degan chaqiruvlarning aksariyati shulardan chiqadi:
 *
 *   · Caps Lock yoqilganda ogohlantirish — parol katta harfda terilyapti;
 *   · parolni ko'rsatish tugmasi — terilgani to'g'rimi, ko'rish mumkin;
 *   · urinishlar chegarasiga tushganda ORQAGA SANOQ — "qachon qayta
 *     urinsam bo'ladi" degan savol qolmaydi;
 *   · server yiqilganda xabar boshqacha — bu parol xatosi emas, kutish kerak.
 *
 * `autoComplete` qiymatlari to'g'ri yozilgan (`username` / `current-password`),
 * shuning uchun brauzer parol menejeri odatdagidek ishlaydi.
 */
import { useEffect, useRef, useState } from 'react';
import {
  TrendingUp, User, Lock, Eye, EyeOff, LogIn, AlertCircle,
  ShieldCheck, BarChart3, MessageSquare, Tag, WifiOff, Loader2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

const FEATURES = [
  { Icon: BarChart3, title: 'Narx va analitika', text: "Uzum, Yandex Market va Asaxiy narxlari; do'kon sotuv ko'rsatkichlari" },
  { Icon: MessageSquare, title: 'Sharhlar', text: "Mijoz sharhlarini ko'rish va yangisini qo'shish" },
  { Icon: Tag, title: "Kalit so'zlar", text: "Do'kon qidiruvi uchun kalit so'zlarni boshqarish" },
];

export default function LoginPage() {
  const { signIn, offline } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [caps, setCaps] = useState(false);
  // Chegaraga tushganda qolgan soniyalar — har soniyada kamayadi.
  const [wait, setWait] = useState(0);
  const userRef = useRef(null);

  useEffect(() => { userRef.current?.focus(); }, []);

  // Orqaga sanoq. Nolga yetganda tugma o'zi ochiladi.
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [wait]);

  const onKey = (e) => {
    // `getModifierState` barcha zamonaviy brauzerlarda bor; bo'lmasa
    // shunchaki ogohlantirish chiqmaydi — forma baribir ishlayveradi.
    if (typeof e.getModifierState === 'function') setCaps(e.getModifierState('CapsLock'));
  };

  async function submit(e) {
    e.preventDefault();
    if (busy || wait > 0) return;
    if (!username.trim() || !password) {
      setError({ text: 'Login va parolni kiriting' });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(username.trim(), password);
      // Muvaffaqiyat — <App> o'zi panelga o'tadi, bu yerda hech nima kerak emas.
    } catch (err) {
      const tone = err.status === 503 ? 'wait' : err.status === 429 ? 'wait' : 'bad';
      setError({ text: err.message, tone });
      if (err.status === 429 && err.retryAfterSec) setWait(err.retryAfterSec);
      // Parol maydonini tozalaymiz — keyingi urinish toza boshlansin.
      if (err.status === 401) { setPassword(''); }
      setBusy(false);
      return;
    }
    setBusy(false);
  }

  const locked = busy || wait > 0;

  return (
    <div className="login">
      <div className="login-theme"><ThemeToggle compact /></div>

      {/* ── Chap: brend ── */}
      <aside className="login-side">
        <div className="login-brand">
          <span className="login-mark"><TrendingUp size={26} strokeWidth={2.4} /></span>
          <div>
            <div className="login-brand-name">Narx Radar</div>
            <div className="login-brand-sub">Boshqaruv paneli</div>
          </div>
        </div>

        <ul className="login-feats">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title}>
              <span className="login-feat-ico"><Icon size={16} strokeWidth={2.1} /></span>
              <div>
                <b>{title}</b>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>

        <div className="login-note">
          <ShieldCheck size={14} />
          <span>Kirish huquqi ichki tizim (<b>vazifa</b>) orqali beriladi</span>
        </div>
      </aside>

      {/* ── O'ng: forma ── */}
      <main className="login-main">
        <form className="login-card" onSubmit={submit} noValidate>
          <div className="login-head">
            <h1>Xush kelibsiz</h1>
            <p>Davom etish uchun login va parolingizni kiriting</p>
          </div>

          {offline && (
            <div className="login-msg wait" role="status">
              <WifiOff size={15} />
              <span>Serverga ulanib bo‘lmadi. Internet aloqasini tekshiring.</span>
            </div>
          )}

          {error && (
            <div className={`login-msg ${error.tone === 'wait' ? 'wait' : 'bad'}`} role="alert">
              <AlertCircle size={15} />
              <span>
                {error.text}
                {wait > 0 && <> — <b>{wait}</b> soniya</>}
              </span>
            </div>
          )}

          <div className="field">
            <label className="field-label" htmlFor="login-user">Login</label>
            <div className="input-shell lg">
              <span className="lead"><User size={15} /></span>
              <input
                id="login-user"
                ref={userRef}
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyUp={onKey}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                placeholder="masalan: product"
                disabled={locked}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="login-pass">Parol</label>
            <div className="input-shell lg">
              <span className="lead"><Lock size={15} /></span>
              <input
                id="login-pass"
                type={show ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyUp={onKey}
                onKeyDown={onKey}
                autoComplete="current-password"
                placeholder="••••••••"
                disabled={locked}
              />
              <button
                type="button"
                className="login-eye"
                onClick={() => setShow((v) => !v)}
                tabIndex={-1}
                aria-label={show ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                title={show ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
              >
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {caps && (
              <span className="field-hint caps">
                <AlertCircle size={12} /> Caps Lock yoqilgan
              </span>
            )}
          </div>

          <button type="submit" className="btn btn-primary btn-lg login-submit" disabled={locked}>
            {busy
              ? <><Loader2 size={16} className="spin" /> Tekshirilmoqda…</>
              : wait > 0
                ? <>Kuting — {wait} s</>
                : <><LogIn size={16} /> Kirish</>}
          </button>

          <p className="login-foot">
            Login yoki parolni bilmasangiz — bo‘lim rahbaringizga yoki tizim
            administratoriga murojaat qiling.
          </p>
        </form>
      </main>
    </div>
  );
}
