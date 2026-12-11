/**
 * Buyurtma yaratish — operator telefon orqali qabul qilgan buyurtma.
 *
 * ── BU BO'LIM JONLI DO'KONGA YOZADI ──────────────────────────────
 *
 * Panelning qolgan uchta bo'limidan farqi shu: yaratilgan buyurtma
 * HAQIQIY. Ombor qoldig'i kamayadi, promokod yonadi, mijozga
 * bildirishnoma ketadi va buyurtma yig'ish oqimiga tushadi. Shuning
 * uchun:
 *
 *   · "Yaratish" tugmasi OPTIMISTIK emas — javob kelguncha hech narsa
 *     "bo'ldi" deb ko'rsatilmaydi;
 *   · tugmadan keyin tasdiq oynasi chiqadi va u nima sodir bo'lishini
 *     ochiq yozadi (summa, mijoz, xabar ketishi);
 *   · yaratilgandan keyin shakl tozalanadi va buyurtma raqami
 *     ko'rsatiladi — operator uni telefonda darhol aytadi.
 *
 * ── SUMMA BRAUZERDA HISOBLANMAYDI ────────────────────────────────
 *
 * Ekrandagi har bir son serverdan keladi (`POST /orders/quote`).
 * Narx mahsulot hujjatida, yetkazish qoidasi esa serverda — ularni
 * bu yerda takrorlash ekrandagi summani bazaga yoziladiganidan
 * uzib qo'yardi. Mijoz esa ekrandagi sonni eshitadi.
 */
import { useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faBoxOpen, faCheck, faCircleInfo, faMagnifyingGlass, faMinus, faPlus, faReceipt,
  faSpinner, faTag, faTrashCan, faTriangleExclamation, faTruckFast, faUser, faUserTag, faWallet, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import ProductPicker, { variantNomi } from './ProductPicker';
import CustomerPicker from './CustomerPicker';
import { usePickupOffices, useQuote, useCreateOrder } from '../hooks/useNewOrder';
import {
  BOSH_SHAKL, DELIVERY_TYPES, PAYMENT_METHODS, PICKUP_TYPES, nimaYetishmaydi,
} from '../config/new-order';
import { money, number, phone as fmtPhone } from '../lib/format';

const BRAND = 'oklch(0.52 0.13 256)';
const DANGER = 'oklch(0.55 0.19 25)';
const SUCCESS = 'oklch(0.55 0.13 155)';

/** Tanlov tugmasi — yetkazish, to'lov va boshqalar uchun bitta ko'rinish. */
function Chip({ faol, onClick, children, rang = BRAND }) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors"
      style={{
        borderColor: faol ? rang : 'var(--border)',
        background: faol ? `color-mix(in oklch, ${rang} 12%, transparent)` : 'transparent',
        color: faol ? rang : 'var(--text)',
      }}
    >
      {children}
    </button>
  );
}

/**
 * Shaklning bitta bo'limi — alohida karta.
 *
 * Har bo'lim ramkada, tartib raqami va ikonkasi bilan: operator
 * telefonda gaplashib turib shaklni ko'z bilan tez kezadi va qaysi
 * qadamda turganini adashtirmaydi.
 */
function Bolim({ n, icon, title, hint, children }) {
  return (
    <section
      className="rounded-2xl border p-4 shadow-sm sm:p-5"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <header className="mb-4 flex items-start gap-3">
        <span
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[14px]"
          style={{ background: `color-mix(in oklch, ${BRAND} 12%, transparent)`, color: BRAND }}
        >
          <FontAwesomeIcon icon={icon} />
          {n && (
            <span
              className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-[9.5px] font-bold text-white"
              style={{ background: BRAND, boxShadow: '0 0 0 2px var(--surface)' }}
            >
              {n}
            </span>
          )}
        </span>
        <div className="min-w-0 pt-0.5">
          <h2 className="text-[14.5px] font-semibold leading-tight">{title}</h2>
          {hint && <p className="mt-0.5 text-[12px] leading-snug" style={{ color: 'var(--text-dim)' }}>{hint}</p>}
        </div>
      </header>
      {children}
    </section>
  );
}

