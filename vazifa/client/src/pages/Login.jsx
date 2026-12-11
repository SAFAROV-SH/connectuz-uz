import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn, Loader2, ShieldCheck, CheckCircle2, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { takeDismissal } from '../lib/api.js';
import { DismissedScreen } from '../components/Discipline.jsx';

export default function Login() {
  const { user, loading, login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // Ishdan bo'shatilgan xodim: sessiyasi uzilib shu sahifaga qaytarilgan bo'lishi ham,
  // hozir kirishga urinayotgan bo'lishi ham mumkin — ikkalasida ham bir xil ekran chiqadi.
  const [fired, setFired] = useState(() => takeDismissal());
  const nav = useNavigate();

  if (!loading && user) return <Navigate to="/" replace />;
  if (fired) return <DismissedScreen data={fired} onBack={() => setFired(null)} />;

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await login(form.username.trim(), form.password); nav('/', { replace: true }); }
    catch (e) {
      if (e.data?.dismissed) { takeDismissal(); setFired(e.data); }
      else setErr(e.message);
    }
    finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Chap taraf — brend paneli (faqat katta ekranlarda) */}
      <div className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-32 -right-16 h-[380px] w-[380px] rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700">
            <svg viewBox="0 0 64 64" className="h-6 w-6"><path d="M18 33.5l9 9 19-19" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div>
            <p className="text-[15px] font-extrabold">Connect Mobile</p>
            <p className="text-[11px] text-white/50">Ichki boshqaruv tizimi</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-[40px] font-extrabold leading-[1.1] tracking-tight">
            Jamoangiz bugun<br />nima qilayotganini<br /><span className="bg-gradient-to-r from-brand-300 to-indigo-300 bg-clip-text text-transparent">bir ekranda ko‘ring</span>
          </h1>
          <p className="mt-5 text-[15px] leading-relaxed text-white/60">
            Vazifalar, xodimlar, ogohlantirishlar va e’lonlar — hammasi tartibda. Telegramda yo‘qolib ketadigan topshiriqlarga chek.
          </p>
          <ul className="mt-8 space-y-3">
            {['Trello uslubidagi sodda vazifalar doskasi', 'Har bir xodim bo‘yicha to‘liq tarix', 'Muhim e’lonlar hech qayerga yo‘qolmaydi'].map((t) => (
              <li key={t} className="flex items-center gap-3 text-[14px] text-white/75">
                <CheckCircle2 size={18} className="shrink-0 text-brand-400" />{t}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[12px] text-white/35">© {new Date().getFullYear()} Connect Mobile. Barcha huquqlar himoyalangan.</p>
      </div>

      {/* O'ng taraf — forma */}
      <div className="flex items-center justify-center bg-ink-50 px-5 py-10 dark:bg-ink-950">
        <div className="w-full max-w-[400px] animate-fade-up">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-600/30">
              <svg viewBox="0 0 64 64" className="h-8 w-8"><path d="M18 33.5l9 9 19-19" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <p className="mt-3 text-lg font-extrabold tracking-tight">Connect Mobile</p>
            <p className="text-[12px] text-ink-400">Ichki boshqaruv tizimi</p>
          </div>

          <div className="card p-6 sm:p-7">
            <div className="mb-6">
              <span className="chip mb-3 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"><Sparkles size={13} /> Xodimlar kabineti</span>
              <h2 className="text-[22px] font-extrabold tracking-tight">Tizimga kirish</h2>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">Login va parolingizni kiriting</p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label className="label">Login</label>
                <input className="field" autoFocus autoComplete="username" placeholder="masalan: dilnoza"
                  value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
              <div>
                <label className="label">Parol</label>
                <div className="relative">
                  <input className="field pr-11" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••"
                    value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                  <button type="button" onClick={() => setShow(!show)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-400 transition hover:text-ink-700 dark:hover:text-ink-200">
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {err && (
                <div className="animate-pop rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] font-medium text-rose-600 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
                  {err}
                </div>
              )}

              <button className="btn-primary w-full !py-3" disabled={busy}>
                {busy ? <Loader2 size={17} className="animate-spin" /> : <LogIn size={17} />} Kirish
              </button>
            </form>

            <p className="mt-5 flex items-center justify-center gap-2 text-[12px] text-ink-400">
              <ShieldCheck size={14} /> Login ma’lumotlarini administrator beradi
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
