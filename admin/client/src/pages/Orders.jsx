import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ShoppingCart, Plus, CheckCircle2, XCircle, Eye, Printer, ReceiptText,
  Search, ChevronDown, Check, Package,
} from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, cn } from '../lib/utils';
import {
  PageHeader, Badge, Avatar, SearchInput, Modal, ConfirmDialog, Field,
  EmptyState, ErrorState, TableSkeleton, TableWrap, Pagination, Spinner,
} from '../components/ui';
import { printOrder } from '../lib/print';

const STATUSES = ['Band qilingan', 'Sotildi', 'Bekor qilindi'];
// Buyurtma yaratishda faqat shu ikki usul qabul qilinadi
const PAY_TYPES = ['Naqd', 'Karta'];
const DELIVERY = ['Olib ketadi', 'Yetkazib berish', 'Pochta'];

const prodMeta = (p) =>
  [p.id, p.condition, p.battery ? `${p.battery}%` : null, p.region].filter(Boolean).join(' · ');

/** Mahsulot rasmi yoki emoji — bir xil o'lchamdagi katakcha */
function ProductThumb({ product, size = 'h-10 w-10' }) {
  return product?.images?.[0] ? (
    <img src={product.images[0]} alt="" className={cn(size, 'shrink-0 rounded-lg object-cover')} />
  ) : (
    <span className={cn(size, 'grid shrink-0 place-items-center rounded-lg surface text-lg')}>
      {product?.emoji ?? '📱'}
    </span>
  );
}

/**
 * Mahsulot tanlash uchun qidiruvli ro'yxat.
 *
 * Oddiy `<select>` da rasm ko'rsatib bo'lmaydi va yuzlab mahsulot orasidan
 * keraklisini topish qiyin. Shuning uchun qidiruv serverga yuboriladi —
 * server nom, ID, IMEI va seriya bo'yicha qidiradi, ya'ni omborda 200 dan
 * ko'p mahsulot bo'lsa ham hammasi topiladi.
 *
 * Ro'yxat `position: fixed` bilan chiziladi: modal tanasi skroll qilinadigan
 * (`overflow-y-auto`) bo'lgani uchun oddiy absolyut joylashuvda ro'yxat
 * kesilib qolardi.
 */
function ProductPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);

  const anchorRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const q = useDebounced(term, 300);
  const { data, isFetching } = useList(
    'products', '/products',
    { status: 'Sotuvda', limit: 50, q },
    // Qidiruv paytida eski natijalar turaveradi — ro'yxat "sakramaydi"
    { placeholderData: (prev) => prev },
  );
  const items = data?.products ?? [];
  const activeIdx = Math.min(active, Math.max(0, items.length - 1));

  // Ro'yxatni tugmaga nisbatan joylashtirish; pastda joy yetmasa — tepaga ochiladi
  const place = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gap = 6;
    const below = window.innerHeight - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const up = below < 260 && above > below;
    setPos({
      left: r.left,
      width: r.width,
      maxHeight: Math.max(180, Math.min(360, up ? above : below)),
      top: up ? undefined : r.bottom + gap,
      bottom: up ? window.innerHeight - r.top + gap : undefined,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener('resize', place);
    // `capture` — modal tanasi skroll qilinganda ham qayta joylashsin
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    inputRef.current?.focus();

    const onDown = (e) => {
      if (anchorRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    // Escape faqat ro'yxatni yopadi — buyurtma formasi ochiq qoladi.
    // Modal Escape'ni `document` da kutadi, shuning uchun capture fazasida to'xtatamiz.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useEffect(() => { setActive(0); }, [q, open]);

  useEffect(() => {
    if (open) listRef.current?.children[activeIdx]?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  const pick = (p) => {
    onChange(p);
    setOpen(false);
    setTerm('');
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[activeIdx]) pick(items[activeIdx]);
    }
  };

  return (
    <>
      <button
        ref={anchorRef} type="button" onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox" aria-expanded={open}
        className={cn(
          'input flex w-full items-center gap-3 text-left',
          open && 'border-brand-500 ring-4 ring-brand-500/15',
        )}
      >
        {value ? (
          <>
            <ProductThumb product={value} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{value.name}</span>
              <span className="block truncate text-xs muted">{prodMeta(value)}</span>
            </span>
            <span className="shrink-0 font-bold tabular text-brand-500">{money(value.price, value.currency)}</span>
          </>
        ) : (
          <>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg surface muted">
              <Package className="h-5 w-5" />
            </span>
            <span className="flex-1 muted">Sotuvdagi mahsulotni tanlang…</span>
          </>
        )}
        <ChevronDown className={cn('h-4 w-4 shrink-0 transition muted', open && 'rotate-180')} />
      </button>

      {open && pos && (
        <div
          ref={panelRef}
          style={{
            position: 'fixed',
            left: pos.left, width: pos.width,
            top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight,
          }}
          className="card z-50 flex animate-fade-in flex-col overflow-hidden rounded-xl shadow-lift"
        >
          <div className="relative shrink-0 border-b p-2">
            <Search className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 muted" />
            <input
              ref={inputRef} className="input pl-9" value={term} onKeyDown={onKeyDown}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Nom, ID, IMEI yoki seriya..."
            />
          </div>

          <div ref={listRef} role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {isFetching && !items.length ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm muted">
                <Spinner /> Qidirilmoqda...
              </div>
            ) : items.length === 0 ? (
              <div className="px-3 py-10 text-center text-sm muted">
                Sotuvda bunday mahsulot topilmadi
              </div>
            ) : items.map((p, i) => {
              const isSel = value?.id === p.id;
              return (
                <button
                  key={p.id} type="button" role="option" aria-selected={isSel}
                  onMouseEnter={() => setActive(i)} onClick={() => pick(p)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition',
                    i === activeIdx && 'bg-brand-500/10',
                  )}
                >
                  <ProductThumb product={p} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className="block truncate text-xs muted">{prodMeta(p)}</span>
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular text-brand-500">{money(p.price, p.currency)}</span>
                  {isSel && <Check className="h-4 w-4 shrink-0 text-brand-500" />}
                </button>
              );
            })}
          </div>

          <div className="shrink-0 border-t px-3 py-1.5 text-[11px] muted">
            {items.length} ta mahsulot · ↑↓ tanlash, Enter tasdiqlash
          </div>
        </div>
      )}
    </>
  );
}

function OrderForm({ open, onClose, onCreated }) {
  // Tanlangan mahsulot to'liq saqlanadi: qidiruv natijasi o'zgarsa ham
  // rasmi va narxi ko'rinib turishi kerak
  const [picked, setPicked] = useState(null);
  const [form, setForm] = useState({
    client_name: '', client_phone: '', status: 'Band qilingan',
    zalog_sum: '', pay_type: 'Naqd', delivery_type: 'Olib ketadi', delivery_addr: '', note: '',
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Yaratilgandan keyin forma yopiladi va chek taklifi ochiladi —
  // chekni chop etish esdan chiqib qolmasligi uchun
  const create = useAction((payload) => api.post('/orders', payload), {
    invalidate: ['orders', 'products', 'dashboard', 'zalogs', 'clients'],
    onSuccess: (data) => {
      onClose();
      onCreated?.(data.order_id);
    },
  });

  const isReserved = form.status === 'Band qilingan';
  const price = Number(picked?.price ?? 0);
  const zalog = Number(form.zalog_sum || 0);
  const remaining = isReserved ? Math.max(0, price - zalog) : 0;

  const payField = (
    <select className="input" value={form.pay_type} onChange={set('pay_type')}>
      {PAY_TYPES.map((p) => <option key={p}>{p}</option>)}
    </select>
  );

  return (
    <Modal
      open={open} onClose={onClose} size="md"
      title="Yangi buyurtma" subtitle="Mahsulot va mijoz ma'lumotlarini kiriting"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={create.isPending}>Bekor qilish</button>
          <button
            className="btn-primary"
            disabled={create.isPending || !picked}
            onClick={() => create.mutate({ ...form, product_id: picked.id })}
          >
            {create.isPending && <Spinner />} Yaratish
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Mahsulot" required>
          <ProductPicker value={picked} onChange={setPicked} />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mijoz ismi" required>
            <input className="input" value={form.client_name} onChange={set('client_name')} placeholder="Aziz Karimov" />
          </Field>
          <Field label="Telefon" required hint="Mavjud mijoz shu raqam bo'yicha topiladi">
            <input className="input" value={form.client_phone} onChange={set('client_phone')} placeholder="+998 90 123 45 67" />
          </Field>
          <Field label="Buyurtma turi">
            <select className="input" value={form.status} onChange={set('status')}>
              <option value="Band qilingan">Band qilish (zalog bilan)</option>
              <option value="Sotildi">Darhol sotish</option>
            </select>
          </Field>

          {/* Darhol sotishda to'lov hozir bo'ladi, band qilishda esa keyin —
              shuning uchun savol ham, joylashuvi ham boshqacha */}
          {isReserved ? (
            <Field label="Zalog summasi ($)">
              <input type="number" step="0.01" min="0" max={price} className="input"
                value={form.zalog_sum} onChange={set('zalog_sum')} placeholder="0.00" />
            </Field>
          ) : (
            <Field label="To'lov turi">{payField}</Field>
          )}

          <Field label="Yetkazish">
            <select className="input" value={form.delivery_type} onChange={set('delivery_type')}>
              {DELIVERY.map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          {form.delivery_type !== 'Olib ketadi' && (
            <div className="sm:col-span-2">
              <Field label="Manzil">
                <input className="input" value={form.delivery_addr} onChange={set('delivery_addr')} />
              </Field>
            </div>
          )}

          {isReserved && (
            <div className="sm:col-span-2">
              <Field
                label="Yetib borgandan keyin qaysi to'lov usulida to'laydi?"
                labelClass="normal-case tracking-normal"
              >
                {payField}
              </Field>
            </div>
          )}

          <div className="sm:col-span-2">
            <Field label="Izoh">
              <textarea className="input min-h-[70px] resize-y" value={form.note} onChange={set('note')} />
            </Field>
          </div>
        </div>

        {picked && isReserved && (
          <div className="rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
            <div className="flex justify-between text-sm">
              <span className="muted">Zalog</span><span className="font-semibold tabular">{money(zalog)}</span>
            </div>
            <div className="mt-1 flex justify-between text-sm font-bold">
              <span>Qolgan to'lov</span><span className="tabular text-brand-500">{money(remaining)}</span>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function OrderDetail({ open, onClose, order }) {
  const { user } = useAuth();
  if (!order) return null;
  const rows = [
    ['Buyurtma ID', order.id], ['Mijoz', order.client_name], ['Telefon', order.client_phone],
    ['Mahsulot', order.prod_name], ['Kategoriya', order.prod_cat], ['Hamkor', order.partner_name],
    ['Narx', money(order.price, order.currency)], ['Zalog', money(order.zalog_sum, order.currency)],
    ['Qolgan', money(order.remaining_sum, order.currency)], ["To'lov turi", order.pay_type],
    ['Yetkazish', order.delivery_type], ['Manzil', order.delivery_addr],
    ['Sotuvchi', order.seller_name], ['Sana', order.created_uz],
  ].filter(([, v]) => v);

  return (
    <Modal
      open={open} onClose={onClose} title="Buyurtma tafsilotlari" subtitle={order.id}
      footer={<button className="btn-ghost" onClick={() => printOrder(order, user?.name)}><Printer className="h-4 w-4" /> Chop etish</button>}
    >
      <div className="mb-4"><Badge status={order.status} /></div>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b py-1.5 text-sm">
            <dt className="muted">{k}</dt><dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {order.note && (
        <div className="mt-4 rounded-xl surface-2 p-3">
          <p className="mb-1 text-xs font-semibold muted">Izoh</p>
          <p className="text-sm">{order.note}</p>
        </div>
      )}
    </Modal>
  );
}

/**
 * Buyurtma yaratilgandan so'ng darhol chiqadigan chek taklifi.
 *
 * Chekda buyurtma raqami, sotuvchi ismi va rasmiy sana bo'lishi kerak —
 * bularni server shakllantiradi, shuning uchun yozuvni qaytadan so'raymiz.
 * Ro'yxatdagi "Chop etish" tugmasi o'z joyida qoladi: chek keyin ham
 * istalgan vaqtda qayta chiqariladi.
 */
function ReceiptPrompt({ orderId, onClose }) {
  const { user } = useAuth();
  const { data, isLoading, error } = useList(`order-${orderId}`, `/orders/${orderId}`);
  const order = data?.order;

  const doPrint = () => {
    if (!order) return;
    printOrder(order, user?.name);
    onClose();
  };

  return (
    <Modal
      open onClose={onClose} size="sm"
      title="Chek chiqarilsinmi?" subtitle={orderId}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Kerak emas</button>
          <button className="btn-primary" onClick={doPrint} disabled={isLoading || !order}>
            {isLoading ? <Spinner /> : <Printer className="h-4 w-4" />} Chekni chiqarish
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-500">
          <ReceiptText className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 pt-1.5">
          <p className="text-sm">
            Buyurtma yaratildi. Mijoz uchun chekni hozir chop etishingiz mumkin.
          </p>
          {error && (
            <p className="mt-2 text-sm text-rose-500">
              Chek ma'lumotini yuklab bo'lmadi — buyurtmani ro'yxatdan ochib chop eting.
            </p>
          )}
        </div>
      </div>

      {order && (
        <dl className="mt-4 rounded-xl surface-2 p-3">
          {[
            ['Mijoz', order.client_name],
            ['Mahsulot', order.prod_name],
            ['Narx', money(order.price, order.currency)],
            ['Qolgan', money(order.remaining_sum, order.currency)],
          ].filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-0.5 text-sm">
              <dt className="muted">{k}</dt>
              <dd className="min-w-0 truncate text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Modal>
  );
}

export default function Orders() {
  const { canSell } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const q = useDebounced(search);

  const form = useModal();
  const detail = useModal();
  const confirm = useModal();
  const receipt = useModal();

  const params = { page, limit: 30, q, status, date_from: dateFrom, date_to: dateTo };
  const { data, isLoading, error, refetch } = useList('orders', '/orders', params);

  const act = useAction(
    ({ id, action }) => api.post(`/orders/${id}/${action}`),
    { invalidate: ['orders', 'products', 'dashboard', 'zalogs'], onSuccess: confirm.hide },
  );

  const orders = data?.orders ?? [];
  const withReset = (setter) => (v) => { setter(v); setPage(1); };

  return (
    <>
      <PageHeader icon={ShoppingCart} title="Buyurtmalar" subtitle={`Jami ${data?.total ?? 0} ta buyurtma`}>
        {canSell && (
          <button className="btn-primary" onClick={form.show}>
            <Plus className="h-4 w-4" /> Yangi buyurtma
          </button>
        )}
      </PageHeader>

      <div className="card mb-4 flex flex-wrap gap-3 p-4">
        <SearchInput value={search} onChange={withReset(setSearch)} placeholder="Mijoz, telefon yoki ID..." className="min-w-[200px] flex-1" />
        <select className="input w-auto min-w-[150px]" value={status} onChange={(e) => withReset(setStatus)(e.target.value)}>
          <option value="">Barcha status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input type="date" className="input w-auto" value={dateFrom} onChange={(e) => withReset(setDateFrom)(e.target.value)} />
        <input type="date" className="input w-auto" value={dateTo} onChange={(e) => withReset(setDateTo)(e.target.value)} />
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
              <th className="th text-right">Narx</th>
              <th className="th text-right">Zalog</th>
              <th className="th">Holat</th>
              <th className="th">Sana</th>
              <th className="th text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={8}><TableSkeleton rows={6} cols={6} /></td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={8}><EmptyState icon={ShoppingCart} title="Buyurtma topilmadi" /></td></tr>
            ) : orders.map((o) => (
              <tr key={o.id} className="transition hover:bg-black/[.02] dark:hover:bg-white/[.02]">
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
                    <span className="block max-w-[180px] truncate">{o.prod_name ?? '—'}</span>
                  </div>
                </td>
                <td className="td text-right font-semibold tabular">{money(o.price)}</td>
                <td className="td text-right tabular muted">{money(o.zalog_sum)}</td>
                <td className="td"><Badge status={o.status} /></td>
                <td className="td whitespace-nowrap text-xs muted">{o.created_uz}</td>
                <td className="td">
                  <div className="flex justify-end gap-1">
                    <button className="btn-icon h-8 w-8" onClick={() => detail.show(o)} title="Batafsil">
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {canSell && o.status === 'Band qilingan' && (
                      <>
                        <button
                          className="btn-icon h-8 w-8 text-emerald-500 hover:bg-emerald-500/10"
                          title="Sotildi deb belgilash"
                          onClick={() => confirm.show({ ...o, action: 'complete' })}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                          title="Bekor qilish"
                          onClick={() => confirm.show({ ...o, action: 'cancel' })}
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
          <tfoot>
            <tr><td colSpan={8} className="p-0">
              <Pagination page={page} total={data?.total ?? 0} limit={30} onPage={setPage} />
            </td></tr>
          </tfoot>
        </TableWrap>
      )}

      {form.open && <OrderForm open onClose={form.hide} onCreated={receipt.show} />}
      {receipt.open && <ReceiptPrompt orderId={receipt.data} onClose={receipt.hide} />}
      <OrderDetail open={detail.open} onClose={detail.hide} order={detail.data} />
      <ConfirmDialog
        open={confirm.open} onClose={confirm.hide}
        loading={act.isPending}
        danger={confirm.data?.action === 'cancel'}
        title={confirm.data?.action === 'complete' ? 'Buyurtmani yakunlash' : 'Buyurtmani bekor qilish'}
        message={
          confirm.data?.action === 'complete'
            ? `${confirm.data?.id} yakunlanadi va mahsulot "Sotildi" holatiga o'tadi.`
            : `${confirm.data?.id} bekor qilinadi va mahsulot sotuvga qaytariladi.`
        }
        onConfirm={() => act.mutate({ id: confirm.data.id, action: confirm.data.action })}
      />
    </>
  );
}
