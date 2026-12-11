import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BarChart3, DollarSign, TrendingUp, Package, Percent } from 'lucide-react';
import { useList } from '../lib/hooks';
import { money, moneyShort, num, cn } from '../lib/utils';
import { PageHeader, EmptyState, ErrorState } from '../components/ui';

const COLORS = ['#00aaff', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

function Tile({ icon: Icon, label, value, tone }) {
  const tones = {
    brand: 'bg-brand-500/10 text-brand-500',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
    violet: 'bg-violet-500/10 text-violet-500',
  };
  return (
    <div className="card p-5">
      <span className={cn('grid h-11 w-11 place-items-center rounded-xl', tones[tone])}>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-4 text-2xl font-bold tabular">{value}</p>
      <p className="mt-0.5 text-sm muted">{label}</p>
    </div>
  );
}

const tooltipStyle = { background: '#1e293b', border: 'none', borderRadius: 12, fontSize: 12, color: '#f1f5f9' };

export default function Statistics() {
  const { data, isLoading, error, refetch } = useList('statistics', '/statistics');

  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const t = data?.totals ?? {};
  const byCategory = (data?.byCategory ?? []).map((c) => ({ ...c, revenue: Number(c.revenue), profit: Number(c.profit), count: Number(c.count) }));
  const byMonth = (data?.byMonth ?? []).map((m) => ({ ...m, revenue: Number(m.revenue), profit: Number(m.profit) }));
  const byPartner = (data?.byPartner ?? []).map((p) => ({ ...p, revenue: Number(p.revenue), profit: Number(p.profit) }));

  const margin = Number(t.revenue) > 0 ? (Number(t.profit) / Number(t.revenue)) * 100 : 0;

  return (
    <>
      <PageHeader icon={BarChart3} title="Statistika va foyda" subtitle="Umumiy moliyaviy tahlil" />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-[148px]" />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile icon={Package} label="Sotilgan mahsulot" value={num(t.sold_count)} tone="brand" />
          <Tile icon={DollarSign} label="Umumiy tushum" value={money(t.revenue)} tone="violet" />
          <Tile icon={TrendingUp} label="Sof foyda" value={money(t.profit)} tone="emerald" />
          <Tile icon={Percent} label="O'rtacha marja" value={`${margin.toFixed(1)}%`} tone="amber" />
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-bold">Oylik dinamika</h2>
          {byMonth.length === 0 ? <EmptyState title="Ma'lumot yo'q" /> : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={byMonth} margin={{ left: -18, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" className="text-slate-500/15" stroke="currentColor" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={moneyShort} />
                <Tooltip formatter={(v, n) => [money(v), n]} contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="revenue" name="Tushum" stroke="#00aaff" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="profit" name="Foyda" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5">
          <h2 className="mb-4 text-sm font-bold">Kategoriya ulushi</h2>
          {byCategory.length === 0 ? <EmptyState title="Ma'lumot yo'q" /> : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={byCategory} dataKey="revenue" nameKey="name" innerRadius={54} outerRadius={82} paddingAngle={3} strokeWidth={0}>
                    {byCategory.map((e, i) => <Cell key={e.name} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => money(v)} contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5">
                {byCategory.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="font-semibold tabular">{money(c.revenue)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card mt-4 p-5">
        <h2 className="mb-4 text-sm font-bold">Hamkorlar bo'yicha foyda</h2>
        {byPartner.length === 0 ? <EmptyState title="Ma'lumot yo'q" /> : (
          <ResponsiveContainer width="100%" height={Math.max(220, byPartner.length * 44)}>
            <BarChart data={byPartner} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" className="text-slate-500/15" stroke="currentColor" horizontal={false} />
              <XAxis type="number" tickFormatter={moneyShort} fontSize={11} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" width={130} fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v, n) => [money(v), n]} contentStyle={tooltipStyle} cursor={{ fill: 'rgba(148,163,184,.08)' }} />
              <Bar dataKey="revenue" name="Tushum" fill="#00aaff" radius={[0, 6, 6, 0]} />
              <Bar dataKey="profit" name="Foyda" fill="#10b981" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </>
  );
}
