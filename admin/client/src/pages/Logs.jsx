import { useState } from 'react';
import { ScrollText, RefreshCw } from 'lucide-react';
import { useList, useDebounced } from '../lib/hooks';
import { fmtDate } from '../lib/utils';
import {
  PageHeader, Avatar, SearchInput, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';

export default function Logs() {
  const [search, setSearch] = useState('');
  const q = useDebounced(search).toLowerCase();

  const { data, isLoading, error, refetch, isFetching } = useList('logs', '/logs', { limit: 300 });

  const logs = (data?.logs ?? []).filter((l) =>
    !q || [l.action, l.admin_name, l.entity, l.entity_id, l.detail]
      .some((v) => String(v ?? '').toLowerCase().includes(q)));

  return (
    <>
      <PageHeader icon={ScrollText} title="Amallar jurnali" subtitle="Tizimdagi so'nggi harakatlar">
        <button className="btn-ghost" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /> Yangilash
        </button>
      </PageHeader>

      <div className="card mb-4 p-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Amal, admin yoki obyekt..." />
      </div>

      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Vaqt</th>
              <th className="th">Admin</th>
              <th className="th">Amal</th>
              <th className="th">Obyekt</th>
              <th className="th">Tafsilot</th>
              <th className="th">IP</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={6}><TableSkeleton rows={8} cols={5} /></td></tr>
            ) : logs.length === 0 ? (
              <tr><td colSpan={6}>
                <EmptyState icon={ScrollText} title="Jurnal bo'sh"
                  message="Tizimda amalga oshirilgan harakatlar shu yerda ko'rinadi" />
              </td></tr>
            ) : logs.map((l) => (
              <tr key={l.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                <td className="td whitespace-nowrap text-xs muted">{l.created_uz ?? fmtDate(l.created_at)}</td>
                <td className="td">
                  <div className="flex items-center gap-2">
                    <Avatar name={l.admin_name ?? '?'} size={28} />
                    <span className="truncate text-sm">{l.admin_name ?? 'Tizim'}</span>
                  </div>
                </td>
                <td className="td font-medium">{l.action}</td>
                <td className="td text-xs muted">
                  {l.entity ? `${l.entity}${l.entity_id ? ` #${l.entity_id}` : ''}` : '—'}
                </td>
                <td className="td max-w-[240px] truncate muted">{l.detail || '—'}</td>
                <td className="td font-mono text-xs muted">{l.ip || '—'}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}
