import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, ShieldAlert, ShieldCheck, Trash2, Search, X, ListChecks, Pencil,
  Briefcase, Loader2, Users,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Empty, Skeleton, Confirm, Modal, Field } from '../components/UI.jsx';
import { WarningFormModal } from '../components/Employee.jsx';
import { DisciplineCard } from '../components/Discipline.jsx';
import { DutyList, DutyEditor, toDuty } from '../components/Duties.jsx';
import { fmtDate, relative, inLed } from '../lib/utils.js';

const TAB_KEY = 'cm-warn-tab';

/* ————————————————— Majburiyatlar ————————————————— */

/** Xodim o'z majburiyatlarini shu ko'rinishda ko'radi */
function MyDuties({ me }) {
  const duties = me?.duties || [];
  return (
    <div className="space-y-4">
      <section className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
          <Avatar name={me?.full_name} src={me?.avatar} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold tracking-tight">{me?.full_name}</p>
            <p className="truncate text-[12.5px] text-ink-500 dark:text-ink-400">
              <Briefcase size={11} className="mr-1 inline" />{me?.position || 'Lavozim ko‘rsatilmagan'}
            </p>
          </div>
          <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {duties.length} ta majburiyat
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {duties.length === 0 ? (
            <Empty icon={ListChecks} title="Majburiyatlar biriktirilmagan"
              text="Lavozimingiz bo‘yicha majburiyatlarni administrator belgilaydi. Unga murojaat qiling." />
          ) : <DutyList items={duties} />}
        </div>
      </section>

      {duties.length > 0 && (
        <p className="flex items-start gap-2 px-1 text-[12px] leading-relaxed text-ink-400">
          <ShieldAlert size={14} className="mt-0.5 shrink-0" />
          Majburiyatlar lavozimingiz bo‘yicha doimiy talablar. Ularning bajarilmasligi
          ogohlantirishga sabab bo‘lishi mumkin. Ro‘yxatni faqat administrator o‘zgartiradi.
        </p>
      )}
    </div>
  );
}

/** Admin uchun majburiyat tahrirlash oynasi */
function DutiesModal({ user, onClose, onSaved }) {
  const toast = useToast();
  const [rows, setRows] = useState(() => (user.duties || []).map(toDuty));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      // Nomi bo'sh qatorlar saqlanmaydi (serverda ham shu qoida takrorlanadi)
      const duties = rows.map(toDuty).filter((d) => d.title);
      await api.put(`/users/${user.id}`, { duties });
      toast.success('Majburiyatlar saqlandi');
      onSaved(user.id, duties);
      onClose();
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Majburiyatlar" subtitle={`${user.full_name} • ${user.position || 'lavozim ko‘rsatilmagan'}`}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy && <Loader2 size={15} className="animate-spin" />} Saqlash
        </button>
      </>}>
      <Field label="Lavozim bo‘yicha majburiyatlar">
        <DutyEditor value={rows} onChange={setRows} />
      </Field>
    </Modal>
  );
}

