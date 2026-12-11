import { useState } from 'react';
import {
  PackagePlus, Plus, Pencil, Trash2, Clock, CheckCircle2, XCircle,
  Info, ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api';
import { useList, useAction, useDebounced, useModal } from '../lib/hooks';
import { cn, money } from '../lib/utils';
import { partnerSpecs, initialSpecValues, reconcileSpecs, SPEC_KEYS } from '../lib/specs';
import SpecFields from '../components/SpecFields';
import ImagePicker from '../components/ImagePicker';
import {
  PageHeader, SearchInput, EmptyState, ErrorState, Modal, ConfirmDialog,
  Field, Pagination, Spinner, PriceInput,
} from '../components/ui';

/**
 * MAHSULOT QO'SHISH ARIZALARI
 *
 * Hamkor mahsulotni to'g'ridan-to'g'ri sotuvga qo'ya olmaydi — ariza
 * yuboradi, administrator ko'rib chiqadi. Shu sababli bu sahifada sotuv
 * narxi ham, foyda ham yo'q: hamkor faqat o'zi olmoqchi bo'lgan summani
 * ("Narxi") yozadi.
 */

const LIMIT = 12;
const INVALIDATE = ['portal-subs', 'portal-summary'];

const TABS = [
  { value: '', label: 'Barchasi', count: 'total' },
  { value: 'Kutilmoqda', label: 'Kutilmoqda', count: 'pending' },
  { value: 'Tasdiqlandi', label: 'Tasdiqlangan', count: 'approved' },
  { value: 'Rad etildi', label: 'Rad etilgan', count: 'rejected' },
];

const STATUS_STYLE = {
  Kutilmoqda: { icon: Clock, cls: 'bg-amber-500/12 text-amber-600 dark:text-amber-400' },
  Tasdiqlandi: { icon: CheckCircle2, cls: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' },
  'Rad etildi': { icon: XCircle, cls: 'bg-rose-500/12 text-rose-600 dark:text-rose-400' },
};

function StatusChip({ status }) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.Kutilmoqda;
  const Icon = s.icon;
  return (
    <span className={cn('badge', s.cls)}>
      <Icon className="h-3 w-3" /> {status}
    </span>
  );
}

/** Bo'sh maydonlar formani bulg'amasligi uchun faqat to'ldirilganlari ko'rsatiladi */
const metaOf = (s) =>
  [s.condition, s.battery ? `${s.battery}%` : null, s.region, s.imei].filter(Boolean).join(' · ');

/**
 * Forma bo'limi. Modul darajasida — komponentni render ichida e'lon qilsak
 * har bosilgan harfda uning turi o'zgarib, React butun bo'limni qaytadan
 * o'rnatadi va input fokusni yo'qotadi.
 */
const Section = ({ title, children }) => (
  <div className="mt-5 first:mt-0">
    <p className="mb-3 text-xs font-bold uppercase tracking-wider muted">{title}</p>
    <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

// ── FORMA ────────────────────────────────────────────────────────

function SubmissionForm({ open, onClose, submission, categories }) {
  const isEdit = Boolean(submission);
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState(() => {
    // Hech narsa oldindan tanlanmaydi — hammasini hamkor o'zi qo'yadi
    const category = submission?.category ?? '';
    const base = {
      name: '', category, buy_price: '', currency: 'USD', ...initialSpecValues(category),
    };
    // Bazadagi NULL qiymat inputni "boshqarilmaydigan" holatga o'tkazadi —
    // shuning uchun bo'sh satrga aylantiramiz
    for (const [k, v] of Object.entries(submission ?? {})) base[k] = v ?? '';
    return base;
  });

  // Kategoriya maydonlari `lib/specs.js` da — xodimlar paneli bilan bir xil
  // ro'yxat. `admin: true` belgili maydonlar (Connect Verified) bu yerda yo'q:
  // ularni faqat tasdiqlayotgan xodim qo'yadi, server ham qabul qilmaydi.
  const specs = partnerSpecs(form.category);

  const setField = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const set = (k) => (e) => {
    const v = e?.target?.type === 'checkbox' ? (e.target.checked ? 1 : 0) : e?.target?.value ?? e;
    setField(k, v);
  };

  /** Kategoriya almashganda yangi ro'yxatda yo'q maydonlar tozalanadi */
  const changeCategory = (e) => {
    const category = e.target.value;
    setForm((f) => ({ ...reconcileSpecs(f, category), category }));
  };

  const save = useAction(
    (fd) => (isEdit ? api.put(`/portal/submissions/${submission.id}`, fd) : api.post('/portal/submissions', fd)),
    { invalidate: INVALIDATE, onSuccess: onClose },
  );

  // Mavjud rasmni o'chirish — faqat tahrirlashda ma'noga ega
  const dropImage = useAction((imageId) => api.del(`/portal/submissions/${submission.id}/images/${imageId}`), {
    invalidate: INVALIDATE,
  });

  const makeMain = useAction(
    (imageId) => api.put(`/portal/submissions/${submission.id}/images/${imageId}/main`),
    { invalidate: INVALIDATE },
  );

  /**
   * Server maydonlarni multipart'dan o'qiydi, shuning uchun doim FormData.
   *
   * Barcha kategoriyalarning kalitlari yuboriladi — joriy ro'yxatda yo'qlari
   * `reconcileSpecs()` da bo'shatilgan, ya'ni bazada ham tozalanadi.
   * `verified` yuborilsa ham server uni qabul qilmaydi (`SUB_FIELDS`).
   */
  function submit(e) {
    e.preventDefault();
    if (!form.name?.trim()) return;
    const fd = new FormData();
    ['name', 'category', 'buy_price', 'currency', ...SPEC_KEYS].forEach((k) => fd.append(k, form[k] ?? ''));
    files.forEach((f) => fd.append('images', f));
    save.mutate(fd);
  }

  const images = submission?.images ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Arizani tahrirlash' : "Yangi mahsulot qo'shish"}
      subtitle={isEdit && submission.status === 'Rad etildi'
        ? "Tuzatgach ariza qaytadan ko'rib chiqishga yuboriladi"
        : "Administrator tasdiqlagach mahsulot sotuvga chiqadi"}
      footer={(
        <>
          <button className="btn-ghost" onClick={onClose} disabled={save.isPending}>Bekor qilish</button>
          <button className="btn-primary" onClick={submit} disabled={save.isPending}>
            {save.isPending && <Spinner />} {isEdit ? 'Saqlash' : 'Yuborish'}
          </button>
        </>
      )}
    >
      <form onSubmit={submit}>
        <Section title="Asosiy ma'lumotlar">
          <div className="sm:col-span-2">
            <Field label="Mahsulot nomi" required>
              <input className="input" value={form.name} onChange={set('name')}
                placeholder="iPhone 14 Pro Max 256GB" required />
            </Field>
          </div>
          <Field label="Kategoriya" required>
            <select className="input" value={form.category} onChange={changeCategory}>
              <option value="" />
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Narxi" required hint="Siz shu mahsulot uchun olmoqchi bo'lgan summa">
            <PriceInput
              required
              value={form.buy_price} onValue={(v) => setField('buy_price', v)}
              currency={form.currency} onCurrency={(v) => setField('currency', v)}
            />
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
              existing={images}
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

// ── ARIZA KARTOCHKASI ────────────────────────────────────────────

function SubmissionCard({ sub, onEdit, onDelete }) {
  const main = sub.images?.[0];
  const editable = sub.status !== 'Tasdiqlandi';

  return (
    <div className="card flex flex-col overflow-hidden">
      {/* Balandlik rasmga emas, 4:3 nisbatga bog'liq */}
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden surface-2">
        {main ? (
          <img src={main.path} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-5xl">{sub.emoji ?? '📱'}</span>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/35 to-transparent" />
        <span className="absolute left-2 top-2"><StatusChip status={sub.status} /></span>
        {sub.images?.length > 1 && (
          <span className="badge absolute right-2 top-2 bg-slate-900/85 text-white">
            {sub.images.length} 📷
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="truncate text-sm font-semibold" title={sub.name}>{sub.name}</p>
        <p className="mt-0.5 truncate text-xs muted">{metaOf(sub) || sub.category}</p>

        <div className="mt-2.5 flex items-end justify-between gap-2 border-t pt-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide muted">Narxi</span>
          <span className="font-bold tabular text-brand-500">{money(sub.buy_price, sub.currency)}</span>
        </div>

        {sub.status === 'Rad etildi' && sub.reject_reason && (
          <p className="mt-2 rounded-xl bg-rose-500/10 p-2 text-[11px] text-rose-600 dark:text-rose-400">
            <b>Sabab:</b> {sub.reject_reason}
          </p>
        )}
        {sub.status === 'Tasdiqlandi' && (
          <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-emerald-500/10 p-2 text-[11px] text-emerald-600 dark:text-emerald-400">
            <ArrowRight className="h-3 w-3 shrink-0" />
            Sotuvga qo'shildi — <b className="font-mono">{sub.product_id}</b>
          </p>
        )}

        <p className="mt-2 text-[11px] muted">Yuborilgan: {sub.created_uz}</p>

        {editable && (
          <div className="mt-auto flex gap-2 pt-3">
            <button className="btn-ghost btn-sm flex-1" onClick={() => onEdit(sub)}>
              <Pencil className="h-3.5 w-3.5" /> Tahrirlash
            </button>
            <button
              className="btn-icon h-8 w-8 text-rose-500 hover:bg-rose-500/10"
              onClick={() => onDelete(sub)} title="O'chirish"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── SAHIFA ───────────────────────────────────────────────────────

export default function Submissions() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const form = useModal();
  const remove = useModal();

  const { data, isLoading, error, refetch } = useList(
    'portal-subs', '/portal/submissions', { page, limit: LIMIT, status, q },
  );
  const { data: catData } = useList('portal-categories', '/portal/categories');
  const categories = catData?.categories ?? [];

  const del = useAction((id) => api.del(`/portal/submissions/${id}`), {
    invalidate: INVALIDATE, onSuccess: remove.hide,
  });

  const submissions = data?.submissions ?? [];
  const counts = data?.counts ?? {};
  const pick = (v) => { setStatus(v); setPage(1); };

  // Formaga ro'yxatdagi eng so'nggi nusxani beramiz — rasm o'chirilganda
  // oyna ichidagi galereya darhol yangilanishi uchun
  const editing = form.data
    ? submissions.find((s) => s.id === form.data.id) ?? form.data
    : null;

  return (
    <>
      <PageHeader
        icon={PackagePlus}
        title="Mahsulot qo'shish"
        subtitle="Yuborilgan arizalar administrator tasdig'idan keyin sotuvga chiqadi"
      >
        <button className="btn-primary" onClick={() => form.show(null)} disabled={!categories.length}>
          <Plus className="h-4 w-4" /> Yangi mahsulot
        </button>
      </PageHeader>

      {Number(counts.rejected) > 0 && (
        <div className="card mb-4 flex items-start gap-3 border-rose-500/30 bg-rose-500/5 p-4">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <p className="text-sm">
            {counts.rejected} ta arizangiz rad etilgan. Sababini o'qib, tuzatib qayta yuboring —
            ariza avtomatik ravishda navbatga qaytadi.
          </p>
        </div>
      )}

      <div className="card mb-4 space-y-3 p-4">
        <SearchInput
          value={search}
          onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Nom, IMEI yoki seriya bo'yicha qidirish..."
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
      ) : submissions.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={PackagePlus}
            title="Ariza yo'q"
            message={q || status
              ? "Filtr bo'yicha natija topilmadi"
              : "Birinchi mahsulotingizni qo'shing — administrator ko'rib chiqadi"}
            action={!q && !status && (
              <button className="btn-primary" onClick={() => form.show(null)}>
                <Plus className="h-4 w-4" /> Mahsulot qo'shish
              </button>
            )}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {submissions.map((s) => (
              <SubmissionCard key={s.id} sub={s} onEdit={form.show} onDelete={remove.show} />
            ))}
          </div>
          {(data?.total ?? 0) > LIMIT && (
            <div className="card mt-4">
              <Pagination page={page} total={data.total} limit={LIMIT} onPage={setPage} />
            </div>
          )}
        </>
      )}

      <div className="mt-4 flex items-start gap-2.5 rounded-xl surface-2 p-3 text-xs muted">
        <Info className="mt-px h-3.5 w-3.5 shrink-0" />
        <p>
          Sotuv narxini kompaniya belgilaydi. Siz kiritgan summa — mahsulot sotilgach
          sizga to'lanadigan qism va u hisob-kitobda aynan shu ko'rinishda hisoblanadi.
        </p>
      </div>

      {form.open && (
        <SubmissionForm
          key={form.data?.id ?? 'new'}
          open={form.open}
          onClose={form.hide}
          submission={editing}
          categories={categories}
        />
      )}
      <ConfirmDialog
        open={remove.open}
        onClose={remove.hide}
        loading={del.isPending}
        title="Arizani o'chirish"
        message={`"${remove.data?.name}" arizasi butunlay o'chiriladi.`}
        onConfirm={() => del.mutate(remove.data.id)}
      />
    </>
  );
}
