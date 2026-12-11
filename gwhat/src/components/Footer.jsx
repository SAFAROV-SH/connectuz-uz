import { contact } from "../data.js";
import { ArrowIcon } from "./Icons.jsx";
import { NAV } from "./Nav.jsx";

export default function Footer() {
  const tg = contact.telegram.replace(/^@/, "").trim();
  const ph = contact.phone.trim();

  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__top">
          <a className="brand" href="#top" aria-label="GWHAT — bosh sahifa">
            <span className="brand__mark" aria-hidden="true">
              <span className="g">G</span>WHAT<i />
            </span>
          </a>

          <nav className="footer__nav" aria-label="Pastki menyu">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`}>{n.label}</a>
            ))}
            <a href="#contact">Bogʻlanish</a>
          </nav>

          <a className="footer__up" href="#top" aria-label="Sahifa boshiga qaytish">
            <ArrowIcon dir="up" />
          </a>
        </div>

        <div className="footer__bottom">
          <span>© {new Date().getFullYear()} GWHAT · Timur & Ravshan</span>
          {(tg || ph) && (
            <span className="footer__contacts">
              {tg && <a href={`https://t.me/${encodeURIComponent(tg)}`} target="_blank" rel="noopener noreferrer">@{tg}</a>}
              {ph && <a href={`tel:${ph.replace(/[^\d+]/g, "")}`}>{ph}</a>}
            </span>
          )}
          <span>Syomka · Montaj · Motion Design · Grafik dizayn</span>
        </div>
      </div>
    </footer>
  );
}
