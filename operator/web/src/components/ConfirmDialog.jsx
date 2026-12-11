/**
 * Tasdiqlash oynasi — har bir mahsulot qaysi HAMKORDAN olinishi.
 *
 * Bir mahsulot bir nechta hamkor do'konda bo'lishi mumkin. Kuryer
 * panelidagi tasdiqlash bilan bir xil: har qator ostida hamkorlar
 * tugmasi va oxirida qizil "Tugagan".
 *
 *   • hamkori bitta bo'lsa — oldindan tanlangan;
 *   • bir nechta bo'lsa — tanlanmaguncha "Tasdiqlash" ishlamaydi;
 *   • "Tugagan" tanlansa — tugma "Tugagan — bekor qilish" ga aylanadi
 *     va yana bir marta tasdiq so'raladi: buyurtma bekor qilinadi,
 *     tugagan variant qoldig'i 0 bo'ladi (orqaga qaytarib bo'lmaydi).
 *
 * Komponent `key` bilan qayta yaratiladi (`Board`), shuning uchun tanlov
 * har buyurtma uchun qaytadan boshlanadi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faBan, faCheck, faSpinner, faStore, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { money } from '../lib/format';

const TUGAGAN = '__tugagan__';
const YASHIL = 'oklch(0.55 0.13 155)';
const QIZIL = 'oklch(0.55 0.19 25)';
const KOK = 'oklch(0.52 0.13 256)';

const boshlangich = (order) => (order?.products || []).map((p) => (
  p.partners?.length === 1 ? p.partners[0]._id : null
));

export default function ConfirmDialog({ order, onClose, onConfirm, onOutOfStock, yuborilmoqda, xato }) {
  const [tanlov, setTanlov] = useState(() => boshlangich(order));
  const [bekorTasdiq, setBekorTasdiq] = useState(false);

  if (!order) return null;

  const products = order.products || [];
  const tugaganlar = tanlov.flatMap((t, i) => (t === TUGAGAN ? [i] : []));
  const tanlanmagan = products.filter((p, i) => (p.partners?.length || 0) > 1 && !tanlov[i]).length;
  const clickTolangan = order.paymentMethod === 'click' && order.paymentStatus === 'paid';

  const tanla = (i, qiymat) => {
    setBekorTasdiq(false);
    setTanlov((eski) => eski.map((t, j) => (j === i ? (t === qiymat && qiymat === TUGAGAN ? boshlangich(order)[i] : qiymat) : t)));
  };

  const yubor = () => {
    if (tugaganlar.length) {
      if (!bekorTasdiq) { setBekorTasdiq(true); return; }
      onOutOfStock(tugaganlar);
      return;
    }
    onConfirm(tanlov);
  };

  return (
    <Sheet open title={`${order.orderNumber} — tasdiqlash`} onClose={onClose}>
      <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>
        Har bir mahsulot qaysi hamkorda borligini tanlang. Hech birida bo‘lmasa — «Tugagan».
      </p>

      <div className="mb-3 space-y-3">
        {products.map((p, i) => {
          const hamkorlar = p.partners || [];
          return (
            <div key={`${p.productId}-${i}`} className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border)' }}>
              <div className="mb-2 flex gap-2.5">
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
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {hamkorlar.map((h) => {
                  const faol = tanlov[i] === h._id;
                  return (
                    <button
                      key={h._id}
                      onClick={() => tanla(i, h._id)}
                      className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                      style={{
                        borderColor: faol ? KOK : 'var(--border)',
                        background: faol ? KOK : 'var(--surface-2)',
                        color: faol ? 'white' : 'var(--text)',
                      }}
                    >
                      <FontAwesomeIcon icon={faStore} className="text-[10px]" />
                      {h.name}
                    </button>
                  );
                })}
                <button
                  onClick={() => tanla(i, TUGAGAN)}
                  className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    borderColor: QIZIL,
                    background: tanlov[i] === TUGAGAN ? QIZIL : 'transparent',
                    color: tanlov[i] === TUGAGAN ? 'white' : QIZIL,
                  }}
                >
                  <FontAwesomeIcon icon={faBan} className="text-[10px]" />
                  Tugagan
                </button>
              </div>

              {!hamkorlar.length && (
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  Bu mahsulotga hamkor biriktirilmagan — asosiy filial bo‘yicha yig‘iladi.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {tugaganlar.length > 0 && (
        <p className="mb-3 rounded-lg px-3 py-2 text-xs" style={{ background: 'oklch(0.55 0.19 25 / 0.10)', color: QIZIL }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />
          Buyurtma «Mahsulot tugagan» sababi bilan bekor qilinadi, mijozga xabar ketadi
          {order.promoCode ? ', promokod qaytariladi' : ''}. Tugagan mahsulot qoldig‘i 0 bo‘ladi — ilovada
          «tugagan» ko‘rinadi.
          {clickTolangan && ' Click orqali to‘langan — pul avtomatik QAYTMAYDI, uni qo‘lda qaytaring.'}
        </p>
      )}

      {xato && (
        <p className="mb-3 rounded-lg px-3 py-2 text-xs" style={{ background: 'oklch(0.55 0.19 25 / 0.12)', color: QIZIL }}>
          {xato}
        </p>
      )}

      <div className="flex gap-2">
        <button
          onClick={bekorTasdiq ? () => setBekorTasdiq(false) : onClose}
          disabled={yuborilmoqda}
          className="flex-1 rounded-lg border py-2.5 text-sm font-medium"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          {bekorTasdiq ? <><FontAwesomeIcon icon={faArrowLeft} className="mr-1.5" />Orqaga</> : 'Bekor'}
        </button>
        <button
          onClick={yubor}
          disabled={yuborilmoqda || (!tugaganlar.length && tanlanmagan > 0)}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ background: tugaganlar.length ? QIZIL : YASHIL }}
        >
          {yuborilmoqda
            ? <FontAwesomeIcon icon={faSpinner} spin />
            : tugaganlar.length
              ? <><FontAwesomeIcon icon={faBan} />{bekorTasdiq ? 'Ha, bekor qilinsin' : 'Tugagan — bekor qilish'}</>
              : <><FontAwesomeIcon icon={faCheck} />Tasdiqlash</>}
        </button>
      </div>

      {!tugaganlar.length && tanlanmagan > 0 && (
        <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--text-dim)' }}>
          Yana {tanlanmagan} ta mahsulot uchun hamkor tanlang
        </p>
      )}
    </Sheet>
  );
}
