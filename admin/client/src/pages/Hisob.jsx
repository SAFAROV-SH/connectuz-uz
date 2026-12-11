import { Calculator, Wallet, TrendingUp, DollarSign } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useList } from '../lib/hooks';
import { money, moneyShort, cn } from '../lib/utils';
import {
  PageHeader, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';

function Tile({ icon: Icon, label, value, tone }) {
  const tones = {
    brand: 'bg-brand-500/10 text-brand-500',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
  };
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tones[tone])}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-lg font-bold tabular">{value}</p>
        <p className="truncate text-xs muted">{label}</p>
      </div>
    </div>
  );
}

export default function Hisob() {
  const { data, isLoading, error, refetch } = useList('hisob', '/hisob');
  const { data: payData } = useList('payments', '/partners/payments/all');

  const rows = data?.hisob ?? [];
  const payments = payData?.payments ?? [];

  const totals = rows.reduce(
    (a, r) => ({
      revenue: a.revenue + Number(r.revenue),
      cost: a.cost + Number(r.cost),
      profit: a.profit + Number(r.profit),
    }),
    { revenue: 0, cost: 0, profit: 0 },
  );

  // Grafikda eng eski kun chapda turishi kerak
  const chart = [...rows].reverse();

  return (
    <>
      <PageHeader icon={Calculator} title="Hisob-kitob" subtitle="Oxirgi 30 kunlik moliyaviy natijalar" />

      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Tile icon={DollarSign} label="Jami tushum" value={money(totals.revenue)} tone="brand" />
        <Tile icon={Wallet} label="Tannarx" value={money(totals.cost)} tone="amber" />
        <Tile icon={TrendingUp} label="Sof foyda" value={money(totals.profit)} tone="emerald" />
      </div>

      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <>
          {chart.length > 0 && (
            <div className="card mb-4 p-5">
              <h2 className="mb-4 text-sm font-bold">Kunlik foyda</h2>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chart} margin={{ left: -18, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" className="text-slate-500/15" stroke="currentColor" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} tickFormatter={moneyShort} />
                  <Tooltip
                    formatter={(v, n) => [money(v), n]}
                    contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 12, fontSize: 12 }}
                  />
                  <Bar dataKey="revenue" name="Tushum" fill="#00aaff" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="profit" name="Foyda" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <TableWrap>
            <thead className="surface-2">
              <tr>
                <th className="th">Sana</th>
                <th className="th text-right">Sotuvlar</th>
                <th className="th text-right">Tushum</th>
                <th className="th text-right">Tannarx</th>
                <th className="th text-right">Foyda</th>
                <th className="th text-right">Marja</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading ? (
                <tr><td colSpan={6}><TableSkeleton rows={6} cols={5} /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6}><EmptyState icon={Calculator} title="Sotuv qayd etilmagan" /></td></tr>
              ) : rows.map((r) => {
                const margin = Number(r.revenue) > 0 ? (Number(r.profit) / Number(r.revenue)) * 100 : 0;
                return (
                  <tr key={r.d} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                    <td className="td font-medium">{r.label}</td>
                    <td className="td text-right tabular">{r.count}</td>
                    <td className="td text-right font-semibold tabular">{money(r.revenue)}</td>
                    <td className="td text-right tabular muted">{money(r.cost)}</td>
                    <td className="td text-right font-semibold tabular text-emerald-500">{money(r.profit)}</td>
                    <td className="td text-right tabular muted">{margin.toFixed(1)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>

          <h2 className="mb-3 mt-6 text-sm font-bold">Hamkorlarga to'lovlar</h2>
          <TableWrap>
            <thead className="surface-2">
              <tr>
                <th className="th">Hamkor</th>
                <th className="th text-right">Summa</th>
                <th className="th">Turi</th>
                <th className="th">Izoh</th>
                <th className="th">Admin</th>
                <th className="th">Sana</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payments.length === 0 ? (
                <tr><td colSpan={6}><EmptyState icon={Wallet} title="To'lov qilinmagan" /></td></tr>
              ) : payments.map((p) => (
                <tr key={p.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                  <td className="td font-medium">{p.partner_name ?? '—'}</td>
                  <td className="td text-right font-semibold tabular text-emerald-500">{money(p.amount)}</td>
                  <td className="td text-xs muted">{p.pay_type}</td>
                  <td className="td max-w-[200px] truncate muted">{p.note || '—'}</td>
                  <td className="td text-xs muted">{p.admin_name ?? '—'}</td>
                  <td className="td whitespace-nowrap text-xs muted">{p.created_uz}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </>
      )}
    </>
  );
}
