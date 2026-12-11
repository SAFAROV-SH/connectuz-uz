import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Save, KeyRound, Download } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { roleLabel } from '../lib/utils';
import { PageHeader, Field, ErrorState, Spinner } from '../components/ui';

const FIELDS = [
  { key: 'shop_name', label: 'Do\'kon nomi', placeholder: 'Connect Marketplace' },
  { key: 'currency', label: 'Valyuta', placeholder: 'USD' },
  { key: 'phone', label: 'Aloqa telefoni', placeholder: '+998 90 123 45 67' },
  { key: 'address', label: 'Manzil', placeholder: 'Toshkent sh.' },
  { key: 'zalog_hours', label: 'Zalog muhlati (soat)', placeholder: '24', type: 'number' },
  { key: 'telegram_admin', label: 'Telegram admin', placeholder: '@username' },
];

function ChangePassword() {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const change = useAction((p) => api.post('/auth/change-password', p), {
    onSuccess: () => setForm({ current_password: '', new_password: '', confirm: '' }),
  });

  function submit(e) {
    e.preventDefault();
    setError('');
    if (form.new_password.length < 8) return setError("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
    if (form.new_password !== form.confirm) return setError('Yangi parollar mos kelmadi');
    change.mutate({ current_password: form.current_password, new_password: form.new_password });
  }

  return (
    <form onSubmit={submit} className="card p-5">
      <div className="mb-4 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-brand-500" />
        <h2 className="text-sm font-bold">Parolni o'zgartirish</h2>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-500">
          {error}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Joriy parol" required>
          <input type="password" className="input" value={form.current_password}
            onChange={set('current_password')} autoComplete="current-password" />
        </Field>
        <Field label="Yangi parol" required hint="Kamida 8 ta belgi">
          <input type="password" className="input" value={form.new_password}
            onChange={set('new_password')} autoComplete="new-password" />
        </Field>
        <Field label="Yangi parolni tasdiqlang" required>
          <input type="password" className="input" value={form.confirm}
            onChange={set('confirm')} autoComplete="new-password" />
        </Field>
      </div>

      <button type="submit" className="btn-primary mt-4" disabled={change.isPending}>
        {change.isPending && <Spinner />} Parolni yangilash
      </button>
    </form>
  );
}

export default function SettingsPage() {
  const { isSuper, user } = useAuth();
  // Kompaniyaning umumiy sozlamalari faqat SuperAdmin uchun — so'rov ham
  // faqat o'shanda yuboriladi, aks holda server 403 qaytarardi
  const { data, isLoading, error, refetch } = useList('settings', '/settings', null, {
    enabled: isSuper,
  });
  const [form, setForm] = useState({});

  // Server javobi kelgach formani to'ldiramiz
  useEffect(() => {
    if (data?.settings) setForm(data.settings);
  }, [data]);

  const save = useAction((p) => api.post('/settings', p), { invalidate: ['settings'] });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (isSuper && error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <>
      <PageHeader icon={SettingsIcon} title="Sozlamalar" subtitle="Tizim va akkaunt sozlamalari" />

      <div className="space-y-4">
        {/* Kompaniyaning umumiy ma'lumotlari — faqat Super Admin ko'radi */}
        {isSuper && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold">Umumiy sozlamalar</h2>
          </div>

          {isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-16" />)}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {FIELDS.map((f) => (
                  <Field key={f.key} label={f.label}>
                    <input
                      className="input" type={f.type ?? 'text'} placeholder={f.placeholder}
                      value={form[f.key] ?? ''} onChange={set(f.key)}
                    />
                  </Field>
                ))}
              </div>
              <button className="btn-primary mt-4" onClick={() => save.mutate(form)} disabled={save.isPending}>
                {save.isPending ? <Spinner /> : <Save className="h-4 w-4" />} Saqlash
              </button>
            </>
          )}
        </div>
        )}

        <ChangePassword />

        <div className="card p-5">
          <div className="mb-4 flex items-center gap-2">
            <Download className="h-4 w-4 text-brand-500" />
            <h2 className="text-sm font-bold">Ma'lumot eksporti</h2>
          </div>
          <p className="mb-3 text-sm muted">
            Sotuvdagi mahsulotlarni JSON formatida yuklab oling. Bu havola tashqi
            xizmatlar (bot, vitrina) uchun ham ochiq.
          </p>
          <a href="/admin/api/export?download=1" className="btn-ghost inline-flex">
            <Download className="h-4 w-4" /> Mahsulotlarni yuklab olish
          </a>
        </div>

        <div className="card p-5">
          <h2 className="mb-3 text-sm font-bold">Tizim ma'lumoti</h2>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ['Foydalanuvchi', user?.name],
              ['Login', user?.username],
              ['Rol', roleLabel(user?.role)],
              ['Versiya', '2.0.0 (Node.js + React)'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b py-1.5">
                <dt className="muted">{k}</dt><dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </>
  );
}
