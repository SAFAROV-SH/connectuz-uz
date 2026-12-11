import { useEffect, useRef, useState } from 'react';
import {
  Calendar, MessageSquare, Paperclip, Trash2, Pencil, Send, Upload, Download,
  User as UserIcon, Clock, AlertTriangle, Loader2, CheckCircle2, X, FileText, Lock,
} from 'lucide-react';
import { api, getToken, media, BASE } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from './Toast.jsx';
import { Avatar, Modal, Confirm, Field, Empty, UserPicker } from './UI.jsx';
import { DeadlinePicker, DeadlineHistory } from './Deadline.jsx';
import {
  STATUS, STATUS_ORDER, PRIORITY, deadlineInfo, fmtDateTime, relative,
  toLocalInput, fileSize, isImage,
} from '../lib/utils.js';

const TONE = {
  danger: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  warn: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  muted: 'bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-400',
};

export function TaskCard({ task, onOpen, draggable, onDragStart, onDragEnd, showAssignee = true }) {
  const done = task.status === 'bajarildi';
  const dl = deadlineInfo(task.deadline, done);
  const pr = PRIORITY[task.priority] || PRIORITY.orta;
  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => onOpen?.(task)}
      className={`group card cursor-pointer p-3.5 transition hover:-translate-y-0.5 hover:shadow-lift active:scale-[.99]
        ${draggable ? 'cursor-grab active:cursor-grabbing' : ''} ${done ? 'opacity-75' : ''}`}>
      <div className="mb-2 flex items-start gap-2">
        <span className={`chip ${pr.chip}`}><span className={`h-1.5 w-1.5 rounded-full ${pr.dot}`} />{pr.label}</span>
        {dl.overdue && <span className={`chip ${TONE.danger}`}><AlertTriangle size={11} />Kechikdi</span>}
      </div>
      <h4 className={`text-[14.5px] font-bold leading-snug tracking-tight ${done ? 'text-ink-400 line-through dark:text-ink-500' : ''}`}>
        {task.title}
      </h4>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-500 dark:text-ink-400">{task.description}</p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-ink-100 pt-2.5 dark:border-white/5">
        <div className="flex min-w-0 items-center gap-2">
          {showAssignee && (
            <>
              <Avatar name={task.assignee_name || '—'} src={task.assignee_avatar} size="xs" />
              <span className="truncate text-[12px] font-medium text-ink-500 dark:text-ink-400">
                {task.assignee_name || 'Biriktirilmagan'}
              </span>
            </>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2.5 text-ink-400">
          {task.comments_count > 0 && <span className="flex items-center gap-1 text-[11.5px] font-semibold"><MessageSquare size={13} />{task.comments_count}</span>}
          {task.files_count > 0 && <span className="flex items-center gap-1 text-[11.5px] font-semibold"><Paperclip size={13} />{task.files_count}</span>}
        </div>
      </div>
      <div className={`mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-semibold ${TONE[dl.tone]}`}>
        <Calendar size={12} />{dl.text}
      </div>
    </article>
  );
}

