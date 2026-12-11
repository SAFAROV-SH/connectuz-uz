import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, Users, Briefcase, Phone, Clock, ChevronRight, Crown } from 'lucide-react';
import { api } from '../lib/api.js';
import { useLiveRefresh } from '../lib/live.jsx';
import { Avatar, Empty, Skeleton } from './UI.jsx';
import { fmtShort, fmtTime, ledLabel } from '../lib/utils.js';

/**
 * Jamoa ro'yxati — xodimlar bir-birining faqat ochiq ma'lumotlarini ko'radi:
 * ism, lavozim, rasm, ish boshlagan sana, ish vaqti va telefon.
 */
export default function TeamDirectory({ embedded = false }) {
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');

  const load = () => api.get('/users').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  useLiveRefresh(['users'], load);

  const filtered = useMemo(() => {
    if (!list) return [];
    const n = q.trim().toLowerCase();
    return n ? list.filter((u) => `${u.full_name} ${u.position || ''}`.toLowerCase().includes(n)) : list;
  }, [list, q]);

  if (!list) return <Skeleton n={3} h="h-24" />;

  return (
    <div>
      {list.length > 4 && (
        <div className="relative mb-3.5">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
          <input className="field pl-10" placeholder="Ism yoki lavozim bo‘yicha qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
          {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-700"><X size={15} /></button>}
        </div>
      )}

      {filtered.length === 0 ? (
        <Empty icon={Users} title="Xodim topilmadi" text="Qidiruvni o‘zgartirib ko‘ring." />
      ) : (
        <div className={`grid gap-3 ${embedded ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
          {filtered.map((u) => (
            <button key={u.id} onClick={() => nav(`/xodimlar/${u.id}`)}
              className="group rounded-2xl border border-ink-200/70 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift dark:border-white/10 dark:bg-ink-900">
              <div className="flex items-center gap-3">
                <Avatar name={u.full_name} src={u.avatar} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[15px] font-bold tracking-tight">
                    {u.full_name}
                    {u.is_director && (
                      <Crown size={13} className="shrink-0 text-violet-500"
                        title={ledLabel(u) ? `${ledLabel(u)} boshlig‘i` : 'Bo‘lim boshlig‘i'} />
                    )}
                  </p>
                  <p className="truncate text-[12.5px] text-ink-500 dark:text-ink-400">
                    <Briefcase size={11} className="mr-1 inline" />{u.position || 'Lavozim ko‘rsatilmagan'}
                  </p>
                </div>
                <ChevronRight size={17} className="shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
              </div>
              <div className="mt-3 grid gap-1.5 text-[12px] text-ink-500 dark:text-ink-400">
                {/* Kim qaysi bo'limga rahbar ekani hamkasblarga ham ochiq */}
                {u.is_director && ledLabel(u) && (
                  <span className="flex items-center gap-2 font-semibold text-violet-600 dark:text-violet-400">
                    <Crown size={13} />{ledLabel(u)} boshlig‘i
                  </span>
                )}
                <span className="flex items-center gap-2"><Clock size={13} className="text-ink-400" />{fmtTime(u.work_from)} – {fmtTime(u.work_to)}</span>
                <span className="flex items-center gap-2"><Phone size={13} className="text-ink-400" />{u.phone || '—'}</span>
                <span className="text-[11.5px] text-ink-400">Ishga kirgan: {fmtShort(u.start_date)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
