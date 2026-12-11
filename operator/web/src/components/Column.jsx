/**
 * Taxtaning bitta ustuni.
 *
 * Rang `--col` o'zgaruvchisi orqali pastga uzatiladi: ustun ichidagi
 * kartalar (telefon havolasi, ko'chirish tugmasi, spinner) uni meros
 * qilib oladi. Shu sababli kartaga rangni alohida uzatish shart emas —
 * u qaysi ustunda tursa, o'sha rangda bo'ladi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faInbox, faPhone } from '@fortawesome/free-solid-svg-icons';
import OrderCard from './OrderCard';
import { kechikkan, kochsaBoladi } from '../config/board';
import { money } from '../lib/format';

export default function Column({
  col, orders, onOpen, onMove, onNoAnswer, onCancel, onDrop,
  draggingOrder, onDragStart, onDragEnd, busyId, hozir,
}) {
  const [ustida, setUstida] = useState(false);

  // Qo'ng'iroq vaqti kelgan kartalar soni — ustun sarlavhasida turadi.
  // Operator ustunni ochib ko'rmasdan turib, u yerda ish borligini
  // bilishi kerak: taxtada oltita ustun bor va hammasini ko'zdan
  // kechirib chiqish vaqt oladi.
  const navbati = orders.filter((o) => kechikkan(o, hozir)).length;

  // Yakuniy ustun ham tashlash nishoni bo'la oladi — tasdiqlash va bekor
  // qilish aynan shunday qilinadi. Lekin kartani O'ZI turgan ustunga
  // tashlashning ma'nosi yo'q: ramka bejiz yonib, keraksiz so'rov ketardi.
  // Taqiqlangan yo'nalishda ramka yonmaydi (masalan yo'lga chiqqan
  // buyurtmani navbatga) — `kochsaBoladi` ga qarang.
  const qabulQiladi = Boolean(draggingOrder) && draggingOrder.__col !== col.key
    && kochsaBoladi(draggingOrder, col.key);
  const jami = orders.reduce((s, o) => s + (Number(o.finalAmount) || 0), 0);

  return (
    <section
      onDragOver={(e) => {
        if (!qabulQiladi) return;
        // `preventDefault` MAJBURIY: usiz brauzer bu joyni tashlash
        // nishoni deb hisoblamaydi va `drop` umuman otilmaydi.
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setUstida(true);
      }}
      onDragLeave={(e) => {
        // `dragleave` ustun ICHIDAGI elementga o'tganda ham otiladi.
        // Shartsiz tozalansa, sichqoncha karta ustidan o'tishi bilan
        // ramka o'chib-yonib miltillardi. `relatedTarget` — sichqoncha
        // endi qayerda; u hamon ustun ichida bo'lsa, hech narsa
        // o'zgartirmaymiz.
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setUstida(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setUstida(false);
        if (qabulQiladi) onDrop(col.key);
      }}
      style={{ '--col': col.color }}
      className="flex h-full w-[82vw] shrink-0 snap-start flex-col sm:w-72"
    >
      <div
        className="flex h-full flex-col overflow-hidden rounded-xl border transition-colors"
        style={{
          background: 'var(--surface-2)',
          // Ustiga sudralganda ramka brend rangida yonadi — operator
          // kartani qayerga tashlayotganini aniq ko'rsin.
          borderColor: ustida ? col.color : 'var(--border)',
          boxShadow: ustida ? `inset 0 0 0 1px ${col.color}` : 'none',
        }}
      >
        {/* Ustun rangidagi ingichka chiziq */}
        <div className="h-1 shrink-0" style={{ background: col.color }} />

        <header className="shrink-0 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-sm font-semibold">{col.title}</h2>
            {/* Sanoq "pill"i — ustun rangining shaffof varianti */}
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-xs font-bold"
              style={{
                background: `color-mix(in oklch, ${col.color} 16%, transparent)`,
                color: col.color,
              }}
            >
              {orders.length}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {col.hint}
          </p>
          {navbati > 0 && (
            <p
              className="mt-1 flex items-center gap-1 text-[11px] font-semibold"
              style={{ color: 'oklch(0.55 0.19 25)' }}
            >
              <FontAwesomeIcon icon={faPhone} className="text-[9px]" />
              {navbati} ta qo‘ng‘iroq vaqti keldi
            </p>
          )}
          {orders.length > 0 && (
            <p className="mt-1 text-[11px] font-medium" style={{ color: 'var(--text-dim)' }}>
              Jami: {money(jami)}
            </p>
          )}
        </header>

        <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto px-2 pb-2">
          {orders.length === 0 ? (
            <div
              className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs"
              style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}
            >
              <FontAwesomeIcon icon={faInbox} />
              Bo‘sh
            </div>
          ) : (
            orders.map((o) => (
              <OrderCard
                key={o._id}
                order={o}
                onOpen={onOpen}
                onMove={onMove}
                onNoAnswer={onNoAnswer}
                onCancel={onCancel}
                hozir={hozir}
                band={busyId === o._id}
                // Karta qaysi ustunda turganini sudrash boshlanishida
                // yozib qo'yamiz — ustun uni o'ziga tashlashni rad etishi
                // uchun shu ma'lumot kerak.
                onDragStart={(ord) => onDragStart({ ...ord, __col: col.key })}
                onDragEnd={onDragEnd}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
