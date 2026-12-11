import { useState } from 'react';
import { Tags, Plus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import {
  PageHeader, Modal, ConfirmDialog, Field, EmptyState, ErrorState, Spinner,
} from '../components/ui';

function CategoryForm({ open, onClose, category }) {
  const isEdit = Boolean(category);
  const [form, setForm] = useState(() => ({
    name: '', icon: 'Tag', color: '#6366f1', prefix: 'PRD', sort_order: 0, ...(category ?? {}),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    (p) => (isEdit ? api.put(`/categories/${category.id}`, p) : api.post('/categories', p)),
    { invalidate: ['categories'], onSuccess: onClose },
  );

  return (
    <Modal
      open={open} onClose={onClose} size="sm"
      title={isEdit ? 'Kategoriyani tahrirlash' : 'Yangi kategoriya'}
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
        <Field label="Nomi" required>
          <input className="input" value={form.name} onChange={set('name')} placeholder="iPhone" />
        </Field>
        <Field label="ID prefiksi" required hint="Mahsulot ID shu prefiks bilan boshlanadi, masalan IPH-A1B2C3D4">
          <input className="input uppercase" value={form.prefix} onChange={set('prefix')} maxLength={10} placeholder="IPH" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rang">
            <input type="color" className="input h-11 cursor-pointer p-1" value={form.color} onChange={set('color')} />
          </Field>
          <Field label="Tartib raqami">
            <input type="number" min="0" className="input" value={form.sort_order} onChange={set('sort_order')} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export default function Categories() {
  const { canManage } = useAuth();
  const form = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList('categories', '/categories');
  const del = useAction((id) => api.del(`/categories/${id}`), {
    invalidate: ['categories'], onSuccess: remove.hide,
  });

  const categories = data?.categories ?? [];

  return (
    <>
      <PageHeader icon={Tags} title="Kategoriyalar" subtitle={`${categories.length} ta kategoriya`}>
        {canManage && (
          <button className="btn-primary" onClick={() => form.show(null)}>
            <Plus className="h-4 w-4" /> Yangi kategoriya
          </button>
        )}
      </PageHeader>

      {error ? <ErrorState error={error} onRetry={refetch} /> : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-32" />)}
        </div>
      ) : categories.length === 0 ? (
        <div className="card"><EmptyState icon={Tags} title="Kategoriya yo'q" /></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => (
            <div key={c.id} className="card p-5">
              <div className="flex items-start justify-between">
                <span
                  className="grid h-11 w-11 place-items-center rounded-xl text-lg font-bold"
                  style={{ background: `${c.color}22`, color: c.color }}
                >
                  {c.prefix?.[0] ?? '#'}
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
              <p className="text-xs muted">Prefiks: {c.prefix}</p>
              <p className="mt-2 text-sm">
                <span className="font-bold tabular">{c.products_count}</span>
                <span className="muted"> ta mahsulot</span>
              </p>
            </div>
          ))}
        </div>
      )}

      {form.open && <CategoryForm open onClose={form.hide} category={form.data} />}
      <ConfirmDialog
        open={remove.open} onClose={remove.hide} loading={del.isPending}
        title="Kategoriyani o'chirish"
        message={`"${remove.data?.name}" o'chiriladi. Ichida mahsulot bo'lsa o'chirilmaydi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
