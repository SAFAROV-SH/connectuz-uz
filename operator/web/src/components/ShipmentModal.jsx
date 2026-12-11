/**
 * Jo'natma tafsiloti — qabul qiluvchi, vaqt chizig'i va jonli tekshiruv.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBarcode, faBoxOpen, faCheck, faCopy, faLocationDot, faPhone, faRotate,
  faSatelliteDish, faSpinner, faTriangleExclamation, faUpRightFromSquare,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { useOrderItems, useShipment } from '../hooks/useTracking';
import {
  GURUH_BY_KEY, QOTDI_KUN, guruhRangi, holatGuruhi, holatMatni, holatNomalum, qatorMatni,
  kunlar, qotdimi, toneColor, yakunIzohi,
} from '../config/tracking';
import { dateTime, money, phone as fmtPhone, relative, telHref } from '../lib/format';

/** Bosilsa nusxalanadigan matn. */
function Copyable({ value, children, mono }) {
  const [olindi, setOlindi] = useState(false);
  if (!value) return null;

  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(String(value));
          setOlindi(true);
          setTimeout(() => setOlindi(false), 1200);
        } catch { /* clipboard yopiq — matn ko'z bilan o'qiladi */ }
      }}
      className={`group inline-flex items-center gap-1.5 text-left ${mono ? 'font-mono' : ''}`}
    >
      {children ?? value}
      <FontAwesomeIcon
        icon={olindi ? faCheck : faCopy}
        className="text-[10px] opacity-40 group-hover:opacity-100"
      />
    </button>
  );
}

function Yorliq({ label, tone, rang, ogohlantirish }) {
  const c = rang || toneColor(tone);
  return (
    <span
      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
      style={{ background: `color-mix(in oklch, ${c} 14%, transparent)`, color: c }}
    >
      {ogohlantirish && <FontAwesomeIcon icon={faTriangleExclamation} className="text-[9px]" />}
      {label}
    </span>
  );
}

