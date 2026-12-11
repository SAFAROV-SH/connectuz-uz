import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ListTodo, CheckCircle2, Loader, AlertTriangle, Megaphone, ShieldAlert,
  ArrowRight, Users, TrendingUp, Plus, CalendarClock, Crown,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { Avatar, Empty, Skeleton } from '../components/UI.jsx';
import { TaskCard, TaskDetailModal, TaskFormModal } from '../components/Task.jsx';
import { greeting, todayLabel, relative, fmtShort, roleLabel, assignable, STATUS, USER_STATUS } from '../lib/utils.js';

const StatCard = ({ icon: Icon, label, value, tone, hint }) => {
  const tones = {
    brand: 'from-brand-500 to-brand-700 shadow-brand-600/25',
    emerald: 'from-emerald-500 to-teal-600 shadow-emerald-600/25',
    amber: 'from-amber-500 to-orange-600 shadow-amber-600/25',
    rose: 'from-rose-500 to-pink-600 shadow-rose-600/25',
  };
  return (
    <div className="card p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className={`mb-3 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br text-white shadow-lg ${tones[tone]}`}>
        <Icon size={19} />
      </div>
      <p className="text-[26px] font-extrabold leading-none tracking-tight">{value}</p>
      <p className="mt-1.5 text-[12.5px] font-medium text-ink-500 dark:text-ink-400">{label}</p>
      {hint && <p className="mt-0.5 text-[11px] text-ink-400">{hint}</p>}
    </div>
  );
};

