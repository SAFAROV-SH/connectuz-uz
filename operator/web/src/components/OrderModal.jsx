/**
 * Buyurtmaning to'liq ma'lumoti.
 *
 * ── MA'LUMOT RO'YXATDAN OLINADI, NUSXA OLINMAYDI ─────────────────
 *
 * Bu komponent buyurtmani `id` bo'yicha ro'yxatdan topadi (`Board` uni
 * shunday uzatadi). Agar ochilish paytida obyektning nusxasi olinsa,
 * modal ochiq turganda boshqa operator kartani ko'chirganda ekranda
 * ESKI holat qotib qolardi — operator allaqachon bekor qilingan
 * buyurtmani tasdiqlamoqchi bo'lardi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRightArrowLeft, faBan, faCheck, faClock, faCopy, faLocationDot,
  faMapLocationDot, faNoteSticky, faPhone, faPhoneSlash, faBarcode, faStore, faUserTie,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import CustomerOrders from './CustomerOrders';
import {
  COLUMN_BY_KEY, DELIVERY_TYPES, MAX_ATTEMPTS, TARIX_AMALLARI,
  bekorgaTayyor, columnOf, kochiriladimi, movedAt, urinishlar,
} from '../config/board';
import {
  countdown, customerName, customerPhone, dateTime, money, number, stamp,
  telHref, phone as fmtPhone,
} from '../lib/format';

/** Bosilsa nusxalanadigan matn. */
function Copyable({ value, children, className, style }) {
  const [olindi, setOlindi] = useState(false);

  const nusxa = async () => {
    try {
      await navigator.clipboard.writeText(String(value));
      setOlindi(true);
      setTimeout(() => setOlindi(false), 1200);
    } catch {
      // Clipboard API HTTPS'siz kontekstda yoki ruxsat berilmaganda
      // ishlamaydi. Bu halokat emas — operator matnni ko'z bilan o'qiy
      // oladi, shuning uchun jimgina o'tib ketamiz.
    }
  };

  return (
    <button onClick={nusxa} className={`group inline-flex items-center gap-1.5 ${className || ''}`} style={style}>
      {children}
      <FontAwesomeIcon
        icon={olindi ? faCheck : faCopy}
        className="text-[10px] opacity-40 group-hover:opacity-100"
      />
    </button>
  );
}

function Qator({ label, value, bold }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span style={{ color: 'var(--text-dim)' }}>{label}</span>
      <span className={bold ? 'font-bold' : ''}>{value}</span>
    </div>
  );
}

/**
 * Harakatlar tarixi.
 *
 * ── NEGA TO'LIQ RO'YXAT KERAK ────────────────────────────────────
 *
 * Kartada faqat HOZIRGI holat ko'rinadi: nechanchi urinish va keyingi
 * qo'ng'iroq qachon. "Nega bu buyurtma bekor qilindi", "kim va nima deb
 * yozgan edi" degan savollarga esa faqat tarix javob beradi — ayniqsa
 * ikki operator navbatlashib ishlaganda.
 *
 * Eng YANGISI tepada: savol odatda oxirgi harakat haqida tug'iladi.
 */
