import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export const NAV = [
  { id: "about", label: "Jamoa", long: "Biz haqimizda" },
  { id: "clients", label: "Hamkorlar", long: "Hamkorlar" },
  { id: "youtube", label: "YouTube", long: "YouTube uchun" },
  { id: "instagram", label: "Instagram", long: "Instagram uchun" },
  { id: "design", label: "Dizayn", long: "Grafik dizayn" },
  { id: "gear", label: "Texnika", long: "Bizning texnikalarimiz" },
];

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Qaysi boʻlim ekranda — menyuda belgilanadi
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    document.querySelectorAll("main section[id]").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  return (
    <header className={`nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="wrap nav__in">
        <a className="brand" href="#top" aria-label="GWHAT — bosh sahifa" onClick={() => setOpen(false)}>
          <span className="brand__mark" aria-hidden="true">
            <span className="g">G</span>WHAT<i />
          </span>
        </a>

        <nav className="nav__links" aria-label="Boʻlimlar">
          {NAV.map((n) => (
            <a key={n.id} href={`#${n.id}`} className={active === n.id ? "is-active" : ""}>
              {n.label}
            </a>
          ))}
        </nav>

        <a className="btn btn--dark btn--sm nav__cta" href="#contact">
          Bogʻlanish
        </a>
        <button
          className="nav__burger"
          type="button"
          aria-label={open ? "Menyuni yopish" : "Menyu"}
          aria-expanded={open}
          aria-controls="mnav"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mnav"
            className="mnav"
            aria-label="Mobil menyu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <div className="wrap">
              {NAV.map((n, i) => (
                <a key={n.id} href={`#${n.id}`} onClick={() => setOpen(false)}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {n.long}
                </a>
              ))}
              <a className="btn btn--dark" href="#contact" onClick={() => setOpen(false)}>
                Bogʻlanish
              </a>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
