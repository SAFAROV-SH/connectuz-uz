/**
 * Buyurtma kartasi.
 *
 * Ma'lumot tartibi operatorning ish tartibiga mos: u avval KIMGA
 * qo'ng'iroq qilishini (ism, telefon), keyin QACHON qilishini (reja),
 * keyin NIMA haqida gaplashishini (summa, dona) bilishi kerak.
 *
 * ── REJA KARTANING O'ZIDA ────────────────────────────────────────
 *
 * Nechanchi urinish ketayotgani va keyingi qo'ng'iroq qachon ekani
 * kartada turadi — modalni ochish shart emas. Sabab oddiy: operator
 * ustunni ko'zdan kechirib chiqadi va kimga hozir qo'ng'iroq qilishni
 * bir qarashda bilishi kerak. Bu ma'lumot faqat modalda bo'lsa, u har
 * kartani ochib yopib chiqardi.
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowRightArrowLeft, faBan, faBoxesStacked, faCircleCheck, faClock, faLocationDot,
  faPhone, faPhoneSlash, faSpinner, faTriangleExclamation, faUserTie,
} from '@fortawesome/free-solid-svg-icons';
import {
  COLUMN_BY_KEY, DELIVERY_TYPES, bekorgaTayyor, columnOf, kochiriladimi, movedAt, urinishlar,
} from '../config/board';
import {
  countdown, customerName, customerPhone, money, stamp, telHref, totalCount,
  phone as fmtPhone,
} from '../lib/format';

/**
 * Qo'ng'iroq rejasining kartadagi qatori.
 *
 * Uchta holat bor va ularning har biri BOSHQACHA ko'rinadi — chunki
 * operator uchun ular boshqa-boshqa ish:
 *
 *   · vaqti kelgan   -> qizil, "hozir qo'ng'iroq qiling";
 *   · hali kutmoqda  -> kulrang, e'tibor tortmaydi;
 *   · reja tugagan   -> qizil ogohlantirish, bekor qilish kutilmoqda.
 */
function Reja({ order, hozir, col }) {
  const urinish = urinishlar(order);
  const tayyor = bekorgaTayyor(order);
  const q = countdown(order.crmNextCallAt, hozir);

  if (tayyor) {
    return (
      <p
        className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold"
        style={{ background: 'oklch(0.55 0.19 25 / 0.12)', color: 'oklch(0.55 0.19 25)' }}
      >
        <FontAwesomeIcon icon={faTriangleExclamation} className="text-[10px]" />
        {urinish} marta javob bo‘lmadi
      </p>
    );
  }

  if (!q) {
    // "Yangi buyurtma" ustunida reja hali boshlanmagan — bu yerda
    // ko'rsatadigan narsa yo'q va bo'sh qator qo'yilmaydi.
    return null;
  }

  return (
    <p
      className="mt-2 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium"
      style={q.kechikdi
        ? { background: 'oklch(0.55 0.19 25 / 0.12)', color: 'oklch(0.55 0.19 25)' }
        : { background: 'var(--surface-2)', color: 'var(--text-dim)' }}
    >
      <FontAwesomeIcon icon={q.kechikdi ? faPhone : faClock} className="text-[10px]" />
      {q.kechikdi
        ? `Qo‘ng‘iroq vaqti keldi · ${q.qisqa} kechikdi`
        : `Qo‘ng‘iroq ${q.matn}`}
      {col?.attempt && (
        <span className="ml-auto shrink-0 opacity-70">{col.attempt}-urinish</span>
      )}
    </p>
  );
}

