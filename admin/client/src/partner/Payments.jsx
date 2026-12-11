import { useState } from 'react';
import {
  Wallet, HandCoins, PiggyBank, Receipt, CheckCircle2, CalendarRange, X, Store,
} from 'lucide-react';
import { useList } from '../lib/hooks';
import { cn, money } from '../lib/utils';
import {
  PageHeader, EmptyState, ErrorState, TableWrap, Spinner,
} from '../components/ui';
import { MoneyCard, prodMeta } from './parts';

/** Tez tanlash uchun tayyor oraliqlar */
const iso = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return iso(d);
};
const monthStart = () => {
  const d = new Date();
  return iso(new Date(d.getFullYear(), d.getMonth(), 1));
};

const PRESETS = [
  { label: 'Bugun', from: () => iso(new Date()), to: () => iso(new Date()) },
  { label: '7 kun', from: () => daysAgo(6), to: () => iso(new Date()) },
  { label: '30 kun', from: () => daysAgo(29), to: () => iso(new Date()) },
  { label: 'Shu oy', from: monthStart, to: () => iso(new Date()) },
];

export default function Payments() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, isLoading, error, refetch } = useList(
    'portal-payments', '/portal/payments', { from, to },
  );

  if (error) return <ErrorState error={error} onRetry={refetch} />;

  const {
    accrued = 0, paid = 0, remaining = 0,
    payments = [], sold = [], range = {},
  } = data ?? {};
  const progress = accrued > 0 ? Math.min(100, Math.round((paid / accrued) * 100)) : 0;
  const settled = accrued > 0 && remaining === 0;
  const filtered = Boolean(from || to);

  const clear = () => { setFrom(''); setTo(''); };
  const applyPreset = (p) => { setFrom(p.from()); setTo(p.to()); };

  return (
    <>
      <PageHeader
        icon={Wallet}
        title="Hisob-kitob"
        subtitle="Sotilgan mahsulotlaringiz va olingan to'lovlar"
      />

      {/* Umumiy qoldiq — sana filtri bunga ta'sir qilmaydi, bu haqiqiy qarz */}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <MoneyCard icon={HandCoins} label="Jami hisoblangan" value={accrued} />
        <MoneyCard
          icon={Wallet} label="To'langan" value={paid}
          hint={accrued > 0 ? `${progress}% qoplangan` : undefined}
        />
        <MoneyCard
          icon={PiggyBank} label="Olishim kerak" value={remaining} accent done={settled}
          hint={settled ? 'Hisob-kitob to‘liq yopilgan ✓' : undefined}
        />
      </div>

      {accrued > 0 && (
        <div className="card mb-6 p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">To'lov holati</span>
            <span className="tabular muted">{progress}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full surface-2">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-500',
                settled ? 'bg-emerald-500' : 'bg-brand-500',
              )}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* ── Davr tanlash ─────────────────────────────────────────── */}
      <div className="card mb-4 p-4">
        <div className="mb-3 flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-brand-500" />
          <h2 className="text-sm font-bold">Davrni tanlang</h2>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[140px]">
            <span className="label">Boshlanishi</span>
            <input type="date" className="input" value={from} max={to || undefined}
              onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="flex-1 min-w-[140px]">
            <span className="label">Tugashi</span>
            <input type="date" className="input" value={to} min={from || undefined}
              onChange={(e) => setTo(e.target.value)} />
          </label>
          {filtered && (
            <button className="btn-ghost" onClick={clear}>
              <X className="h-4 w-4" /> Tozalash
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label} onClick={() => applyPreset(p)}
              className={cn(
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                from === p.from() && to === p.to()
                  ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/25'
                  : 'surface-2 muted hover:text-brand-500',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {filtered && (
          <div className="mt-4 grid gap-3 border-t pt-4 sm:grid-cols-2">
            <div className="rounded-xl surface-2 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide muted">
                Davrda hisoblangan
              </p>
              <p className="mt-1 text-xl font-bold tabular">{money(range.accrued ?? 0)}</p>
              <p className="text-xs muted">{range.sold_count ?? 0} ta sotilgan mahsulot</p>
            </div>
            <div className="rounded-xl surface-2 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide muted">
                Davrda to'langan
              </p>
              <p className="mt-1 text-xl font-bold tabular text-emerald-500">
                {money(range.paid ?? 0)}
              </p>
              <p className="text-xs muted">{range.payments_count ?? 0} ta to'lov</p>
            </div>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid h-40 place-items-center">
          <Spinner className="h-6 w-6 text-brand-500" />
        </div>
      ) : (
        <>
          <h2 className="mb-3 text-base font-bold">
            To'lovlar tarixi {filtered && <span className="text-sm font-normal muted">(tanlangan davr)</span>}
          </h2>
          {payments.length === 0 ? (
            <div className="card mb-6">
              <EmptyState
                icon={Receipt}
                title={filtered ? "Bu davrda to'lov bo'lmagan" : "Hozircha to'lov yo'q"}
                message={filtered ? undefined : "Kompaniya to'lov qilgach shu yerda ko'rinadi"}
              />
            </div>
          ) : (
            <div className="mb-6">
              <TableWrap>
                <thead className="surface-2">
                  <tr>
                    <th className="th">Sana</th>
                    <th className="th">Turi</th>
                    <th className="th">Izoh</th>
                    <th className="th text-right">Summa</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="td whitespace-nowrap muted">{p.created_uz}</td>
                      <td className="td">{p.pay_type}</td>
                      <td className="td muted">{p.note || '—'}</td>
                      <td className="td text-right font-bold tabular text-emerald-500">
                        +{money(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}

          <h2 className="mb-3 text-base font-bold">
            Sotilgan mahsulotlarim {filtered && <span className="text-sm font-normal muted">(tanlangan davr)</span>}
          </h2>
          {sold.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={CheckCircle2}
                title={filtered ? 'Bu davrda sotuv bo‘lmagan' : "Hozircha sotilgan mahsulot yo'q"}
              />
            </div>
          ) : (
            <TableWrap>
              <thead className="surface-2">
                <tr>
                  <th className="th">Mahsulot</th>
                  <th className="th">Sotilgan sana</th>
                  <th className="th text-right">Mening ulushim</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {sold.map((p) => (
                  <tr key={p.id}>
                    <td className="td">
                      <div className="flex items-center gap-2.5">
                        {p.image
                          ? <img src={p.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                          : <span className="text-xl">{p.emoji ?? '📱'}</span>}
                        <div className="min-w-0">
                          <p className="truncate font-medium">{p.name}</p>
                          <p className="truncate text-xs muted">{prodMeta(p)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="td whitespace-nowrap muted">{p.sold_uz ?? '—'}</td>
                    <td className="td text-right">
                      {p.self_sold ? (
                        <span className="badge bg-slate-500/12 muted">
                          <Store className="h-3 w-3" /> O‘zim sotdim
                        </span>
                      ) : (
                        <span className="font-bold tabular text-brand-500">{money(p.payout)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </>
      )}
    </>
  );
}
