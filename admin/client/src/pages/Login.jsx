import { useState } from 'react';
import {
  Eye, EyeOff, Lock, User, Zap, AlertCircle, ArrowRight, Shield, Handshake,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Spinner } from '../components/ui';
import { cn } from '../lib/utils';

const MODES = {
  admin: {
    label: 'Xodim', icon: Shield,
    caption: 'Boshqaruv paneliga kirish', placeholder: 'admin',
  },
  partner: {
    label: 'Hamkor', icon: Handshake,
    caption: 'Hamkor kabinetiga kirish', placeholder: 'magazin_login',
  },
};

export default function Login() {
  const { login } = useAuth();
  const [mode, setMode] = useState('admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Xodim va hamkor loginlari alohida jadvallarda — turni almashtirganda
  // eski xato xabari va parol qolib ketmasligi kerak
  const switchMode = (next) => {
    if (next === mode) return;
    setMode(next);
    setError('');
    setPassword('');
  };

  async function handleSubmit(e) {
    // Haqiqiy <form> — Enter tugmasi va parol menejerlari o'zi ishlaydi
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Login va parolni kiriting');
      return;
    }

    setBusy(true);
    try {
      await login(username.trim(), password, mode);
      // Muvaffaqiyatda AuthProvider holatni yangilaydi va App panelni ko'rsatadi
    } catch (err) {
      setError(err.message);
      setPassword('');
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-slate-950 p-4">
      {/* Fon bezaklari */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-500/20 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-violet-500/20 blur-[120px]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.15]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.07) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
        }}
      />

      <div className="relative w-full max-w-[400px] animate-fade-in">
        <div className="mb-8 text-center">
          <span className="mb-4 inline-grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white shadow-xl shadow-brand-500/30">
            <Zap className="h-7 w-7" />
          </span>
          <h1 className="text-2xl font-bold text-white">Connect Marketplace</h1>
          <p className="mt-1 text-sm text-slate-400">{MODES[mode].caption}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-800/60 p-1">
            {Object.entries(MODES).map(([key, { label, icon: Icon }]) => (
              <button
                key={key} type="button" onClick={() => switchMode(key)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition',
                  mode === key
                    ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/25'
                    : 'text-slate-400 hover:text-slate-200',
                )}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
                Login
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={MODES[mode].placeholder}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800/60 py-3 pl-10 pr-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
                Parol
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="password"
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-800/60 py-3 pl-10 pr-11 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Parolni yashirish' : "Parolni ko'rsatish"}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:text-slate-300"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-[.98] disabled:opacity-60"
          >
            {busy ? (
              <><Spinner /> Tekshirilmoqda...</>
            ) : (
              <>Kirish <ArrowRight className="h-4 w-4" /></>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600">
          © {new Date().getFullYear()} Connect Marketplace
        </p>
      </div>
    </div>
  );
}