const input = {
  borderColor: 'var(--border)',
  background: 'var(--surface-2)',
};

/** Hisob qatori. */
function Qator({ label, value, bold, rang }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span style={{ color: 'var(--text-dim)' }}>{label}</span>
      <span className={bold ? 'text-base font-bold' : ''} style={rang ? { color: rang } : undefined}>{value}</span>
    </div>
  );
}

// ── Pochta bo'limi ───────────────────────────────────
/**
 * Bo'lim tanlash — BITTA QIDIRUV MAYDONI.
 *
 * ── NEGA "REJIM" TUGMALARI YO'Q ───────────────────────
 *
 * Ilgari ikkita tugma turardi: "Ro'yxatdan tanlash" va "Qo'lda
 * kiritish". Operator uchun bu ortiqcha qadam edi — u bo'lim nomini
 * yoki indeksini biladi, qaysi rejimda qidirishini emas.
 *
 * Qo'lda kiritish esa buzuq edi: maydonga BIRINCHI harf yozilishi
 * bilan `pickupOffice.name` to'lib qolardi, komponent esa "bo'lim
 * tanlandi" ko'rinishiga o'tib, maydonning o'zi yo'qolardi. Ya'ni
 * bitta harfdan keyin yozib bo'lmasdi.
 *
 * Endi bitta maydon: yozilgan sari bazadan qidiriladi (nom, manzil
 * va INDEKS bo'yicha). Bo'lim faqat ro'yxatdan BOSILGANDA tanlanadi,
 * ya'ni yozib turgan matn hech qachon tanlovga aylanib qolmaydi.
 *
 * ── TOPILMAGANDA ──────────────────────────────────
 *
 * UzPost — to'liq ro'yxat (1775 ta) tashuvchining o'zidan, lotin
 * yoki kirillda yozilsa ham topiladi. BTS ro'yxati hali O'Z
 * buyurtmalarimizdan yig'iladi, shuning uchun unda hech kimga
 * jo'natilmagan bo'lim bo'lmasligi mumkin — bunda yozilgan matnni
 * o'sha holicha qabul qiladigan bitta tugma chiqadi. U alohida rejim
 * emas, natija yo'q bo'lgandagina ko'rinadi.
 */
/**
 * Bo'limning INDEKSI — tashuvchiga qarab boshqa maydonda turadi.
 *
 * O'lchandi (jonli baza): BTS'da `branchCode` 94/94 to'lgan,
 * `postcode` esa 0/94 — ya'ni hech qachon. UzPost'da aksincha.
 * Shuning uchun ekranda "qaysi biri bo'lsa o'sha" ko'rsatiladi:
 * operator uchun ikkalasi ham bitta narsa — bo'limning raqami.
 */
const bolimIndeksi = (o) => o?.postcode ?? o?.branchCode ?? null;

