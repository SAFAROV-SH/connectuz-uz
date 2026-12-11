import { UserCog } from 'lucide-react';
import { useList } from '../lib/hooks';
import {
  PageHeader, Badge, Avatar, EmptyState, ErrorState, TableSkeleton, TableWrap,
} from '../components/ui';

export default function Managers() {
  const { data, isLoading, error, refetch } = useList('managers', '/managers');
  const managers = data?.managers ?? [];

  return (
    <>
      <PageHeader
        icon={UserCog} title="Sotuv menejerlari"
        subtitle={`${managers.length} ta menejer · mijozlar, buyurtma va zalog bilan ishlaydi`}
      />

      {error ? <ErrorState error={error} onRetry={refetch} /> : (
        <TableWrap>
          <thead className="surface-2">
            <tr>
              <th className="th">Sotuv menejeri</th>
              <th className="th">Login</th>
              <th className="th">Holat</th>
              <th className="th">Qo'shilgan</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={4}><TableSkeleton rows={3} cols={4} /></td></tr>
            ) : managers.length === 0 ? (
              <tr><td colSpan={4}>
                <EmptyState
                  icon={UserCog} title="Sotuv menejeri yo'q"
                  message="«Adminlar» bo'limida «Sotuv menejeri» roli bilan qo'shiladi"
                />
              </td></tr>
            ) : managers.map((m) => (
              <tr key={m.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
                <td className="td">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={m.name} size={34} />
                    <span className="truncate font-medium">{m.name}</span>
                  </div>
                </td>
                <td className="td font-mono text-xs">{m.username}</td>
                <td className="td"><Badge status={m.status} /></td>
                <td className="td whitespace-nowrap text-xs muted">{m.created_uz}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </>
  );
}
