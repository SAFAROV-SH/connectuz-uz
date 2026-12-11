import { useState } from 'react';
import { Users, Plus, Pencil, Trash2, Eye, Phone, MapPin, ShoppingBag } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, fmtDate } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, SearchInput, Modal, ConfirmDialog, Field,
  EmptyState, ErrorState, TableSkeleton, TableWrap, Spinner,
} from '../components/ui';
import { useQuery } from '@tanstack/react-query';

function ClientForm({ open, onClose, client }) {
  const isEdit = Boolean(client);
  const [form, setForm] = useState(() => ({
    name: '', phone: '', addr: '', social: '', note: '', ...(client ?? {}),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    (payload) => (isEdit ? api.put(`/clients/${client.id}`, payload) : api.post('/clients', payload)),
    { invalidate: ['clients'], onSuccess: onClose },
  );

  return (
    <Modal
      open={open} onClose={onClose} size="sm"
      title={isEdit ? 'Mijozni tahrirlash' : "Yangi mijoz qo'shish"}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={() => save.mutate(form)} disabled={save.isPending}>
            {save.isPending && <Spinner />} Saqlash
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Ism familiya" required>
          <input className="input" value={form.name} onChange={set('name')} placeholder="Aziz Karimov" />
        </Field>
        <Field label="Telefon" required>
          <input className="input" value={form.phone} onChange={set('phone')} placeholder="+998 90 123 45 67" />
        </Field>
        <Field label="Manzil">
          <input className="input" value={form.addr ?? ''} onChange={set('addr')} />
        </Field>
        <Field label="Ijtimoiy tarmoq" hint="Telegram, Instagram va h.k.">
          <input className="input" value={form.social ?? ''} onChange={set('social')} placeholder="@username" />
        </Field>
        <Field label="Izoh">
          <textarea className="input min-h-[70px] resize-y" value={form.note ?? ''} onChange={set('note')} />
        </Field>
      </div>
    </Modal>
  );
}

function ClientDetail({ open, onClose, clientId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => api.get(`/clients/${clientId}`),
    enabled: Boolean(clientId) && open,
  });
  const c = data?.client;

  return (
    <Modal open={open} onClose={onClose} title={c?.name ?? 'Mijoz'} subtitle={c?.phone} size="md">
      {isLoading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : !c ? null : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl surface-2 p-3">
              <p className="text-xs muted">Buyurtmalar</p>
              <p className="text-lg font-bold tabular">{c.orders?.length ?? 0}</p>
            </div>
            <div className="rounded-xl surface-2 p-3">
              <p className="text-xs muted">Jami xarid</p>
              <p className="text-lg font-bold tabular text-emerald-500">
                {money((c.orders ?? []).filter((o) => o.status === 'Sotildi').reduce((s, o) => s + Number(o.price), 0))}
              </p>
            </div>
            <div className="rounded-xl surface-2 p-3">
              <p className="text-xs muted">Ro'yxatdan o'tgan</p>
              <p className="text-sm font-semibold">{fmtDate(c.created_at, false)}</p>
            </div>
          </div>

          {(c.addr || c.social || c.note) && (
            <div className="mb-4 space-y-1.5 rounded-xl surface-2 p-3 text-sm">
              {c.addr && <p className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 muted" /> {c.addr}</p>}
              {c.social && <p className="flex gap-2"><Phone className="h-4 w-4 shrink-0 muted" /> {c.social}</p>}
              {c.note && <p className="muted">{c.note}</p>}
            </div>
          )}

          <p className="mb-2 text-xs font-bold uppercase tracking-wider muted">Buyurtmalar tarixi</p>
          {!c.orders?.length ? (
            <EmptyState icon={ShoppingBag} title="Buyurtma yo'q" />
          ) : (
            <div className="space-y-2">
              {c.orders.map((o) => (
                <div key={o.id} className="flex items-center gap-3 rounded-xl border p-3">
                  {o.prod_image
                    ? <img src={o.prod_image} alt="" className="h-10 w-10 rounded-lg object-cover" />
                    : <span className="text-2xl">{o.prod_emoji ?? '📱'}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{o.prod_name}</p>
                    <p className="text-xs muted">{o.id} · {o.created_uz}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular">{money(o.price)}</p>
                    <Badge status={o.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export default function Clients() {
  const { canSell } = useAuth();
  const [search, setSearch] = useState('');
  const q = useDebounced(search);

  const form = useModal();
  const detail = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList('clients', '/clients', { q });
  const del = useAction((id) => api.del(`/clients/${id}`), {
    invalidate: ['clients'], onSuccess: remove.hide,
  });

  const clients = data?.clients ?? [];

  return (
    <>
      <PageHeader icon={Users} title="Mijozlar" subtitle={`Jami ${clients.length} ta mijoz`}>
        {canSell && (
          <button className="btn-primary" onClick={() => form.show(null)}>
            <Plus className="h-4 w-4" /> Yangi mijoz
          </button>
        )}
      </PageHeader>

      <div className="card mb-4 p-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Ism yoki telefon raqami..." />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Mijoz</th>
              <th className="th">Telefon</th>
              <th className="th">Manzil</th>
              <th className="th text-right">Buyurtma</th>
              <th className="th text-right">Jami xarid</th>
              <th className="th">Oxirgi</th>
              <th className="th text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={7}><TableSkeleton rows={6} cols={5} /></td></tr>
            ) : clients.length === 0 ? (
              <tr><td colSpan={7}>
                <EmptyState icon={Users} title="Mijoz topilmadi"
                  action={canSell && <button className="btn-primary" onClick={() => form.show(null)}><Plus className="h-4 w-4" /> Mijoz qo'shish</button>} />
              </td></tr>
            ) : clients.map((c) => (
              <tr key={c.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                <td className="td">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={c.name} size={34} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{c.name}</p>
                      {c.social && <p className="truncate text-xs muted">{c.social}</p>}
                    </div>
                  </div>
                </td>
                <td className="td whitespace-nowrap">{c.phone}</td>
                <td className="td max-w-[200px] truncate muted">{c.addr || '—'}</td>
                <td className="td text-right font-semibold tabular">{c.orders_count}</td>
                <td className="td text-right font-semibold tabular text-emerald-500">{money(c.total_spent)}</td>
                <td className="td whitespace-nowrap text-xs muted">{c.last_date ? fmtDate(c.last_date, false) : '—'}</td>
                <td className="td">
                  <div className="flex justify-end gap-1">
                    <button className="btn-icon h-8 w-8" title="Batafsil" onClick={() => detail.show(c)}>
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {canSell && (
                      <>
                        <button className="btn-icon h-8 w-8" title="Tahrirlash" onClick={() => form.show(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                          title="O'chirish" onClick={() => remove.show(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {form.open && <ClientForm open onClose={form.hide} client={form.data} />}
      <ClientDetail open={detail.open} onClose={detail.hide} clientId={detail.data?.id} />
      <ConfirmDialog
        open={remove.open} onClose={remove.hide} loading={del.isPending}
        title="Mijozni o'chirish"
        message={`"${remove.data?.name}" o'chiriladi. Buyurtmasi bor mijozni o'chirib bo'lmaydi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
