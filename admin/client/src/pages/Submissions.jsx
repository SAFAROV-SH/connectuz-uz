import { useState } from 'react';
import {
  Inbox, Clock, CheckCircle2, XCircle, Trash2, Eye, Battery, Box, BadgeCheck,
  ArrowRight, Store,
} from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { cn, money, fmtDate } from '../lib/utils';
import {
  PageHeader, SearchInput, Modal, ConfirmDialog, Field, EmptyState, ErrorState,
  Pagination, Spinner, Avatar,
} from '../components/ui';

/**
 * HAMKOR MAHSULOTLARI — moderatsiya bo'limi (faqat SuperAdmin)
 *
 * Hamkor yuborgan arizalar shu yerga tushadi. Tasdiqlangandagina `products`
 * ga haqiqiy mahsulot yaratiladi, shuning uchun sotuv narxi aynan shu
 * oynada — kompaniya foydasi ko'rinib turgan holda — kiritiladi.
 */

const LIMIT = 24;
const INVALIDATE = ['submissions', 'submission-counts', 'products', 'dashboard'];

const TABS = [
  { value: 'Kutilmoqda', label: 'Kutilmoqda', count: 'pending', icon: Clock },
  { value: 'Tasdiqlandi', label: 'Tasdiqlangan', count: 'approved', icon: CheckCircle2 },
  { value: 'Rad etildi', label: 'Rad etilgan', count: 'rejected', icon: XCircle },
  { value: '', label: 'Barchasi', count: 'total', icon: Inbox },
];

