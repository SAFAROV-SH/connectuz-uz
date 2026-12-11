import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Users, ChevronRight, Briefcase, ShieldAlert, X, Building2, Crown, UserX } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Empty, Skeleton } from '../components/UI.jsx';
import { EmployeeFormModal } from '../components/Employee.jsx';
import TeamDirectory from '../components/Team.jsx';
import { WARN_LIMIT } from '../components/Discipline.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { USER_STATUS, inLed, deptLabel, ledLabel } from '../lib/utils.js';

export default function Employees() {
  const { isAdmin, isDirector, led } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);

  const load = () => api.get('/users').then(setList).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []);
  useLiveRefresh(['users', 'tasks', 'departments'], load, isAdmin || isDirector);

  const filtered = useMemo(() => {
    if (!list) return [];
    // Bo'lim boshlig'i o'zi boshqara oladigan a'zolarni ko'radi — admin a'zo bunga kirmaydi
    const base = isAdmin ? list : list.filter((u) => u.role !== 'admin' && inLed(u, led));
    const n = q.trim().toLowerCase();
    return n
      ? base.filter((u) => `${u.full_name} ${u.position || ''} ${u.username || ''}`.toLowerCase().includes(n))
      : base;
  }, [list, q, isAdmin, led]);

  // Oddiy xodim uchun bu sahifa — jamoa ro'yxati (ochiq ma'lumotlar bilan)
  if (!isAdmin && !isDirector) return (
    <div>
      <PageHeader title="Jamoa" subtitle="Hamkasblar ro‘yxati" />
      <TeamDirectory />
    </div>
  );

  return (
    <div>
      <PageHeader
        title={isDirector ? 'Bo‘limim' : 'Xodimlar'}
        subtitle={!list ? 'Yuklanmoqda…'
          : isDirector ? `${filtered.length} ta a’zo • vazifa va ogohlantirish bera olasiz`
            : `${filtered.length} ta xodim ro‘yxatda`}>
        {isAdmin && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={17} /> Yangi xodim</button>}
      </PageHeader>

      {isDirector && (
        <div className="card mb-4 flex items-start gap-3 p-3.5">
          <Crown size={17} className="mt-0.5 shrink-0 text-violet-500" />
          <p className="text-[12.5px] leading-relaxed text-ink-500 dark:text-ink-400">
            Siz shu xodimlarga <b>vazifa, muddat va ogohlantirish</b> bera olasiz. Ularning
            maoshi, logini va shaxsiy ma’lumotlari sizga ko‘rinmaydi — bu admin ixtiyorida.
          </p>
        </div>
      )}

      <div className="relative mb-4">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
        <input className="field pl-10" placeholder="Ism yoki lavozim bo‘yicha qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"><X size={15} /></button>}
      </div>

      {!list ? <Skeleton n={4} h="h-24" /> : filtered.length === 0 ? (
        <div className="card">
          <Empty icon={Users} title={isDirector ? 'Bo‘limingizda xodim yo‘q' : 'Xodim topilmadi'}
            text={isDirector ? 'Bo‘limga a’zo biriktirishni admindan so‘rang.' : 'Qidiruvni o‘zgartiring yoki yangi xodim qo‘shing.'} />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((u) => {
            const st = USER_STATUS[u.status] || USER_STATUS.faol;
            return (
              <button key={u.id} onClick={() => nav(`/xodimlar/${u.id}`)}
                className="card group p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift">
                <div className="flex items-center gap-3">
                  <Avatar name={u.full_name} src={u.avatar} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[15px] font-bold tracking-tight">{u.full_name}</p>
                      {u.role === 'admin' && <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">Admin</span>}
                      {u.is_director && (
                        <Crown size={13} className="shrink-0 text-violet-500"
                          title={ledLabel(u) ? `${ledLabel(u)} boshlig‘i` : 'Bo‘lim boshlig‘i'} />
                      )}
                    </div>
                    <p className="truncate text-[12.5px] text-ink-500 dark:text-ink-400">
                      <Briefcase size={11} className="mr-1 inline" />{u.position || 'Lavozim ko‘rsatilmagan'}
                    </p>
                  </div>
                  <ChevronRight size={17} className="shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                  {/* Boshliqning qaysi bo'limga mas'ul ekani ro'yxatdayoq ko'rinadi */}
                  {u.is_director && ledLabel(u) && (
                    <span className="chip bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                      <Crown size={11} />{ledLabel(u)} boshlig‘i
                    </span>
                  )}
                  {u.dismissed_at ? (
                    <span className="chip bg-rose-600 text-white">
                      <UserX size={11} /> Ishdan bo‘shatilgan
                    </span>
                  ) : (
                    <span className={`chip ${st.chip}`}>{st.label}</span>
                  )}
                  {isAdmin && u.role !== 'admin' && (
                    <span className={`chip ${deptLabel(u)
                      ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                      : 'bg-ink-100 text-ink-500 dark:bg-white/10 dark:text-ink-400'}`}>
                      <Building2 size={11} />{deptLabel(u) || 'Bo‘limsiz'}
                    </span>
                  )}
                  <span className="chip bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300">{u.active_tasks} aktiv</span>
                  <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{u.done_tasks} bajarildi</span>
                  {u.overdue_tasks > 0 && <span className="chip bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">{u.overdue_tasks} kechikkan</span>}
                  {u.warnings_count > 0 && (
                    // Shu oydagi soni chegaraga yetgan bo'lsa qizil: yana bittasi — ishdan bo'shatish
                    <span className={`chip ${u.month_warnings >= WARN_LIMIT
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'}`}
                      title={`Shu oyda ${u.month_warnings || 0} ta · jami ${u.warnings_count} ta`}>
                      <ShieldAlert size={11} />{u.month_warnings || 0}/{WARN_LIMIT}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <EmployeeFormModal open={creating} onClose={() => setCreating(false)} onSaved={load} />
    </div>
  );
}
