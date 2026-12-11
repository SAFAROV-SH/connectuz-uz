/**
 * Pochtalar — BTS va UzPost jo'natmalarining holati.
 *
 * ── BU BO'LIM HECH NARSA O'ZGARTIRMAYDI ──────────────────────────
 *
 * Kuzatuv API'si faqat o'qiydi: buyurtma statusini yozmaydi, push
 * yubormaydi, jo'natma yaratmaydi. Statuslarni yangilash boshqa oqimning
 * ishi (BTS webhook va poller). Bu sahifa o'sha natijani ko'rsatadi.
 *
 * Yagona istisno — YASHIRISH: operator keraksiz jo'natmani ro'yxatdan
 * chiqaradi. Bu tashuvchiga ham, bazaga ham tegmaydi — ro'yxat panelning
 * o'zida (`src/tracking-hidden.js`), umumiy va qaytariladigan.
 *
 * ── SAHIFA "HARAKAT KERAK" DAN BOSHLANADI ────────────────────────
 *
 * Ro'yxatning o'zi savolga javob bermaydi: 264 ta qatorda qaysi biri
 * bugun ish talab qilishini ko'z bilan ajratib bo'lmaydi. Shuning uchun
 * yuqorida "Harakat kerak" kartalari turadi — muammolilar va
 * qaytayotganlar. Qolgan guruhlar pastda, alohida qatorda.
 *
 * "Olishga tayyor" ham ish talab qiladi, lekin uning kartasi
 * foydalanuvchi tanloviga ko'ra pastdagi qatorda, "Yo'lda" dan keyin
 * turadi (`config/tracking.js`, `bolim`).
 */
import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faBoxOpen, faChevronDown, faEye, faEyeSlash, faHourglassHalf,
  faLocationDot, faMagnifyingGlass, faRotate, faRotateLeft, faSatelliteDish,
  faSpinner, faTriangleExclamation, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import {
  BATCH_MAX, CARRIERS, COLUMNS, DATE_PRESETS, DEFAULT_PRESET,
  GURUH_BY_KEY, KORINADIGAN_GURUHLAR, MAX_AVTO_SAHIFA, SORTS,
  defaultRange, guruhRangi, holatGuruhi, holatNomalum, qatorMatni,
  kunlar, qaytishBelgisi, qidiruvKaliti, qidiruvMos,
  qotdimi, royxatgaKiradi, toneColor,
} from '../config/tracking';
import {
  useBatchCheck, useHiddenShipments, useHideShipments, useLiveStatuses, useShipments,
} from '../hooks/useTracking';
import { useNow } from '../hooks/useNow';
import { dateTime, money, phone as fmtPhone, relative } from '../lib/format';
import ShipmentModal from './ShipmentModal';

const BRAND = 'oklch(0.52 0.13 256)';

/** Filtr tugmasi — tashuvchi, sana va boshqalar uchun bitta ko'rinish. */
function Chip({ faol, onClick, children, rang = BRAND, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="shrink-0 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors"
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

/** Holat yorlig'i — rang PANEL guruhidan (sanoq kartasi bilan bir xil). */
function Holat({ label, rang, ogohlantirish }) {
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium"
      style={{ background: `color-mix(in oklch, ${rang} 14%, transparent)`, color: rang }}
    >
      {ogohlantirish && <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />}
      {label}
    </span>
  );
}

/** "Qaytyapti" belgisi — status boshqa narsa ko'rsatganda chiqadi. */
function QaytishBelgisi({ row }) {
  if (!qaytishBelgisi(row)) return null;
  const c = toneColor('danger');
  return (
    <span
      className="ml-1 inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium"
      style={{ background: `color-mix(in oklch, ${c} 14%, transparent)`, color: c }}
    >
      <FontAwesomeIcon icon={faRotateLeft} className="text-[9px]" />
      qaytyapti
    </span>
  );
}

/**
 * Harakatsiz turgan kun soni.
 *
 * Status "Yo'lda" bo'lishi mumkin va u to'g'ri ko'rinadi — lekin 35
 * kundan beri o'zgarmayotgan bo'lsa, jo'natma yo'lda emas, qotib
 * qolgan. Shuning uchun kun soni alohida ustunda va chegaradan
 * oshganda QIZIL: tashuvchi bu haqda hech qachon status yubormaydi.
 */
function Yosh({ row, hozir }) {
  const k = kunlar(row, hozir);
  if (k == null) return <span style={{ color: 'var(--text-dim)' }}>—</span>;
  const qotgan = qotdimi(row, hozir);

  return (
    <span
      className="whitespace-nowrap text-[11.5px]"
      style={qotgan
        ? { color: toneColor('danger'), fontWeight: 600 }
        : { color: 'var(--text-dim)' }}
      title={dateTime(row.order?.updatedAt)}
    >
      {qotgan && <FontAwesomeIcon icon={faHourglassHalf} className="mr-1 text-[9px]" />}
      {k === 0 ? 'bugun' : `${k} kun`}
    </span>
  );
}

/** Qayerga — punkt nomi yoki manzil. */
function Manzil({ row }) {
  const r = row.recipient;
  const matn = r?.officeName || r?.address;
  if (!matn) return <span style={{ color: 'var(--text-dim)' }}>—</span>;

  return (
    <span className="flex items-start gap-1 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
      <FontAwesomeIcon icon={faLocationDot} className="mt-0.5 shrink-0 text-[9px]" />
      <span className="line-clamp-2">{matn}</span>
      {r?.pickupType === 'pickup' && (
        <span className="shrink-0 opacity-70">· olib ketish</span>
      )}
    </span>
  );
}

/** Qatordagi "yashirish" tugmasi — qator bosilishi (oyna ochilishi) bilan aralashmasin. */
function YashirTugma({ onClick, busy }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      disabled={busy}
      title="Ro‘yxatdan yashirish (tashuvchidan o‘chmaydi, qaytarish mumkin)"
      aria-label="Yashirish"
      className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-black/[0.06] disabled:opacity-40 dark:hover:bg-white/[0.08]"
      style={{ color: 'var(--text-dim)' }}
    >
      <FontAwesomeIcon icon={faEyeSlash} className="text-[11px]" />
    </button>
  );
}

