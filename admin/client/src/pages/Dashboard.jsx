import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ShoppingCart, DollarSign, CheckCircle2, XCircle, Package, TrendingUp,
  TrendingDown, ArrowRight, LayoutDashboard, Boxes,
} from 'lucide-react';
import { api } from '../lib/api';
import { money, moneyShort, num, cn } from '../lib/utils';
import { Badge, Avatar, PageHeader, TableSkeleton, ErrorState, EmptyState } from '../components/ui';

const CHART_COLORS = ['#00aaff', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

function StatCard({ icon: Icon, label, value, delta, tone = 'brand', hint }) {
  const tones = {
    brand: 'bg-brand-500/10 text-brand-500',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
    rose: 'bg-rose-500/10 text-rose-500',
    violet: 'bg-violet-500/10 text-violet-500',
  };
  const up = Number(delta) >= 0;

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <span className={cn('grid h-11 w-11 place-items-center rounded-xl', tones[tone])}>
          <Icon className="h-5 w-5" />
        </span>
        {delta !== undefined && delta !== null && (
          <span
            className={cn(
              'badge',
              up ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                 : 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
            )}
          >
            {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {up ? '+' : ''}{delta}%
          </span>
        )}
      </div>
      <p className="mt-4 text-2xl font-bold tabular tracking-tight">{value}</p>
      <p className="mt-0.5 text-sm muted">{label}</p>
      {hint && <p className="mt-2 text-xs muted">{hint}</p>}
    </div>
  );
}

function ChartTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border bg-slate-800 px-3 py-2 text-xs shadow-lift">
      <p className="mb-1 font-semibold text-slate-200">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color ?? p.fill }} className="font-medium">
          {p.name}: {formatter ? formatter(p.value) : p.value}
        </p>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
    refetchInterval: 60_000,
  });

  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const d = data?.dash ?? {};
  // Server sotuv menejeriga moliyaviy maydonlarni umuman yubormaydi —
  // shu bayroqqa qarab tegishli kartochkalar ham chizilmaydi
  const showMoney = data?.money !== false;
  const weekly = data?.weekly ?? [];
  const topCats = (data?.topCats ?? []).map((c) => ({ ...c, value: Number(c.value) }));

  return (
    <>
      <PageHeader
        icon={LayoutDashboard}
        title="Bosh sahifa"
        subtitle="Bugungi savdo ko'rsatkichlari va so'nggi harakatlar"
      />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-[148px]" />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={ShoppingCart} label="Bugungi buyurtmalar" value={num(d.orders)}
            delta={d.pct_orders} tone="brand"
          />
          {showMoney && (
            <StatCard
              icon={DollarSign} label="Bugungi tushum" value={money(d.revenue)}
              delta={d.pct_revenue} tone="emerald"
            />
          )}
          <StatCard
            icon={CheckCircle2} label="Bugun sotilgan" value={num(d.sold)}
            delta={d.pct_sold} tone="violet"
          />
          <StatCard
            icon={XCircle} label="Bekor qilingan" value={num(d.cancelled)}
            delta={d.pct_cancelled} tone="rose"
          />
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Package} label="Sotuvdagi mahsulot" value={num(d.prod_sotuvda)} tone="emerald"
          hint={`Jami ${num(d.prod_total)} ta mahsulot`} />
        {showMoney && (
          <StatCard icon={Boxes} label="Ombor qiymati" value={money(d.stock_value)} tone="brand"
            hint="Sotuvdagi mahsulotlar summasi" />
        )}
        <StatCard icon={ShoppingCart} label="Band qilingan" value={num(d.prod_band)} tone="amber" />
        <StatCard icon={CheckCircle2} label="Sotilgan (jami)" value={num(d.prod_sotildi)} tone="violet" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-bold">Oxirgi 7 kun</h2>
          {weekly.length === 0 ? (
            <EmptyState title="Ma'lumot yo'q" message="Oxirgi 7 kunda buyurtma qayd etilmagan" />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={weekly} margin={{ left: -18, right: 8, top: 4 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00aaff" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#00aaff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-500/15" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} className="muted" />
                <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={moneyShort} className="muted" />
                <Tooltip content={<ChartTooltip formatter={money} />} />
                <Area
                  type="monotone" dataKey="revenue" name="Tushum" stroke="#00aaff"
                  strokeWidth={2.5} fill="url(#revFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card p-5">
          <h2 className="mb-4 text-sm font-bold">Kategoriyalar</h2>
          {topCats.length === 0 ? (
            <EmptyState title="Ma'lumot yo'q" />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={190}>
                <PieChart>
                  <Pie data={topCats} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3} strokeWidth={0}>
                    {topCats.map((entry, i) => (
                      <Cell key={entry.name} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5">
                {topCats.map((c, i) => (
                  <div key={c.name} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="font-semibold tabular">{c.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-sm font-bold">So'nggi buyurtmalar</h2>
          <Link to="/orders" className="btn-ghost btn-sm">
            Barchasi <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : !data?.lastOrders?.length ? (
          <EmptyState icon={ShoppingCart} title="Buyurtmalar yo'q" message="Hozircha birorta buyurtma yaratilmagan" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="surface-2">
                <tr>
                  <th className="th">Buyurtma</th>
                  <th className="th">Mijoz</th>
                  <th className="th">Mahsulot</th>
                  {showMoney && <th className="th text-right">Narx</th>}
                  <th className="th">Holat</th>
                  <th className="th">Sana</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.lastOrders.map((o) => (
                  <tr key={o.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                    <td className="td font-mono text-xs font-semibold">{o.id}</td>
                    <td className="td">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={o.client_name} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{o.client_name ?? '—'}</p>
                          <p className="truncate text-xs muted">{o.client_phone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-2">
                        {o.prod_image
                          ? <img src={o.prod_image} alt="" className="h-8 w-8 rounded-lg object-cover" />
                          : <span className="text-lg">{o.prod_emoji ?? '📱'}</span>}
                        <span className="max-w-[200px] truncate">{o.prod_name ?? '—'}</span>
                      </div>
                    </td>
                    {showMoney && (
                      <td className="td text-right font-semibold tabular">{money(o.price, o.currency)}</td>
                    )}
                    <td className="td"><Badge status={o.status} /></td>
                    <td className="td whitespace-nowrap text-xs muted">{o.created_uz}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
