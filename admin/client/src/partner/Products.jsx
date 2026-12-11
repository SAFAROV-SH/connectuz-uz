import { useState } from 'react';
import { Package } from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { cn } from '../lib/utils';
import {
  PageHeader, SearchInput, EmptyState, ErrorState, ConfirmDialog, Pagination, Spinner,
} from '../components/ui';
import { ProductCard } from './parts';

const TABS = [
  { value: '', label: 'Barchasi', count: 'products_count' },
  { value: 'Sotuvda', label: 'Sotuvda', count: 'in_stock' },
  { value: 'Band qilingan', label: 'Band qilingan', count: 'reserved' },
  { value: 'Sotildi', label: 'Sotilgan', count: 'sold_count' },
];

const LIMIT = 24;
const INVALIDATE = ['portal-products', 'portal-summary', 'portal-payments'];

export default function Products() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const confirm = useModal();

  // Yorliqlardagi sanoqlar bosh sahifadagi bilan bir manbadan olinadi
  const { data: sum } = useList('portal-summary', '/portal/summary');
  const counts = sum?.summary ?? {};

  const { data, isLoading, error, refetch } = useList(
    'portal-products', '/portal/products',
    { page, limit: LIMIT, status, q },
  );
  const products = data?.products ?? [];

  const act = useAction(
    ({ id, action }) => api.post(`/portal/products/${id}/${action}`),
    { invalidate: INVALIDATE, onSuccess: confirm.hide },
  );

  const pick = (value) => { setStatus(value); setPage(1); };
  const target = confirm.data;

  return (
    <>
      <PageHeader
        icon={Package}
        title="Mahsulotlarim"
        subtitle={`Jami ${data?.total ?? 0} ta mahsulot`}
      />

      <div className="card mb-4 space-y-3 p-4">
        <SearchInput
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Nom, ID, IMEI yoki seriya bo'yicha qidirish..."
        />
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.value} onClick={() => pick(t.value)}
              className={cn(
                'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                status === t.value
                  ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/25'
                  : 'surface-2 muted hover:text-brand-500',
              )}
            >
              {t.label}
              {counts[t.count] !== undefined && (
                <span className="ml-1.5 opacity-70">{counts[t.count]}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid h-64 place-items-center">
          <Spinner className="h-6 w-6 text-brand-500" />
        </div>
      ) : products.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Package}
            title="Mahsulot topilmadi"
            message={q ? "Qidiruv bo'yicha natija yo'q" : 'Bu bo‘limda hozircha mahsulot yo‘q'}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                busy={act.isPending && target?.id === p.id}
                onSold={(prod) => confirm.show({ ...prod, action: 'sold' })}
                onUnsold={(prod) => confirm.show({ ...prod, action: 'unsold' })}
              />
            ))}
          </div>
          {(data?.total ?? 0) > LIMIT && (
            <div className="card mt-4">
              <Pagination page={page} total={data.total} limit={LIMIT} onPage={setPage} />
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirm.open} onClose={confirm.hide}
        loading={act.isPending}
        danger={target?.action === 'unsold'}
        title={target?.action === 'sold' ? 'Sotildi deb belgilash' : 'Sotuvga qaytarish'}
        message={target?.action === 'sold'
          ? `"${target?.name}" sotilgan deb belgilanadi va kompaniya vitrinasidan olib tashlanadi. Bu mahsulot uchun kompaniya sizga to'lov qilmaydi.`
          : `"${target?.name}" yana sotuvga qaytariladi va kompaniya vitrinasida ko'rinadi.`}
        onConfirm={() => act.mutate({ id: target.id, action: target.action })}
      />
    </>
  );
}