function Tarix({ rows }) {
  if (!rows?.length) return null;

  return (
    <div className="mb-4">
      <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>
        Harakatlar tarixi ({rows.length})
      </p>
      <div className="space-y-2">
        {[...rows].reverse().map((h, i) => {
          const amal = TARIX_AMALLARI[h.action] || { label: h.action, color: 'var(--text-dim)' };
          return (
            <div
              key={`${h.at}-${i}`}
              className="rounded-lg border p-2"
              style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[11.5px] font-semibold" style={{ color: amal.color }}>
                  {amal.label}
                  {h.attempt ? ` · ${h.attempt}-urinish` : ''}
                </span>
                <span className="text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
                  {dateTime(h.at)}
                </span>
              </div>
              {h.note && <p className="mt-0.5 text-[12px] leading-snug">{h.note}</p>}
              {/* Kim qilgani — ikki operator ishlaganda eng muhim ustun. */}
              <p className="mt-0.5 text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
                {h.byName || 'Noma‘lum operator'}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function OrderModal({ order, hozir, onClose, onMove, onNoAnswer, onCancel }) {
  if (!order) return null;

  const colKey = columnOf(order);
  const col = COLUMN_BY_KEY[colKey];
  const urinish = urinishlar(order);
  const tayyor = bekorgaTayyor(order);
  const keyingi = countdown(order.crmNextCallAt, hozir);
  const tel = customerPhone(order);
  const delivery = DELIVERY_TYPES[order.deliveryType];
  const kochirilgan = movedAt(order);
  const loc = order.location;
  const punkt = order.pickupOffice || order.pickupPoint;

  return (
    <Sheet open title="Buyurtma ma'lumoti" onClose={onClose}>
      {/* Raqam va holat */}
      <div className="mb-4">
        <Copyable value={order.orderNumber} className="font-mono text-base font-bold">
          {order.orderNumber}
        </Copyable>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span
            className="rounded px-2 py-0.5 text-[11px] font-medium"
            style={{ background: `color-mix(in oklch, ${col.color} 14%, transparent)`, color: col.color }}
          >
            {col.title}
          </span>
          {delivery && (
            <span
              className="rounded px-2 py-0.5 text-[11px] font-medium"
              style={{ background: `color-mix(in oklch, ${delivery.color} 14%, transparent)`, color: delivery.color }}
            >
              {delivery.label}
            </span>
          )}
          <span
            className="rounded px-2 py-0.5 text-[11px] font-medium"
            style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
          >
            {order.paymentMethod === 'click' ? 'Click' : 'Naqd'}
            {order.paymentStatus === 'paid' ? ' · to‘langan' : ' · to‘lanmagan'}
          </span>
        </div>
      </div>

      {/* Mijoz — katta qo'ng'iroq tugmasi */}
      <div className="mb-4 rounded-xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
        <p className="text-sm font-medium">{customerName(order)}</p>
        {order.recipientName && order.user && (
          // Qabul qiluvchi boshqa odam bo'lsa, buyurtmachi ham
          // ko'rsatiladi — operator kim buyurtma berganini bilsin.
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
            Buyurtmachi: {order.user.firstName} {order.user.lastName}
          </p>
        )}
        {tel && (
          <a
            href={telHref(tel)}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white"
            style={{ background: 'oklch(0.55 0.13 155)' }}
          >
            <FontAwesomeIcon icon={faPhone} />
            {fmtPhone(tel)}
          </a>
        )}
      </div>

      <CustomerOrders userId={order.userId} currentId={order._id} />

      {/* ── Qo'ng'iroq rejasi ──
          Yakuniy ustunda ham ko'rsatiladi (urinish bo'lgan bo'lsa):
          "bu buyurtma nega bekor qilindi" degan savolga javobning
          yarmi aynan shu — unga uch marta qo'ng'iroq qilingan edi. */}
      {(urinish > 0 || keyingi || order.crmOwnerName) && (
        <div
          className="mb-4 space-y-1.5 rounded-xl border p-3"
          style={{
            borderColor: keyingi?.kechikdi ? 'oklch(0.55 0.19 25)' : 'var(--border)',
            background: 'var(--surface-2)',
          }}
        >
          <p className="text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
            Qo‘ng‘iroq rejasi
          </p>

          {urinish > 0 && (
            <p className="flex items-center gap-2 text-sm">
              <FontAwesomeIcon icon={faPhoneSlash} className="text-[11px]" style={{ color: 'var(--text-dim)' }} />
              <span>
                <b>{urinish}</b> / {MAX_ATTEMPTS} urinish natijasiz
              </span>
            </p>
          )}

          {keyingi && (
            <p
              className="flex items-center gap-2 text-sm"
              style={keyingi.kechikdi ? { color: 'oklch(0.55 0.19 25)', fontWeight: 600 } : undefined}
            >
              <FontAwesomeIcon icon={keyingi.kechikdi ? faPhone : faClock} className="text-[11px]" />
              <span>
                {keyingi.kechikdi
                  ? `Qo‘ng‘iroq vaqti keldi — ${keyingi.qisqa} kechikdi`
                  : `Keyingi qo‘ng‘iroq: ${dateTime(order.crmNextCallAt)} · ${keyingi.matn}`}
              </span>
            </p>
          )}

          {tayyor && (
            <p className="text-[12px]" style={{ color: 'oklch(0.55 0.19 25)' }}>
              Reja tugadi — buyurtma bekor qilishni kutmoqda.
            </p>
          )}

          {order.crmOwnerName && (
            <p className="flex items-center gap-2 text-[12px]" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faUserTie} className="text-[10px]" />
              Mas‘ul operator: <b style={{ color: 'var(--text)' }}>{order.crmOwnerName}</b>
            </p>
          )}
        </div>
      )}

      {/* Manzil va xarita */}
      {loc?.address && (
        <div className="mb-4">
          <p className="mb-1 flex items-start gap-2 text-sm">
            <FontAwesomeIcon icon={faLocationDot} className="mt-1 shrink-0" style={{ color: 'var(--text-dim)' }} />
            <span>{loc.address}</span>
          </p>
          {/* Koordinata bo'lsagina havola beriladi: koordinatasiz havola
              xaritaning o'rtasini ochib, operatorni chalg'itardi. */}
          {loc.lat != null && loc.long != null && (
            <div className="ml-6 flex gap-2">
              <a
                href={`https://www.google.com/maps?q=${loc.lat},${loc.long}`}
                target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <FontAwesomeIcon icon={faMapLocationDot} className="text-[10px]" /> Google
              </a>
              <a
                href={`https://yandex.uz/maps/?pt=${loc.long},${loc.lat}&z=17&l=map`}
                target="_blank" rel="noreferrer"
                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <FontAwesomeIcon icon={faMapLocationDot} className="text-[10px]" /> Yandex
              </a>
            </div>
          )}
        </div>
      )}

      {/* Filial / punkt */}
      {punkt?.name && (
        <div className="mb-4 rounded-lg border p-2.5" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>Topshirish punkti</p>
          <Copyable value={punkt.name} className="text-sm font-medium">{punkt.name}</Copyable>
          {punkt.address && (
            <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>{punkt.address}</p>
          )}
        </div>
      )}

      {/* Mahsulotlar */}
      <div className="mb-4">
        <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>
          Mahsulotlar ({order.products.length})
        </p>
        <div className="space-y-2">
          {order.products.map((p, i) => (
            <div key={`${p.productId}-${i}`} className="flex gap-2.5">
              {p.image ? (
                <img
                  src={p.image} alt=""
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                  style={{ background: 'var(--surface-2)' }}
                  loading="lazy"
                />
              ) : (
                <div className="h-12 w-12 shrink-0 rounded-lg" style={{ background: 'var(--surface-2)' }} />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-tight">{p.title}</p>
                <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {[p.colorLabel, p.modelLabel].filter(Boolean).join(' · ')}
                  {(p.colorLabel || p.modelLabel) && ' · '}
                  {p.count} dona
                  {p.price != null && ` · ${money(p.price)}`}
                </p>
                {/* Tasdiqlashda tanlangan hamkor; tanlanmagan bo'lsa — mahsulot
                    bir nechta hamkorda ekani (tasdiqlashda so'raladi). */}
                {p.sourceLocationName ? (
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium" style={{ color: 'oklch(0.52 0.13 256)' }}>
                    <FontAwesomeIcon icon={faStore} className="text-[9px]" />
                    {p.sourceLocationName}
                  </p>
                ) : p.partners?.length > 1 && (
                  <p className="mt-0.5 flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    <FontAwesomeIcon icon={faStore} className="text-[9px]" />
                    {p.partners.map((h) => h.name).join(' · ')}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hisob */}
      <div className="mb-4 space-y-1.5 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
        <Qator label="Xarid" value={money(order.totalAmount)} />
        <Qator label="Yetkazish" value={order.deliveryFee ? money(order.deliveryFee) : 'Bepul'} />
        {order.discountAmount > 0 && (
          <Qator
            label={`Chegirma${order.promoCode ? ` (${order.promoCode})` : ''}`}
            value={`− ${number(order.discountAmount)}`}
          />
        )}
        <div className="border-t pt-1.5" style={{ borderColor: 'var(--border)' }}>
          <Qator label="Jami" value={money(order.finalAmount)} bold />
        </div>
      </div>

      {/* Qo'shimcha */}
      {order.shipmentBarcode && (
        <div className="mb-3">
          <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>Jo‘natma shtrix-kodi</p>
          <Copyable value={order.shipmentBarcode} className="font-mono text-sm">
            <FontAwesomeIcon icon={faBarcode} className="mr-1 text-xs" />
            {order.shipmentBarcode}
          </Copyable>
        </div>
      )}

      {order.note && (
        <p
          className="mb-3 flex items-start gap-2 rounded-lg p-2.5 text-sm"
          style={{ background: 'oklch(0.70 0.13 70 / 0.12)' }}
        >
          <FontAwesomeIcon icon={faNoteSticky} className="mt-0.5 shrink-0 text-xs" style={{ color: 'oklch(0.70 0.13 70)' }} />
          <span>{order.note}</span>
        </p>
      )}

      {order.cancelReason && (
        <p
          className="mb-3 flex items-start gap-2 rounded-lg p-2.5 text-sm"
          style={{ background: 'oklch(0.55 0.19 25 / 0.10)', color: 'oklch(0.55 0.19 25)' }}
        >
          <FontAwesomeIcon icon={faBan} className="mt-0.5 shrink-0 text-xs" />
          <span>Bekor qilish sababi: {order.cancelReason}</span>
        </p>
      )}

      <Tarix rows={order.crmHistory} />

      {/* Vaqtlar */}
      <div
        className="space-y-0.5 border-t pt-3 text-[11px]"
        style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
      >
        {kochirilgan && <p>{stamp('Ko‘chirildi', kochirilgan)}</p>}
        {order.crmStageByName && <p>Ko‘chirgan operator: {order.crmStageByName}</p>}
        {order.confirmedByName && <p>Tasdiqlagan operator: {order.confirmedByName}</p>}
        {order.canceledByName && <p>Bekor qilgan operator: {order.canceledByName}</p>}
        <p>{stamp('Yaratildi', order.createdAt)}</p>
      </div>

      {/* ── Yakuniy ustunda: faqat ko'chirish (tiklash / tasdiqni qaytarish) ── */}
      {col.terminal && kochiriladimi(order) && (
        <button
          onClick={() => onMove(order)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium"
          style={{ borderColor: 'var(--border)', color: col.color }}
        >
          <FontAwesomeIcon icon={faArrowRightArrowLeft} />
          {columnOf(order) === 'canceled' ? 'Tiklash — boshqa ustunga' : 'Boshqa ustunga ko‘chirish'}
        </button>
      )}

      {/* ── Amallar — yakuniy ustunda ko'rinmaydi ── */}
      {!col.terminal && (
        <div className="mt-4 space-y-2">
          {tayyor ? (
            <button
              onClick={() => onCancel(order)}
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white"
              style={{ background: 'oklch(0.55 0.19 25)' }}
            >
              <FontAwesomeIcon icon={faBan} />
              Bekor qilish
            </button>
          ) : (
            <button
              onClick={() => onNoAnswer(order)}
              className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white"
              style={{ background: col.color }}
            >
              <FontAwesomeIcon icon={faPhoneSlash} />
              Javob bermadi
            </button>
          )}

          <button
            onClick={() => onMove(order)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-medium"
            style={{ borderColor: 'var(--border)', color: col.color }}
          >
            <FontAwesomeIcon icon={faArrowRightArrowLeft} />
            Boshqa ustunga ko‘chirish
          </button>
        </div>
      )}
    </Sheet>
  );
}
