import { Wallet, CheckCircle2, XCircle, Clock, AlertTriangle, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, fmtDuration, num, cn } from '../lib/utils';
import {
  PageHeader, Avatar, ConfirmDialog, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';

function StatTile({ icon: Icon, label, value, tone }) {
  const tones = {
    brand: 'bg-brand-500/10 text-brand-500',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
    rose: 'bg-rose-500/10 text-rose-500',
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

export default function Zalog() {
  const { canSell } = useAuth();
  const confirm = useModal();

  const { data, isLoading, error, refetch } = useList('zalogs', '/zalogs');
  const act = useAction(
    ({ orderId, action }) => api.post(`/zalogs/${orderId}/${action}`),
    {
      invalidate: ['zalogs', 'orders', 'orders-reserved', 'products', 'dashboard', 'zalog-history'],
      onSuccess: confirm.hide,
    },
  );

  const zalogs = data?.zalogs ?? [];
  const s = data?.stats ?? {};

  return (
    <>
      <PageHeader icon={Wallet} title="Zalog nazorati" subtitle="Kutilayotgan zaloglar va muhlatlar" />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={Clock} label="Faol zaloglar" value={num(s.total)} tone="brand" />
        <StatTile icon={Wallet} label="Zalog summasi" value={money(s.total_zalog)} tone="emerald" />
        <StatTile icon={TrendingUp} label="Qolgan to'lov" value={money(s.total_remain)} tone="amber" />
        <StatTile icon={AlertTriangle} label="24 soatdan oshgan" value={num(s.over24)} tone="rose" />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Buyurtma</th>
              <th className="th">Mijoz</th>
              <th className="th">Mahsulot</th>
              <th className="th text-right">Zalog</th>
              <th className="th text-right">Qolgan</th>
              <th className="th">To'lov</th>
              <th className="th">Muhlat</th>
              <th className="th text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={8}><TableSkeleton rows={5} cols={6} /></td></tr>
            ) : zalogs.length === 0 ? (
              <tr><td colSpan={8}>
                <EmptyState icon={Wallet} title="Faol zalog yo'q" message="Kutilayotgan zaloglar mavjud emas" />
              </td></tr>
            ) : zalogs.map((z) => {
              const left = Number(z.remaining_secs);
              const expired = left <= 0;
              return (
                <tr key={z.id} className={cn('transition hover:bg-black/[.02] dark:hover:bg-white/[.02]', expired && 'bg-rose-500/[.04]')}>
                  <td className="td font-mono text-xs font-semibold">{z.order_id}</td>
                  <td className="td">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={z.client_name} size={32} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{z.client_name ?? '—'}</p>
                        <p className="truncate text-xs muted">{z.client_phone}</p>
                      </div>
                    </div>
                  </td>
                  <td className="td">
                    <div className="flex items-center gap-2">
                      {z.prod_image
                        ? <img src={z.prod_image} alt="" className="h-8 w-8 rounded-lg object-cover" />
                        : <span className="text-lg">{z.prod_emoji ?? '📱'}</span>}
                      <span className="block max-w-[170px] truncate">{z.prod_name ?? '—'}</span>
                    </div>
                  </td>
                  <td className="td text-right font-semibold tabular text-emerald-500">{money(z.zalog_sum, z.currency)}</td>
                  <td className="td text-right font-semibold tabular text-amber-500">{money(z.remaining_sum, z.currency)}</td>
                  <td className="td text-xs muted">{z.pay_type}</td>
                  <td className="td">
                    <span className={cn('badge', expired ? 'bg-rose-500/12 text-rose-500' : 'bg-emerald-500/12 text-emerald-500')}>
                      {expired ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {expired ? `${fmtDuration(left)} kechikdi` : `${fmtDuration(left)} qoldi`}
                    </span>
                  </td>
                  <td className="td">
                    {canSell && (
                      <div className="flex justify-end gap-1">
                        <button
                          className="btn-icon h-8 w-8 text-emerald-500 hover:bg-emerald-500/10"
                          title="Yakunlash" onClick={() => confirm.show({ ...z, action: 'complete' })}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                          title="Bekor qilish" onClick={() => confirm.show({ ...z, action: 'cancel' })}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}

      <ConfirmDialog
        open={confirm.open} onClose={confirm.hide} loading={act.isPending}
        danger={confirm.data?.action === 'cancel'}
        title={confirm.data?.action === 'complete' ? 'Zalogni yakunlash' : 'Zalogni bekor qilish'}
        message={
          confirm.data?.action === 'complete'
            ? `Mijoz qolgan ${money(confirm.data?.remaining_sum, confirm.data?.currency)} to'lovni amalga oshirdi. Mahsulot sotilgan deb belgilanadi.`
            : `Zalog bekor qilinadi va ${confirm.data?.prod_name} sotuvga qaytariladi.`
        }
        onConfirm={() => act.mutate({ orderId: confirm.data.order_id, action: confirm.data.action })}
      />
    </>
  );
}
