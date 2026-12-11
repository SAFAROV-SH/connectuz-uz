import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Pencil, ShieldAlert, Trash2, Phone, Mail, CalendarDays, Clock,
  CheckSquare, ListChecks, Camera, Loader2, Plus, Briefcase, Building2, Crown,
  UserX, RotateCcw,
} from 'lucide-react';
import { api, getToken, BASE } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { Avatar, Empty, Loading, Confirm } from '../components/UI.jsx';
import { DutyList } from '../components/Duties.jsx';
import { EmployeeFormModal, WarningFormModal } from '../components/Employee.jsx';
import { WARN_LIMIT } from '../components/Discipline.jsx';
import { TaskCard, TaskDetailModal, TaskFormModal } from '../components/Task.jsx';
import { USER_STATUS, fmtShort, fmtTime, STATUS_ORDER, STATUS, assignable, deptsOf, ledLabel, ledIdsOf } from '../lib/utils.js';

export default function EmployeeDetail() {
  const { id } = useParams();
  const { user: me, isAdmin, isDirector, canAssign, led, setUser } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('tasks');
  const [edit, setEdit] = useState(false);
  const [warn, setWarn] = useState(false);
  const [del, setDel] = useState(false);
  const [openTask, setOpenTask] = useState(null);
  const [assign, setAssign] = useState(false);
  const [users, setUsers] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const load = () => api.get(`/users/${id}`).then(setData).catch((e) => { toast.error(e.message); nav('/xodimlar'); });
  useEffect(() => { setData(null); load(); }, [id]);
  useEffect(() => {
    if (canAssign) api.get('/users').then((u) => setUsers(assignable(u, { isAdmin, led }))).catch(() => {});
  }, [canAssign, isAdmin, led]);

  if (!data) return <Loading />;
  const u = data.user;
  // Boshqa xodim kartasi: faqat ochiq ma'lumotlar ko'rsatiladi
  if (data.limited) return <PublicCard u={u} onBack={() => nav(-1)} />;
  const st = USER_STATUS[u.status] || USER_STATUS.faol;
  const isMe = me?.id === u.id;
  const canPhoto = isAdmin || isMe;
  // Bo'lim boshlig'i a'zosiga vazifa va ogohlantirish beradi — tahrirlash va o'chirish emas.
  // Serverdagi `managed` shu huquqni tasdiqlaydi.
  const manages = isAdmin || (isDirector && data.managed && !isMe);

  const uploadAvatar = async (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append('avatar', file);
    setUploading(true);
    try {
      const res = await fetch(`${BASE}/api/users/${u.id}/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
      const out = await res.json();
      if (!res.ok) throw new Error(out?.error || 'Yuklanmadi');
      setData((d) => ({ ...d, user: { ...d.user, avatar: out.avatar } }));
      if (isMe) setUser((x) => ({ ...x, avatar: out.avatar }));
      toast.success('Rasm yangilandi');
    } catch (e) { toast.error(e.message); } finally { setUploading(false); }
  };

  /**
   * Ishdan bo'shatilgan xodimni ishga qaytarish — hisobi «faol» ga o'tadi va
   * chetlashtirish belgisi olib tashlanadi (server `PUT /users/:id` da hal qiladi).
   * Ogohlantirishlar tarixi esa o'chmaydi.
   */
  const restore = async () => {
    setRestoring(true);
    try {
      await api.put(`/users/${u.id}`, { status: 'faol' });
      toast.success('Xodim ishga qaytarildi — tizimga kira oladi');
      load();
    } catch (e) { toast.error(e.message); } finally { setRestoring(false); }
  };

  const doDelete = async () => {
    try { await api.del(`/users/${u.id}`); toast.success('Xodim o‘chirildi'); nav('/xodimlar'); }
    catch (e) { toast.error(e.message); }
  };

  const active = data.tasks.filter((t) => t.status !== 'bajarildi');
  const done = data.tasks.filter((t) => t.status === 'bajarildi');
  const byStatus = STATUS_ORDER.map((s) => ({ s, n: data.tasks.filter((t) => t.status === s).length }));

  return (
    <div className="space-y-5">
      <button onClick={() => nav('/xodimlar')} className="btn-ghost !px-3 !py-1.5 !text-[13px]">
        <ArrowLeft size={15} /> {isDirector && !isAdmin ? 'Bo‘limim' : 'Xodimlar'}
      </button>

      {/* Ishdan bo'shatilgan xodim — hisobi bloklangan, buni yashirib bo'lmaydi */}
      {u.dismissed_at && (
        <section className="card overflow-hidden border-2 border-rose-600">
          <div className="flex flex-wrap items-center gap-3 bg-rose-50 p-4 dark:bg-rose-950/40 sm:p-5">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose-600 to-red-900 text-white shadow-lg">
              <UserX size={24} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black uppercase tracking-[.16em] text-rose-500">Hisob bloklangan</p>
              <p className="text-[17px] font-black tracking-tight text-rose-700 dark:text-rose-300">
                Ishdan bo‘shatilgan — tizimga kira olmaydi
              </p>
              <p className="mt-0.5 text-[12.5px] font-semibold text-rose-600/80 dark:text-rose-300/70">
                Bir oyda {WARN_LIMIT} tadan ortiq ogohlantirish · qaror {fmtShort(u.dismissed_at)}
              </p>
            </div>
            {isAdmin && (
              <button className="btn bg-emerald-600 !py-2.5 !text-[13px] text-white hover:bg-emerald-700"
                onClick={restore} disabled={restoring}>
                {restoring ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Ishga qaytarish
              </button>
            )}
          </div>
        </section>
      )}

      {/* Profil kartasi */}
      <section className="card overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-brand-600 via-brand-700 to-indigo-700" />
        <div className="px-5 pb-5">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="relative">
                <Avatar name={u.full_name} src={u.avatar} size="xl" className="ring-4 ring-white dark:ring-ink-900" />
                {canPhoto && (
                  <label className="absolute -bottom-1 -right-1 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-brand-600 text-white shadow-lg transition hover:bg-brand-700">
                    {uploading ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                    <input type="file" accept="image/*" hidden onChange={(e) => uploadAvatar(e.target.files[0])} />
                  </label>
                )}
              </div>
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[22px] font-extrabold tracking-tight">{u.full_name}</h1>
                  <span className={`chip ${st.chip}`}>{st.label}</span>
                  {u.role === 'admin' && <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">Administrator</span>}
                  {/* Boshliq bo'lsa — QAYSI bo'lim boshlig'i ekani yozib qo'yiladi */}
                  {u.is_director && (
                    <span className="chip bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                      <Crown size={11} /> {ledLabel(u) ? `${ledLabel(u)} boshlig‘i` : 'Bo‘lim boshlig‘i'}
                    </span>
                  )}
                </div>
                <p className="flex flex-wrap items-center gap-x-2 text-[13.5px] font-medium text-ink-500 dark:text-ink-400">
                  {u.position || 'Lavozim ko‘rsatilmagan'}
                  {/* A'zo bo'lgan bo'limlar; rahbarlik qiladigani toj bilan ajratiladi */}
                  {deptsOf(u).map((d) => {
                    const leads = ledIdsOf(u).includes(Number(d.id));
                    return (
                      <span key={d.id}
                        title={leads ? `${d.name} boshlig‘i` : `${d.name} a’zosi`}
                        className={`flex items-center gap-1 ${leads
                          ? 'font-bold text-violet-600 dark:text-violet-400'
                          : 'text-brand-600 dark:text-brand-400'}`}>
                        {leads ? <Crown size={12} /> : <Building2 size={12} />}{d.name}
                      </span>
                    );
                  })}
                </p>
              </div>
            </div>
            {manages && (
              <div className="flex flex-wrap gap-2">
                {/* Tahrirlash va o'chirish — faqat admin. Boshliq ma'lumotga tegmaydi. */}
                {isAdmin && <button className="btn-outline !py-2 !text-[13px]" onClick={() => setEdit(true)}><Pencil size={15} /> Tahrirlash</button>}
                <button className="btn-outline !py-2 !text-[13px]" onClick={() => setAssign(true)}><Plus size={15} /> Vazifa berish</button>
                {/* Ogohlantirish — faqat admin: u ishdan bo'shatishga olib keladi */}
                {isAdmin && (
                  <button className="btn bg-rose-600 !py-2 !text-[13px] text-white hover:bg-rose-700" onClick={() => setWarn(true)}>
                    <ShieldAlert size={15} /> Ogohlantirish
                  </button>
                )}
                {isAdmin && !isMe && <button className="btn-danger !py-2 !text-[13px]" onClick={() => setDel(true)}><Trash2 size={15} /></button>}
              </div>
            )}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [CalendarDays, 'Ish boshlagan sana', fmtShort(u.start_date)],
              [Clock, 'Ish vaqti', `${fmtTime(u.work_from)} – ${fmtTime(u.work_to)}`],
              [Phone, 'Telefon', u.phone || '—'],
              // Login va email faqat o'ziga va adminga keladi — boshliqda bu maydonlar bo'sh
              ...(u.username || u.email ? [[Mail, 'Login / Email', u.email || u.username]] : []),
            ].map(([Icon, label, value]) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3 dark:bg-white/[.03]">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm dark:bg-white/10 dark:text-brand-300"><Icon size={16} /></div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</p>
                  <p className="truncate text-[13.5px] font-bold">{value}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Statistika */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {byStatus.map(({ s, n }) => (
              <div key={s} className="card p-3.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${STATUS[s].dot}`} />
                  <p className="text-[12px] font-medium text-ink-500 dark:text-ink-400">{STATUS[s].label}</p>
                </div>
                <p className="mt-1.5 text-[24px] font-extrabold leading-none">{n}</p>
              </div>
            ))}
          </div>

          {/* Tablar */}
          <section className="card overflow-hidden">
            <div className="flex gap-1 border-b border-ink-100 px-3 pt-3 dark:border-white/10">
              {[['tasks', `Aktiv vazifalar (${active.length})`, ListChecks], ['done', `Bajarilgan (${done.length})`, CheckSquare], ['warnings', `Ogohlantirishlar (${data.warnings.length})`, ShieldAlert]].map(([k, l, Icon]) => (
                <button key={k} onClick={() => setTab(k)}
                  className={`flex items-center gap-2 rounded-t-xl px-3.5 py-2.5 text-[13px] font-semibold transition
                    ${tab === k ? 'bg-ink-50 text-brand-600 dark:bg-white/5 dark:text-brand-400' : 'text-ink-400 hover:text-ink-700 dark:hover:text-ink-200'}`}>
                  <Icon size={15} /> <span className="hidden sm:inline">{l}</span><span className="sm:hidden">{l.split(' ')[0]}</span>
                </button>
              ))}
            </div>
            <div className="p-4">
              {tab === 'warnings' ? (
                data.warnings.length === 0 ? <Empty icon={ShieldAlert} title="Ogohlantirish yo‘q" text="Bu xodimga hech qanday ogohlantirish berilmagan." /> : (
                  <div className="space-y-3">
                    {data.warnings.map((w) => (
                      <div key={w.id} className="rounded-2xl border border-rose-100 bg-rose-50/50 p-4 dark:border-rose-500/20 dark:bg-rose-500/5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[14px] font-bold text-rose-700 dark:text-rose-300">{w.reason}</p>
                          <span className="shrink-0 text-[11.5px] font-semibold text-ink-400">{fmtShort(w.warn_date)}</span>
                        </div>
                        {w.note && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600 dark:text-ink-300">{w.note}</p>}
                        <p className="mt-2 text-[11.5px] text-ink-400">Bergan: {w.admin_name || 'Administrator'}</p>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                (() => {
                  const arr = tab === 'tasks' ? active : done;
                  return arr.length === 0
                    ? <Empty icon={ListChecks} title={tab === 'tasks' ? 'Aktiv vazifa yo‘q' : 'Bajarilgan vazifa yo‘q'} />
                    : <div className="grid gap-3 sm:grid-cols-2">{arr.map((t) => <TaskCard key={t.id} task={t} showAssignee={false} onOpen={() => setOpenTask(t.id)} />)}</div>;
                })()
              )}
            </div>
          </section>
        </div>

        {/* Asosiy vazifalari */}
        <aside>
          <section className="card p-5">
            <h2 className="mb-3 text-[15px] font-bold tracking-tight">Majburiyatlari</h2>
            <DutyList items={u.duties} empty="Kiritilmagan." />
          </section>
        </aside>
      </div>

      <EmployeeFormModal open={edit} employee={u} onClose={() => setEdit(false)} onSaved={load} />
      <WarningFormModal open={warn} user={u} onClose={() => setWarn(false)} onSaved={load} />
      {assign && <TaskFormModal open users={users} defaultAssignee={u.id} onClose={() => setAssign(false)} onSaved={load} task={null} />}
      {openTask && <TaskDetailModal taskId={openTask} users={users} onClose={() => setOpenTask(null)} onChanged={load} />}
      <Confirm open={del} onClose={() => setDel(false)} onConfirm={doDelete} title="Xodimni o‘chirish"
        text="Xodim va uning ogohlantirishlari o‘chiriladi. Vazifalari saqlanadi, lekin mas’ulsiz qoladi." />
    </div>
  );
}

/** Hamkasb kartasi — ism, lavozim, rasm, ish boshlagan sana, ish vaqti va telefon */
function PublicCard({ u, onBack }) {
  return (
    <div className="space-y-5">
      <button onClick={onBack} className="btn-ghost !px-3 !py-1.5 !text-[13px]"><ArrowLeft size={15} /> Orqaga</button>

      <section className="card overflow-hidden">
        <div className="h-24 bg-gradient-to-r from-brand-600 via-brand-700 to-indigo-700" />
        <div className="px-5 pb-6">
          <div className="-mt-12 flex flex-wrap items-end gap-4">
            <Avatar name={u.full_name} src={u.avatar} size="xl" className="ring-4 ring-white dark:ring-ink-900" />
            <div className="pb-1">
              <h1 className="text-[22px] font-extrabold tracking-tight">{u.full_name}</h1>
              <p className="text-[13.5px] font-medium text-ink-500 dark:text-ink-400">
                <Briefcase size={12} className="mr-1 inline" />{u.position || 'Lavozim ko‘rsatilmagan'}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              [CalendarDays, 'Ish boshlagan sana', fmtShort(u.start_date)],
              [Clock, 'Ish vaqti', `${fmtTime(u.work_from)} – ${fmtTime(u.work_to)}`],
              [Phone, 'Telefon', u.phone || '—'],
            ].map(([Icon, label, value]) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3.5 dark:bg-white/[.03]">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm dark:bg-white/10 dark:text-brand-300"><Icon size={16} /></div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</p>
                  <p className="truncate text-[13.5px] font-bold">{value}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-5 text-[12px] text-ink-400">
            Hamkasbning vazifalari, maoshi va boshqa shaxsiy ma’lumotlari yopiq.
          </p>
        </div>
      </section>
    </div>
  );
}