function OfficePicker({ form, set }) {
  const [q, setQ] = useState('');
  const { data, isFetching } = usePickupOffices(form.deliveryType, q);
  const royxat = data?.data || [];
  const o = form.pickupOffice;

  // ── Tanlangan bo'lim ──
  if (o) {
    return (
      <div
        className="flex items-start gap-2.5 rounded-xl border p-3"
        style={{ borderColor: SUCCESS, background: `color-mix(in oklch, ${SUCCESS} 8%, transparent)` }}
      >
        <FontAwesomeIcon icon={faCheck} className="mt-0.5 text-xs" style={{ color: SUCCESS }} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">{o.name}</p>
          {(o.address || bolimIndeksi(o)) && (
            <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
              {[o.address, bolimIndeksi(o)].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <button
          onClick={() => { set({ pickupOffice: null }); setQ(''); }}
          className="shrink-0 text-[11.5px]"
          style={{ color: 'var(--text-dim)' }}
        >
          <FontAwesomeIcon icon={faXmark} className="mr-1" />
          almashtirish
        </button>
      </div>
    );
  }

  const soraldi = q.trim();
  const bosh = !isFetching && !royxat.length;

  return (
    <>
      <div
        className="flex items-center gap-2 rounded-lg border px-3 py-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <FontAwesomeIcon
          icon={isFetching ? faSpinner : faMagnifyingGlass}
          spin={isFetching}
          className="text-xs"
          style={{ color: 'var(--text-dim)' }}
        />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Bo‘lim nomi, manzili yoki indeksi"
          className="w-full bg-transparent text-sm outline-none"
        />
        {q && (
          <button onClick={() => setQ('')} className="shrink-0" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faXmark} className="text-xs" />
          </button>
        )}
      </div>

      {/* Ro'yxat maydonning ostida, aylanadigan qilib: 50 ta bo'lim
          sahifani cho'zib yuborsa, pastdagi hisob ko'rinmay qolardi. */}
      {royxat.length > 0 && (
        <div className="no-scrollbar mt-1.5 max-h-56 space-y-1 overflow-y-auto">
          {royxat.map((x, i) => (
            <button
              key={`${x.officeId ?? x.branchCode ?? x.name}-${i}`}
              onClick={() => { set({ pickupOffice: x }); setQ(''); }}
              className="w-full rounded-lg border px-3 py-2 text-left"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="block text-[12.5px]">{x.name}</span>
              {(x.address || bolimIndeksi(x)) && (
                <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {[x.address, bolimIndeksi(x)].filter(Boolean).join(' · ')}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Topilmadi — yozilgani o'sha holicha olinadi. */}
      {bosh && soraldi.length >= 2 && (
        <button
          onClick={() => { set({ pickupOffice: { name: soraldi } }); setQ(''); }}
          className="mt-1.5 w-full rounded-lg border border-dashed py-2 text-[12px]"
          style={{ borderColor: BRAND, color: BRAND }}
        >
          Topilmadi — «{soraldi}» nomi bilan qo‘shish
        </button>
      )}

      {bosh && soraldi.length < 2 && (
        <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
          Bo‘lim nomini, manzilini yoki indeksini yozing.
        </p>
      )}
    </>
  );
}

// ── Asosiy komponent ─────────────────────────────────────────────
export default function NewOrder({ onMenu }) {
  const [form, setForm] = useState(BOSH_SHAKL);
  /**
   * Shakl necha marta tozalangan.
   *
   * `CustomerPicker` va `OfficePicker` ning O'Z holati bor (qidiruv
   * matni, ochiq oyna). `setForm(BOSH_SHAKL)` ularga yetib bormaydi:
   * buyurtma yaratilgandan keyin oldingi mijozning raqami qidiruv
   * maydonida qolib, topilgan mijoz ro'yxatda turaverardi — operator
   * keyingi qo'ng'iroqda uni tasodifan qayta tanlab yuborishi mumkin
   * edi. `key` o'zgarganda React komponentni yangidan yaratadi.
   */
  const [tozalash, setTozalash] = useState(0);
  const [picker, setPicker] = useState(false);
  const [tasdiq, setTasdiq] = useState(false);
  const [natija, setNatija] = useState(null);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  /**
   * ICHKI obyektni yangilash — `set({ customer: {…form.customer} })` EMAS.
   *
   * Ikkita maydon ketma-ket, render orasida to'ldirilsa (ismni yozib
   * bo'lib darhol familiyaga o'tish, yoki qo'yib yuborish), ikkinchi
   * `onChange` hali ESKI `form.customer` nusxasini ko'radi va birinchi
   * yozilgan qiymatni ustidan o'chirib yuboradi. Sinovda aynan shunday
   * bo'ldi: ism yo'qolib, bazaga sukutdagi "Mijoz" yozilib ketdi.
   *
   * Yangi qiymat shuning uchun har doim O'SHA PAYTDAGI holatdan
   * hisoblanadi.
   */
  const setIchki = (kalit, patch) =>
    setForm((f) => ({ ...f, [kalit]: { ...(f[kalit] || {}), ...patch } }));

  const { data: q, error: quoteError, isFetching: hisoblanmoqda } = useQuote(form);
  /**
   * Mahsulot yo'q bo'lsa hisob ham YO'Q.
   *
   * `useQuote` oxirgi javobni keshda saqlaydi (`placeholderData`) — bu
   * ataylab: qator qo'shilganda taxta bir lahza bo'shab, summa
   * sakramasin. Lekin buyurtma yaratilib shakl tozalangach o'sha kesh
   * ekranda qolardi: bo'sh shaklning ostida oldingi buyurtmaning
   * summasi va chegirmasi turardi. Operator keyingi qo'ng'iroqda uni
   * yangisiniki deb o'qishi mumkin edi.
   */
  const hisob = form.products.length ? (q?.data || null) : null;
  const yarat = useCreateOrder();

  // Qatorlardagi "qoldiq yetarli" belgisi serverdan keladi — uni
  // shaklga qaytarib yozamiz, `nimaYetishmaydi` shundan o'qiydi.
  const qatorlar = useMemo(() => {
    if (!hisob) return form.products;
    return form.products.map((p) => {
      const s = hisob.products.find(
        (x) => x.productId === p.productId
          && (x.colorLabel ?? null) === (p.colorLabel ?? null)
          && (x.modelLabel ?? null) === (p.modelLabel ?? null),
      );
      return s ? { ...p, price: s.price, stock: s.stock, yetarli: s.yetarli, title: s.title, image: s.image } : p;
    });
  }, [form.products, hisob]);

  const yetishmayapti = nimaYetishmaydi({ ...form, products: qatorlar });
  const tayyor = !yetishmayapti && !quoteError && Boolean(hisob);

  const tur = DELIVERY_TYPES.find((d) => d.key === form.deliveryType);
  const olibKetish = tur?.pickup && form.pickupType === 'pickup';

  /** Mahsulot qo'shish — bir xil variant bo'lsa soni oshadi. */
  const qosh = (p, v) => {
    setPicker(false);
    setForm((f) => {
      const bor = f.products.findIndex(
        (x) => x.productId === p._id
          && (x.colorLabel ?? null) === (v.colorLabel ?? null)
          && (x.modelLabel ?? null) === (v.modelLabel ?? null),
      );
      if (bor >= 0) {
        const nusxa = [...f.products];
        nusxa[bor] = { ...nusxa[bor], count: nusxa[bor].count + 1 };
        return { ...f, products: nusxa };
      }
      return {
        ...f,
        products: [...f.products, {
          productId: p._id,
          title: p.title,
          image: p.image,
          colorLabel: v.colorLabel ?? null,
          modelLabel: v.modelLabel ?? null,
          count: 1,
          price: v.price,
          stock: v.stock,
        }],
      };
    });
  };

  const sonOzgar = (i, delta) => setForm((f) => {
    const nusxa = [...f.products];
    const yangi = nusxa[i].count + delta;
    if (yangi < 1) return f;
    nusxa[i] = { ...nusxa[i], count: yangi };
    return { ...f, products: nusxa };
  });

  const ochir = (i) => setForm((f) => ({ ...f, products: f.products.filter((_, x) => x !== i) }));

  const yuborish = () => {
    yarat.mutate(form, {
      onSuccess: (r) => {
        setTasdiq(false);
        setNatija(r.data);
        // Shakl to'liq tozalanadi: operator keyingi qo'ng'iroqqa o'tadi
        // va oldingi mijozning manzili yangisiga yopishib qolmasin.
        setForm(BOSH_SHAKL);
        setTozalash((n) => n + 1);
      },
    });
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      <header
        className="flex shrink-0 items-center gap-2 border-b px-3 py-2.5"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <button
          onClick={onMenu}
          aria-label="Menyu"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
          style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
        >
          <FontAwesomeIcon icon={faBars} className="text-xs" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-sm font-semibold">
            Buyurtma yaratish
            {hisoblanmoqda && (
              <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" style={{ color: 'var(--text-dim)' }} />
            )}
          </h1>
          <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
            Telefon orqali qabul qilingan buyurtma
          </p>
        </div>
        {form.products.length > 0 && (
          <button
            onClick={() => { setForm(BOSH_SHAKL); setNatija(null); setTozalash((n) => n + 1); }}
            className="shrink-0 rounded-lg border px-2.5 py-1 text-[11.5px]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
          >
            Tozalash
          </button>
        )}
      </header>

      <div className="no-scrollbar flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl space-y-4 p-3 sm:p-6">
          {/* ── Yaratilgan buyurtma ──
              Raqam operatorga DARHOL kerak: u telefonda turibdi va uni
              mijozga aytadi. Shuning uchun xabar shaklning tepasida,
              qo'lda yopilgunicha turadi. */}
          {natija && (
            <div
              className="rounded-2xl border p-4"
              style={{ borderColor: SUCCESS, background: `color-mix(in oklch, ${SUCCESS} 8%, transparent)` }}
            >
              <div className="flex items-start gap-2.5">
                <FontAwesomeIcon icon={faCheck} className="mt-1" style={{ color: SUCCESS }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Buyurtma yaratildi</p>
                  <p className="mt-0.5 font-mono text-base font-bold">{natija.orderNumber}</p>
                  <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
                    {money(natija.finalAmount)}
                    {' · '}
                    {`${natija.customer.firstName} ${natija.customer.lastName}`.trim()}
                    {' · '}
                    {fmtPhone(natija.customer.phoneNumber)}
                  </p>
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    {natija.customer.yangi && 'Mijozga yangi hisob ochildi. '}
                    {natija.notified
                      ? 'Mijozga bildirishnoma yuborildi.'
                      : '⚠️ Bildirishnoma yuborilmadi — mijozga o‘zingiz ayting.'}
                  </p>
                </div>
                <button onClick={() => setNatija(null)} className="shrink-0" style={{ color: 'var(--text-dim)' }}>
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>
            </div>
          )}

          {/* ── Mahsulotlar ── */}
          <Bolim n={1} icon={faBoxOpen} title="Mahsulotlar" hint="Mijoz buyurtma qilayotgan mahsulot va soni">
            {qatorlar.length > 0 && (
              <div className="mb-2 space-y-2">
                {qatorlar.map((p, i) => (
                  <div
                    key={`${p.productId}-${p.colorLabel}-${p.modelLabel}`}
                    className="flex items-center gap-2.5 rounded-xl border p-2.5"
                    style={{ borderColor: p.yetarli === false ? DANGER : 'var(--border)' }}
                  >
                    {p.image ? (
                      <img src={p.image} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" style={{ background: 'var(--surface-2)' }} loading="lazy" />
                    ) : (
                      <div className="h-11 w-11 shrink-0 rounded-lg" style={{ background: 'var(--surface-2)' }} />
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] leading-tight">{p.title}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                        {variantNomi(p)}
                        {p.price != null && ` · ${money(p.price)}`}
                      </p>
                      {p.yetarli === false && (
                        <p className="text-[11px] font-medium" style={{ color: DANGER }}>
                          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1 text-[9px]" />
                          omborda {number(p.stock)} dona qoldi
                        </p>
                      )}
                    </div>

                    {/* Soni */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => sonOzgar(i, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
                      >
                        <FontAwesomeIcon icon={faMinus} className="text-[10px]" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">{p.count}</span>
                      <button
                        onClick={() => sonOzgar(i, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
                      >
                        <FontAwesomeIcon icon={faPlus} className="text-[10px]" />
                      </button>
                    </div>

                    <button onClick={() => ochir(i)} className="shrink-0 px-1" style={{ color: 'var(--text-dim)' }}>
                      <FontAwesomeIcon icon={faTrashCan} className="text-xs" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => setPicker(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-[13px] font-medium"
              style={{ borderColor: BRAND, color: BRAND }}
            >
              <FontAwesomeIcon icon={faPlus} className="text-[11px]" />
              Mahsulot qo‘shish
            </button>
          </Bolim>

          {/* ── Mijoz ── */}
          <Bolim n={2} icon={faUser} title="Mijoz" hint="Avval telefon raqamini yozing — bazada bo‘lsa o‘zi chiqadi">
            <CustomerPicker key={`mijoz-${tozalash}`} form={form} set={set} setIchki={setIchki} />
          </Bolim>

          {/* ── Yetkazish ── */}
          <Bolim n={3} icon={faTruckFast} title="Yetkazish" hint="Tashuvchi va manzil yoki pochta bo‘limi">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {DELIVERY_TYPES.map((d) => (
                <Chip
                  key={d.key}
                  faol={form.deliveryType === d.key}
                  rang={d.color}
                  onClick={() => set({
                    deliveryType: d.key,
                    // `pickupType` TEGILMAYDI. Tezkorda u baribir
                    // ishlatilmaydi (`shaklniYubor` uni `null` qiladi),
                    // lekin ustiga 'home' yozib qo'yilsa, operator
                    // "Tezkor" ni bosib ko'rib UzPost'ga qaytganda
                    // oldin tanlagan "olib ketadi" jimgina uyga
                    // yetkazishga aylanib qolardi — narx ham,
                    // manzil maydoni ham o'zgarib ketardi.
                    //
                    // Bo'lim esa TOZALANADI: UzPost bo'limi BTS uchun
                    // yaramaydi, ro'yxat ham tashuvchi bo'yicha alohida.
                    pickupOffice: d.key === form.deliveryType ? form.pickupOffice : null,
                    deliveryFee: null,
                  })}
                >
                  {d.label}
                </Chip>
              ))}
            </div>

            {tur?.pickup && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {PICKUP_TYPES.map((p) => (
                  <Chip
                    key={p.key}
                    faol={form.pickupType === p.key}
                    onClick={() => set({ pickupType: p.key, deliveryFee: null })}
                  >
                    {p.label}
                  </Chip>
                ))}
              </div>
            )}

            {olibKetish ? (
              <OfficePicker key={`bolim-${tozalash}-${form.deliveryType}`} form={form} set={set} />
            ) : (
              <>
                <textarea
                  rows={2}
                  value={form.address}
                  onChange={(e) => set({ address: e.target.value })}
                  placeholder="Manzil — shahar, tuman, ko‘cha, uy"
                  className="w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
                  style={input}
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    value={form.lat} onChange={(e) => set({ lat: e.target.value })}
                    placeholder="Kenglik (ixtiyoriy)" inputMode="decimal"
                    className="rounded-lg border px-3 py-2 text-[12.5px] outline-none" style={input}
                  />
                  <input
                    value={form.long} onChange={(e) => set({ long: e.target.value })}
                    placeholder="Uzunlik (ixtiyoriy)" inputMode="decimal"
                    className="rounded-lg border px-3 py-2 text-[12.5px] outline-none" style={input}
                  />
                </div>
                <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
                  Koordinata kuryer ilovasi uchun. Bo‘sh qoldirilsa, kuryer manzil matniga qaraydi.
                </p>
              </>
            )}
          </Bolim>

          {/* ── Qabul qiluvchi ── */}
          <Bolim
            n={4}
            icon={faUserTag}
            title="Qabul qiluvchi"
            hint="Buyurtmani boshqa odam olsa to‘ldiring — tashuvchi aynan shu ismga topshiradi"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                value={form.recipientName} onChange={(e) => set({ recipientName: e.target.value })}
                placeholder="Ismi" className="rounded-lg border px-3 py-2 text-sm outline-none" style={input}
              />
              <input
                value={form.recipientPhone} onChange={(e) => set({ recipientPhone: e.target.value })}
                placeholder="Telefoni" inputMode="tel"
                className="rounded-lg border px-3 py-2 text-sm outline-none" style={input}
              />
            </div>
          </Bolim>

          {/* ── To'lov ── */}
          <Bolim n={5} icon={faWallet} title="To‘lov">
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_METHODS.map((p) => (
                <Chip key={p.key} faol={form.paymentMethod === p.key} onClick={() => set({ paymentMethod: p.key })}>
                  {p.label}
                </Chip>
              ))}
              {form.paymentMethod === 'click' && (
                <Chip
                  faol={form.paymentStatus === 'paid'}
                  rang={SUCCESS}
                  onClick={() => set({ paymentStatus: form.paymentStatus === 'paid' ? 'unpaid' : 'paid' })}
                >
                  To‘langan
                </Chip>
              )}
            </div>
            {/* Click + to'lanmagan buyurtma taxtada UMUMAN ko'rinmaydi —
                bu qoida CRM bo'limida yozilgan va uni jimgina qoldirish
                mumkin emas: operator buyurtmani yaratib, keyin uni
                taxtadan topolmay qolardi. */}
            {form.paymentMethod === 'click' && form.paymentStatus !== 'paid' && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px]" style={{ color: 'oklch(0.70 0.13 70)' }}>
                <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 text-[10px]" />
                Click tanlangan, lekin to‘lanmagan buyurtma CRM taxtasida ko‘rinmaydi.
                Naqdni tanlang yoki to‘lov kelganini belgilang.
              </p>
            )}
          </Bolim>

          {/* ── Promokod va izoh ── */}
          <Bolim n={6} icon={faTag} title="Promokod va izoh" hint="Ixtiyoriy">
            <div className="flex items-center gap-2 rounded-lg border px-3 py-2" style={input}>
              <FontAwesomeIcon icon={faTag} className="text-xs" style={{ color: 'var(--text-dim)' }} />
              <input
                value={form.promoCode}
                onChange={(e) => set({ promoCode: e.target.value.toUpperCase() })}
                placeholder="Promokod (ixtiyoriy)"
                className="w-full bg-transparent text-sm uppercase outline-none"
              />
              {hisob?.promo && (
                <span className="shrink-0 text-[11.5px] font-medium" style={{ color: SUCCESS }}>
                  −{money(hisob.discountAmount)}
                </span>
              )}
            </div>

            <textarea
              rows={2}
              value={form.note}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Izoh — masalan: soat 18:00 dan keyin yetkazilsin"
              className="mt-2 w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
              style={input}
            />
          </Bolim>

          {/* ── Hisob ── */}
          <Bolim icon={faReceipt} title="Hisob">
          <div className="space-y-2 rounded-xl p-3.5" style={{ background: 'var(--surface-2)' }}>
            {quoteError ? (
              <p className="flex items-start gap-1.5 text-[12.5px]" style={{ color: DANGER }}>
                <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5 text-[10px]" />
                {quoteError.message}
              </p>
            ) : !hisob ? (
              <p className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>
                Mahsulot tanlanganda hisob shu yerda chiqadi.
              </p>
            ) : (
              <>
                <Qator label="Mahsulotlar" value={money(hisob.totalAmount)} />

                {/* ── YETKAZISH NARXI O'ZGARTIRILADI ──
                    Qoida serverda, lekin UzPost olib ketishning bo'sag'asi
                    aniq emas (do'kon backendi yopiq). Operator telefonda
                    mijoz bilan gaplashib turibdi — noto'g'ri qo'yilgan
                    narxni u darhol tuzatadi. */}
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span style={{ color: 'var(--text-dim)' }}>Yetkazish</span>
                  <span className="flex items-center gap-1.5">
                    <input
                      value={form.deliveryFee == null ? hisob.deliveryFee : form.deliveryFee}
                      onChange={(e) => set({ deliveryFee: e.target.value })}
                      inputMode="numeric"
                      className="w-24 rounded-lg border px-2 py-0.5 text-right text-sm outline-none"
                      style={{
                        ...input,
                        borderColor: form.deliveryFee != null && Number(form.deliveryFee) !== hisob.qoidaFee
                          ? 'oklch(0.70 0.13 70)' : 'var(--border)',
                      }}
                    />
                    <span className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>so‘m</span>
                  </span>
                </div>
                {form.deliveryFee != null && Number(form.deliveryFee) !== hisob.qoidaFee && (
                  <p className="text-right text-[10.5px]" style={{ color: 'oklch(0.70 0.13 70)' }}>
                    qoida bo‘yicha {money(hisob.qoidaFee)} edi ·{' '}
                    <button onClick={() => set({ deliveryFee: null })} className="underline">qaytarish</button>
                  </p>
                )}

                {hisob.discountAmount > 0 && (
                  <Qator
                    label={`Chegirma${hisob.promo ? ` (${hisob.promo.code})` : ''}`}
                    value={`− ${number(hisob.discountAmount)}`}
                    rang={SUCCESS}
                  />
                )}

                <div className="border-t pt-2" style={{ borderColor: 'var(--border)' }}>
                  <Qator label="Jami" value={money(hisob.finalAmount)} bold />
                </div>
              </>
            )}
          </div>
          </Bolim>

          {/* ── Yaratish ── */}
          <div>
            <button
              onClick={() => setTasdiq(true)}
              disabled={!tayyor || yarat.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[14px] font-semibold text-white shadow-sm disabled:opacity-45"
              style={{ background: BRAND }}
            >
              <FontAwesomeIcon icon={yarat.isPending ? faSpinner : faCheck} spin={yarat.isPending} />
              {yarat.isPending ? 'Yaratilmoqda…' : 'Buyurtma yaratish'}
            </button>

            {yetishmayapti && (
              <p className="mt-1.5 text-center text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faCircleInfo} className="mr-1 text-[10px]" />
                {yetishmayapti}
              </p>
            )}
            {yarat.error && (
              <p className="mt-1.5 text-center text-[12px] font-medium" style={{ color: DANGER }}>
                {yarat.error.message}
              </p>
            )}

          </div>

          <div className="h-6" />
        </div>
      </div>

      <ProductPicker open={picker} onClose={() => setPicker(false)} onPick={qosh} />

      {/* ── TASDIQ OYNASI ──
          Bu amalni orqaga qaytarib bo'lmaydi: qoldiq kamayadi, promokod
          yonadi, mijozga xabar ketadi. Shuning uchun oyna nima sodir
          bo'lishini RO'YXAT bilan yozadi — "Tasdiqlaysizmi?" degan quruq
          savol operatorga hech narsa demasdi. */}
      <Sheet open={tasdiq} title="Buyurtmani yaratish" onClose={() => setTasdiq(false)}>
        {hisob && (
          <>
            <p className="mb-3 text-sm">
              <b>{money(hisob.finalAmount)}</b> —{' '}
              {form.tanlanganMijoz
                ? `${form.tanlanganMijoz.firstName} ${form.tanlanganMijoz.lastName}`.trim()
                : `${form.customer.firstName} ${form.customer.lastName}`.trim() || 'yangi mijoz'}
              {', '}
              {fmtPhone(form.tanlanganMijoz?.phoneNumber || form.customer.phoneNumber)}
            </p>

            <ul className="mb-4 space-y-1.5 text-[12.5px]" style={{ color: 'var(--text-dim)' }}>
              <li>• Ombor qoldig‘i {qatorlar.reduce((s, p) => s + p.count, 0)} donaga kamayadi</li>
              {hisob.promo && <li>• <b>{hisob.promo.code}</b> promokodi shu mijoz uchun yonadi</li>}
              {!form.userId && <li>• Bu raqamga yangi mijoz hisobi ochiladi</li>}
              <li>• Mijozga “Buyurtmangiz qabul qilindi” bildirishnomasi ketadi</li>
              <li>• Buyurtma <b>tasdiqlangan</b> holda yaratiladi va yig‘ishga o‘tadi</li>
            </ul>

            <div className="flex gap-2">
              <button
                onClick={() => setTasdiq(false)}
                className="flex-1 rounded-lg border py-2.5 text-sm font-medium"
                style={{ borderColor: 'var(--border)' }}
              >
                Bekor qilish
              </button>
              <button
                onClick={yuborish}
                disabled={yarat.isPending}
                className="flex-1 rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                style={{ background: SUCCESS }}
              >
                <FontAwesomeIcon icon={yarat.isPending ? faSpinner : faCheck} spin={yarat.isPending} className="mr-1.5" />
                Ha, yaratilsin
              </button>
            </div>

            {yarat.error && (
              <p className="mt-2 text-center text-[12px] font-medium" style={{ color: DANGER }}>
                {yarat.error.message}
              </p>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
