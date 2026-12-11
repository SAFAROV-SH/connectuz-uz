import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

export default function Login() {
  const nav = useNavigate();
  const { setUser } = useAuth();
  const [f, setF] = useState({ username: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const { user } = await api.post('/auth/login', f); setUser(user); nav(user.role === 'rahbar' ? '/bolimlar' : '/', { replace: true }); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen place-items-center p-4" style={{ background: 'radial-gradient(ellipse at top right, rgb(var(--cm-soft)), transparent 55%), rgb(var(--cm-bg))' }}>
      <form onSubmit={submit} className="card w-full max-w-sm p-6">
        <div className="brand !px-0"><span>Connect</span> Mobile</div>
        <div className="brand-sub !mb-6 !px-0">Moliya boshqaruvi · Buxgalteriya</div>
        <a href="/vazifa/buxgalteriya" className="btn-primary mb-4 w-full">Vazifa orqali avtomatik kirish</a>
        <p className="mb-3 text-center text-[12px] text-sub">yoki vazifa login va paroli bilan</p>
        <input className="field mb-2" placeholder="Login" autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <input className="field mb-3" type="password" placeholder="Parol" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        {err && <p className="mb-3 text-[12px] text-bad">{err}</p>}
        <button className="btn w-full" disabled={busy || !f.username || !f.password}>Kirish</button>
      </form>
    </div>
  );
}