/** Admin barcha xodimlarning majburiyatlarini shu yerdan ko'radi va tahrirlaydi */
function StaffDuties({ list, onEdit }) {
  if (!list) return <Skeleton n={3} h="h-32" />;
  if (list.length === 0) {
    return <div className="card"><Empty icon={Users} title="Xodim topilmadi" text="Qidiruvni o‘zgartirib ko‘ring." /></div>;
  }
  return (
    <div className="space-y-3">
      {list.map((u) => (
        <article key={u.id} className="card p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <Avatar name={u.full_name} src={u.avatar} size="md" />
            <div className="min-w-0 flex-1">
              <Link to={`/xodimlar/${u.id}`} className="truncate text-[15px] font-bold tracking-tight hover:text-brand-600 dark:hover:text-brand-400">
                {u.full_name}
              </Link>
              <p className="truncate text-[12.5px] text-ink-500 dark:text-ink-400">{u.position || 'Lavozim ko‘rsatilmagan'}</p>
            </div>
            <span className={`chip shrink-0 ${u.duties?.length
              ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'}`}>
              {u.duties?.length || 0} ta
            </span>
            {/* `onEdit` yo'q bo'lsa — faqat ko'rish (bo'lim boshlig'i majburiyatni tahrirlamaydi) */}
            {onEdit && (
              <button onClick={() => onEdit(u)} title="Tahrirlash"
                className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/10">
                <Pencil size={16} />
              </button>
            )}
          </div>

          <div className="mt-3.5 border-t border-ink-100 pt-3.5 dark:border-white/10">
            {u.duties?.length ? <DutyList items={u.duties} /> : onEdit ? (
              <button onClick={() => onEdit(u)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-ink-200 py-3 text-[12.5px] font-semibold text-ink-400 transition hover:border-brand-300 hover:text-brand-600 dark:border-white/10">
                <Plus size={15} /> Majburiyat biriktirish
              </button>
            ) : (
              <p className="py-2 text-center text-[12.5px] text-ink-400">Majburiyatlar biriktirilmagan.</p>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

/* ————————————————— Sahifa ————————————————— */

export default function Warnings() {
  const { isAdmin, isDirector, canAssign, led, user, setUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState(() => (localStorage.getItem(TAB_KEY) === 'duties' ? 'duties' : 'warnings'));
  const [list, setList] = useState(null);
  const [users, setUsers] = useState(null);
  const [me, setMe] = useState(user);
  const [open, setOpen] = useState(false);
  const [editDuties, setEditDuties] = useState(null);
  const [del, setDel] = useState(null);
  const [q, setQ] = useState('');
  const [discipline, setDiscipline] = useState(null);

  const loadWarnings = () => api.get('/warnings').then(setList).catch((e) => toast.error(e.message));
  // Xodim o'z holatini sahifa boshida ko'radi: shu oyda nechta, chegaragacha nechta qoldi
  const loadDiscipline = () => api.get('/warnings/alert').then(setDiscipline).catch(() => {});
  // Admin — barcha xodim, bo'lim boshlig'i — faqat o'z bo'limi a'zolari (o'zi ro'yxatda yo'q)
  const loadUsers = () => api.get('/users')
    .then((u) => setUsers(u.filter((x) => x.role !== 'admin'
      && (isAdmin || (inLed(x, led) && x.id !== user?.id)))))
    .catch(() => setUsers([]));
  // Xodimning majburiyatlarini admin o'zgartirgan bo'lishi mumkin — har safar yangisini olamiz
  const loadMe = () => api.get('/auth/me').then(({ user: u }) => { setMe(u); setUser(u); }).catch(() => {});

  useEffect(() => { loadWarnings(); if (canAssign) loadUsers(); loadMe(); if (!isAdmin) loadDiscipline(); }, [canAssign, isAdmin]);
  useEffect(() => { localStorage.setItem(TAB_KEY, tab); }, [tab]);

  useLiveRefresh(['warnings'], () => { loadWarnings(); if (!isAdmin) loadDiscipline(); }, !open);
  useLiveRefresh(['users', 'departments'], () => { if (canAssign) loadUsers(); loadMe(); }, !editDuties);

  const filtered = useMemo(() => {
    if (!list) return [];
    const n = q.trim().toLowerCase();
    return n ? list.filter((w) => `${w.full_name} ${w.reason} ${w.note || ''}`.toLowerCase().includes(n)) : list;
  }, [list, q]);

  const staff = useMemo(() => {
    if (!users) return null;
    const n = q.trim().toLowerCase();
    return n ? users.filter((u) => `${u.full_name} ${u.position || ''}`.toLowerCase().includes(n)) : users;
  }, [users, q]);

  const remove = async () => {
    try {
      const res = await api.del(`/warnings/${del.id}`);
      setList((l) => l.filter((w) => w.id !== del.id));
      setDel(null);
      // Chegaradan tushgan bo'lsa xodim ishga qaytariladi — buni aytib qo'yamiz
      toast.success(res?.restored ? 'O‘chirildi — xodim ishga qaytarildi' : 'O‘chirildi');
    } catch (e) { toast.error(e.message); }
  };

  const dutiesSaved = (id, duties) => setUsers((u) => u?.map((x) => (x.id === id ? { ...x, duties } : x)));

  const dutiesCount = canAssign ? (users?.length ?? 0) : (me?.duties?.length ?? 0);
  const TABS = [
    { id: 'warnings', label: 'Ogohlantirishlar', icon: ShieldAlert, count: list?.length ?? 0 },
    { id: 'duties', label: 'Majburiyatlar', icon: ListChecks, count: dutiesCount },
  ];

  // Tab almashganda qidiruv ikkala ro'yxatga ham tegishli — tozalab qo'yamiz.
  // Qidiruv faqat adminda: xodim o'zining ro'yxatini ko'radi, unda qidiradigan narsa yo'q.
  const switchTab = (id) => { setTab(id); setQ(''); };

  return (
    <div>
      <PageHeader title={tab === 'duties' ? 'Majburiyatlar' : 'Ogohlantirishlar'}
        subtitle={tab === 'duties'
          ? (isAdmin ? 'Har bir xodimning lavozim majburiyatlari' : 'Lavozimingiz bo‘yicha doimiy talablar')
          : (isAdmin ? 'Rasmiy ogohlantirishlar — bir oyda 3 tadan ortig‘i jamoa bilan xayirlashishga olib keladi'
            : isDirector ? 'Bo‘limingiz xodimlariga berilgan ogohlantirishlar (faqat admin beradi)'
              : 'Sizga berilgan ogohlantirishlar')}>
        {/* Ogohlantirish — faqat admin qo'lida: u ishdan bo'shatishga olib keladi */}
        {isAdmin && tab === 'warnings' && (
          <button className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={() => setOpen(true)}>
            <Plus size={17} /> Ogohlantirish berish
          </button>
        )}
      </PageHeader>

      {/* Bo'limlar */}
      <div className="mb-4 flex gap-1.5 rounded-2xl bg-ink-100 p-1 dark:bg-white/5">
        {TABS.map(({ id, label, icon: Icon, count }) => (
          <button key={id} onClick={() => switchTab(id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition
              ${tab === id
                ? 'bg-white text-ink-900 shadow-sm dark:bg-ink-800 dark:text-white'
                : 'text-ink-500 hover:text-ink-700 dark:text-ink-400 dark:hover:text-ink-200'}`}>
            <Icon size={16} className={tab === id ? (id === 'warnings' ? 'text-rose-500' : 'text-brand-500') : ''} />
            <span className="truncate">{label}</span>
            <span className={`rounded-md px-1.5 text-[11px] font-bold
              ${tab === id ? 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300' : 'bg-white/60 text-ink-400 dark:bg-white/5'}`}>
              {count}
            </span>
          </button>
        ))}
      </div>

      {canAssign && (
        <div className="relative mb-4">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <input className="field pl-10" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={tab === 'duties' ? 'Xodim yoki lavozim bo‘yicha qidirish…' : 'Xodim yoki sabab bo‘yicha qidirish…'} />
          {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"><X size={15} /></button>}
        </div>
      )}

      {tab === 'warnings' && !isAdmin && <DisciplineCard data={discipline} />}

      {tab === 'duties' ? (
        // Boshliq a'zolarining majburiyatlarini ko'radi, lekin tahrirlay olmaydi —
        // `onEdit` berilmasa qalam tugmasi chiqmaydi.
        canAssign ? <StaffDuties list={staff} onEdit={isAdmin ? setEditDuties : null} /> : <MyDuties me={me} />
      ) : !list ? <Skeleton n={3} h="h-28" /> : filtered.length === 0 ? (
        <div className="card">
          <Empty icon={ShieldCheck} title={canAssign ? 'Ogohlantirishlar yo‘q' : 'Sizda ogohlantirish yo‘q 👏'}
            text={isAdmin ? 'Hozircha hech kimga ogohlantirish berilmagan.'
              : isDirector ? 'Bo‘limingizda ogohlantirish berilmagan.' : 'Ishni shu ruhda davom ettiring.'} />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((w) => (
            <article key={w.id} className="card border-l-4 border-l-rose-500 p-4">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
                  <ShieldAlert size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold tracking-tight text-rose-700 dark:text-rose-300">{w.reason}</h3>
                    <span className="text-[12px] font-semibold text-ink-400">{fmtDate(w.warn_date)}</span>
                  </div>
                  {w.note && <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-600 dark:text-ink-300">{w.note}</p>}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2.5 dark:border-white/10">
                    {canAssign && w.user_id !== user?.id ? (
                      <Link to={`/xodimlar/${w.user_id}`} className="flex items-center gap-2 rounded-lg px-1 py-0.5 transition hover:bg-ink-50 dark:hover:bg-white/5">
                        <Avatar name={w.full_name} src={w.avatar} size="xs" />
                        <span className="text-[12.5px] font-semibold">{w.full_name}</span>
                        <span className="text-[11.5px] text-ink-400">{w.department_names || w.position}</span>
                      </Link>
                    ) : (
                      <span className="text-[12px] text-ink-400">Bergan: {w.admin_name || 'Administrator'}</span>
                    )}
                    <div className="flex items-center gap-2">
                      <span className="text-[11.5px] text-ink-400">{relative(w.created_at)}</span>
                      {/* Admin istalganini, boshliq faqat o'zi berganini o'chiradi (`can_delete` serverdan) */}
                      {w.can_delete && (
                        <button onClick={() => setDel(w)} className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <WarningFormModal open={open} users={users || []} onClose={() => setOpen(false)} onSaved={loadWarnings} />
      {editDuties && <DutiesModal user={editDuties} onClose={() => setEditDuties(null)} onSaved={dutiesSaved} />}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove}
        title="Ogohlantirishni o‘chirish"
        text="Ogohlantirish butunlay o‘chiriladi. Agar xodim shu ogohlantirish sababli jamoadan chiqarilgan bo‘lsa va endi chegaradan tushsa — hisobi qayta ochiladi." />
    </div>
  );
}
