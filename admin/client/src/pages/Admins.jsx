import { useState } from 'react';
import { Shield, Plus, Pencil, Trash2, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { fmtDate, roleLabel } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, Modal, ConfirmDialog, Field,
  EmptyState, ErrorState, TableSkeleton, TableWrap, Spinner,
} from '../components/ui';

const ROLES = ['SuperAdmin', 'Admin', 'Manager'];

/**
 * Admin faqat sotuv menejerlarini boshqaradi — shuning uchun unga boshqa
 * rollar tanlov ro'yxatida ham ko'rinmaydi. Haqiqiy himoya serverda
 * (`routes/admins.js` dagi `assertTarget`), bu esa shunchaki chalkashmaslik
 * uchun.
 */
const rolesFor = (isSuper) => (isSuper ? ROLES : ['Manager']);

function AdminForm({ open, onClose, admin, isSuper }) {
  const isEdit = Boolean(admin);
  const [form, setForm] = useState(() => ({
    name: '', username: '', role: 'Manager', status: 'Faol',
    ...(admin ?? {}),
    password: '',
  }));
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = useAction(
    (p) => (isEdit ? api.put(`/admins/${admin.id}`, p) : api.post('/admins', p)),
    { invalidate: ['admins', 'managers'], onSuccess: onClose },
  );

  function submit() {
    setError('');
    if (!form.name?.trim() || !form.username?.trim()) {
      setError('Ism va loginni kiriting');
      return;
    }
    if (!isEdit && form.password.length < 8) {
      setError("Parol kamida 8 ta belgidan iborat bo'lsin");
      return;
    }
    if (isEdit && form.password && form.password.length < 8) {
      setError("Yangi parol kamida 8 ta belgidan iborat bo'lsin");
      return;
    }

    const payload = {
      name: form.name, username: form.username, role: form.role, status: form.status,
    };
    if (form.password) payload.password = form.password;
    save.mutate(payload);
  }

  return (
    <Modal
      open={open} onClose={onClose} size="sm"
      title={isEdit ? 'Xodimni tahrirlash' : "Yangi xodim qo'shish"}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending && <Spinner />} Saqlash
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-sm text-rose-500">
          {error}
        </div>
      )}
      <div className="space-y-3">
        <Field label="Ism familiya" required>
          <input className="input" value={form.name} onChange={set('name')} placeholder="Azizbek Karimov" />
        </Field>
        <Field label="Login" required hint="Tizimga kirishda ishlatiladi">
          <input className="input" value={form.username} onChange={set('username')} autoComplete="off"
            autoCapitalize="none" spellCheck="false" placeholder="azizbek" />
        </Field>
        <Field
          label={isEdit ? 'Yangi parol' : 'Parol'}
          required={!isEdit}
          hint={isEdit ? "Bo'sh qoldirsangiz parol o'zgarmaydi" : 'Kamida 8 ta belgi'}
        >
          <input type="password" className="input" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rol">
            <select
              className="input" value={form.role} onChange={set('role')}
              disabled={!isSuper}
              title={isSuper ? undefined : 'Siz faqat sotuv menejerlarini qo‘sha olasiz'}
            >
              {rolesFor(isSuper).map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
            </select>
          </Field>
          <Field label="Holati">
            <select className="input" value={form.status} onChange={set('status')}>
              <option>Faol</option><option>Nofaol</option>
            </select>
          </Field>
        </div>
        <div className="space-y-1 rounded-xl surface-2 p-3 text-xs muted">
          <p className="font-semibold">Rollar:</p>
          <p><b>Super Admin</b> — hamma narsa. Statistika, hisob-kitob,
            sozlamalar va jurnal faqat shu rolga ko‘rinadi</p>
          <p><b>Admin</b> — katalog, hamkorlar va sotuv menejerlari.
            Kompaniya statistikasini ko‘rmaydi, Super Adminga tegmaydi</p>
          <p><b>Sotuv menejeri</b> — mijozlar, buyurtma va zalog.
            Olish narxi va foyda unga ko‘rinmaydi</p>
        </div>
      </div>
    </Modal>
  );
}

export default function Admins() {
  const { user, isSuper } = useAuth();
  // Admin faqat sotuv menejerlariga tegadi — qolgan qatorlarda tugmalar yo'q
  const canTouch = (a) => isSuper || a.role === 'Manager';
  const form = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList('admins', '/admins');
  const del = useAction((id) => api.del(`/admins/${id}`), {
    invalidate: ['admins', 'managers'], onSuccess: remove.hide,
  });

  const admins = data?.admins ?? [];

  return (
    <>
      <PageHeader
        icon={Shield}
        title="Xodimlar"
        subtitle={isSuper
          ? 'Tizim foydalanuvchilari va ruxsatlar'
          : 'Siz sotuv menejerlarini boshqarasiz'}
      >
        <button className="btn-primary" onClick={() => form.show(null)}>
          <Plus className="h-4 w-4" /> {isSuper ? 'Yangi xodim' : 'Yangi sotuv menejeri'}
        </button>
      </PageHeader>

      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Foydalanuvchi</th>
              <th className="th">Login</th>
              <th className="th">Rol</th>
              <th className="th">Holat</th>
              <th className="th">Oxirgi kirish</th>
              <th className="th">Qo'shilgan</th>
              <th className="th text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={7}><TableSkeleton rows={4} cols={5} /></td></tr>
            ) : admins.length === 0 ? (
              <tr><td colSpan={7}><EmptyState icon={Shield} title="Admin yo'q" /></td></tr>
            ) : admins.map((a) => (
              <tr key={a.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                <td className="td">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={a.name} size={34} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {a.name}
                        {a.id === user?.id && <span className="ml-1.5 text-xs muted">(siz)</span>}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="td font-mono text-xs">{a.username}</td>
                <td className="td"><Badge status={a.role}>{roleLabel(a.role)}</Badge></td>
                <td className="td"><Badge status={a.status} /></td>
                <td className="td whitespace-nowrap text-xs muted">
                  {a.last_login ? fmtDate(a.last_login) : 'Hech qachon'}
                </td>
                <td className="td whitespace-nowrap text-xs muted">{a.created_uz}</td>
                <td className="td">
                  <div className="flex justify-end gap-1">
                    {canTouch(a) ? (
                      <>
                        <button className="btn-icon h-8 w-8" title="Tahrirlash" onClick={() => form.show(a)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10 disabled:opacity-30"
                          title={a.id === user?.id ? "O'zingizni o'chira olmaysiz" : "O'chirish"}
                          disabled={a.id === user?.id}
                          onClick={() => remove.show(a)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="text-xs muted">—</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {form.open && <AdminForm open onClose={form.hide} admin={form.data} isSuper={isSuper} />}
      <ConfirmDialog
        open={remove.open} onClose={remove.hide} loading={del.isPending}
        title="Adminni o'chirish"
        message={`"${remove.data?.name}" (@${remove.data?.username}) tizimdan o'chiriladi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