export function TaskFormModal({ open, onClose, onSaved, task, users, defaultStatus, defaultAssignee }) {
  const toast = useToast();
  const { user, isAdmin, canAssign } = useAuth();
  // Vazifa bera olmaydigan xodim uni faqat O'ZIGA qo'shadi — mas'ul oldindan
  // qo'yilgan va almashtirilmaydi (serverda ham shu shart).
  const mineOnly = !canAssign;
  const selfId = user?.id || '';
  const empty = {
    title: '', description: '', assignee_id: defaultAssignee || (mineOnly ? selfId : ''),
    priority: 'orta', status: defaultStatus || 'yangi', deadline: '',
  };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(task
      ? {
        title: task.title, description: task.description || '', assignee_id: task.assignee_id || '',
        priority: task.priority, status: task.status, deadline: toLocalInput(task.deadline),
      }
      : { ...empty, status: defaultStatus || 'yangi', assignee_id: defaultAssignee || (mineOnly ? selfId : '') });
  }, [open, task, defaultStatus, defaultAssignee, mineOnly, selfId]);

  const save = async () => {
    if (!form.title.trim()) return toast.error('Vazifa nomini kiriting');
    setBusy(true);
    try {
      const body = { ...form, assignee_id: form.assignee_id || null, deadline: form.deadline || null };
      const saved = task ? await api.put(`/tasks/${task.id}`, body) : await api.post('/tasks', body);
      toast.success(task ? 'Vazifa yangilandi' : 'Yangi vazifa qo‘shildi');
      onSaved?.(saved); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose}
      title={task ? 'Vazifani tahrirlash' : mineOnly ? 'O‘zimga vazifa' : 'Yangi vazifa'}
      subtitle={task ? task.title : mineOnly ? 'O‘z ishingizni rejalashtiring' : 'Xodimga topshiriq bering'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <Field label="Vazifa nomi">
          <input className="field" placeholder="Masalan: Instagram uchun Powerbank dizayni"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Tavsif">
          <textarea rows={4} className="field resize-none" placeholder="Nima qilinishi kerakligini qisqacha yozing…"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        {/* Tanlagichlar ochilganda balandlashadi, shuning uchun yonma-yon emas —
            ikkalasi ham butun kenglikda turadi va kalendar siqilib qolmaydi. */}
        {/* Boshliq vazifani biriktirmasdan qoldira olmaydi — serverda ham shu shart,
            shuning uchun «Biriktirilmagan» varianti faqat adminga ko'rsatiladi. */}
        {mineOnly ? (
          <Field label="Mas’ul xodim"
            hint="Vazifa o‘zingizga qo‘shiladi. U bo‘lim boshlig‘ingizga va adminga ham ko‘rinadi.">
            <div className="flex items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/60 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[.03]">
              <Avatar name={user?.full_name} src={user?.avatar} size="sm" />
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{user?.full_name}</span>
              <Lock size={14} className="shrink-0 text-ink-400" />
            </div>
          </Field>
        ) : (
          <Field label="Mas’ul xodim">
            <UserPicker users={users} value={form.assignee_id} allowEmpty={isAdmin}
              onChange={(id) => setForm({ ...form, assignee_id: id })} />
          </Field>
        )}
        <Field label="Muddat" hint="Belgilanmasa vazifa muddatsiz bo‘ladi">
          <DeadlinePicker value={form.deadline} onChange={(v) => setForm({ ...form, deadline: v })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prioritet">
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(PRIORITY).map(([k, v]) => (
                <button key={k} type="button" onClick={() => setForm({ ...form, priority: k })}
                  className={`rounded-xl border px-2 py-2.5 text-[13px] font-semibold transition
                    ${form.priority === k
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                  {v.label}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Holat">
            <select className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

export function TaskDetailModal({ taskId, onClose, onChanged, users = [] }) {
  const { user, isAdmin, canAssign, led } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const fileRef = useRef();
  const [uploading, setUploading] = useState(false);

  const load = () => api.get(`/tasks/${taskId}`).then(setData).catch((e) => { toast.error(e.message); onClose(); });
  useEffect(() => { if (taskId) { setData(null); load(); } }, [taskId]);
  // Izoh va fayllar jonli yangilanadi — tahrirlash oynasi ochiq bo'lsa to'xtatiladi
  useLiveRefresh(['comments', 'files', 'tasks'], load, !!taskId && !edit && !del);

  if (!taskId) return null;
  const t = data?.task;
  const done = t?.status === 'bajarildi';
  const dl = t ? deadlineInfo(t.deadline, done) : null;
  // O'zi o'ziga qo'ygan vazifa to'liq o'ziniki — uni tahrirlaydi ham, o'chiradi ham.
  // Boshqa odam bergan vazifada esa xodim faqat holatni almashtiradi.
  const mine = !!t && t.creator_id === user?.id && t.assignee_id === user?.id;
  // Vazifani bergan odam (admin yoki bo'lim boshlig'i) uni to'liq tahrirlaydi.
  // Serverda ham shu shart bor — bu yerdagisi faqat tugmalarni yashirish uchun.
  const canEdit = isAdmin || mine || (canAssign && !!t && (
    t.creator_id === user?.id
    || (t.assignee_id !== user?.id && t.assignee_role !== 'admin'
      && String(t.assignee_department_ids ?? '').split(',').filter(Boolean).map(Number).some((d) => led.includes(d)))
  ));
  const canAct = canEdit || t?.assignee_id === user?.id || t?.creator_id === user?.id;

  const setStatus = async (status) => {
    setBusy(true);
    try {
      const saved = await api.put(`/tasks/${t.id}`, { ...(canEdit ? t : {}), status });
      setData((d) => ({ ...d, task: { ...d.task, ...saved } }));
      toast.success(`Holat: ${STATUS[status].label}`);
      onChanged?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const addComment = async () => {
    const body = comment.trim(); if (!body) return;
    setBusy(true);
    try {
      const c = await api.post(`/tasks/${t.id}/comments`, { body });
      setData((d) => ({ ...d, comments: [...d.comments, c] }));
      setComment(''); onChanged?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const upload = async (files) => {
    if (!files?.length) return;
    const fd = new FormData();
    [...files].forEach((f) => fd.append('files', f));
    setUploading(true);
    try {
      const res = await fetch(`${BASE}/api/tasks/${t.id}/files`, {
        method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd,
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out?.error || 'Yuklashda xatolik');
      setData((d) => ({ ...d, files: [...out, ...d.files] }));
      toast.success('Fayl yuklandi'); onChanged?.();
    } catch (e) { toast.error(e.message); } finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const removeFile = async (id) => {
    try { await api.del(`/tasks/${t.id}/files/${id}`); setData((d) => ({ ...d, files: d.files.filter((f) => f.id !== id) })); }
    catch (e) { toast.error(e.message); }
  };

  const doDelete = async () => {
    try { await api.del(`/tasks/${t.id}`); toast.success('Vazifa o‘chirildi'); setDel(false); onChanged?.(); onClose(); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <Modal open onClose={onClose} size="lg" title={t?.title || 'Yuklanmoqda…'}
        subtitle={t ? `${t.creator_name || '—'} tomonidan • ${fmtDateTime(t.created_at)}` : ''}
        footer={canEdit && t && <>
          <button className="btn-danger" onClick={() => setDel(true)}><Trash2 size={16} /> O‘chirish</button>
          <button className="btn-outline" onClick={() => setEdit(true)}><Pencil size={16} /> Tahrirlash</button>
        </>}>
        {!t ? (
          <div className="space-y-3"><div className="skeleton h-24" /><div className="skeleton h-16" /><div className="skeleton h-32" /></div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`chip ${STATUS[t.status].chip}`}><span className={`h-1.5 w-1.5 rounded-full ${STATUS[t.status].dot}`} />{STATUS[t.status].label}</span>
              <span className={`chip ${PRIORITY[t.priority].chip}`}><span className={`h-1.5 w-1.5 rounded-full ${PRIORITY[t.priority].dot}`} />{PRIORITY[t.priority].label}</span>
              <span className={`chip ${TONE[dl.tone]}`}><Calendar size={12} />{dl.text}</span>
            </div>

            {/* Muddat tarixi — muddat chiplarining ostida, o'sha joyning o'zida */}
            <DeadlineHistory items={data.deadlines || []} />

            {t.description && (
              <p className="whitespace-pre-wrap rounded-2xl bg-ink-50 p-4 text-[14px] leading-relaxed text-ink-700 dark:bg-white/[.03] dark:text-ink-200">
                {t.description}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-2xl border border-ink-100 p-3 dark:border-white/10">
                <Avatar name={t.assignee_name || '—'} src={t.assignee_avatar} size="sm" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Mas’ul xodim</p>
                  <p className="truncate text-[13.5px] font-bold">{t.assignee_name || 'Biriktirilmagan'}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-ink-100 p-3 dark:border-white/10">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-500 dark:bg-white/10 dark:text-ink-300"><UserIcon size={16} /></div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Vazifani bergan</p>
                  <p className="truncate text-[13.5px] font-bold">{t.creator_name || '—'}</p>
                </div>
              </div>
            </div>

            {canAct && (
              <div>
                <p className="label">Holatni o‘zgartirish</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {STATUS_ORDER.map((s) => (
                    <button key={s} disabled={busy || s === t.status} onClick={() => setStatus(s)}
                      className={`rounded-xl border px-2 py-2.5 text-[12.5px] font-semibold transition disabled:opacity-100
                        ${s === t.status
                          ? 'border-brand-500 bg-brand-600 text-white shadow-lg shadow-brand-600/20'
                          : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                      {STATUS[s].label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Fayllar */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="label !mb-0">Fayllar ({data.files.length})</p>
                {canAct && (
                  <button className="btn-ghost !px-3 !py-1.5 !text-[12.5px]" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Yuklash
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
              {data.files.length === 0 ? (
                <p className="rounded-xl border border-dashed border-ink-200 px-3 py-4 text-center text-[12.5px] text-ink-400 dark:border-white/10">
                  Hozircha fayl biriktirilmagan
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.files.map((f) => (
                    <div key={f.id} className="group flex items-center gap-3 rounded-xl border border-ink-100 p-2.5 dark:border-white/10">
                      {isImage(f.mime)
                        ? <img src={media(f.url)} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                        : <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-ink-100 text-ink-500 dark:bg-white/10"><FileText size={18} /></div>}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold">{f.original_name}</p>
                        <p className="text-[11px] text-ink-400">{fileSize(f.size)} • {f.full_name || '—'}</p>
                      </div>
                      <a href={media(f.url)} download target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10"><Download size={16} /></a>
                      {(canEdit || f.user_id === user.id) && (
                        <button onClick={() => removeFile(f.id)} className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><X size={16} /></button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Izohlar */}
            <div>
              <p className="label">Izohlar ({data.comments.length})</p>
              <div className="space-y-3">
                {data.comments.map((c) => (
                  <div key={c.id} className="flex gap-3">
                    <Avatar name={c.full_name || '—'} src={c.avatar} size="xs" />
                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-ink-50 px-3.5 py-2.5 dark:bg-white/[.04]">
                      <div className="flex items-baseline gap-2">
                        <p className="text-[13px] font-bold">{c.full_name || 'Noma’lum'}</p>
                        <span className="text-[11px] text-ink-400">{relative(c.created_at)}</span>
                      </div>
                      <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-700 dark:text-ink-200">{c.body}</p>
                    </div>
                  </div>
                ))}
                {data.comments.length === 0 && <p className="text-[12.5px] text-ink-400">Hali izoh yozilmagan.</p>}
              </div>

              {canAct && (
                <div className="mt-3 flex items-end gap-2">
                  <textarea rows={1} className="field max-h-32 resize-none py-2.5" placeholder="Izoh yozing…"
                    value={comment} onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addComment(); }} />
                  <button className="btn-primary !px-3.5" onClick={addComment} disabled={busy || !comment.trim()}><Send size={16} /></button>
                </div>
              )}
            </div>

            <p className="flex items-center gap-1.5 text-[11.5px] text-ink-400">
              <Clock size={12} /> Oxirgi o‘zgarish: {relative(t.updated_at)}
            </p>
          </div>
        )}
      </Modal>

      {edit && (
        <TaskFormModal open task={t} users={users} onClose={() => setEdit(false)}
          onSaved={(saved) => {
            // Avval darhol ko'rsatamiz, keyin to'liq qayta o'qiymiz — muddat
            // o'zgargan bo'lsa tarix ham shu zahoti yangilanishi kerak.
            setData((d) => ({ ...d, task: { ...d.task, ...saved } }));
            load();
            onChanged?.();
          }} />
      )}
      <Confirm open={del} onClose={() => setDel(false)} onConfirm={doDelete}
        title="Vazifani o‘chirish" text="Vazifa, uning izohlari va fayllari butunlay o‘chiriladi. Bu amalni qaytarib bo‘lmaydi." />
    </>
  );
}
