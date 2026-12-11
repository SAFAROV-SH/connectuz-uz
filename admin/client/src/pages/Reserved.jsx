import { Clock, CheckCircle2, XCircle, AlertTriangle, Printer } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, fmtDuration, cn } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, ConfirmDialog, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';
import { printOrder } from '../lib/print';

/** 24 soatlik muhlat hisoblagichi */
function Countdown({ seconds }) {
  const left = Number(seconds ?? 0);
  const expired = left <= 0;
  const urgent = !expired && left < 6 * 3600;

  return (
    <span
      className={cn(
        'badge',
        expired ? 'bg-rose-500/12 text-rose-500'
          : urgent ? 'bg-amber-500/12 text-amber-500'
          : 'bg-emerald-500/12 text-emerald-500',
      )}
    >
      {expired ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
      {expired ? `${fmtDuration(left)} kechikdi` : `${fmtDuration(left)} qoldi`}
    </span>
  );
}

export default function Reserved() {
  const { canSell, user } = useAuth();
  const confirm = useModal();

  const { data, isLoading, error, refetch } = useList('orders-reserved', '/orders/reserved');
  const act = useAction(
    ({ id, action }) => api.post(`/orders/${id}/${action}`),
    {
      invalidate: ['orders-reserved', 'orders', 'products', 'dashboard', 'zalogs'],
      onSuccess: confirm.hide,
    },
  );

  const orders = data?.orders ?? [];
  const expired = orders.filter((o) => Number(o.remaining_secs) <= 0).length;

  return (
    <>
      <PageHeader
        icon={Clock}
        title="Band qilingan mahsulotlar"
        subtitle={`${orders.length} ta faol band · ${expired} tasi 24 soatdan oshgan`}
      />

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Buyurtma</th>
              <th className="th">Mijoz</th>
              <th className="th">Mahsulot</th>
              <th className="th text-right">Narx</th>
              <th className="th text-right">Zalog</th>
              <th className="th text-right">Qolgan</th>
              <th className="th">Muhlat</th>
              <th className="th text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={8}><TableSkeleton rows={5} cols={6} /></td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={8}>
                <EmptyState icon={Clock} title="Band qilingan mahsulot yo'q"
                  message="Hozircha barcha mahsulotlar bo'sh" />
              </td></tr>
            ) : orders.map((o) => (
              <tr
                key={o.id}
                className={cn(
                  'transition hover:bg-black/[.02] dark:hover:bg-white/[.02]',
                  Number(o.remaining_secs) <= 0 && 'bg-rose-500/[.04]',
                )}
              >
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
                    <span className="block max-w-[170px] truncate">{o.prod_name ?? '—'}</span>
                  </div>
                </td>
                <td className="td text-right tabular">{money(o.price, o.currency)}</td>
                <td className="td text-right font-semibold tabular text-emerald-500">{money(o.zalog_sum, o.currency)}</td>
                <td className="td text-right font-semibold tabular text-amber-500">{money(o.remaining_sum, o.currency)}</td>
                <td className="td"><Countdown seconds={o.remaining_secs} /></td>
                <td className="td">
                  <div className="flex justify-end gap-1">
                    <button className="btn-icon h-8 w-8" title="Chek" onClick={() => printOrder(o, user?.name)}>
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    {canSell && (
                      <>
                        <button
                          className="btn-icon h-8 w-8 text-emerald-500 hover:bg-emerald-500/10"
                          title="Sotildi" onClick={() => confirm.show({ ...o, action: 'complete' })}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                          title="Bekor qilish" onClick={() => confirm.show({ ...o, action: 'cancel' })}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <ConfirmDialog
        open={confirm.open} onClose={confirm.hide} loading={act.isPending}
        danger={confirm.data?.action === 'cancel'}
        title={confirm.data?.action === 'complete' ? 'Sotildi deb belgilash' : 'Bandni bekor qilish'}
        message={
          confirm.data?.action === 'complete'
            ? `${confirm.data?.prod_name} sotilgan deb belgilanadi.`
            : `${confirm.data?.prod_name} sotuvga qaytariladi va zalog bekor qilinadi.`
        }
        onConfirm={() => act.mutate({ id: confirm.data.id, action: confirm.data.action })}
      />
    </>
  );
}