const STATUS_STYLE = {
  Kutilmoqda: { icon: Clock, cls: 'bg-amber-500/12 text-amber-600 dark:text-amber-400' },
  Tasdiqlandi: { icon: CheckCircle2, cls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' },
  'Rad etildi': { icon: XCircle, cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-400' },
};

function StatusChip({ status, className }) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.Kutilmoqda;
  const Icon = s.icon;
  return (
    <span className={cn('badge', s.cls, className)}>
      <Icon className="h-3 w-3" /> {status}
    </span>
  );
}

// ── KO'RIB CHIQISH OYNASI ────────────────────────────────────────

function ReviewModal({ open, onClose, sub }) {
  const [price, setPrice] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const [verified, setVerified] = useState(false);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const approve = useAction(
    (body) => api.post(`/submissions/${sub.id}/approve`, body),
    { invalidate: INVALIDATE, onSuccess: onClose },
  );
  const reject = useAction(
    (body) => api.post(`/submissions/${sub.id}/reject`, body),
    { invalidate: INVALIDATE, onSuccess: onClose },
  );

  if (!sub) return null;
  const pending = sub.status === 'Kutilmoqda';
  const asked = Number(sub.buy_price);
  const effectiveBuy = buyPrice === '' ? asked : Number(buyPrice);
  const profit = price === '' ? null : Number(price) - effectiveBuy;

  const rows = [
    ['Kategoriya', sub.category], ['Holati', sub.condition],
    ['Batareya', sub.battery ? `${sub.battery}%` : null], ['Sikllar', sub.cycle],
    ['Region', sub.region], ['IMEI', sub.imei], ['Serial', sub.serial],
    ['Ekran', sub.screen], ['Korpus', sub.body], ['SIM', sub.sim],
    ['Face ID', sub.face_id], ['Touch ID', sub.touch_id], ['True Tone', sub.true_tone],
    ['Tugmalar', [sub.buttons, sub.buttons_note].filter(Boolean).join(' — ')],
    ['Kamera', [sub.camera, sub.camera_note].filter(Boolean).join(' — ')],
    ['Dinamik', [sub.speaker, sub.speaker_note].filter(Boolean).join(' — ')],
    ['Klaviatura', sub.keyboard],
    ['Portlar', [sub.ports, sub.ports_note].filter(Boolean).join(' — ')],
    ['Zaryadlovchi', sub.charger],
    ['Yuborilgan', sub.created_uz],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={sub.name}
      subtitle={`${sub.partner_name ?? 'Hamkor'} · ariza №${sub.id}`}
      footer={pending && !rejecting && (
        <>
          <button className="btn-danger" onClick={() => setRejecting(true)} disabled={approve.isPending}>
            <XCircle className="h-4 w-4" /> Rad etish
          </button>
          <button
            className="btn-primary"
            disabled={approve.isPending || price === '' || Number(price) <= 0}
            onClick={() => approve.mutate({
              price: Number(price),
              buy_price: buyPrice === '' ? undefined : Number(buyPrice),
              verified: verified ? 1 : 0,
            })}
          >
            {approve.isPending && <Spinner />} Tasdiqlash va sotuvga qo'shish
          </button>
        </>
      )}
    >
      {sub.images?.length > 0 && (
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
          {sub.images.map((img) => (
            <a key={img.id} href={img.path} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={img.path} alt="" className="h-32 w-32 rounded-xl border object-cover" />
            </a>
          ))}
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusChip status={sub.status} />
        {Number(sub.box) === 1 && (
          <span className="badge bg-slate-500/12 muted"><Box className="h-3 w-3" /> Qutisi bor</span>
        )}
        <span className="badge bg-slate-500/12 muted">
          <Store className="h-3 w-3" /> {sub.partner_phone || 'telefon ko‘rsatilmagan'}
        </span>
      </div>

      {/* ── Ko'rib chiqilgan arizaning natijasi ── */}
      {sub.status === 'Tasdiqlandi' && (
        <div className="mb-5 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-600 dark:text-emerald-400">
          <p className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4" /> Sotuvga qo'shilgan — <span className="font-mono">{sub.product_id}</span>
          </p>
          <p className="mt-1 text-xs">
            {sub.reviewer_name ?? 'Admin'} · {sub.reviewed_uz} · sotish narxi {money(sub.price, sub.currency)}
          </p>
        </div>
      )}
      {sub.status === 'Rad etildi' && (
        <div className="mb-5 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-600 dark:text-rose-400">
          <p className="flex items-center gap-2 font-semibold">
            <XCircle className="h-4 w-4" /> Rad etilgan
          </p>
          <p className="mt-1">{sub.reject_reason}</p>
          <p className="mt-1 text-xs opacity-80">{sub.reviewer_name ?? 'Admin'} · {sub.reviewed_uz}</p>
        </div>
      )}

      {/* ── Tasdiqlash paneli ── */}
      {pending && !rejecting && (
        <div className="mb-5 rounded-2xl border border-brand-500/30 bg-brand-500/5 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wider text-brand-500">
            Narxlarni belgilash
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`Sotish narxi (${sub.currency ?? 'USD'})`} required hint="Mijoz to'laydigan summa">
              <input
                type="number" step="0.01" min="0" autoFocus className="input"
                value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00"
              />
            </Field>
            <Field label={`Olish narxi (${sub.currency ?? 'USD'})`} hint={`Hamkor so'ragan: ${money(asked, sub.currency)}`}>
              <input
                type="number" step="0.01" min="0" className="input"
                value={buyPrice} onChange={(e) => setBuyPrice(e.target.value)}
                placeholder={String(asked)}
              />
            </Field>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox" className="h-4 w-4 accent-brand-500"
                checked={verified} onChange={(e) => setVerified(e.target.checked)}
              />
              <BadgeCheck className="h-4 w-4 text-emerald-500" /> Tekshirilgan deb belgilash
            </label>
            <div className="text-right">
              <p className="text-xs muted">Kompaniya foydasi</p>
              <p className={cn(
                'text-lg font-bold tabular',
                profit === null ? 'muted' : profit < 0 ? 'text-rose-500' : 'text-emerald-500',
              )}
              >
                {profit === null ? '—' : money(profit, sub.currency)}
              </p>
            </div>
          </div>

          {profit !== null && profit < 0 && (
            <p className="mt-2 text-xs font-medium text-rose-500">
              Sotish narxi olish narxidan past — bunday mahsulot zarar keltiradi.
            </p>
          )}
        </div>
      )}

      {/* ── Rad etish paneli ── */}
      {pending && rejecting && (
        <div className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
          <Field
            label="Rad etish sababi"
            required
            hint="Hamkor shu matnni ko'radi va arizani tuzatib qayta yuborishi mumkin"
          >
            <textarea
              className="input min-h-[90px] resize-y" autoFocus value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Masalan: batareya holati ko'rsatilganidan past, rasm sifatsiz..."
            />
          </Field>
          <div className="mt-3 flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setRejecting(false)} disabled={reject.isPending}>
              Orqaga
            </button>
            <button
              className="btn-danger"
              disabled={reject.isPending || !reason.trim()}
              onClick={() => reject.mutate({ reason: reason.trim() })}
            >
              {reject.isPending && <Spinner />} Rad etish
            </button>
          </div>
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl surface-2 p-3">
          <p className="text-xs muted">Hamkor so'ragan summa</p>
          <p className="text-lg font-bold tabular">{money(sub.buy_price, sub.currency)}</p>
        </div>
        <div className="rounded-xl surface-2 p-3">
          <p className="text-xs muted">Sotish narxi</p>
          <p className="text-lg font-bold tabular text-emerald-500">
            {Number(sub.price) > 0 ? money(sub.price, sub.currency) : '— hali belgilanmagan'}
          </p>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b py-1.5 text-sm">
            <dt className="muted">{k}</dt>
            <dd className="text-right font-medium">{String(v)}</dd>
          </div>
        ))}
      </dl>

      {sub.note && (
        <div className="mt-4 rounded-xl surface-2 p-3">
          <p className="mb-1 text-xs font-semibold muted">Hamkor izohi</p>
          <p className="text-sm">{sub.note}</p>
        </div>
      )}
    </Modal>
  );
}

// ── SAHIFA ───────────────────────────────────────────────────────

export default function Submissions() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('Kutilmoqda');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);

  const review = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList(
    'submissions', '/submissions', { page, limit: LIMIT, status, q },
  );

  const del = useAction((id) => api.del(`/submissions/${id}`), {
    invalidate: INVALIDATE, onSuccess: remove.hide,
  });

  const submissions = data?.submissions ?? [];
  const counts = data?.counts ?? {};
  const pick = (v) => { setStatus(v); setPage(1); };

  // Oynadagi ma'lumot ro'yxat bilan birga yangilansin
  const reviewing = review.data
    ? submissions.find((s) => s.id === review.data.id) ?? review.data
    : null;

  return (
    <>
      <PageHeader
        icon={Inbox}
        title="Hamkor mahsulotlari"
        subtitle="Hamkorlar yuborgan arizalar — tasdiqlangani sotuvga chiqadi"
      >
        {Number(counts.pending) > 0 && (
          <span className="badge bg-amber-500/12 text-amber-600 dark:text-amber-400">
            <Clock className="h-3 w-3" /> {counts.pending} ta kutmoqda
          </span>
        )}
      </PageHeader>

      <div className="card mb-4 space-y-3 p-4">
        <SearchInput
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Mahsulot nomi, IMEI, seriya yoki hamkor nomi..."
        />
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.value} onClick={() => pick(t.value)}
                className={cn(
                  'flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                  status === t.value
                    ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/25'
                    : 'surface-2 muted hover:text-brand-500',
                )}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
                {counts[t.count] !== undefined && (
                  <span className="opacity-70">{counts[t.count]}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-[320px]" />)}
        </div>
      ) : submissions.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Inbox}
            title={status === 'Kutilmoqda' ? "Ko'rib chiqilmagan ariza yo'q" : 'Ariza topilmadi'}
            message={status === 'Kutilmoqda'
              ? 'Hamkorlar yangi mahsulot yuborganda shu yerda paydo bo\'ladi'
              : "Filtrlarni o'zgartirib ko'ring"}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {submissions.map((s) => {
              const main = s.images?.[0];
              return (
                <div key={s.id} className="card flex flex-col overflow-hidden transition hover:shadow-lift">
                  <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden surface-2">
                    {main ? (
                      <img src={main.path} alt="" loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover" />
                    ) : (
                      <span className="absolute inset-0 grid place-items-center text-5xl">{s.emoji ?? '📱'}</span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/35 to-transparent" />
                    <span className="absolute left-2.5 top-2.5"><StatusChip status={s.status} /></span>
                    {s.images?.length > 1 && (
                      <span className="badge absolute right-2.5 top-2.5 bg-slate-900/85 text-white">
                        {s.images.length} 📷
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <p className="line-clamp-2 text-sm font-semibold">{s.name}</p>

                    <div className="mt-2 flex items-center gap-2">
                      <Avatar name={s.partner_name} color={s.partner_color} size={22} />
                      <span className="truncate text-xs muted">{s.partner_name ?? '—'}</span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] muted">
                      <span className="rounded-md surface-2 px-1.5 py-0.5">{s.category}</span>
                      <span className="rounded-md surface-2 px-1.5 py-0.5">{s.condition}</span>
                      {s.battery && (
                        <span className="flex items-center gap-1 rounded-md surface-2 px-1.5 py-0.5">
                          <Battery className="h-3 w-3" />{s.battery}%
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-end justify-between border-t pt-3">
                      <div>
                        <p className="text-[11px] muted">so'ralgan</p>
                        <p className="text-lg font-bold tabular text-brand-500">{money(s.buy_price, s.currency)}</p>
                        {s.status === 'Tasdiqlandi' && (
                          <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-emerald-500">
                            <ArrowRight className="h-3 w-3" />{s.product_id}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <button
                          className={cn('btn-icon h-8 w-8', s.status === 'Kutilmoqda' && 'text-brand-500')}
                          onClick={() => review.show(s)}
                          title={s.status === 'Kutilmoqda' ? "Ko'rib chiqish" : 'Batafsil'}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                          onClick={() => remove.show(s)} title="O'chirish"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 text-[11px] muted">{fmtDate(s.created_at)}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {(data?.total ?? 0) > LIMIT && (
            <div className="card mt-4">
              <Pagination page={page} total={data.total} limit={LIMIT} onPage={setPage} />
            </div>
          )}
        </>
      )}

      {review.open && (
        <ReviewModal
          key={review.data?.id}
          open={review.open}
          onClose={review.hide}
          sub={reviewing}
        />
      )}
      <ConfirmDialog
        open={remove.open}
        onClose={remove.hide}
        loading={del.isPending}
        title="Arizani o'chirish"
        message={remove.data?.status === 'Tasdiqlandi'
          ? `"${remove.data?.name}" arizasi ro'yxatdan o'chiriladi. Sotuvdagi mahsulot (${remove.data?.product_id}) va uning rasmlari joyida qoladi.`
          : `"${remove.data?.name}" arizasi va unga yuklangan rasmlar butunlay o'chiriladi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
