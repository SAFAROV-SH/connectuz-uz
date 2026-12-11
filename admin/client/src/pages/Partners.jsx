import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Handshake, Plus, Pencil, Trash2, Eye, Wallet, Package, TrendingUp, ImagePlus,
} from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, cn } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, Modal, ConfirmDialog, Field,
  EmptyState, ErrorState, Spinner,
} from '../components/ui';


function PartnerForm({ open, onClose, partner }) {
  const isEdit = Boolean(partner);
  const [logo, setLogo] = useState(null);
  const [form, setForm] = useState(() => ({
    name: '', phone: '', addr: '', role: 'Hamkor', status: 'Faol',
    username: '', color: '#6366f1',
    ...(partner ?? {}),
    password: '', // parolni hech qachon oldindan to'ldirmaymiz
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    (payload) => (isEdit ? api.put(`/partners/${partner.id}`, payload) : api.post('/partners', payload)),
    { invalidate: ['partners'], onSuccess: onClose },
  );

  function submit() {
    const fields = {
      name: form.name, phone: form.phone, addr: form.addr, role: form.role,
      status: form.status, username: form.username, color: form.color,
    };
    if (form.password) fields.password = form.password;

    if (logo) {
      const fd = new FormData();
      Object.entries(fields).forEach(([k, v]) => fd.append(k, v ?? ''));
      fd.append('logo', logo);
      save.mutate(fd);
    } else {
      save.mutate(fields);
    }
  }

  return (
    <Modal
      open={open} onClose={onClose} size="md"
      title={isEdit ? 'Hamkorni tahrirlash' : "Yangi hamkor qo'shish"}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending && <Spinner />} Saqlash
          </button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Hamkor nomi" required>
            <input className="input" value={form.name} onChange={set('name')} placeholder="iStore Tashkent" />
          </Field>
        </div>
        <Field label="Telefon"><input className="input" value={form.phone ?? ''} onChange={set('phone')} /></Field>
        <Field label="Manzil"><input className="input" value={form.addr ?? ''} onChange={set('addr')} /></Field>
        <Field label="Holati">
          <select className="input" value={form.status} onChange={set('status')}>
            <option>Faol</option><option>Nofaol</option>
          </select>
        </Field>
        <Field label="Login (username)" hint="Hamkor kabineti uchun">
          <input className="input" value={form.username ?? ''} onChange={set('username')} autoComplete="off" />
        </Field>
        <Field label="Parol" hint={isEdit ? "Bo'sh qoldirsangiz o'zgarmaydi" : undefined}>
          <input type="password" className="input" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="Rang">
          <input type="color" className="input h-11 cursor-pointer p-1" value={form.color ?? '#6366f1'} onChange={set('color')} />
        </Field>
        <Field label="Logotip">
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed text-sm muted transition hover:border-brand-500 hover:text-brand-500">
            <ImagePlus className="h-4 w-4" />
            {logo ? logo.name.slice(0, 16) : 'Rasm tanlash'}
            <input type="file" accept="image/*" hidden onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
          </label>
        </Field>
      </div>
    </Modal>
  );
}

function PaymentForm({ open, onClose, partner }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const pay = useAction((payload) => api.post('/partners/payments', payload), {
    invalidate: ['partners', 'payments'], onSuccess: onClose,
  });

  const remaining = Number(partner?.remaining ?? 0);

  return (
    <Modal
      open={open} onClose={onClose} size="sm"
      title="Hamkorga to'lov" subtitle={partner?.name}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={pay.isPending}>Bekor qilish</button>
          <button
            className="btn-primary" disabled={pay.isPending || !amount}
            onClick={() => pay.mutate({ partner_id: partner.id, amount, note })}
          >
            {pay.isPending && <Spinner />} To'lash
          </button>
        </>
      }
    >
      <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
        <div className="flex justify-between text-sm">
          <span className="muted">Sotilgan mahsulotlar qiymati</span>
          <span className="font-semibold tabular">{money(partner?.owed)}</span>
        </div>
        <div className="mt-1 flex justify-between text-sm">
          <span className="muted">To'langan</span>
          <span className="font-semibold tabular text-emerald-500">{money(partner?.paid)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t pt-2 text-sm font-bold">
          <span>Qolgan qarz</span>
          <span className="tabular text-amber-500">{money(remaining)}</span>
        </div>
      </div>

      <div className="space-y-3">
        <Field label="To'lov summasi ($)" required hint={`Maksimal: ${money(remaining)}`}>
          <input
            type="number" step="0.01" min="0" max={remaining} className="input"
            value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" autoFocus
          />
        </Field>
        <Field label="Izoh">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <button
          type="button"
          className="btn-ghost btn-sm w-full"
          onClick={() => setAmount(String(remaining))}
          disabled={remaining <= 0}
        >
          Butun qarzni to'lash ({money(remaining)})
        </button>
      </div>
    </Modal>
  );
}

function PartnerDetail({ open, onClose, partnerId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['partner', partnerId],
    queryFn: () => api.get(`/partners/${partnerId}`),
    enabled: Boolean(partnerId) && open,
  });
  const p = data?.partner;

  return (
    <Modal open={open} onClose={onClose} size="lg" title={p?.name ?? 'Hamkor'} subtitle={p?.phone}>
      {isLoading || !p ? <div className="skeleton h-40" /> : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-4">
            {[
              ['Mahsulotlar', p.products_count, ''],
              [
                'Sotilgan',
                Number(p.self_sold_count) > 0
                  ? `${p.sold_count} (${p.self_sold_count} o‘zi)`
                  : p.sold_count,
                '',
              ],
              ['Qarz', money(p.remaining), 'text-amber-500'],
              ['Foyda', money(p.total_profit), 'text-emerald-500'],
            ].map(([label, value, tone]) => (
              <div key={label} className="rounded-xl surface-2 p-3">
                <p className="text-xs muted">{label}</p>
                <p className={cn('text-lg font-bold tabular', tone)}>{value}</p>
              </div>
            ))}
          </div>

          <p className="mb-2 text-xs font-bold uppercase tracking-wider muted">To'lovlar tarixi</p>
          {!p.payments?.length ? (
            <EmptyState icon={Wallet} title="To'lov qilinmagan" />
          ) : (
            <div className="mb-5 space-y-2">
              {p.payments.map((pay) => (
                <div key={pay.id} className="flex items-center justify-between rounded-xl border p-3 text-sm">
                  <div>
                    <p className="font-semibold tabular text-emerald-500">{money(pay.amount)}</p>
                    <p className="text-xs muted">{pay.created_uz} · {pay.pay_type}</p>
                  </div>
                  {pay.note && <span className="max-w-[200px] truncate text-xs muted">{pay.note}</span>}
                </div>
              ))}
            </div>
          )}

          <p className="mb-2 text-xs font-bold uppercase tracking-wider muted">Mahsulotlari</p>
          {!p.products?.length ? (
            <EmptyState icon={Package} title="Mahsulot yo'q" />
          ) : (
            <div className="space-y-2">
              {p.products.slice(0, 20).map((prod) => (
                <div key={prod.id} className="flex items-center gap-3 rounded-xl border p-2.5">
                  {prod.image
                    ? <img src={prod.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    : <span className="text-xl">{prod.emoji}</span>}
                  <span className="min-w-0 flex-1 truncate text-sm">{prod.name}</span>
                  <span className="tabular text-sm font-semibold">{money(prod.price)}</span>
                  <Badge status={prod.status} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export default function Partners() {
  const { canManage } = useAuth();
  const form = useModal();
  const payment = useModal();
  const detail = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList('partners', '/partners');
  const del = useAction((id) => api.del(`/partners/${id}`), {
    invalidate: ['partners'], onSuccess: remove.hide,
  });

  const partners = data?.partners ?? [];
  const totalDebt = partners.reduce((s, p) => s + Number(p.remaining), 0);

  return (
    <>
      <PageHeader
        icon={Handshake} title="Hamkorlar"
        subtitle={`${partners.length} ta hamkor · jami qarz ${money(totalDebt)}`}
      >
        {canManage && (
          <button className="btn-primary" onClick={() => form.show(null)}>
            <Plus className="h-4 w-4" /> Yangi hamkor
          </button>
        )}
      </PageHeader>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-56" />)}
        </div>
      ) : partners.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Handshake} title="Hamkor yo'q"
            action={canManage && <button className="btn-primary" onClick={() => form.show(null)}><Plus className="h-4 w-4" /> Hamkor qo'shish</button>}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {partners.map((p) => (
            <div key={p.id} className="card p-5">
              <div className="flex items-start gap-3">
                <Avatar name={p.name} src={p.logo_path || undefined} size={48} color={p.color} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.name}</p>
                  <p className="truncate text-xs muted">{p.phone || '—'}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge status={p.status} />
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl surface-2 p-2.5">
                  <p className="text-[11px] muted">Mahsulot</p>
                  <p className="font-bold tabular">{p.products_count} <span className="text-xs font-normal muted">({p.in_stock} sotuvda)</span></p>
                </div>
                <div className="rounded-xl surface-2 p-2.5">
                  <p className="text-[11px] muted">Sotilgan</p>
                  {/* Hamkor o'zi sotgani qarz hisobiga kirmaydi — shu yerda
                      ko'rsatmasak "sotilgan" soni bilan qarz mos kelmay qoladi */}
                  <p className="font-bold tabular">
                    {p.sold_count}
                    {Number(p.self_sold_count) > 0 && (
                      <span className="text-xs font-normal muted"> ({p.self_sold_count} o‘zi)</span>
                    )}
                  </p>
                </div>
                <div className="rounded-xl surface-2 p-2.5">
                  <p className="text-[11px] muted">Qolgan qarz</p>
                  <p className={cn('font-bold tabular', Number(p.remaining) > 0 ? 'text-amber-500' : 'text-emerald-500')}>
                    {money(p.remaining)}
                  </p>
                </div>
                <div className="rounded-xl surface-2 p-2.5">
                  <p className="text-[11px] muted">Foyda</p>
                  <p className="font-bold tabular text-emerald-500">{money(p.total_profit)}</p>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button className="btn-ghost btn-sm flex-1" onClick={() => detail.show(p)}>
                  <Eye className="h-3.5 w-3.5" /> Batafsil
                </button>
                {canManage && (
                  <>
                    <button
                      className="btn-primary btn-sm flex-1"
                      disabled={Number(p.remaining) <= 0}
                      onClick={() => payment.show(p)}
                    >
                      <Wallet className="h-3.5 w-3.5" /> To'lov
                    </button>
                    <button className="btn-icon h-8 w-8" onClick={() => form.show(p)} title="Tahrirlash">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                      onClick={() => remove.show(p)} title="O'chirish"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {form.open && <PartnerForm open onClose={form.hide} partner={form.data} />}
      {payment.open && <PaymentForm open onClose={payment.hide} partner={payment.data} />}
      <PartnerDetail open={detail.open} onClose={detail.hide} partnerId={detail.data?.id} />
      <ConfirmDialog
        open={remove.open} onClose={remove.hide} loading={del.isPending}
        title="Hamkorni o'chirish"
        message={`"${remove.data?.name}" o'chiriladi. Uning mahsulotlari saqlanib qoladi, ammo hamkorsiz qoladi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
