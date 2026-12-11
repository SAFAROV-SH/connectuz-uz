/**
 * Vazifa → Buxgalteriya avtomatik kirish. Chipta URL'ning `#t=` qismida keladi
 * (serverga va jurnallarga tushmaydi), darhol manzildan o'chiriladi.
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Loading } from '../components/UI.jsx';

export default function Sso() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [err, setErr] = useState(null);
  useEffect(() => {
    const t = new URLSearchParams(location.hash.slice(1)).get('t');
    history.replaceState(null, '', location.pathname);
    if (!t) { nav('/', { replace: true }); return; }
    api.post('/auth/sso', { ticket: t })
      .then(({ user }) => { setUser(user); nav(user.role === 'rahbar' ? '/bolimlar' : '/', { replace: true }); })
      .catch((e) => setErr(e.message));
  }, [nav, setUser]);
  return (
    <div className="grid min-h-screen place-items-center p-6">
      {err ? (
        <div className="card max-w-sm p-6 text-center">
          <p className="font-bold">Kirib bo‘lmadi</p>
          <p className="mt-1 text-[12px] text-ink-500">{err}</p>
          <div className="mt-4 flex justify-center gap-2">
            <a className="btn-ghost" href="/vazifa/">Vazifa’ga qaytish</a>
            <a className="btn-primary" href="/bugalter/login">Parol bilan kirish</a>
          </div>
        </div>
      ) : <Loading label="Buxgalteriyaga kirilmoqda…" />}
    </div>
  );
}