export default function Dashboard() {
  const { user, isAdmin, isDirector, canAssign, led } = useAuth();
  const [data, setData] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [users, setUsers] = useState([]);
  const nav = useNavigate();

  const load = () => api.get('/dashboard').then(setData).catch(() => {});
  useEffect(() => {
    load();
    // Oddiy xodim uchun ro'yxat faqat o'zidan iborat — u vazifani faqat o'ziga qo'shadi
    api.get('/users').then((u) => setUsers(assignable(u, { isAdmin, led, selfId: user?.id }))).catch(() => {});
  }, [isAdmin, led, user?.id]);
  useLiveRefresh(['tasks', 'comments', 'announcements', 'warnings', 'departments'], load);

  const s = data?.mine;
  // Kompaniya (admin) yoki bo'lim (boshliq) kesimi — bitta karta ikkalasiga xizmat qiladi
  const panel = data?.company || data?.team;
  const panelName = isAdmin ? 'Kompaniya kesimi'
    : data?.departments?.length === 1 ? data.departments[0].name
      : 'Bo‘limlarim kesimi';

  return (
    <div className="space-y-6">
      {/* Salomlashuv */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-brand-900 p-6 text-white shadow-lift sm:p-8">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="absolute -bottom-24 left-10 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium capitalize text-white/50">{greeting()} • {todayLabel()}</p>
            <h1 className="mt-1 text-[26px] font-extrabold tracking-tight sm:text-[32px]">
              Salom, {user?.full_name?.split(' ')[0]} 👋
            </h1>
            {/* `roleLabel` boshliq uchun bo'lim nomini o'zi aytadi («Marketing bo'limi boshlig'i»),
                shuning uchun yonida lavozimning o'zi ko'rsatiladi — takror bo'lmasin. */}
            <p className="mt-1.5 text-[14px] text-white/60">
              Lavozim: <span className="font-semibold text-white/90">{roleLabel(user)}</span>
              {isDirector && user?.position && (
                <span className="text-white/50"> • {user.position}</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Boshliq va admin — xodimga vazifa beradi, qolgani o'ziga qo'shadi */}
            <button onClick={() => setCreating(true)} className="btn bg-white/15 text-white backdrop-blur hover:bg-white/25">
              <Plus size={17} /> {canAssign ? 'Vazifa berish' : 'O‘zimga vazifa'}
            </button>
            <Avatar name={user?.full_name} src={user?.avatar} size="lg" className="hidden ring-4 ring-white/15 sm:block" />
          </div>
        </div>
      </section>

      {/* Statistika */}
      {!data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-32" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={ListTodo} label="Bugungi vazifalar" value={s.today} tone="brand"
            hint={s.today === 0 ? 'Bugunga ish qolmadi' : s.overdue > 0 ? `Shundan ${s.overdue} tasi kechikkan` : 'Muddati bugun yoki muddatsiz'} />
          <StatCard icon={CheckCircle2} label="Bugun bajarildi" value={s.done_today} tone="emerald"
            hint={`Jami yopilgan: ${s.done_total}`} />
          <StatCard icon={Loader} label="Jarayonda" value={s.in_progress} tone="amber"
            hint={`Ochiq vazifalar: ${s.active}`} />
          <StatCard icon={AlertTriangle} label="Kechikkan" value={s.overdue} tone="rose"
            hint={s.overdue ? 'Tezroq yopilsin' : 'Kechikish yo‘q'} />
        </div>
      )}

      {/* Admin — butun kompaniya, bo'lim boshlig'i — o'z bo'limi kesimi */}
      {panel && (
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><TrendingUp size={18} /></div>
              <div>
                <h2 className="text-[15px] font-bold tracking-tight">{panelName}</h2>
                <p className="text-[12px] text-ink-400">
                  {data.staffCount} ta xodim • {panel.active} ta ochiq / {panel.total} ta vazifa
                </p>
              </div>
            </div>
            <Link to="/xodimlar" className="btn-ghost !px-3 !py-1.5 !text-[12.5px]">
              {isAdmin ? 'Xodimlar' : 'Bo‘limim'} <ArrowRight size={14} />
            </Link>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Bugungi vazifalar', panel.today, 'text-brand-600 dark:text-brand-400'],
              ['Bugun bajarildi', panel.done_today, 'text-emerald-600 dark:text-emerald-400'],
              ['Jarayonda', panel.in_progress, 'text-amber-600 dark:text-amber-400'],
              ['Kechikkan', panel.overdue, 'text-rose-600 dark:text-rose-400'],
            ].map(([l, v, c]) => (
              <div key={l} className="rounded-2xl bg-ink-50 p-3.5 dark:bg-white/[.03]">
                <p className={`text-[22px] font-extrabold leading-none ${c}`}>{v}</p>
                <p className="mt-1 text-[12px] text-ink-500 dark:text-ink-400">{l}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {data.staff.map((st) => {
              const total = st.active + st.done;
              const pct = total ? Math.round((st.done / total) * 100) : 0;
              return (
                <button key={st.id} onClick={() => nav(`/xodimlar/${st.id}`)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-ink-100 p-3 text-left transition hover:border-brand-200 hover:bg-brand-50/40 dark:border-white/10 dark:hover:border-brand-500/30 dark:hover:bg-white/[.04]">
                  <Avatar name={st.full_name} src={st.avatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13.5px] font-bold">{st.full_name}</p>
                      {st.is_director && <Crown size={12} className="shrink-0 text-violet-500" />}
                      {st.overdue > 0 && <span className="chip bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">{st.overdue} kechikkan</span>}
                    </div>
                    <p className="truncate text-[12px] text-ink-400">
                      {st.position || '—'}{st.department_names ? ` • ${st.department_names}` : ''}
                    </p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[15px] font-extrabold leading-none">{st.active}</p>
                    <p className="text-[11px] text-ink-400">aktiv</p>
                  </div>
                </button>
              );
            })}
            {data.staff.length === 0 && (
              <Empty icon={Users} title={isAdmin ? 'Xodimlar yo‘q' : 'Bo‘limda a’zo yo‘q'}
                text={isAdmin ? 'Birinchi xodimni qo‘shing.' : 'Bo‘limga a’zo biriktirishni admindan so‘rang.'} />
            )}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Bugungi vazifalar */}
        <section className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"><CalendarClock size={18} /></div>
              <div>
                <h2 className="text-[15px] font-bold tracking-tight">Bugungi vazifalarim</h2>
                <p className="text-[12px] text-ink-400">
                  {data ? `${data.myTasks.length} ta • muddati bugun, muddatsiz yoki kechikkan` : 'Yuklanmoqda…'}
                </p>
              </div>
            </div>
            <Link to="/vazifalar" className="btn-ghost !px-3 !py-1.5 !text-[12.5px]">Barchasi <ArrowRight size={14} /></Link>
          </div>

          {!data ? <Skeleton n={3} /> : data.myTasks.length === 0 ? (
            <div className="card"><Empty icon={CheckCircle2} title="Bugun uchun vazifa yo‘q" text="Barcha topshiriqlar yopilgan. Zo‘r ish!" /></div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.myTasks.map((t) => <TaskCard key={t.id} task={t} onOpen={() => setOpenId(t.id)} showAssignee={false} />)}
            </div>
          )}
        </section>

        {/* Yon panel */}
        <aside className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3 dark:border-white/10">
              <h2 className="flex items-center gap-2 text-[14px] font-bold"><Megaphone size={16} className="text-brand-500" /> E’lonlar</h2>
              <Link to="/elonlar" className="text-[12px] font-semibold text-brand-600 hover:underline dark:text-brand-400">Hammasi</Link>
            </div>
            <div className="divide-y divide-ink-100 dark:divide-white/10">
              {data?.announcements?.length ? data.announcements.map((a) => (
                <Link key={a.id} to="/elonlar" className="block px-4 py-3 transition hover:bg-ink-50 dark:hover:bg-white/[.03]">
                  <div className="flex items-start gap-2">
                    {a.important === 1 && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-bold">{a.title}</p>
                      <p className="line-clamp-2 text-[12.5px] leading-snug text-ink-500 dark:text-ink-400">{a.body}</p>
                      <p className="mt-1 text-[11px] text-ink-400">
                        {relative(a.created_at)}
                        {a.department_name && <span className="text-violet-500"> • {a.department_name}</span>}
                      </p>
                    </div>
                  </div>
                </Link>
              )) : <p className="px-4 py-6 text-center text-[12.5px] text-ink-400">E’lonlar yo‘q</p>}
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3 dark:border-white/10">
              <h2 className="flex items-center gap-2 text-[14px] font-bold"><ShieldAlert size={16} className="text-rose-500" /> Ogohlantirishlar</h2>
              <Link to="/ogohlantirishlar" className="text-[12px] font-semibold text-brand-600 hover:underline dark:text-brand-400">Hammasi</Link>
            </div>
            <div className="divide-y divide-ink-100 dark:divide-white/10">
              {data?.warnings?.length ? data.warnings.map((w) => (
                <div key={w.id} className="px-4 py-3">
                  <p className="text-[13.5px] font-bold text-rose-600 dark:text-rose-400">{w.reason}</p>
                  {w.note && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-500 dark:text-ink-400">{w.note}</p>}
                  <p className="mt-1 text-[11px] text-ink-400">{fmtShort(w.warn_date)} • {w.admin_name || 'Admin'}</p>
                </div>
              )) : (
                <div className="px-4 py-6 text-center">
                  <p className="text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400">Ogohlantirish yo‘q 👏</p>
                  <p className="mt-0.5 text-[11.5px] text-ink-400">Shu ruhda davom eting</p>
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {openId && <TaskDetailModal taskId={openId} users={users} onClose={() => setOpenId(null)} onChanged={load} />}
      {creating && <TaskFormModal open onClose={() => setCreating(false)} users={users} onSaved={load} />}
    </div>
  );
}
