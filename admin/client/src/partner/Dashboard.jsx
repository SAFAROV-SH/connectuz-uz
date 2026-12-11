import { Link } from 'react-router-dom';
import {
  LayoutDashboard, Package, Clock, CheckCircle2, Boxes,
  Wallet, HandCoins, PiggyBank, ArrowRight, PackagePlus, XCircle,
} from 'lucide-react';
import { useList } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { cn, money } from '../lib/utils';
import { PageHeader, ErrorState, EmptyState, Spinner } from '../components/ui';
import { StatCard, MoneyCard, ProductCard } from './parts';

export default function Dashboard() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useList('portal-summary', '/portal/summary');

  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) {
    return (
      <div className="grid h-64 place-items-center">
        <Spinner className="h-6 w-6 text-brand-500" />
      </div>
    );
  }

  const s = data?.summary ?? {};
  const sold = data?.recentSold ?? [];
  const progress = s.accrued > 0 ? Math.min(100, Math.round((s.paid / s.accrued) * 100)) : 0;
  const settled = s.accrued > 0 && s.remaining === 0;

  return (
    <>
      <PageHeader
        icon={LayoutDashboard}
        title={`Assalomu alaykum, ${user?.name ?? ''}`}
        subtitle="Mahsulotlaringiz va hisob-kitobingiz"
      />

      {/*
        "Olishim kerak" — hali olinmagan summa, to'liq to'langanda 0 bo'ladi.
        Jami hisoblangan summa alohida kartochkada turadi.
      */}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <MoneyCard
          icon={HandCoins} label="Jami hisoblangan" value={s.accrued}
          hint={`${(s.sold_count ?? 0) - (s.self_sold_count ?? 0)} ta kompaniya orqali sotilgan`}
        />
        <MoneyCard
          icon={Wallet} label="To'langan" value={s.paid}
          hint={s.accrued > 0 ? `${progress}% qoplangan` : 'Hozircha to‘lov yo‘q'}
        />
        <MoneyCard
          icon={PiggyBank} label="Olishim kerak" value={s.remaining} accent done={settled}
          hint={settled ? 'Hisob-kitob to‘liq yopilgan ✓' : 'Kompaniyadan olinadigan summa'}
        />
      </div>

      {s.accrued > 0 && (
        <div className="card mb-4 p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-semibold">To'lov holati</span>
            <span className="tabular muted">{money(s.paid)} / {money(s.accrued)}</span>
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

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Package} label="Jami mahsulot" value={s.products_count} />
        <StatCard icon={Boxes} label="Sotuvda" value={s.in_stock} tone="emerald" />
        <StatCard icon={Clock} label="Band qilingan" value={s.reserved} tone="amber" />
        <StatCard icon={CheckCircle2} label="Sotilgan" value={s.sold_count} tone="brand" />
      </div>

      {/* Moderatsiyadagi arizalar — natijasi kelguncha ko'zdan qochmasin */}
      {(s.pending_subs > 0 || s.rejected_subs > 0) && (
        <Link
          to="/submissions"
          className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-4 transition hover:shadow-lift"
        >
          <div className="flex items-center gap-3">
            <span className={cn(
              'grid h-11 w-11 shrink-0 place-items-center rounded-xl',
              s.rejected_subs > 0 ? 'bg-rose-500/10 text-rose-500' : 'bg-amber-500/10 text-amber-500',
            )}
            >
              {s.rejected_subs > 0 ? <XCircle className="h-5 w-5" /> : <PackagePlus className="h-5 w-5" />}
            </span>
            <div>
              <p className="text-sm font-semibold">
                {s.pending_subs > 0 && `${s.pending_subs} ta ariza tasdiq kutmoqda`}
                {s.pending_subs > 0 && s.rejected_subs > 0 && ' · '}
                {s.rejected_subs > 0 && `${s.rejected_subs} ta rad etilgan`}
              </p>
              <p className="text-xs muted">
                {s.rejected_subs > 0
                  ? 'Sababini o‘qib tuzating va qayta yuboring'
                  : 'Administrator ko‘rib chiqmoqda'}
              </p>
            </div>
          </div>
          <span className="btn-ghost btn-sm">Ko‘rish <ArrowRight className="h-3.5 w-3.5" /></span>
        </Link>
      )}

      {s.in_stock + s.reserved > 0 && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold">Sotilmagan mahsulotlarim qiymati</p>
            <p className="text-xs muted">Sotilganda qo‘shimcha shuncha summa yig‘iladi</p>
          </div>
          <p className="text-xl font-bold tabular">{money(s.stock_value)}</p>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">Oxirgi sotilganlar</h2>
        <Link to="/products" className="btn-ghost btn-sm">
          Hammasi <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {sold.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CheckCircle2}
            title="Hozircha sotilgan mahsulot yo'q"
            message="Mahsulotingiz sotilgach shu yerda ko'rinadi"
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {sold.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      )}
    </>
  );
}