export default function OrderCard({
  order, onOpen, onMove, onNoAnswer, onCancel,
  onDragStart, onDragEnd, band, hozir,
}) {
  const colKey = columnOf(order);
  const col = COLUMN_BY_KEY[colKey];
  const terminal = col?.terminal;
  const kochirilgan = movedAt(order);
  const tel = customerPhone(order);
  const delivery = DELIVERY_TYPES[order.deliveryType];
  const urinish = urinishlar(order);
  const tayyor = bekorgaTayyor(order);
  // Yakuniy ustundagi karta ham ko'chiriladi (tasdiqni qaytarish,
  // tiklash) — faqat jismonan harakatda bo'lmasa. Qoida `config/board.js`.
  const kochadi = kochiriladimi(order);

  return (
    <article
      // Ko'chirib bo'lmaydigan karta (yo'lga chiqqan, yetkazilgan)
      // SUDRALMAYDI — sudrash imkonini berib turib xato ko'rsatishdan
      // ko'ra, uni umuman bermagan yaxshi.
      draggable={kochadi && !band}
      onDragStart={(e) => {
        if (!kochadi) return;
        e.dataTransfer.effectAllowed = 'move';
        // Ba'zi brauzerlar `dataTransfer` bo'sh bo'lsa sudrashni umuman
        // boshlamaydi, shuning uchun id yoziladi.
        e.dataTransfer.setData('text/plain', order._id);
        onDragStart?.(order);
      }}
      onDragEnd={() => onDragEnd?.()}
      onClick={() => onOpen(order)}
      className={`group relative rounded-xl border p-3 text-left transition-shadow hover:shadow-md ${
        kochadi ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      }`}
      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Yuklanayotgan karta — faqat SHU karta bloklanadi, butun taxta emas. */}
      {band && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center rounded-xl"
          style={{ background: 'var(--surface)', opacity: 0.7 }}
        >
          <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--col)' }} />
        </div>
      )}

      {/* Raqam va yetkazish turi */}
      <div className="mb-2 flex items-start justify-between gap-2">
        <span className="font-mono text-xs font-bold tracking-tight">{order.orderNumber}</span>
        {delivery && (
          <span
            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{ background: `color-mix(in oklch, ${delivery.color} 14%, transparent)`, color: delivery.color }}
          >
            {delivery.label}
          </span>
        )}
      </div>

      {/* Mijoz */}
      <p className="truncate text-sm font-medium">{customerName(order)}</p>

      {/* Telefon — bosiladigan havola. `stopPropagation` shuning uchun:
          raqamga bosilganda modal ochilib ketmasin, qo'ng'iroq ketsin. */}
      {tel && (
        <a
          href={telHref(tel)}
          onClick={(e) => e.stopPropagation()}
          className="mt-0.5 inline-flex items-center gap-1.5 text-xs hover:underline"
          style={{ color: 'var(--col)' }}
        >
          <FontAwesomeIcon icon={faPhone} className="text-[10px]" />
          {fmtPhone(tel)}
        </a>
      )}

      {/* Mijoz avval nechta zakazini OLGAN — qo'ng'iroqdan oldin bir
          qarashda ko'rinsin. Mijozi o'chirilgan buyurtmada (`null`)
          ko'rsatilmaydi: "0 ta" deb yolg'on aytmaymiz. */}
      {order.successCount != null && (
        <div className="mt-1.5">
          <span
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
            style={order.successCount > 0
              ? { background: 'oklch(0.55 0.13 155 / 0.12)', color: 'oklch(0.55 0.13 155)' }
              : { background: 'var(--surface-2)', color: 'var(--text-dim)' }}
          >
            <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
            Muvaffaqiyatli: {order.successCount} ta zakaz
          </span>
        </div>
      )}

      {/* Qo'ng'iroq rejasi — yakuniy ustunlarda ko'rsatilmaydi: u yerdagi
          karta ustida ish qolmagan. */}
      {!terminal && <Reja order={order} hozir={hozir} col={col} />}

      {/* Summa — kartadagi eng katta element */}
      <p className="mt-2 text-base font-bold">{money(order.finalAmount)}</p>

      {/* Dona va manzil — kichik, bir qatorda */}
      <div className="mt-1 flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
        <span className="flex shrink-0 items-center gap-1">
          <FontAwesomeIcon icon={faBoxesStacked} className="text-[10px]" />
          {totalCount(order)} dona
        </span>
        {order.location?.address && (
          <span className="flex min-w-0 items-center gap-1">
            <FontAwesomeIcon icon={faLocationDot} className="shrink-0 text-[10px]" />
            <span className="truncate">{order.location.address}</span>
          </span>
        )}
      </div>

      {/* Bekor qilish sababi — faqat "Bekor qilindi" ustunida */}
      {colKey === 'canceled' && order.cancelReason && (
        <p
          className="mt-2 flex items-start gap-1.5 rounded px-2 py-1 text-[11px]"
          style={{ background: 'oklch(0.55 0.19 25 / 0.10)', color: 'oklch(0.55 0.19 25)' }}
        >
          <FontAwesomeIcon icon={faBan} className="mt-0.5 shrink-0 text-[10px]" />
          <span>{order.cancelReason}</span>
        </p>
      )}

      {/* Vaqtlar va mas'ul — chiziq bilan ajratilgan.
          "Yangi buyurtma" ustunida FAQAT yaratilgan vaqt bo'ladi: u yerdagi
          karta hali ko'chirilmagan, ya'ni ko'rsatadigan ko'chirish vaqti yo'q. */}
      <div
        className="mt-2.5 space-y-0.5 border-t pt-2 text-[10px]"
        style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
      >
        {/* MAS'UL — ikki operator ishlaganda eng kerakli qator.
            Usiz ikkalasi ham bitta mijozga qo'ng'iroq qilardi va
            ikkinchisi "sizga allaqachon qo'ng'iroq qilishgandi" degan
            javobni eshitardi. */}
        {order.crmOwnerName && (
          <p className="flex items-center gap-1">
            <FontAwesomeIcon icon={faUserTie} className="text-[9px]" />
            Mas‘ul: <span className="font-medium">{order.crmOwnerName}</span>
          </p>
        )}
        {kochirilgan && <p>{stamp('Ko‘chirildi', kochirilgan)}</p>}
        <p>{stamp('Yaratildi', order.createdAt)}</p>
      </div>

      {/* ── Amallar ──
          TELEFONDA MAJBURIY: HTML5 drag sensorli ekranda umuman ishlamaydi —
          `dragstart` hodisasi tug'ilmaydi. Yakuniy ustunda ko'rinmaydi. */}
      {!terminal && (
        <div className="mt-2 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          {tayyor ? (
            // Reja tugadi — endi yagona mantiqiy qadam bekor qilish.
            // "Javob bermadi" ni shu yerda qoldirish to'rtinchi, beshinchi
            // urinishga yo'l ochardi, holbuki reja uchtada tugaydi.
            <button
              onClick={() => onCancel(order)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold text-white"
              style={{ background: 'oklch(0.55 0.19 25)' }}
            >
              <FontAwesomeIcon icon={faBan} className="text-[10px]" />
              Bekor qilish
            </button>
          ) : (
            // Eng ko'p bosiladigan tugma — eng katta va to'ldirilgan.
            // Operatorning ishi asosan shundan iborat: qo'ng'iroq qildi,
            // javob bo'lmadi, keyingisiga o'tdi.
            <button
              onClick={() => onNoAnswer(order)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold text-white"
              style={{ background: 'var(--col)' }}
            >
              <FontAwesomeIcon icon={faPhoneSlash} className="text-[10px]" />
              Javob bermadi
              {urinish > 0 && <span className="opacity-70">({urinish + 1}-urinish)</span>}
            </button>
          )}

          <button
            onClick={() => onMove(order)}
            aria-label="Ko‘chirish"
            title="Boshqa ustunga ko‘chirish"
            className="flex h-[26px] w-8 shrink-0 items-center justify-center rounded-lg border"
            style={{ borderColor: 'var(--border)', color: 'var(--col)' }}
          >
            <FontAwesomeIcon icon={faArrowRightArrowLeft} className="text-[10px]" />
          </button>
        </div>
      )}

      {/* Yakuniy ustunda — faqat ko'chirish (telefonda sudrash yo'q). */}
      {terminal && kochadi && (
        <div className="mt-2 flex" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onMove(order)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium"
            style={{ borderColor: 'var(--border)', color: 'var(--col)' }}
          >
            <FontAwesomeIcon icon={faArrowRightArrowLeft} className="text-[10px]" />
            {colKey === 'canceled' ? 'Tiklash / ko‘chirish' : 'Boshqa ustunga'}
          </button>
        </div>
      )}
    </article>
  );
}
