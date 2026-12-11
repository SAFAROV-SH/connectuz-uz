import { useEffect, useState } from 'react';
import { Plus, Megaphone, Pin, Pencil, Trash2, Loader2, CheckCircle2, Building2, Globe } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Empty, Skeleton, Modal, Field, Confirm } from '../components/UI.jsx';
import { fmtDate, relative, annTarget } from '../lib/utils.js';

function FormModal({ open, onClose, onSaved, item, departments }) {
  const toast = useToast();
  const { isAdmin, led } = useAuth();
  // Boshliq faqat o'z bo'limiga yozadi: bitta bo'limi bo'lsa tanlov ham chiqmaydi
  const mine = departments.filter((d) => isAdmin || led.includes(d.id));
  const fallback = isAdmin ? '' : String(mine[0]?.id || '');
  const [form, setForm] = useState({ title: '', body: '', important: false, department_id: fallback });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(item
      ? { title: item.title, body: item.body, important: !!item.important, department_id: item.department_id ? String(item.department_id) : (isAdmin ? '' : fallback) }
      : { title: '', body: '', important: false, department_id: fallback });
  }, [open, item, fallback, isAdmin]);

  const save = async () => {
    if (!form.title.trim() || !form.body.trim()) return toast.error('Sarlavha va matnni to‘ldiring');
    setBusy(true);
    try {
      const body = { ...form, department_id: form.department_id ? Number(form.department_id) : null };
      if (item) await api.put(`/announcements/${item.id}`, body);
      else await api.post('/announcements', body);
      toast.success(item ? 'E’lon yangilandi' : 'E’lon chiqarildi');
      onSaved?.(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={item ? 'E’lonni tahrirlash' : 'Yangi e’lon'}
      subtitle={form.department_id
        ? `${mine.find((d) => String(d.id) === String(form.department_id))?.name || 'Bo‘lim'} a’zolari ko‘radi`
        : 'Barcha xodimlar ko‘radi'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        {isAdmin ? (
          <Field label="Kimga" hint="Bo‘lim tanlansa — e’lonni faqat o‘sha bo‘lim a’zolari ko‘radi.">
            <select className="field" value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              <option value="">Butun kompaniya</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
        ) : mine.length > 1 ? (
          <Field label="Qaysi bo‘limga" hint="Siz mas’ul bo‘lgan bo‘limlar.">
            <select className="field" value={form.department_id}
              onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
              {mine.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl bg-brand-50 px-3.5 py-3 dark:bg-brand-500/10">
            <Building2 size={16} className="shrink-0 text-brand-600 dark:text-brand-400" />
            <p className="text-[12.5px] text-ink-600 dark:text-ink-300">
              E’lonni <b>{mine[0]?.name || 'bo‘limingiz'}</b> a’zolari ko‘radi.
            </p>
          </div>
        )}
        <Field label="Sarlavha">
          <input className="field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: Yangi rasm formati" />
        </Field>
        <Field label="Matn">
          <textarea rows={6} className="field resize-none" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="22-avgustdan yangi mahsulot rasmlari 1080×1350 formatda tayyorlanadi." />
        </Field>
        <button type="button" onClick={() => setForm({ ...form, important: !form.important })}
          className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition
            ${form.important ? 'border-rose-300 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10' : 'border-ink-200 dark:border-white/10'}`}>
          <Pin size={17} className={form.important ? 'text-rose-600' : 'text-ink-400'} />
          <div className="flex-1">
            <p className="text-[13.5px] font-bold">Muhim e’lon</p>
            <p className="text-[12px] text-ink-500 dark:text-ink-400">Ro‘yxat boshida qizil belgi bilan turadi</p>
          </div>
          <span className={`h-5 w-9 rounded-full p-0.5 transition ${form.important ? 'bg-rose-500' : 'bg-ink-300 dark:bg-white/20'}`}>
            <span className={`block h-4 w-4 rounded-full bg-white transition ${form.important ? 'translate-x-4' : ''}`} />
          </span>
        </button>
      </div>
    </Modal>
  );
}

export default function Announcements() {
  const { isAdmin, isDirector, canAssign } = useAuth();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);

  const load = () => api.get('/announcements').then((rows) => {
    setList(rows);
    // Ko'rilgan deb belgilaymiz — menyudagi belgi yo'qolishi uchun
    rows.filter((a) => !a.is_read).forEach((a) => api.post(`/announcements/${a.id}/read`).catch(() => {}));
  }).catch((e) => toast.error(e.message));
  const loadDepartments = () => api.get('/departments').then(setDepartments).catch(() => setDepartments([]));

  useEffect(() => { load(); if (canAssign) loadDepartments(); }, [canAssign]);
  useLiveRefresh(['announcements'], load, !open && !edit);
  useLiveRefresh(['departments'], () => canAssign && loadDepartments(), !open && !edit);

  const remove = async () => {
    try { await api.del(`/announcements/${del.id}`); setList((l) => l.filter((a) => a.id !== del.id)); setDel(null); toast.success('O‘chirildi'); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <div>
      <PageHeader title="E’lonlar"
        subtitle={isDirector ? 'Umumiy e’lonlar va bo‘limingiz xabarlari' : 'Kompaniya ichidagi rasmiy xabarlar'}>
        {canAssign && <button className="btn-primary" onClick={() => { setEdit(null); setOpen(true); }}><Plus size={17} /> Yangi e’lon</button>}
      </PageHeader>

      {!list ? <Skeleton n={3} h="h-32" /> : list.length === 0 ? (
        <div className="card"><Empty icon={Megaphone} title="E’lonlar yo‘q" text={canAssign ? 'Birinchi e’lonni chiqaring.' : 'Hozircha yangilik yo‘q.'} /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((a) => (
            <article key={a.id}
              className={`card p-5 transition hover:shadow-lift ${a.important ? 'border-rose-200 dark:border-rose-500/30' : ''}`}>
              <div className="mb-2 flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {a.important === 1
                    ? <span className="chip bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300"><Pin size={12} /> Muhim</span>
                    : <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"><Megaphone size={12} /> E’lon</span>}
                  {!a.is_read && <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Yangi</span>}
                  {/* E'lon manzili: umumiy yoki aniq bo'lim */}
                  <span className={`chip ${a.department_id
                    ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                    : 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300'}`}>
                    {a.department_id ? <Building2 size={12} /> : <Globe size={12} />} {annTarget(a)}
                  </span>
                </div>
                {a.can_edit && (
                  <div className="flex gap-1">
                    <button onClick={() => { setEdit(a); setOpen(true); }} className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10"><Pencil size={15} /></button>
                    <button onClick={() => setDel(a)} className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 size={15} /></button>
                  </div>
                )}
              </div>
              <h3 className="text-[17px] font-extrabold tracking-tight">{a.title}</h3>
              <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-ink-600 dark:text-ink-300">{a.body}</p>
              <div className="mt-4 flex items-center gap-2 border-t border-ink-100 pt-3 dark:border-white/10">
                <Avatar name={a.author_name || 'Admin'} src={a.author_avatar} size="xs" />
                <span className="text-[12.5px] font-semibold">{a.author_name || 'Administrator'}</span>
                <span className="text-[11.5px] text-ink-400">• {fmtDate(a.created_at)} ({relative(a.created_at)})</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <FormModal open={open} item={edit} departments={departments} onClose={() => setOpen(false)} onSaved={load} />
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="E’lonni o‘chirish" text="E’lon butunlay o‘chiriladi." />
    </div>
  );
}
