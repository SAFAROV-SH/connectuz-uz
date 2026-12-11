import { useState } from 'react';
import { History } from 'lucide-react';
import { useList, useDebounced } from '../lib/hooks';
import { money } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, SearchInput, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';

export default function ZalogHistory() {
  const [search, setSearch] = useState('');
  const q = useDebounced(search).toLowerCase();

  const { data, isLoading, error, refetch } = useList('zalog-history', '/zalogs/history');

  // Tarix hajmi cheklangani uchun filtrni brauzerda bajaramiz
  const rows = (data?.zalogs ?? []).filter((z) =>
    !q || [z.order_id, z.client_name, z.prod_name].some((v) => String(v ?? '').toLowerCase().includes(q)));

  return (
    <>
      <PageHeader icon={History} title="Zalog tarixi" subtitle="Yakunlangan va bekor qilingan zaloglar" />

      <div className="card mb-4 p-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Buyurtma, mijoz yoki mahsulot..." />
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
              <th className="th">Holat</th>
              <th className="th">Sana</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={7}><TableSkeleton rows={6} cols={5} /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7}><EmptyState icon={History} title="Tarix bo'sh" /></td></tr>
            ) : rows.map((z) => (
              <tr key={z.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                <td className="td font-mono text-xs font-semibold">{z.order_id}</td>
                <td className="td">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={z.client_name} size={30} />
                    <span className="truncate font-medium">{z.client_name ?? '—'}</span>
                  </div>
                </td>
                <td className="td">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{z.prod_emoji ?? '📱'}</span>
                    <span className="block max-w-[200px] truncate">{z.prod_name ?? '—'}</span>
                  </div>
                </td>
                <td className="td text-right tabular">{money(z.zalog_sum, z.currency)}</td>
                <td className="td text-right tabular muted">{money(z.remaining_sum, z.currency)}</td>
                <td className="td"><Badge status={z.status} /></td>
                <td className="td whitespace-nowrap text-xs muted">{z.created_uz}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}
