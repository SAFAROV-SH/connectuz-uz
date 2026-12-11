import { Link } from 'react-router-dom';
import { Menu, DollarSign, Settings } from 'lucide-react';
import { num } from '../lib/format.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { Badge } from './ui/index.jsx';
import ThemeToggle from './ThemeToggle.jsx';

export default function Topbar({ title, subtitle, onMenu }) {
  const { settings } = useSettings();
  return (
    <header className="topbar">
      <button className="topbar-menu" onClick={onMenu} aria-label="Menyu"><Menu size={17} /></button>
      <div className="topbar-title">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      <div className="topbar-actions">
        <Badge tone="gold"><DollarSign size={12} strokeWidth={2.6} />{num(settings.usdRate)}</Badge>
        <ThemeToggle compact />
        <Link to="/sozlamalar" className="btn btn-default btn-icon" aria-label="Sozlamalar">
          <Settings size={16} />
        </Link>
      </div>
    </header>
  );
}
