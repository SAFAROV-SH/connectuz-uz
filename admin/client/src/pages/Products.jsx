import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Package, Plus, Pencil, Trash2, Eye, BadgeCheck, Battery, Box, Store,
} from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { useAuth } from '../lib/auth';
import { money, fmtDate, cn } from '../lib/utils';
import { specsFor, initialSpecValues, reconcileSpecs } from '../lib/specs';
import SpecFields from '../components/SpecFields';
import ImagePicker from '../components/ImagePicker';
import {
  PageHeader, Badge, StatusOverlay, ImageScrim, SearchInput, Modal, ConfirmDialog,
  Field, EmptyState, ErrorState, TableSkeleton, Pagination, Spinner, PriceInput,
} from '../components/ui';

const STATUSES = ['Sotuvda', 'Band qilingan', 'Sotildi'];

/**
 * Forma bo'limi. Modul darajasida — komponentni render funksiyasi ichida
 * e'lon qilsak, har bosilgan harfda uning turi yangidan yaratiladi, React
 * butun bo'limni qaytadan o'rnatadi va input fokusni yo'qotadi (foydalanuvchi
 * "bitta harf yozsam input yopilib qoladi" deb aytgan xato aynan shu edi).
 */
const Section = ({ title, children }) => (
  <div className="mt-5 first:mt-0">
    <p className="mb-3 text-xs font-bold uppercase tracking-wider muted">{title}</p>
    <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

/** Mahsulot qo'shish/tahrirlash oynasi */
function ProductForm({ open, onClose, product, categories, partners }) {
  const qc = useQueryClient();
  const isEdit = Boolean(product);
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState(() => {
    // Hech narsa oldindan tanlanmaydi — hammasini foydalanuvchi qo'yadi
    const category = product?.category ?? '';
    const base = {
      name: '', category, partner_id: '',
      buy_price: '', price: '', currency: 'USD', status: 'Sotuvda',
      ...initialSpecValues(category),
    };
    // Bazadagi NULL inputni "boshqarilmaydigan" holatga o'tkazadi — bo'sh satrga aylantiramiz
    for (const [k, v] of Object.entries(product ?? {})) base[k] = v ?? '';
    return base;
  });

  // Joriy kategoriyaning maydonlari — ro'yxat `lib/specs.js` da
  const specs = specsFor(form.category);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const set = (k) => (e) => {
    const v = e?.target?.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e?.target?.value ?? e;
    setField(k, v);
  };

  /**
   * Kategoriya almashganda yangi ro'yxatda yo'q maydonlar tozalanadi —
   * aks holda iPhone uchun yozilgan Face ID MacBook yozuviga ko'rinmay
   * yopishib qolardi
   */
  const changeCategory = (e) => {
    const category = e.target.value;
    setForm((f) => ({ ...reconcileSpecs(f, category), category }));
  };

  const save = useAction(
    (payload) => (isEdit ? api.put(`/products/${product.id}`, payload) : api.post('/products', payload)),
    { invalidate: ['products', 'dashboard'], onSuccess: () => { onClose(); qc.invalidateQueries({ queryKey: ['products'] }); } },
  );

  /**
   * Ro'yxat so'rovi rasmlarni faqat manzil satri qilib qaytaradi, o'chirish
   * uchun esa ularning `id` si kerak — shuning uchun tahrirlashda mahsulotni
   * alohida so'raymiz
   */
  const { data: detail } = useQuery({
    queryKey: ['product-images', product?.id],
    queryFn: () => api.get(`/products/${product.id}`),
    enabled: isEdit,
  });
  const existing = detail?.product?.images ?? [];

  const dropImage = useAction((imageId) => api.del(`/products/${product.id}/images/${imageId}`), {
    invalidate: ['products', 'product-images'],
  });

  const makeMain = useAction(
    (imageId) => api.put(`/products/${product.id}/images/${imageId}/main`),
    { invalidate: ['products', 'product-images'] },
  );

  function submit(e) {
    e.preventDefault();
    if (!form.name?.trim()) return;

    // Rasm bo'lsa FormData, bo'lmasa oddiy JSON — server ikkalasini ham qabul qiladi
    if (files.length) {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== null && v !== undefined && !['images', 'partner_name', 'partner_color', 'created_uz'].includes(k)) {
          fd.append(k, v);
        }
      });
      files.forEach((f) => fd.append('images', f));
      save.mutate(fd);
    } else {
      const { images, partner_name, partner_color, created_uz, created_at, ...clean } = form;
      save.mutate(clean);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Mahsulotni tahrirlash' : "Yangi mahsulot qo'shish"}
      subtitle={isEdit ? product.id : "Barcha majburiy maydonlarni to'ldiring"}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending && <Spinner />} {isEdit ? 'Saqlash' : "Qo'shish"}
          </button>
        </>
      }
    >
      <form onSubmit={submit}>
        <Section title="Asosiy ma'lumotlar">
          <div className="sm:col-span-2">
            <Field label="Mahsulot nomi" required>
              <input className="input" value={form.name} onChange={set('name')} placeholder="iPhone 14 Pro Max 256GB" required />
            </Field>
          </div>
          <Field label="Kategoriya" required>
            <select className="input" value={form.category} onChange={changeCategory}>
              <option value="" />
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Hamkor" required>
            <select className="input" value={form.partner_id} onChange={set('partner_id')}>
              <option value="" />
              {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Olish narxi" hint="Hamkorga to'lanadigan summa">
            <PriceInput
              value={form.buy_price} onValue={(v) => setField('buy_price', v)}
              currency={form.currency} onCurrency={(v) => setField('currency', v)}
            />
          </Field>
          <Field label="Narxi" required hint="Sotuv narxi">
            <PriceInput
              required
              value={form.price} onValue={(v) => setField('price', v)}
              currency={form.currency} onCurrency={(v) => setField('currency', v)}
            />
          </Field>
          <Field label="Status">
            <select className="input" value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </Section>

        <Section title={form.category ? `${form.category} xususiyatlari` : 'Xususiyatlar'}>
          {form.category ? (
            <SpecFields fields={specs} values={form} onChange={setField} />
          ) : (
            <p className="text-sm muted sm:col-span-2">
              Avval kategoriyani tanlang — maydonlar shunga qarab chiqadi.
            </p>
          )}
        </Section>

        <Section title="Rasmlar">
          <div className="sm:col-span-2">
            <ImagePicker
              existing={existing}
              onRemoveExisting={isEdit ? dropImage.mutate : undefined}
              onMakeMain={isEdit ? makeMain.mutate : undefined}
              removing={dropImage.isPending || makeMain.isPending}
              files={files}
              onChange={setFiles}
            />
          </div>
        </Section>
      </form>
    </Modal>
  );
}

