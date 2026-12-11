import { useState } from 'react';
import { Settings as SettingsIcon, KeyRound, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useAction } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { fmtDate, initials, colorFromString } from '../lib/utils';
import { PageHeader, Field, Spinner } from '../components/ui';

export default function PartnerSettings() {
  const { user, logout } = useAuth();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const change = useAction(
    (payload) => api.post('/portal/auth/change-password', payload),
    {
      // Parol almashgach eski sessiya bilan qolib ketmaslik uchun qayta kiramiz
      onSuccess: () => setTimeout(logout, 900),
    },
  );

  const submit = (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password.length < 8) {
      setError("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
      return;
    }
    if (form.new_password !== form.confirm) {
      setError('Yangi parol tasdiq bilan mos kelmadi');
      return;
    }
    change.mutate({
      current_password: form.current_password,
      new_password: form.new_password,
    });
  };

  const color = user?.color || colorFromString(user?.name ?? '');
  const rows = [
    ['Nomi', user?.name],
    ['Login', user?.username ? `@${user.username}` : '—'],
    ['Turi', user?.role],
    ['Telefon', user?.phone],
    ['Manzil', user?.addr],
    ['Qo‘shilgan', user?.joined_date ? fmtDate(user.joined_date, false) : null],
  ].filter(([, v]) => v);

  return (
    <>
      <PageHeader icon={SettingsIcon} title="Sozlamalar" subtitle="Profil va parol" />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center gap-3">
            {user?.logo_path ? (
              <img src={user.logo_path} alt="" className="h-14 w-14 rounded-2xl object-cover" />
            ) : (
              <span
                style={{ background: `${color}22`, color }}
                className="grid h-14 w-14 place-items-center rounded-2xl text-lg font-bold"
              >
                {initials(user?.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-base font-bold">{user?.name}</p>
              <p className="truncate text-sm muted">Hamkor kabineti</p>
            </div>
          </div>

          <dl className="space-y-0.5">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b py-2 text-sm last:border-0">
                <dt className="muted">{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-4 flex items-start gap-2 rounded-xl surface-2 p-3 text-xs muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            Ma'lumotlarni o'zgartirish uchun kompaniya administratoriga murojaat qiling.
          </p>
        </div>

        <form onSubmit={submit} className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-brand-500" />
            <h2 className="text-base font-bold">Parolni o'zgartirish</h2>
          </div>

          {error && (
            <p className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-500">
              {error}
            </p>
          )}

          <div className="space-y-3">
            <Field label="Joriy parol" required>
              <input
                type="password" className="input" autoComplete="current-password"
                value={form.current_password} onChange={set('current_password')}
              />
            </Field>
            <Field label="Yangi parol" required hint="Kamida 8 ta belgi">
              <input
                type="password" className="input" autoComplete="new-password"
                value={form.new_password} onChange={set('new_password')}
              />
            </Field>
            <Field label="Yangi parolni tasdiqlang" required>
              <input
                type="password" className="input" autoComplete="new-password"
                value={form.confirm} onChange={set('confirm')}
              />
            </Field>
          </div>

          <button
            type="submit" className="btn-primary mt-5 w-full"
            disabled={change.isPending || !form.current_password || !form.new_password}
          >
            {change.isPending && <Spinner />} Parolni yangilash
          </button>
          <p className="mt-2 text-center text-xs muted">
            Parol almashgach qaytadan kirishingiz so'raladi
          </p>
        </form>
      </div>
    </>
  );
}