/** Qatordan yashirilganlar ro'yxatiga yoziladigan qisqa ma'lumot. */
const yashirishUchun = (r) => ({
  orderId: r.orderId,
  orderNumber: r.orderNumber,
  carrierLabel: r.carrierLabel,
  name: r.recipient?.name || null,
  barcode: r.shipment?.barcode || null,
  status: qatorMatni(r),
});

export default function Tracking({ onMenu }) {
  const [carrier, setCarrier] = useState('');
  const [guruh, setGuruh] = useState('');
  const [preset, setPreset] = useState(DEFAULT_PRESET);
  const [range, setRange] = useState(() => defaultRange());
  const [sort, setSort] = useState('newest');
  const [q, setQ] = useState('');
  const [tanlangan, setTanlangan] = useState(() => new Set());
  const [ochiq, setOchiq] = useState(null);
  const [yashirinKorinish, setYashirinKorinish] = useState(false);
  const [xabar, setXabar] = useState(null);   // {matn, ids?} — "Qaytarish" havolasi bilan

  const hozir = useNow(60000);

  const { data: yashirinData } = useHiddenShipments();
  const yashir = useHideShipments();
  const yashirinlar = yashirinData?.data || [];
  const yashirinIdlar = useMemo(() => new Set(yashirinlar.map((x) => x.orderId)), [yashirinlar]);

  useEffect(() => {
    if (!xabar) return undefined;
    const t = setTimeout(() => setXabar(null), 9000);
    return () => clearTimeout(t);
  }, [xabar]);

  /** Yashirish — bitta qator yoki belgilanganlar. Qaytarib bo'ladi. */
  const yashirQatorlar = (royxat) => {
    if (!royxat.length) return;
    yashir.mutate({ items: royxat.map(yashirishUchun) }, {
      onSuccess: () => {
        const ids = royxat.map((r) => r.orderId);
        setTanlangan((eski) => { const y = new Set(eski); ids.forEach((i) => y.delete(i)); return y; });
        setXabar({
          matn: royxat.length === 1 ? `${royxat[0].orderNumber} yashirildi` : `${royxat.length} ta jo‘natma yashirildi`,
          ids,
        });
      },
      onError: (e) => setXabar({ matn: e.message, xato: true }),
    });
  };

  const qaytar = (ids) => {
    yashir.mutate({ restore: true, ids }, {
      onSuccess: (r) => setXabar({ matn: `${r.data?.restored ?? ids.length} ta jo‘natma ro‘yxatga qaytarildi` }),
      onError: (e) => setXabar({ matn: e.message, xato: true }),
    });
  };

  /**
   * Serverga yuboriladigan filtr.
   *
   * `guruh` ham, `q` ham bu yerda ATAYLAB YO'Q:
   *
   *   · holat guruhi endi PANELDA hisoblanadi (`config/tracking.js`) —
   *     API `ready_for_issue` ni "Yo'lda" deb biladi, ya'ni uning
   *     filtri boshqa to'plam qaytarardi;
   *   · API'ning qidiruvi faqat buyurtma raqamini topadi — telefon va
   *     ism bo'yicha nol qator qaytaradi (tekshirilgan).
   *
   * Ikkalasi ham to'liq yuklangan ro'yxat ustida, shu yerda ishlaydi.
   */
  const filter = useMemo(
    () => ({ carrier, from: range.from, to: range.to, sort }),
    [carrier, range, sort],
  );

  // Lug'at (`/tracking/dictionary`) endi SO'RALMAYDI: guruhlar ro'yxati
  // va ranglar panelning o'zida (`config/tracking.js`), status matni esa
  // jo'natmaning javobida (`statusLabel`) allaqachon tarjima qilingan
  // holda keladi.
  const {
    data, isLoading, error, refetch, isFetching,
    fetchNextPage, hasNextPage, isFetchingNextPage,
  } = useShipments(filter);
  const batch = useBatchCheck();

  /**
   * Yuklangan bo'laklar bitta ro'yxatga yig'iladi.
   *
   * `orderId` bo'yicha takrorlanishlar OLIB TASHLANADI: ro'yxat
   * `offset` bilan olinadi va saralash "eng yangi" bo'lsa, ikki bo'lak
   * orasida yangi jo'natma kelib qolsa hammasi bir pog'ona pastga
   * suriladi — chegaradagi yozuv ikkinchi bo'lakda QAYTA kelardi.
   */
  const rows = useMemo(() => {
    const korilgan = new Set();
    const out = [];
    for (const page of data?.pages || []) {
      for (const r of page?.data || []) {
        if (korilgan.has(r.orderId)) continue;
        korilgan.add(r.orderId);
        out.push(r);
      }
    }
    return out;
  }, [data]);

  /**
   * Jonli tekshiruv FAQAT hamma bo'lak yuklangach boshlanadi.
   *
   * Bo'laklar ketma-ket keladi va ro'yxat har safar o'sadi. Shart
   * qo'yilmasa, jonli so'rov har o'sishda qaytadan yuborilardi —
   * 113 ta o'rniga ~360 ta so'rov, va gateway cheklovga tushirib,
   * qatorlarning bir qismini eski holatda qoldirardi.
   */
  const jonliIdlar = useMemo(
    () => (hasNextPage ? [] : rows
      .filter((r) => !yashirinIdlar.has(r.orderId))
      .map((r) => r.shipment?.barcode || r.shipment?.externalId).filter(Boolean)),
    [rows, hasNextPage, yashirinIdlar],
  );
  const { data: jonli, isFetching: jonliKetyapti } = useLiveStatuses(jonliIdlar);

  const jonliXarita = useMemo(() => {
    const m = new Map();
    for (const x of jonli?.data || []) m.set(x.id, x);
    return m;
  }, [jonli]);

  /** Qatorlar — jonli javob bilan ustiga yozilgan holda (hali filtrsiz). */
  const barchaQatorlar = useMemo(() => {
    if (!jonliXarita.size) return rows;
    return rows.map((r) => {
      const j = jonliXarita.get(r.shipment?.barcode) || jonliXarita.get(r.shipment?.externalId);
      if (!j) return r;
      return {
        ...r,
        shipment: {
          ...r.shipment,
          statusCode: j.statusCode,
          statusRaw: j.statusRaw,
          statusLabel: j.statusLabel,
          state: j.state,
          stateLabel: j.stateLabel,
          stateTone: j.stateTone,
          // ── `knownStatus` NI KO'R-KO'RONA YOZIB BO'LMAYDI ──────
          //
          // Gateway'ning jonli javobida bu maydon UMUMAN yo'q. Uni
          // shunchaki ustiga yozish `undefined` qoldirardi, `knownStatus
          // !== false` sharti esa `undefined` da ham o'tadi — ya'ni
          // tarjimasiz status "tarjima qilingan" deb hisoblanib,
          // operator ekraniga xom kalit (`ready_for_delivery`) chiqib
          // qolardi. Jonlida aynan shunday bo'lgan.
          //
          // Jonli javob bu haqda hech narsa demasa, SAQLANGAN qiymat
          // o'z joyida qoladi.
          knownStatus: j.knownStatus ?? r.shipment?.knownStatus,
        },
        jonliTekshirildi: j.checkedAt,
      };
    });
  }, [rows, jonliXarita]);

  /**
   * Ro'yxatning haqiqiy to'plami.
   *
   * Jo'natmasi ochilmagan buyurtmalar bu yerda TUSHIB QOLADI:
   * tashuvchida bunday jo'natma umuman yo'q (birortasida shtrix-kod
   * ham yo'q), ya'ni bu pochta jo'natmasi emas. Filtr eng yuqorida
   * turadi — sanoq kartalari, jadval va qidiruv, hammasi shu
   * massivdan chiqadi.
   */
  // Yashirilganlar ham shu yerda chiqadi — kartalar, sanoq va qidiruv
  // ularni umuman ko'rmaydi.
  const qatorlar = useMemo(
    () => barchaQatorlar.filter((r) => royxatgaKiradi(r) && !yashirinIdlar.has(r.orderId)),
    [barchaQatorlar, yashirinIdlar],
  );

  /** Qidiruv kalitlari — har harfda qaytadan hisoblanmasin. */
  const kalitlar = useMemo(() => {
    const m = new Map();
    for (const r of qatorlar) m.set(r.orderId, qidiruvKaliti(r));
    return m;
  }, [qatorlar]);

  /**
   * Bo'laklar o'zi yuklanadi.
   *
   * Sanoq kartalaridagi son BUTUN ro'yxat ustidan hisoblanadi, shuning
   * uchun yarmi yuklangan holat yaramaydi: karta avval "12" deb turib,
   * keyin "23" ga sakrab o'zgarardi va operator qaysi biriga
   * ishonishni bilmasdi.
   */
  const sahifalar = data?.pages?.length ?? 0;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && sahifalar < MAX_AVTO_SAHIFA) fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, sahifalar, fetchNextPage]);

  /**
   * Sanoq kartalari — SHU YERDA hisoblanadi, serverdan emas.
   *
   * Karta ham, ro'yxat ham bitta massivdan va bitta funksiyadan
   * (`holatGuruhi`) chiqadi, ya'ni ular hech qachon bir-biridan farq
   * qila olmaydi. Guruhlar bir-birini istisno qilgani uchun
   * kartalardagi sonlar yig'indisi doim qatorlar soniga teng.
   */
  const sanoq = useMemo(() => {
    const out = {};
    for (const r of qatorlar) {
      const g = holatGuruhi(r);
      out[g] = (out[g] || 0) + 1;
    }
    return out;
  }, [qatorlar]);

  /**
   * Tanilmagan statuslar.
   *
   * Tashuvchi lug'atda yo'q status yuborsa, qatorda xom qiymat
   * ko'rinadi. Bu YAKKA qatorda ko'zga tashlanmaydi — 100 ta qator
   * ichida bittasi bo'lsa, uni hech kim sezmaydi va lug'at yillab
   * to'ldirilmay qolardi. Shuning uchun son sarlavhada turadi.
   */
  const nomalumlar = useMemo(
    () => qatorlar.filter((r) => holatNomalum(r.shipment)).length,
    [qatorlar],
  );

  /** Ekranda ko'rinadigan qatorlar — guruh, qidiruv va "qotgan" filtri. */
  const korinadigan = useMemo(() => {
    const so = q.trim();
    return qatorlar.filter((r) => {
      if (guruh && holatGuruhi(r) !== guruh) return false;
      return qidiruvMos(r, so, kalitlar);
    });
  }, [qatorlar, guruh, q, kalitlar]);

  // `total` hamma bo'lakda bir xil — birinchisidan olinadi.
  const meta = data?.pages?.[0]?.meta;
  const filtrBor = Boolean(guruh || q.trim() || carrier || preset !== DEFAULT_PRESET);

  const belgila = (id) => setTanlangan((eski) => {
    const y = new Set(eski);
    if (y.has(id)) y.delete(id); else y.add(id);
    return y;
  });

  const hammasiBelgili = korinadigan.length > 0 && korinadigan.every((r) => tanlangan.has(r.orderId));

  const sanaTanla = (p) => { setPreset(p.key); setRange(p.range()); };

  const tozala = () => {
    setGuruh(''); setQ(''); setCarrier('');
    const p = DATE_PRESETS.find((x) => x.key === DEFAULT_PRESET);
    sanaTanla(p);
  };

  // ── Sanoq kartasi ────────────────────────────────────────────
  const Karta = ({ g }) => {
    const n = sanoq[g.key] ?? 0;
    const faol = guruh === g.key;
    const c = toneColor(g.tone);
    return (
      <button
        // Kartaga bosilsa o'sha guruh bo'yicha filtrlanadi, qayta
        // bosilsa filtr olinadi.
        onClick={() => setGuruh(faol ? '' : g.key)}
        title={g.hint}
        className="min-w-[124px] flex-1 shrink-0 rounded-xl border p-2.5 text-left transition-colors"
        style={{
          borderColor: faol ? c : 'var(--border)',
          background: faol ? `color-mix(in oklch, ${c} 10%, transparent)` : 'var(--surface)',
          // Ish talab qiladigan, lekin bo'sh guruh e'tibor tortmasin.
          opacity: n === 0 ? 0.55 : 1,
        }}
      >
        <p className="text-lg font-bold leading-none" style={{ color: c }}>{n}</p>
        <p className="mt-1 text-[11px] leading-tight" style={{ color: 'var(--text-dim)' }}>{g.label}</p>
      </button>
    );
  };

  return (
    <div className="flex h-full min-w-0 flex-col">
      {/* ── Sarlavha ── */}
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
            Pochtalar
            {(isFetching || jonliKetyapti) && (
              <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" style={{ color: 'var(--text-dim)' }} />
            )}
            {jonliKetyapti && (
              <span className="text-[10px] font-normal" style={{ color: 'var(--text-dim)' }}>
                tashuvchidan tekshirilmoqda…
              </span>
            )}
            {/* Gateway jonli so'rovlarni cheklaydi. Cheklovga tushilsa
                qatorlarning bir qismi SAQLANGAN holatida qoladi —
                buni jim o'tkazib yuborish yaramaydi. */}
            {jonli?.meta?.cheklandi && (
              <span className="text-[10px] font-normal" style={{ color: toneColor('warning') }}>
                bir qismi eski holatda
              </span>
            )}
          </h1>
          <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {korinadigan.length} ta ko‘rsatilmoqda
            {korinadigan.length !== qatorlar.length ? ` (${qatorlar.length} tadan)` : ''}
            {hasNextPage && sahifalar < MAX_AVTO_SAHIFA ? ' · yuklanmoqda…' : ''}
            {yashirinlar.length > 0 && (
              <>
                {' · '}
                <button onClick={() => setYashirinKorinish((v) => !v)} className="underline" style={{ color: BRAND }}>
                  {yashirinKorinish ? 'ro‘yxatga qaytish' : `${yashirinlar.length} ta yashirilgan`}
                </button>
              </>
            )}
          </p>

          {/* TO'LIQLIK KAFOLATI.
              Ro'yxat API bergan sondan kam bo'lsa, buni jim o'tkazib
              yuborish yaramaydi: operator chala ro'yxatni to'liq deb
              o'ylab, yo'q jo'natmani qidirib yurardi. */}
          {/* TO'LIQLIK KAFOLATI api bergan son bilan solishtiriladi,
              ya'ni YUKLANGAN qatorlar bo'yicha — ro'yxatdan ataylab
              chiqarilganlari (jo'natmasi ochilmaganlar) bu yerga
              aralashmasligi kerak, aks holda ogohlantirish doim yonib
              turardi. */}
          {!hasNextPage && meta && barchaQatorlar.length < meta.total && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium" style={{ color: toneColor('danger') }}>
              <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />
              Ro‘yxat chala: {barchaQatorlar.length} / {meta.total}
            </p>
          )}
          {hasNextPage && sahifalar >= MAX_AVTO_SAHIFA && (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium" style={{ color: toneColor('warning') }}>
              <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />
              Ro‘yxat chala — "Yana yuklash" ni bosing
            </p>
          )}
          {nomalumlar > 0 && (
            <p
              className="mt-0.5 flex items-center gap-1 text-[11px] font-medium"
              style={{ color: toneColor('warning') }}
              title="Tashuvchi lug‘atda yo‘q status yubordi — qatorni ochib xom qiymatni ko‘ring"
            >
              <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />
              {nomalumlar} ta tanilmagan status
            </p>
          )}

        </div>
      </header>

      {yashirinKorinish ? (
        <YashirinlarRoyxati
          royxat={yashirinlar}
          busy={yashir.isPending}
          onQaytar={qaytar}
          onOch={setOchiq}
          onYop={() => setYashirinKorinish(false)}
        />
      ) : (
      <div className="no-scrollbar flex-1 overflow-y-auto">
        {/* ── Holatlar: jo'natmaning yo'li bo'yicha, chapdan o'ngga ── */}
        <div className="px-3 pt-3">
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {KORINADIGAN_GURUHLAR.map((g) => <Karta key={g.key} g={g} />)}
          </div>
        </div>

        {/* ── Filtrlar ── */}
        <div className="space-y-2 p-3">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            {CARRIERS.map((c) => (
              <Chip key={c.key || 'all'} faol={carrier === c.key} onClick={() => setCarrier(c.key)}>
                {c.label}
              </Chip>
            ))}
            <span className="mx-1 h-4 w-px shrink-0" style={{ background: 'var(--border)' }} />
            {DATE_PRESETS.map((p) => (
              <Chip key={p.key} faol={preset === p.key} onClick={() => sanaTanla(p)}>
                {p.label}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* ── QIDIRUV ──
                Enter kutilmaydi: qidiruv panelda, yuklangan ro'yxat
                ustida ishlaydi, ya'ni har harfda so'rov ketmaydi va
                natija darhol ko'rinadi. */}
            <div className="relative min-w-[240px] flex-1">
              <FontAwesomeIcon
                icon={faMagnifyingGlass}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px]"
                style={{ color: 'var(--text-dim)' }}
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Telefon (oxirgi 4 raqami ham), ism, buyurtma raqami, shtrix-kod…"
                className="w-full rounded-lg border py-1.5 pl-8 pr-8 text-xs outline-none"
                style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              {q && (
                <button
                  onClick={() => setQ('')}
                  aria-label="Tozalash"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px]"
                  style={{ color: 'var(--text-dim)' }}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </div>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border px-2 py-1.5 text-xs outline-none"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>

            {filtrBor && (
              <button
                onClick={tozala}
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
              >
                <FontAwesomeIcon icon={faXmark} className="text-[10px]" />
                Filtrlarni tozalash
              </button>
            )}
          </div>

          {/* Faol filtr ochiq yozib qo'yiladi: "nega bu yerda atigi
              5 ta qator bor?" degan savol tug'ilmasin. */}
          {guruh && (
            <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              {guruh && GURUH_BY_KEY[guruh] && (
                <span>
                  <b style={{ color: toneColor(GURUH_BY_KEY[guruh].tone) }}>{GURUH_BY_KEY[guruh].label}</b>
                  {` — ${GURUH_BY_KEY[guruh].hint}`}
                </span>
              )}
            </p>
          )}
        </div>

        {/* ── Ro'yxat ── */}
        <div className="px-3 pb-24">
          {isLoading ? (
            <div className="flex h-32 items-center justify-center">
              <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
            </div>
          ) : error ? (
            // Xato holati bo'sh holatdan ajratilgan: so'rov yiqilganda
            // "jo'natma yo'q" deyish operatorni chalg'itardi.
            <div className="py-10 text-center">
              <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: toneColor('danger') }} />
              <p className="mb-1 text-sm font-medium">Jo‘natmalarni yuklab bo‘lmadi</p>
              <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
              <button
                onClick={() => refetch()}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                style={{ background: BRAND }}
              >
                <FontAwesomeIcon icon={faRotate} className="mr-1.5" />
                Qayta urinish
              </button>
            </div>
          ) : korinadigan.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faBoxOpen} className="mb-2 text-2xl" />
              <p>
                {q.trim() ? 'Qidiruv bo‘yicha hech nima topilmadi'
                  : filtrBor ? 'Bu shartlarga mos jo‘natma yo‘q'
                    : 'Jo‘natma yo‘q'}
              </p>
              {filtrBor && (
                <button onClick={tozala} className="mt-2 text-[11px] underline" style={{ color: BRAND }}>
                  Filtrlarni tozalash
                </button>
              )}
            </div>
          ) : (
            <>
              {/* ── TELEFONDA: kartalar ──
                  Jadval 900 px dan tor ekranga sig'maydi va gorizontal
                  aylanishga majburlardi: operator bitta qatorni o'qish
                  uchun o'ngga-chapga surib chiqardi. */}
              <div className="space-y-2 md:hidden">
                {korinadigan.map((r) => {
                  const rang = guruhRangi(r);
                  return (
                    <article
                      key={r.orderId}
                      onClick={() => setOchiq(r.orderNumber)}
                      className="cursor-pointer rounded-xl border p-3"
                      style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}
                    >
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <span className="font-mono text-xs font-bold">{r.orderNumber}</span>
                        <span className="flex shrink-0 items-center gap-1 text-[10px]" style={{ color: 'var(--text-dim)' }}>
                          {r.carrierLabel}
                          <YashirTugma busy={yashir.isPending} onClick={() => yashirQatorlar([r])} />
                        </span>
                      </div>
                      <div className="mb-1.5 flex flex-wrap items-center gap-1">
                        <Holat
                          label={qatorMatni(r)}
                          rang={rang}
                          ogohlantirish={holatNomalum(r.shipment)}
                        />
                        <QaytishBelgisi row={r} />
                      </div>
                      <p className="truncate text-[13px] font-medium">{r.recipient?.name || '—'}</p>
                      {r.recipient?.phone && (
                        <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                          {fmtPhone(r.recipient.phone)}
                        </p>
                      )}
                      <div className="mt-1"><Manzil row={r} /></div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold">{money(r.order?.finalAmount)}</span>
                        <Yosh row={r} hozir={hozir} />
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* ── KOMPYUTERDA: jadval ──
                  Uzun jadval SAHIFANI emas, o'zini aylantiradi. */}
              <div
                className="no-scrollbar hidden overflow-x-auto rounded-xl border md:block"
                style={{ borderColor: 'var(--border)' }}
              >
                <table className="w-full min-w-[980px] text-left text-[12.5px]">
                  <thead>
                    <tr style={{ background: 'var(--surface-2)' }}>
                      <th className="w-9 px-2 py-2">
                        <input
                          type="checkbox"
                          checked={hammasiBelgili}
                          onChange={() => setTanlangan(hammasiBelgili ? new Set() : new Set(korinadigan.map((r) => r.orderId)))}
                          aria-label="Hammasini belgilash"
                        />
                      </th>
                      {COLUMNS.map((c) => (
                        <th key={c.key} className="whitespace-nowrap px-2.5 py-2 font-semibold" style={{ color: 'var(--text-dim)' }}>
                          {c.label}
                        </th>
                      ))}
                      <th className="w-10 px-1 py-2" aria-label="Amallar" />
                    </tr>
                  </thead>
                  <tbody>
                    {korinadigan.map((r) => {
                      const rang = guruhRangi(r);
                      return (
                        <tr
                          key={r.orderId}
                          onClick={() => setOchiq(r.orderNumber)}
                          className="cursor-pointer border-t transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={tanlangan.has(r.orderId)}
                              onChange={() => belgila(r.orderId)}
                              aria-label={`${r.orderNumber} ni belgilash`}
                            />
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <span className="block font-mono font-semibold">{r.orderNumber}</span>
                            <span className="block text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
                              {r.carrierLabel}
                            </span>
                          </td>
                          <td className="px-2.5 py-2">
                            {/* ANIQ status ("Olishga tayyor"), qo'pol guruh
                                ("Yo'lda") EMAS. Rang esa PANEL guruhidan —
                                sanoq kartalari bilan bir xil bo'lsin. */}
                            <Holat
                              label={qatorMatni(r)}
                              rang={rang}
                              ogohlantirish={holatNomalum(r.shipment)}
                            />
                            <QaytishBelgisi row={r} />
                          </td>
                          <td className="max-w-[170px] px-2.5 py-2">
                            <span className="block truncate">{r.recipient?.name || '—'}</span>
                            {r.recipient?.phone && (
                              <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                                {fmtPhone(r.recipient.phone)}
                              </span>
                            )}
                          </td>
                          <td className="max-w-[210px] px-2.5 py-2"><Manzil row={r} /></td>
                          <td className="whitespace-nowrap px-2.5 py-2 font-mono text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
                            {r.shipment.barcode || '—'}
                          </td>
                          <td className="whitespace-nowrap px-2.5 py-2 font-semibold">{money(r.order?.finalAmount)}</td>
                          <td className="whitespace-nowrap px-2.5 py-2">
                            <Yosh row={r} hozir={hozir} />
                            <span className="block text-[10px]" style={{ color: 'var(--text-dim)' }}>
                              {relative(r.order?.updatedAt)}
                            </span>
                          </td>
                          <td className="px-1 py-2">
                            <YashirTugma busy={yashir.isPending} onClick={() => yashirQatorlar([r])} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ── Yana yuklash ──
              Tugma FAQAT yana bo'lak borligini API aytganda chiqadi
              (`meta.hasNextPage`). */}
          {!isLoading && !error && hasNextPage && (
            <div className="pt-3 text-center">
              <button
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium disabled:opacity-60"
                style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text)' }}
              >
                <FontAwesomeIcon
                  icon={isFetchingNextPage ? faSpinner : faChevronDown}
                  spin={isFetchingNextPage}
                  className="text-[10px]"
                />
                {isFetchingNextPage ? 'Yuklanmoqda…' : 'Yana yuklash'}
              </button>
              {meta && meta.total > rows.length && (
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  yana {meta.total - rows.length} ta
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {/* ── Tanlanganlar paneli ── */}
      {tanlangan.size > 0 && (
        <div
          className="fade-in absolute bottom-0 left-0 right-0 z-30 flex flex-wrap items-center gap-2 border-t px-3 py-2.5"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <span className="text-xs font-medium">{tanlangan.size} ta tanlandi</span>
          <button onClick={() => setTanlangan(new Set())} className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
            bekor qilish
          </button>
          <div className="flex-1" />
          {tanlangan.size > BATCH_MAX && (
            <span className="text-[11px]" style={{ color: toneColor('warning') }}>
              bir vaqtda {BATCH_MAX} tagacha tekshiriladi
            </span>
          )}
          {batch.error && (
            <span className="text-[11px]" style={{ color: toneColor('danger') }}>{batch.error.message}</span>
          )}
          {batch.data && (
            <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
              {batch.data.meta.found} ta topildi
              {batch.data.meta.notFound?.length ? `, ${batch.data.meta.notFound.length} ta topilmadi` : ''}
            </span>
          )}
          <button
            onClick={() => yashirQatorlar(qatorlar.filter((r) => tanlangan.has(r.orderId)))}
            disabled={yashir.isPending}
            className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-60"
            style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--surface)' }}
            title="Tanlanganlarni ro‘yxatdan yashirish — tashuvchidan o‘chmaydi, qaytarish mumkin"
          >
            <FontAwesomeIcon icon={yashir.isPending ? faSpinner : faEyeSlash} spin={yashir.isPending} className="text-[10px]" />
            Yashirish
          </button>
          <button
            // Chegaradan oshgan tanlov API'ga umuman yuborilmaydi: u
            // baribir 400 qaytarardi, lekin buni operator so'rov
            // qaytgandan keyingina bilardi.
            onClick={() => batch.mutate([...tanlangan])}
            disabled={batch.isPending || tanlangan.size > BATCH_MAX}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
            style={{ background: BRAND }}
          >
            <FontAwesomeIcon icon={batch.isPending ? faSpinner : faSatelliteDish} spin={batch.isPending} className="text-[10px]" />
            Holatni tekshirish
          </button>
        </div>
      )}

      {/* Yashirildi / qaytarildi xabari — "Qaytarish" bilan. Tanlanganlar
          paneli ochiq bo'lsa uning ustida turadi. */}
      {xabar && (
        <div
          className="fade-in absolute left-1/2 z-40 flex max-w-[92%] -translate-x-1/2 items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs text-white shadow-lg"
          style={{ bottom: tanlangan.size > 0 ? 64 : 16, background: xabar.xato ? toneColor('danger') : 'oklch(0.3 0.02 260)' }}
        >
          <FontAwesomeIcon icon={xabar.xato ? faTriangleExclamation : faEyeSlash} className="text-[10px] opacity-80" />
          <span>{xabar.matn}</span>
          {xabar.ids && (
            <button
              onClick={() => { qaytar(xabar.ids); setXabar(null); }}
              className="font-semibold underline"
            >
              Qaytarish
            </button>
          )}
          <button onClick={() => setXabar(null)} aria-label="Yopish" className="opacity-70">
            <FontAwesomeIcon icon={faXmark} className="text-[10px]" />
          </button>
        </div>
      )}

      <ShipmentModal shipmentKey={ochiq} onClose={() => setOchiq(null)} />
    </div>
  );
}

/* ── Yashirilgan jo'natmalar ─────────────────────────────────────
   Serverdagi ro'yxatdan chiziladi, joriy sahifadan emas: jo'natma sana
   oralig'idan chiqib ketgan bo'lsa ham shu yerda ko'rinishi va qaytarilishi
   kerak. */
function YashirinlarRoyxati({ royxat, busy, onQaytar, onOch, onYop }) {
  return (
    <div className="no-scrollbar flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl p-3">
        <div className="mb-3 flex items-center gap-2">
          <p className="min-w-0 flex-1 text-[12px]" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faEyeSlash} className="mr-1.5" />
            Bu jo‘natmalar Pochtalar ro‘yxatida, kartalarda va qidiruvda ko‘rinmaydi.
            Tashuvchidan va bazadan hech narsa o‘chirilmagan.
          </p>
          {royxat.length > 1 && (
            <button
              onClick={() => onQaytar(royxat.map((x) => x.orderId))}
              disabled={busy}
              className="shrink-0 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium disabled:opacity-60"
              style={{ borderColor: 'var(--border)', color: 'var(--text)', background: 'var(--surface)' }}
            >
              Hammasini qaytarish
            </button>
          )}
          <button
            onClick={onYop}
            className="shrink-0 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-white"
            style={{ background: BRAND }}
          >
            Ro‘yxatga qaytish
          </button>
        </div>

        {royxat.length === 0 ? (
          <div className="py-10 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faEye} className="mb-2 text-2xl" />
            <p>Yashirilgan jo‘natma yo‘q</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
            {royxat.map((x, i) => (
              <div
                key={x.orderId}
                className="flex items-center gap-3 px-3 py-2.5"
                style={{ borderTop: i ? '1px solid var(--border)' : 'none' }}
              >
                <button onClick={() => x.orderNumber && onOch(x.orderNumber)} className="min-w-0 flex-1 text-left">
                  <p className="text-[12.5px]">
                    <span className="font-mono font-semibold">{x.orderNumber || x.orderId}</span>
                    {x.carrier && <span style={{ color: 'var(--text-dim)' }}> · {x.carrier}</span>}
                    {x.status && <span style={{ color: 'var(--text-dim)' }}> · {x.status}</span>}
                  </p>
                  <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    {x.name || '—'}{x.barcode && ` · ${x.barcode}`}
                    {' · yashirdi: '}{x.by?.name || '—'}, {relative(x.at)}
                  </p>
                </button>
                <button
                  onClick={() => onQaytar([x.orderId])}
                  disabled={busy}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium disabled:opacity-60"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <FontAwesomeIcon icon={faRotateLeft} className="text-[10px]" />
                  Qaytarish
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