function Qator({ label, children }) {
  if (children == null || children === '') return null;
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="shrink-0" style={{ color: 'var(--text-dim)' }}>{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}

/**
 * Vaqt chizig'idagi bosqich matni.
 *
 * Gateway `status_changed` bosqichini XOM qiymat bilan yuboradi:
 * "Tashuvchi holati: in_sorting_facility". Operator uchun bu o'qilmaydi,
 * holbuki o'sha statusning tarjimasi javobning ichida allaqachon bor
 * (`shipment.statusLabel`). Shuning uchun oxirgi status o'zgarishi
 * tarjima bilan ko'rsatiladi.
 *
 * Faqat OXIRGI status uchun ishlaydi va bu yetarli: gateway vaqt
 * chizig'iga bittadan ko'p status o'zgarishini umuman yozmaydi.
 */
function bosqichMatni(bosqich, shipment, pickupType) {
  // Yakunlovchi bosqich gateway'da har doim "Yetkazildi" deb ataladi —
  // olib ketish buyurtmasida ham. Yorliq va guruh aniqlashtirilgani
  // holda vaqt chizig'i eski matnda qolsa, operator bir oynada ikki
  // xil javob ko'rardi: tepada "Mijoz olib ketdi", pastda "Yetkazildi".
  if (bosqich?.key === 'delivered' && pickupType === 'pickup') {
    return 'Mijoz olib ketdi';
  }

  if (bosqich?.key !== 'status_changed') return bosqich?.label;
  const matn = holatMatni(shipment, pickupType);
  return matn && matn !== '—' ? `Tashuvchi holati: ${matn}` : bosqich.label;
}

/**
 * MIJOZ NIMA BUYURTMA QILGAN.
 *
 * ── NEGA ALOHIDA SO'ROV ────────────────────────────────
 *
 * Kuzatuv API'si tarkibni umuman bermaydi — uning javobidagi `order`
 * obyektida faqat summa va to'lov turi bor. Mahsulotlar esa bizning
 * bazamizda, shuning uchun ular oyna ochilganda alohida so'raladi
 * (`orderId` ni gateway javobining o'zi beradi).
 *
 * Operatorga bu aynan qo'ng'iroq paytida kerak: "bo'limga borib oling"
 * deyishdan oldin mijoz nimani kutayotganini bilishi kerak, aks holda
 * u CRM bo'limiga o'tib buyurtmani qidirib topishi kerak bo'lardi.
 *
 * ── XATO OYNANI YIQITMAYDI ─────────────────────────────
 *
 * Tarkib — qo'shimcha ma'lumot: sinov bazasida ishlaganda gateway
 * bergan `orderId` umuman topilmaydi. Shunda faqat shu blok xato
 * matnini ko'rsatadi, jo'natmaning qolgan ma'lumoti joyida qoladi.
 */
function Tarkib({ orderId }) {
  const { data, isLoading, error } = useOrderItems(orderId);

  if (!orderId) return null;

  const buyurtma = data?.data;
  const royxat = buyurtma?.products || [];

  return (
    <div className="mb-4 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
      <p
        className="mb-2 flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--text-dim)' }}
      >
        <FontAwesomeIcon icon={faBoxOpen} className="text-[10px]" />
        Buyurtma tarkibi
        {royxat.length > 0 && ` (${royxat.length})`}
      </p>

      {isLoading ? (
        <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faSpinner} spin className="mr-1.5" />
          yuklanmoqda…
        </p>
      ) : error ? (
        <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
      ) : !royxat.length ? (
        <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
          Mahsulot ro‘yxati bo‘sh
        </p>
      ) : (
        <>
          <div className="space-y-2">
            {royxat.map((m, i) => (
              <div key={`${m.productId}-${i}`} className="flex gap-2.5">
                {m.image ? (
                  <img
                    src={m.image} alt=""
                    className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    style={{ background: 'var(--surface-2)' }}
                    loading="lazy"
                  />
                ) : (
                  <div className="h-12 w-12 shrink-0 rounded-lg" style={{ background: 'var(--surface-2)' }} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-tight">{m.title}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    {[m.colorLabel, m.modelLabel].filter(Boolean).join(' · ')}
                    {(m.colorLabel || m.modelLabel) && ' · '}
                    {m.count} dona
                    {m.price != null && ` · ${money(m.price)}`}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Mijozning izohi — qo'ng'iroqdan oldin o'qilishi kerak
              ("eshik oldiga qo'ying", "ertalab qo'ng'iroq qiling"). */}
          {buyurtma.note && (
            <p
              className="mt-2 rounded-lg px-2.5 py-1.5 text-[11.5px]"
              style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
            >
              Mijoz izohi: {buyurtma.note}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function ShipmentModal({ shipmentKey, onClose }) {
  // Jonli tekshiruv ATAYLAB alohida holatda: u faqat tugma bosilganda
  // yoqiladi, chunki har chaqiruv tashuvchining API'siga so'rov yuboradi.
  const [live, setLive] = useState(false);
  const { data, isLoading, error, isFetching, refetch } = useShipment(shipmentKey, live);

  const d = data?.data;
  const s = d?.shipment;

  // Panel guruhi — jadvaldagi rang va sanoq kartalari bilan AYNAN bir
  // xil manbadan. Ilgari bu yerda API guruhi ishlatilardi va tafsilot
  // oynasi ro'yxatdagidan boshqa rangda ochilishi mumkin edi.
  const guruh = d ? GURUH_BY_KEY[holatGuruhi(d)] : null;
  const rang = d ? guruhRangi(d) : toneColor('muted');
  const yosh = d ? kunlar(d) : null;

  return (
    <Sheet open={Boolean(shipmentKey)} title="Jo‘natma ma'lumoti" onClose={onClose}>
      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
        </div>
      ) : error ? (
        <div className="py-6 text-center">
          <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: toneColor('danger') }} />
          <p className="mb-3 text-sm" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
          <button
            onClick={() => refetch()}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            <FontAwesomeIcon icon={faRotate} className="mr-1.5" />
            Qayta urinish
          </button>
        </div>
      ) : d && (
        <>
          {/* Raqam va holat */}
          <div className="mb-4">
            <Copyable value={d.orderNumber} mono>
              <span className="text-base font-bold">{d.orderNumber}</span>
            </Copyable>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {/* ANIQ status. Qo'pol guruh ("Yo'lda") yonida alohida
                  turadi: rang, sanoq kartalari va filtr o'shanga
                  tayanadi, ya'ni operator ikkalasini bog'lay olsin. */}
              <Yorliq
                label={qatorMatni(d)}
                rang={rang}
                // Tashuvchi tarjimasi yo'q status yubordi — operator xom
                // qiymatga qarashi kerak, shuning uchun ogohlantirish.
                ogohlantirish={holatNomalum(s)}
              />
              {/* Panel guruhi aniq status bilan yonma-yon turadi:
                  operator jadvaldagi kartani ("Olishga tayyor: 5") shu
                  jo'natma bilan bog'lay olsin. */}
              {guruh && guruh.label !== qatorMatni(d) && (
                <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  guruh: {guruh.label}
                </span>
              )}
              <span
                className="rounded px-2 py-0.5 text-[11px] font-medium"
                style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
              >
                {d.carrierLabel}
              </span>
              {s.isFinal && (
                <span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  yakuniy holat
                </span>
              )}
            </div>

            {/* ── NIMA QILISH KERAK ──
                Guruhning izohi aynan shu savolga javob beradi. Status
                nomi ("Olishga tayyor") tajribali operator uchun yetarli,
                yangi kelgani uchun esa emas — u "bo'limda kutyapti, demak
                mijozga qo'ng'iroq qilish kerak" degan bog'lanishni
                bilmaydi. */}
            {guruh?.harakat && (
              <p
                className="mt-2 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium"
                style={{ background: `color-mix(in oklch, ${rang} 12%, transparent)`, color: rang }}
              >
                {guruh.hint}
              </p>
            )}

            {/* ── YAKUNLANGAN JO'NATMA: AYNAN NIMA BO'LGAN ──
                "Mijoz oldi" yorlig'i savolni yopadi, lekin operator
                mijoz bilan gaplashayotganda "buni qaysi asosda
                aytyapsiz" degan savolga javob kerak bo'ladi. */}
            {yakunIzohi(d) && (
              <p
                className="mt-2 rounded-lg px-2.5 py-1.5 text-[11.5px]"
                style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
              >
                {yakunIzohi(d)}
              </p>
            )}

            {/* Uzoq qimirlamagan jo'natma — statusning o'zi buni
                hech qachon aytmaydi. */}
            {qotdimi(d) && (
              <p className="mt-1.5 text-[11.5px] font-medium" style={{ color: toneColor('danger') }}>
                ⏳ {yosh} kundan beri holati o‘zgarmagan ({QOTDI_KUN}+ kun — tekshirish kerak)
              </p>
            )}
            {holatNomalum(s) && s.statusRaw && (
              <p className="mt-1.5 rounded-lg px-2.5 py-1.5 text-[11px]"
                style={{ background: `color-mix(in oklch, ${toneColor('warning')} 12%, transparent)`, color: toneColor('warning') }}>
                Tashuvchi yangi status yubordi, tarjimasi yo‘q: <b>{s.statusRaw}</b>
              </p>
            )}
          </div>

          {/* Jonli tekshiruv natijasi */}
          {d.live && (
            <div
              className="mb-4 rounded-xl border p-3"
              style={{
                borderColor: d.live.differsFromStored ? toneColor('warning') : 'var(--border)',
                background: 'var(--surface-2)',
              }}
            >
              <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faSatelliteDish} />
                Tashuvchidan tekshirildi · {dateTime(d.live.checkedAt)}
              </p>
              {d.live.ok ? (
                <>
                  {/* Jonli javob ham PANEL guruhi bo'yicha ranglanadi:
                      "Olishga tayyor" bu yerda yashil, jadvaldagidek —
                      API tone'i esa uni "Yo'lda" sarig'ida ko'rsatardi. */}
                  <Yorliq
                    label={holatMatni(d.live, d.recipient?.pickupType)}
                    rang={guruhRangi({ shipment: d.live, recipient: d.recipient })}
                  />
                  {d.live.statusRaw && (
                    <span className="ml-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>{d.live.statusRaw}</span>
                  )}
                  {/* Poller hali yetib bormagan — bazadagi ma'lumot eskiroq. */}
                  {d.live.differsFromStored && (
                    <p className="mt-1.5 text-[11px]" style={{ color: toneColor('warning') }}>
                      Bazadagidan yangiroq — tashuvchida holat allaqachon o‘zgargan
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[11px]" style={{ color: toneColor('danger') }}>
                  Tashuvchi javob bermadi{d.live.reason ? `: ${d.live.reason}` : ''}. Quyida saqlangan ma’lumot.
                </p>
              )}
            </div>
          )}

          {/* Qabul qiluvchi */}
          <div className="mb-4 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <p className="text-sm font-medium">{d.recipient?.name || 'Ism ko‘rsatilmagan'}</p>
            {d.recipient?.phone && (
              <a
                href={telHref(d.recipient.phone)}
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs hover:underline"
                style={{ color: 'oklch(0.55 0.13 155)' }}
              >
                <FontAwesomeIcon icon={faPhone} className="text-[10px]" />
                {fmtPhone(d.recipient.phone)}
              </a>
            )}
            {d.recipient?.address && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[12px]" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faLocationDot} className="mt-0.5 shrink-0 text-[10px]" />
                {d.recipient.address}
              </p>
            )}
            {(d.recipient?.officeName || d.recipient?.branchCode) && (
              <div className="mt-2 border-t pt-2 text-[12px]" style={{ borderColor: 'var(--border)' }}>
                <Qator label="Punkt">{d.recipient.officeName}</Qator>
                {d.recipient.branchCode && (
                  <Qator label="Filial raqami">
                    <Copyable value={d.recipient.branchCode} mono>{d.recipient.branchCode}</Copyable>
                  </Qator>
                )}
              </div>
            )}
          </div>

          {/* Buyurtma tarkibi — mijoz nima buyurtma qilgan */}
          <Tarkib orderId={d.orderId} />

          {/* Jo'natma */}
          <div className="mb-4 space-y-1.5 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            {s.barcode && (
              <Qator label="Shtrix-kod">
                <Copyable value={s.barcode} mono>
                  <FontAwesomeIcon icon={faBarcode} className="mr-1 text-[11px]" />
                  {s.barcode}
                </Copyable>
              </Qator>
            )}
            <Qator label="Tashuvchi ID">{s.externalId && <Copyable value={s.externalId} mono />}</Qator>
            <Qator label="Tashish narxi">{s.cost != null ? money(s.cost) : null}</Qator>
            <Qator label="Buyurtma summasi">
              <b>{money(d.order?.finalAmount)}</b>
            </Qator>
            <Qator label="To‘lov">
              {`${d.order?.paymentMethod === 'click' ? 'Click' : 'Naqd'} · ${d.order?.paymentStatus === 'paid' ? 'to‘langan' : 'to‘lanmagan'}`}
            </Qator>
            {s.trackingUrl && (
              <a
                href={s.trackingUrl}
                target="_blank" rel="noreferrer"
                className="mt-1 flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium"
                style={{ borderColor: 'var(--border)' }}
              >
                <FontAwesomeIcon icon={faUpRightFromSquare} className="text-[10px]" />
                Tashuvchi saytida kuzatish
              </a>
            )}
          </div>

          {/* Vaqt chizig'i */}
          {d.timeline?.length > 0 && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>Vaqt chizig‘i</p>
              <div className="space-y-2.5">
                {d.timeline.map((t, i) => (
                  <div key={`${t.key}-${i}`} className="flex gap-2.5">
                    {/* Nuqta va chiziq: oxirgisidan keyin chiziq
                        chizilmaydi, aks holda u bo'shliqqa osilib qolardi. */}
                    <div className="flex shrink-0 flex-col items-center">
                      <span
                        className="mt-1 h-2 w-2 rounded-full"
                        style={{ background: i === d.timeline.length - 1 ? toneColor(s.stateTone) : 'var(--border)' }}
                      />
                      {i < d.timeline.length - 1 && (
                        <span className="w-px flex-1" style={{ background: 'var(--border)' }} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 pb-0.5">
                      <p className="text-[12.5px] leading-snug">{bosqichMatni(t, s, d.recipient?.pickupType)}</p>
                      <p className="text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
                        {dateTime(t.at)} · {relative(t.at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Jonli tekshiruv tugmasi */}
          <button
            onClick={() => (live ? refetch() : setLive(true))}
            disabled={isFetching}
            className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-60"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            <FontAwesomeIcon icon={isFetching ? faSpinner : faSatelliteDish} spin={isFetching} />
            {isFetching ? 'Tekshirilmoqda…' : 'Tashuvchidan tekshirish'}
          </button>
          <p className="mt-1.5 text-center text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
            Tashuvchining API'siga so‘rov yuboradi. Natija bazaga saqlanmaydi.
          </p>
        </>
      )}
    </Sheet>
  );
}