/** Mahsulot batafsil ko'rinishi */
function ProductDetail({ open, onClose, product }) {
  if (!product) return null;
  const rows = [
    ['Kategoriya', product.category], ['Holati', product.condition],
    ['Batareya', product.battery ? `${product.battery}%` : null], ['Sikllar', product.cycle],
    ['Region', product.region], ['IMEI', product.imei], ['Serial', product.serial],
    ['Ekran', product.screen], ['Korpus', product.body], ['SIM', product.sim],
    ['Face ID', product.face_id], ['Touch ID', product.touch_id], ['True Tone', product.true_tone],
    ['Tugmalar', product.buttons], ['Kamera', product.camera], ['Dinamik', product.speaker],
    ['Klaviatura', product.keyboard], ['Portlar', product.ports], ['Zaryadlovchi', product.charger],
    ['Hamkor', product.partner_name], ['Qo\'shilgan', fmtDate(product.created_at)],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');

  return (
    <Modal open={open} onClose={onClose} size="lg" title={product.name} subtitle={product.id}>
      {product.images?.length > 0 && (
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
          {product.images.map((src) => (
            <img key={src} src={src} alt="" className="h-32 w-32 shrink-0 rounded-xl border object-cover" />
          ))}
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl surface-2 p-3">
          <p className="text-xs muted">Sotish narxi</p>
          <p className="text-lg font-bold tabular text-emerald-500">{money(product.price, product.currency)}</p>
        </div>
        <div className="rounded-xl surface-2 p-3">
          <p className="text-xs muted">Olish narxi</p>
          <p className="text-lg font-bold tabular">{money(product.buy_price, product.currency)}</p>
        </div>
        <div className="rounded-xl surface-2 p-3">
          <p className="text-xs muted">Foyda</p>
          <p className="text-lg font-bold tabular text-brand-500">
            {money(Number(product.price) - Number(product.buy_price), product.currency)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge status={product.status} />
        {/* Hamkor o'zi sotgan bo'lsa buyurtma bo'lmaydi — admin buni bilishi kerak */}
        {Number(product.self_sold) === 1 && (
          <span className="badge bg-slate-500/12 muted">
            <Store className="h-3 w-3" /> Hamkor o‘zi sotgan
          </span>
        )}
        {Number(product.box) === 1 && <span className="badge bg-slate-500/12 muted"><Box className="h-3 w-3" /> Qutisi bor</span>}
        {Number(product.verified) === 1 && <span className="badge bg-emerald-500/12 text-emerald-500"><BadgeCheck className="h-3 w-3" /> Tekshirilgan</span>}
      </div>

      <dl className="mt-5 grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b py-1.5 text-sm">
            <dt className="muted">{k}</dt>
            <dd className="text-right font-medium">{String(v)}</dd>
          </div>
        ))}
      </dl>

      {product.description && (
        <div className="mt-4 rounded-xl surface-2 p-3">
          <p className="mb-1 text-xs font-semibold muted">Tavsif</p>
          <p className="whitespace-pre-line text-sm">{product.description}</p>
        </div>
      )}

      {product.note && (
        <div className="mt-4 rounded-xl surface-2 p-3">
          <p className="mb-1 text-xs font-semibold muted">Izoh</p>
          <p className="text-sm">{product.note}</p>
        </div>
      )}
    </Modal>
  );
}

export default function Products() {
  const { canManage } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const q = useDebounced(search);

  const form = useModal();
  const detail = useModal();
  const remove = useModal();

  const params = { page, limit: 24, q, category, status };
  const { data, isLoading, error, refetch } = useList('products', '/products', params);
  const { data: catData } = useList('categories', '/categories');
  const { data: partnerData } = useList('partners', '/partners');

  const del = useAction((id) => api.del(`/products/${id}`), {
    invalidate: ['products', 'dashboard'],
    onSuccess: remove.hide,
  });

  const products = data?.products ?? [];
  const categories = catData?.categories ?? [];
  const partners = partnerData?.partners ?? [];

  // Filtr o'zgarganda birinchi sahifaga qaytamiz
  const withReset = (setter) => (v) => { setter(v); setPage(1); };

  return (
    <>
      <PageHeader icon={Package} title="Mahsulotlar" subtitle={`Jami ${data?.total ?? 0} ta mahsulot`}>
        {canManage && (
          <button className="btn-primary" onClick={() => form.show(null)}>
            <Plus className="h-4 w-4" /> Yangi mahsulot
          </button>
        )}
      </PageHeader>

      <div className="card mb-4 flex flex-wrap gap-3 p-4">
        <SearchInput value={search} onChange={withReset(setSearch)} placeholder="Nomi, ID yoki IMEI..." className="min-w-[220px] flex-1" />
        <select className="input w-auto min-w-[150px]" value={category} onChange={(e) => withReset(setCategory)(e.target.value)}>
          <option value="">Barcha kategoriya</option>
          {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        <select className="input w-auto min-w-[150px]" value={status} onChange={(e) => withReset(setStatus)(e.target.value)}>
          <option value="">Barcha status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-[300px]" />)}
        </div>
      ) : products.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Package}
            title="Mahsulot topilmadi"
            message={q || category || status ? "Filtrlarni o'zgartirib ko'ring" : "Birinchi mahsulotni qo'shing"}
            action={canManage && !q && <button className="btn-primary" onClick={() => form.show(null)}><Plus className="h-4 w-4" /> Mahsulot qo'shish</button>}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => (
              <div key={p.id} className="card group flex flex-col overflow-hidden transition hover:shadow-lift">
                <div className="relative aspect-[4/3] overflow-hidden surface-2">
                  {p.images?.[0] ? (
                    <img src={p.images[0]} alt={p.name} loading="lazy"
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="grid h-full place-items-center text-5xl">{p.emoji ?? '📱'}</div>
                  )}
                  <ImageScrim />
                  <span className="absolute left-2.5 top-2.5">
                    <StatusOverlay status={p.status} />
                  </span>
                  {Number(p.self_sold) === 1 && (
                    <span className="badge absolute bottom-2.5 left-2.5 bg-slate-900/85 text-white shadow-md ring-1 ring-black/15">
                      <Store className="h-3 w-3" /> Hamkor o‘zi sotgan
                    </span>
                  )}
                  {Number(p.verified) === 1 && (
                    <span className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-lg bg-emerald-500 text-white">
                      <BadgeCheck className="h-4 w-4" />
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="line-clamp-2 text-sm font-semibold">{p.name}</p>
                  <p className="mt-1 font-mono text-[11px] muted">{p.id}</p>

                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] muted">
                    {p.condition && <span className="rounded-md surface-2 px-1.5 py-0.5">{p.condition}</span>}
                    {p.battery && <span className="flex items-center gap-1 rounded-md surface-2 px-1.5 py-0.5"><Battery className="h-3 w-3" />{p.battery}%</span>}
                    {p.partner_name && <span className="truncate rounded-md surface-2 px-1.5 py-0.5">{p.partner_name}</span>}
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t pt-3">
                    <div>
                      <p className="text-lg font-bold tabular text-brand-500">{money(p.price, p.currency)}</p>
                      {canManage && Number(p.buy_price) > 0 && (
                        <p className="text-[11px] muted">olish: {money(p.buy_price, p.currency)}</p>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <button className="btn-icon h-8 w-8" onClick={() => detail.show(p)} title="Batafsil">
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {canManage && (
                        <>
                          <button className="btn-icon h-8 w-8" onClick={() => form.show(p)} title="Tahrirlash">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
                            onClick={() => remove.show(p)} title="O'chirish"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="card mt-4">
            <Pagination page={page} total={data?.total ?? 0} limit={24} onPage={setPage} />
          </div>
        </>
      )}

      {form.open && (
        <ProductForm
          // Boshqa mahsulotga o'tilganda forma holati yangidan qurilsin
          key={form.data?.id ?? 'new'}
          open={form.open} onClose={form.hide} product={form.data}
          categories={categories} partners={partners}
        />
      )}
      <ProductDetail open={detail.open} onClose={detail.hide} product={detail.data} />
      <ConfirmDialog
        open={remove.open} onClose={remove.hide}
        onConfirm={() => del.mutate(remove.data.id)}
        loading={del.isPending}
        title="Mahsulotni o'chirish"
        message={`"${remove.data?.name}" butunlay o'chiriladi. Bu amalni orqaga qaytarib bo'lmaydi.`}
      />
    </>
  );
}
