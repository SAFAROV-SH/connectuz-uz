/**
 * Kun / tun almashtirgichi.
 *
 * Ikki ko'rinishi bor:
 *   `compact` — yuqori paneldagi bitta tugma, bosilganda navbat bilan
 *               kun -> tun -> tizim -> kun. Joy egallamaydi.
 *   to'liq    — Sozlamalar sahifasidagi uchta tugmali tanlov, har biri
 *               nomi bilan: bu yerda joy bor va tanlov ochiq turgani afzal.
 */
import { Sun, Moon, MonitorSmartphone } from 'lucide-react';
import { useTheme } from '../hooks/useTheme.jsx';

const MODES = [
  { id: 'light',  label: 'Kun',   Icon: Sun },
  { id: 'dark',   label: 'Tun',   Icon: Moon },
  { id: 'system', label: 'Tizim', Icon: MonitorSmartphone },
];

export default function ThemeToggle({ compact }) {
  const { mode, theme, setMode, cycle } = useTheme();
  const current = MODES.find((m) => m.id === mode) || MODES[2];

  if (compact) {
    // Tizim tanlanganda haqiqiy natijani ko'rsatamiz (quyosh yoki oy),
    // lekin ustiga kichik nuqta qo'yamiz — "bu avtomatik" degani.
    const Icon = mode === 'system' ? (theme === 'dark' ? Moon : Sun) : current.Icon;
    return (
      <button className="btn btn-default btn-icon theme-btn" onClick={cycle}
              title={`Mavzu: ${current.label.toLowerCase()}${mode === 'system' ? ` (hozir ${theme === 'dark' ? 'tun' : 'kun'})` : ''} — almashtirish uchun bosing`}
              aria-label={`Mavzu: ${current.label}`}>
        <Icon size={16} />
        {mode === 'system' && <i className="theme-auto" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div className="segment theme-segment" role="group" aria-label="Mavzu">
      {MODES.map(({ id, label, Icon }) => (
        <button key={id} type="button" className={mode === id ? 'on brand' : ''}
                onClick={() => setMode(id)} aria-pressed={mode === id}>
          <Icon size={14} /> {label}
        </button>
      ))}
    </div>
  );
}
