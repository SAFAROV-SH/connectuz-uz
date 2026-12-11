/**
 * Mijozni tanlash yoki yangisini kiritish.
 *
 * ── NEGA AVVAL QIDIRUV ───────────────────────────────────────────
 *
 * Buyurtma `userId` siz yozilmaydi: bildirishnoma o'shanga yuboriladi
 * va mijoz buyurtmani o'z ilovasida shu bog'lanish orqali ko'radi.
 * Shuning uchun operator avval telefon raqamini yozadi va tizim
 * mavjud mijozni ko'rsatadi.
 *
 * Qidiruvsiz ikkinchi hisob ochilib ketardi va o'sha odamning
 * buyurtma tarixi ikkiga bo'linardi — support bo'limida esa
 * "buyurtmangiz yo'q" deb javob berilardi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck, faMagnifyingGlass, faSpinner, faUserPlus, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useCustomerSearch } from '../hooks/useNewOrder';
import { phone as fmtPhone } from '../lib/format';

const BRAND = 'oklch(0.52 0.13 256)';

export default function CustomerPicker({ form, set, setIchki }) {
  const [q, setQ] = useState('');
  const { data, isFetching } = useCustomerSearch(q);
  const topilgan = data?.data || [];

  const tanlangan = form.tanlanganMijoz;

  // ── Tanlangan mijoz ──
  if (form.userId && tanlangan) {
    return (
      <div
        className="flex items-center gap-2.5 rounded-xl border p-3"
        style={{ borderColor: 'oklch(0.55 0.13 155)', background: 'color-mix(in oklch, oklch(0.55 0.13 155) 8%, transparent)' }}
      >
        <FontAwesomeIcon icon={faCheck} style={{ color: 'oklch(0.55 0.13 155)' }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {`${tanlangan.firstName} ${tanlangan.lastName}`.trim() || 'Ismsiz'}
          </p>
          <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
            {fmtPhone(tanlangan.phoneNumber)}
          </p>
        </div>
        <button
          onClick={() => { set({ userId: null, tanlanganMijoz: null }); setQ(''); }}
          className="shrink-0 rounded-lg px-2 py-1 text-[11.5px]"
          style={{ color: 'var(--text-dim)' }}
        >
          <FontAwesomeIcon icon={faXmark} className="mr-1" />
          almashtirish
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        className="mb-2 flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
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
          onChange={(e) => {
            setQ(e.target.value);
            // Yozilayotgan raqam ayni paytda YANGI mijozning raqami ham
            // bo'lishi mumkin — ikkinchi marta terib o'tirmasin.
            setIchki('customer', { phoneNumber: e.target.value });
          }}
          placeholder="Telefon raqami yoki ismi"
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>

      {topilgan.length > 0 && (
        <div className="mb-2 space-y-1">
          {topilgan.map((u) => (
            <button
              key={u._id}
              onClick={() => set({ userId: u._id, tanlanganMijoz: u })}
              className="flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left"
              style={{ borderColor: 'var(--border)' }}
            >
              {u.photo ? (
                <img src={u.photo} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover" loading="lazy" />
              ) : (
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                  style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
                >
                  {(u.firstName || '?').slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">
                  {`${u.firstName} ${u.lastName}`.trim() || 'Ismsiz'}
                </span>
                <span className="block text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {fmtPhone(u.phoneNumber)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ── Yangi mijoz ──
          Qidiruvda topilmasa shu maydonlar to'ldiriladi. Server baribir
          raqam bo'yicha qayta qidiradi: operator "yangi" deb o'ylagan
          raqam bazada bo'lsa, ikkinchi hisob ochilmaydi. */}
      <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
        <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faUserPlus} className="text-[10px]" />
          Topilmadi? Yangi mijoz
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            value={form.customer.firstName}
            onChange={(e) => setIchki('customer', { firstName: e.target.value })}
            placeholder="Ism"
            className="rounded-lg border px-2.5 py-1.5 text-sm outline-none"
            style={{ borderColor: 'var(--border)', background: 'transparent' }}
          />
          <input
            value={form.customer.lastName}
            onChange={(e) => setIchki('customer', { lastName: e.target.value })}
            placeholder="Familiya"
            className="rounded-lg border px-2.5 py-1.5 text-sm outline-none"
            style={{ borderColor: 'var(--border)', background: 'transparent' }}
          />
        </div>
        <input
          value={form.customer.phoneNumber}
          onChange={(e) => setIchki('customer', { phoneNumber: e.target.value })}
          placeholder="+998 90 123 45 67"
          inputMode="tel"
          className="mt-2 w-full rounded-lg border px-2.5 py-1.5 text-sm outline-none"
          style={{ borderColor: 'var(--border)', background: 'transparent' }}
        />
        <p className="mt-1.5 text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
          Raqam qanday yozilsa ham bo‘ladi — server uni <b>+998…</b> ko‘rinishiga keltiradi
          va bazada shunday raqam bor-yo‘qligini qayta tekshiradi.
        </p>
      </div>

      {!form.userId && String(form.customer.phoneNumber || '').replace(/\D/g, '').length >= 9 && (
        <p className="mt-1.5 text-[11px]" style={{ color: BRAND }}>
          Bu raqamga yangi hisob ochiladi (ilovada ro‘yxatdan o‘tmagan bo‘lsa).
        </p>
      )}
    </>
  );
}
