import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Search, SlidersHorizontal, LayoutGrid, List, X, ClipboardList, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Empty, Skeleton } from '../components/UI.jsx';
import { TaskCard, TaskDetailModal, TaskFormModal } from '../components/Task.jsx';
import { STATUS, STATUS_ORDER, PRIORITY, deadlineInfo, assignable } from '../lib/utils.js';

export default function Tasks() {
  const { user, isAdmin, canAssign, led } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();

  const [tasks, setTasks] = useState(null);
  const [users, setUsers] = useState([]);
  const [q, setQ] = useState('');
  const [assignee, setAssignee] = useState(sp.get('xodim') || 'all');
  const [priority, setPriority] = useState('all');
  const [onlyOverdue, setOnlyOverdue] = useState(sp.get('kechikkan') === '1');
  const [view, setView] = useState(() => localStorage.getItem('cm-task-view') || 'board');
  const [mobileTab, setMobileTab] = useState('yangi');
  const [creating, setCreating] = useState(false);
  const [createStatus, setCreateStatus] = useState('yangi');
  const [openId, setOpenId] = useState(id ? Number(id) : null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const load = () => api.get('/tasks').then(setTasks).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, []);
  // Yangi vazifa, izoh yoki fayl qo'shilsa ro'yxat o'zi yangilanadi (sudrash paytida tegmaymiz)
  useLiveRefresh(['tasks', 'comments', 'files'], load, !drag);
  // Vazifa biriktirish ro'yxati: admin — barcha xodimlar, bo'lim boshlig'i — o'z bo'limi
  // a'zolari, oddiy xodim — faqat o'zi (u vazifani faqat o'ziga qo'sha oladi).
  useEffect(() => {
    api.get('/users')
      .then((u) => setUsers(assignable(u, { isAdmin, led, selfId: user?.id })))
      .catch(() => {});
  }, [isAdmin, led, user?.id]);
  useEffect(() => { localStorage.setItem('cm-task-view', view); }, [view]);
  useEffect(() => { if (id) setOpenId(Number(id)); }, [id]);

  const filtered = useMemo(() => {
    if (!tasks) return [];
    const needle = q.trim().toLowerCase();
    return tasks.filter((t) => {
      if (needle && !(`${t.title} ${t.description || ''} ${t.assignee_name || ''}`.toLowerCase().includes(needle))) return false;
      if (assignee !== 'all' && String(t.assignee_id) !== String(assignee)) return false;
      if (priority !== 'all' && t.priority !== priority) return false;
      if (onlyOverdue && !deadlineInfo(t.deadline, t.status === 'bajarildi').overdue) return false;
      return true;
    });
  }, [tasks, q, assignee, priority, onlyOverdue]);

  const columns = useMemo(() => {
    const map = Object.fromEntries(STATUS_ORDER.map((s) => [s, []]));
    for (const t of filtered) (map[t.status] ||= []).push(t);
    return map;
  }, [filtered]);

  const move = async (task, status) => {
    if (!task || task.status === status) return;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status } : t)));
    try {
      const saved = await api.put(`/tasks/${task.id}`, canAssign ? { ...task, status } : { status });
      setTasks((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
      toast.success(`«${task.title.slice(0, 24)}…» → ${STATUS[status].label}`);
    } catch (e) { toast.error(e.message); load(); }
  };

  const resetFilters = () => { setQ(''); setAssignee('all'); setPriority('all'); setOnlyOverdue(false); setSp({}); };
  const activeFilters = (assignee !== 'all') + (priority !== 'all') + (onlyOverdue ? 1 : 0);

  const closeDetail = () => { setOpenId(null); if (id) nav('/vazifalar', { replace: true }); };

  return (
    <div>
      <PageHeader title="Vazifalar" subtitle={tasks ? `${filtered.length} ta vazifa ko‘rsatilmoqda` : 'Yuklanmoqda…'}>
        <div className="hidden rounded-xl bg-ink-100 p-1 dark:bg-white/5 sm:flex">
          {[['board', LayoutGrid], ['list', List]].map(([v, Icon]) => (
            <button key={v} onClick={() => setView(v)}
              className={`rounded-lg p-2 transition ${view === v ? 'bg-white text-brand-600 shadow-sm dark:bg-ink-800 dark:text-brand-400' : 'text-ink-400'}`}>
              <Icon size={17} />
            </button>
          ))}
        </div>
        {/* Vazifa qo'shish hammada bor: boshliq va admin — xodimga, qolgani — o'ziga */}
        <button className="btn-primary" onClick={() => { setCreateStatus('yangi'); setCreating(true); }}>
          <Plus size={17} /> {canAssign ? 'Yangi vazifa' : 'O‘zimga vazifa'}
        </button>
      </PageHeader>

      {/* Filtrlar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <input className="field pl-10" placeholder="Vazifa qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"><X size={15} /></button>}
        </div>
        <button onClick={() => setFiltersOpen((o) => !o)}
          className={`btn-outline relative ${filtersOpen ? '!border-brand-400 !text-brand-600' : ''}`}>
          <SlidersHorizontal size={16} /> Filtr
          {activeFilters > 0 && <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">{activeFilters}</span>}
        </button>
      </div>

      {filtersOpen && (
        <div className="card mb-4 animate-fade-up p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {canAssign && (
              <div>
                <label className="label">{isAdmin ? 'Xodim' : 'Bo‘lim xodimi'}</label>
                <select className="field" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                  <option value="all">{isAdmin ? 'Barcha xodimlar' : 'Bo‘limdagi hamma'}</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="label">Prioritet</label>
              <select className="field" value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="all">Barchasi</option>
                {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div className="flex items-end gap-2">
              <button onClick={() => setOnlyOverdue((v) => !v)}
                className={`btn flex-1 ${onlyOverdue ? 'bg-rose-600 text-white' : 'btn-outline'}`}>
                <AlertTriangle size={16} /> Kechikkanlar
              </button>
              <button onClick={resetFilters} className="btn-ghost">Tozalash</button>
            </div>
          </div>
        </div>
      )}

      {!tasks ? <Skeleton n={4} h="h-28" /> : filtered.length === 0 ? (
        <div className="card">
          <Empty icon={ClipboardList} title="Vazifa topilmadi"
            text={activeFilters || q
              ? 'Filtrlarni o‘zgartirib ko‘ring.'
              : canAssign
                ? 'Birinchi vazifani yarating va xodimga biriktiring.'
                : 'Sizga hozircha vazifa berilmagan — o‘zingizga ham qo‘shishingiz mumkin.'}
            action={<button className="btn-primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> {canAssign ? 'Yangi vazifa' : 'O‘zimga vazifa'}
            </button>} />
        </div>
      ) : view === 'list' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((t) => <TaskCard key={t.id} task={t} onOpen={() => setOpenId(t.id)} />)}
        </div>
      ) : (
        <>
          {/* Mobil: holat bo'yicha tab */}
          <div className="mb-3 flex gap-1.5 overflow-x-auto no-scrollbar lg:hidden">
            {STATUS_ORDER.map((s) => (
              <button key={s} onClick={() => setMobileTab(s)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition
                  ${mobileTab === s ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/20' : 'bg-white text-ink-500 dark:bg-ink-900 dark:text-ink-400'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${mobileTab === s ? 'bg-white' : STATUS[s].dot}`} />
                {STATUS[s].label}
                <span className={`rounded-md px-1.5 text-[11px] ${mobileTab === s ? 'bg-white/20' : 'bg-ink-100 dark:bg-white/10'}`}>{columns[s].length}</span>
              </button>
            ))}
          </div>
          <div className="space-y-3 lg:hidden">
            {columns[mobileTab].length === 0
              ? <div className="card"><Empty title="Bu ustun bo‘sh" text={`«${STATUS[mobileTab].label}» holatida vazifa yo‘q.`} /></div>
              : columns[mobileTab].map((t) => <TaskCard key={t.id} task={t} onOpen={() => setOpenId(t.id)} />)}
          </div>

          {/* Desktop: Kanban */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-4">
            {STATUS_ORDER.map((s) => (
              <div key={s}
                onDragOver={(e) => { e.preventDefault(); setOver(s); }}
                onDragLeave={() => setOver((o) => (o === s ? null : o))}
                onDrop={(e) => { e.preventDefault(); move(drag, s); setDrag(null); setOver(null); }}
                className={`flex min-h-[240px] flex-col rounded-2xl border-2 border-dashed p-2.5 transition
                  ${over === s ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-500/5' : 'border-transparent bg-ink-100/50 dark:bg-white/[.02]'}`}>
                <div className="mb-3 flex items-center justify-between px-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${STATUS[s].dot}`} />
                    <h3 className="text-[13.5px] font-bold tracking-tight">{STATUS[s].label}</h3>
                    <span className="rounded-md bg-white px-1.5 text-[11px] font-bold text-ink-500 dark:bg-white/10 dark:text-ink-300">{columns[s].length}</span>
                  </div>
                  <button onClick={() => { setCreateStatus(s); setCreating(true); }}
                    title={canAssign ? 'Yangi vazifa' : 'O‘zimga vazifa'}
                    className="rounded-lg p-1 text-ink-400 transition hover:bg-white hover:text-brand-600 dark:hover:bg-white/10"><Plus size={15} /></button>
                </div>
                <div className={`h-1 w-full rounded-full bg-gradient-to-r ${STATUS[s].bar} mb-3 opacity-80`} />
                <div className="flex-1 space-y-2.5">
                  {columns[s].map((t) => (
                    <TaskCard key={t.id} task={t} draggable onOpen={() => setOpenId(t.id)}
                      onDragStart={() => setDrag(t)} onDragEnd={() => { setDrag(null); setOver(null); }} />
                  ))}
                  {columns[s].length === 0 && (
                    <p className="rounded-xl border border-dashed border-ink-200 px-3 py-6 text-center text-[12px] text-ink-400 dark:border-white/10">
                      Bo‘sh — kartani shu yerga sudrab keling
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {openId && <TaskDetailModal taskId={openId} users={users} onClose={closeDetail} onChanged={load} />}
      {creating && (
        <TaskFormModal open users={users} defaultStatus={createStatus}
          onClose={() => setCreating(false)} onSaved={(t) => setTasks((prev) => [t, ...(prev || [])])} />
      )}
    </div>
  );
}
