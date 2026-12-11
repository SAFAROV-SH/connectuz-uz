import { useState } from 'react';
import { Send, Plus, Pencil, Trash2, KeyRound, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import {
  PageHeader, Badge, Modal, ConfirmDialog, Field, EmptyState, ErrorState, Spinner,
} from '../components/ui';

function ChannelForm({ open, onClose, channel, categories }) {
  const isEdit = Boolean(channel);
  const [form, setForm] = useState(() => ({
    name: '', username: '', category: '', status: 'Faol',
    ...(channel ?? {}),
    bot_token: '', // token hech qachon serverdan qaytmaydi
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    (p) => (isEdit ? api.put(`/telegram/${channel.id}`, p) : api.post('/telegram', p)),
    { invalidate: ['telegram'], onSuccess: onClose },
  );

  function submit() {
    const payload = {
      name: form.name, username: form.username, category: form.category, status: form.status,
    };
    if (form.bot_token) payload.bot_token = form.bot_token;
    save.mutate(payload);
  }

  return (
    <Modal
      open={open} onClose={onClose} size="sm"
      title={isEdit ? 'Kanalni tahrirlash' : 'Yangi Telegram kanal'}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending && <Spinner />} Saqlash
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Kanal nomi" required>
          <input className="input" value={form.name} onChange={set('name')} placeholder="Connect iPhone" />
        </Field>
        <Field label="Username">
          <input className="input" value={form.username ?? ''} onChange={set('username')} placeholder="@connect_iphone" />
        </Field>
        <Field
          label="Bot tokeni"
          hint={isEdit ? "Bo'sh qoldirsangiz mavjud token saqlanadi" : 'BotFather bergan token'}
        >
          <input type="password" className="input" value={form.bot_token} onChange={set('bot_token')} autoComplete="new-password" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kategoriya">
            <select className="input" value={form.category ?? ''} onChange={set('category')}>
              <option value="">— barchasi —</option>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Holati">
            <select className="input" value={form.status} onChange={set('status')}>
              <option>Faol</option><option>Nofaol</option>
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export default function Telegram() {
  const { canManage } = useAuth();
  const form = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList('telegram', '/telegram');
  const { data: catData } = useList('categories', '/categories');

  const del = useAction((id) => api.del(`/telegram/${id}`), {
    invalidate: ['telegram'], onSuccess: remove.hide,
  });

  const channels = data?.channels ?? [];

  return (
    <>
      <PageHeader icon={Send} title="Telegram kanallar" subtitle="Mahsulotlar e'lon qilinadigan kanallar">
        {canManage && (
          <button className="btn-primary" onClick={() => form.show(null)}>
            <Plus className="h-4 w-4" /> Yangi kanal
          </button>
        )}
      </PageHeader>

      {error ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-36" />)}
        </div>
      ) : channels.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Send} title="Kanal qo'shilmagan"
            message="Mahsulotlarni avtomatik e'lon qilish uchun Telegram kanal ulang"
            action={canManage && <button className="btn-primary" onClick={() => form.show(null)}><Plus className="h-4 w-4" /> Kanal qo'shish</button>}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-sky-500/10 text-sky-500">
                  <Send className="h-5 w-5" />
                </span>
                {canManage && (
                  <div className="flex gap-1">
                    <button className="btn-icon h-8 w-8" onClick={() => form.show(c)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                      onClick={() => remove.show(c)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <p className="mt-3 font-bold">{c.name}</p>
              {c.username && <p className="text-xs muted">{c.username}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge status={c.status} />
                {c.category && <span className="badge bg-slate-500/12 muted">{c.category}</span>}
                {c.has_token ? (
                  <span className="badge bg-emerald-500/12 text-emerald-500">
                    <CheckCircle2 className="h-3 w-3" /> Token bor
                  </span>
                ) : (
                  <span className="badge bg-amber-500/12 text-amber-500">
                    <KeyRound className="h-3 w-3" /> Token yo'q
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {form.open && <ChannelForm open onClose={form.hide} channel={form.data} categories={catData?.categories ?? []} />}
      <ConfirmDialog
        open={remove.open} onClose={remove.hide} loading={del.isPending}
        title="Kanalni o'chirish"
        message={`"${remove.data?.name}" kanali ro'yxatdan o'chiriladi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
