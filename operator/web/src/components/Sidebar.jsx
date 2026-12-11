/**
 * Chap menyu.
 *
 * ── IKKI XIL KO'RINISH, BITTA KOMPONENT ──────────────────────────
 *
 * Kompyuterda menyu doim ochiq turadi va joy egallaydi. Telefonda esa
 * u ustiga chiqadigan panel: taxta gorizontal aylanadi va ~82vw
 * kenglikdagi ustunlarga ega, ya'ni doimiy menyu ekranning uchdan
 * birini yeb qo'yardi.
 *
 * Shu sababli bir xil `<aside>` ikki rejimda ishlatiladi —
 * `lg:` chegarasidan yuqorida oddiy ustun, pastida esa chetdan
 * suriladigan panel. Ikkita alohida komponent bo'lsa, menyu bandi
 * qo'shilganda faqat bittasi yangilanib qolishi mumkin edi.
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRightFromBracket, faHeadset, faXmark } from '@fortawesome/free-solid-svg-icons';
import { MENU } from '../config/menu';
import { logout } from '../lib/api';

export default function Sidebar({ active, onPick, open, onClose, user, badges = {} }) {
  return (
    <>
      {/* Telefonda: menyu ochiq turganda orqa fon. Bosilsa yopiladi —
          bu telefonda odat bo'lgan harakat, "Yopish" tugmasini qidirib
          o'tirmaslik uchun. */}
      {open && (
        <div
          className="fade-in fixed inset-0 z-40 lg:hidden"
          style={{ background: 'oklch(0 0 0 / 0.45)' }}
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r transition-transform
          lg:static lg:z-auto lg:translate-x-0
          ${open ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Sarlavha */}
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ background: 'oklch(0.52 0.13 256)' }}
          >
            <FontAwesomeIcon icon={faHeadset} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">Operator</span>
            <span className="block truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
              ConnectMobile
            </span>
          </span>
          {/* Yopish tugmasi faqat telefonda kerak — kompyuterda menyu
              doim ochiq va uni yopish imkoni bo'lmasligi kerak. */}
          <button
            onClick={onClose}
            aria-label="Menyuni yopish"
            className="flex h-8 w-8 items-center justify-center rounded-lg lg:hidden"
            style={{ color: 'var(--text-dim)' }}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        {/* Bandlar */}
        <nav className="no-scrollbar flex-1 space-y-1 overflow-y-auto p-2">
          {MENU.map((item) => {
            const faol = item.key === active;
            // Belgi faqat noldan katta bo'lsa chiqadi: "0" doim turgan
            // belgi diqqatni tortmay qo'yadi va operator unga qaramay
            // qo'yardi.
            const belgi = item.badge ? (badges[item.badge] || 0) : 0;
            return (
              <button
                key={item.key}
                onClick={() => { onPick(item.key); onClose(); }}
                aria-current={faol ? 'page' : undefined}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
                style={{
                  background: faol ? 'color-mix(in oklch, oklch(0.52 0.13 256) 12%, transparent)' : 'transparent',
                  color: faol ? 'oklch(0.52 0.13 256)' : 'var(--text)',
                }}
              >
                <FontAwesomeIcon icon={item.icon} className="w-4 shrink-0 text-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span
                    className="block truncate text-[11px] font-normal"
                    style={{ color: faol ? 'inherit' : 'var(--text-dim)', opacity: faol ? 0.8 : 1 }}
                  >
                    {item.hint}
                  </span>
                </span>
                {belgi > 0 && (
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                    style={{ background: 'oklch(0.55 0.19 25)' }}
                  >
                    {belgi}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Foydalanuvchi va chiqish — pastda, chunki bu kundalik emas,
            kunda bir marta bosiladigan amal. */}
        {user && (
          <div className="border-t p-2" style={{ borderColor: 'var(--border)' }}>
            <div className="px-2 py-1.5">
              <p className="truncate text-[12.5px] font-medium">{user.name}</p>
              <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
                {user.department?.name || user.position || user.login}
              </p>
            </div>
            <button
              onClick={() => logout().then(() => window.location.reload())}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[12.5px] transition-colors"
              style={{ color: 'var(--text-dim)' }}
            >
              <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-4 text-xs" />
              Chiqish
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
