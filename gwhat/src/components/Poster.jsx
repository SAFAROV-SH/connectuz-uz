import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

/* Hero poster animatsiyasi:
   1) ochilishda harflar pastdan chiqadi, obyektiv aylanib "fokusga" tushadi;
   2) obyektiv qorachigʻi kursorga ergashadi (namunadagi yuz atrofga qaragandek);
   3) REC nuqtasi miltillaydi, oʻrtadagi belgi shaklini almashtirib turadi;
   4) pastga aylantirilganda yozuv sekin uzoqlashadi.
   "Harakatni kamaytirish" yoqilgan qurilmalarda hammasi oʻchadi. */

const EASE = [0.2, 0.75, 0.15, 1];

/* Harf — niqob ichidan pastdan koʻtariladi */
function Rise({ children, delay = 0, reduce, className = "" }) {
  return (
    <span className={`rise ${className}`}>
      <motion.span
        className="rise__in"
        initial={reduce ? false : { y: "105%" }}
        animate={{ y: "0%" }}
        transition={{ duration: 0.9, delay, ease: EASE }}
      >
        {children}
      </motion.span>
    </span>
  );
}

function Lens({ reduce, delay }) {
  const ref = useRef(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 120, damping: 18, mass: 0.6 });
  const y = useSpring(my, { stiffness: 120, damping: 18, mass: 0.6 });
  const glareX = useTransform(x, (v) => v * -0.5);
  const glareY = useTransform(y, (v) => v * -0.5);

  useEffect(() => {
    if (reduce || !window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (e) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 500) * 7; // viewBox birligida, koʻpi bilan 7
      mx.set((dx / d) * k);
      my.set((dy / d) * k);
    };
    const onLeave = () => { mx.set(0); my.set(0); };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [reduce, mx, my]);

  return (
    <motion.svg
      ref={ref}
      className="lens"
      viewBox="0 0 100 100"
      aria-hidden="true"
      initial={reduce ? false : { scale: 0.2, rotate: -140, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 90, damping: 14, delay }}
    >
      <circle cx="50" cy="50" r="48" fill="#0c0c0d" />
      {/* Fokus halqasi — sekin aylanadi */}
      <g className={reduce ? "" : "lens__ring"}>
        <circle cx="50" cy="50" r="41" fill="none" stroke="#3b3b40" strokeWidth="1.6" />
        <circle cx="50" cy="50" r="41" fill="none" stroke="#6a6a70" strokeWidth=".9" strokeDasharray="1.2 3.2" />
      </g>
      <circle cx="50" cy="50" r="33" fill="#161619" stroke="#4b4b51" strokeWidth="1.4" />
      {/* Qorachiq — kursorga ergashadi */}
      <motion.g style={{ x, y }}>
        <circle cx="50" cy="50" r="24" fill="#0a0a0c" stroke="#2c2c31" strokeWidth="1.2" />
        <motion.circle
          cx="50" cy="50" fill="#14203a"
          initial={reduce ? false : { r: 4 }}
          animate={{ r: 15 }}
          transition={{ duration: 1.1, delay: delay + 0.35, ease: EASE }}
        />
        <circle cx="50" cy="50" r="8" fill="#05070c" />
      </motion.g>
      <motion.g style={{ x: glareX, y: glareY }}>
        <ellipse cx="38" cy="36" rx="9" ry="4.6" fill="#fff" opacity=".85" transform="rotate(-38 38 36)" />
        <circle cx="61" cy="62" r="2.6" fill="#fff" opacity=".55" />
      </motion.g>
      <circle className={reduce ? "" : "lens__rec"} cx="80" cy="22" r="3" fill="#bc0202" />
    </motion.svg>
  );
}

/* Belgilar: oʻrtadagisi namunadagidek shaklini almashtiradi */
const burst = (() => {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 5.2 : 12;
    const a = (Math.PI * 2 * i) / 16 - Math.PI / 2;
    pts.push(`${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
})();

const SHAPES = [
  <path key="sparkle" fill="currentColor" d="M12 0c1 8 3.6 11 12 12-8.4 1-11 4-12 12-1-8-3.6-11-12-12 8.4-1 11-4 12-12z" />,
  <rect key="diamond" x="4.5" y="4.5" width="15" height="15" rx="2.5" fill="currentColor" transform="rotate(45 12 12)" />,
  <path key="clover" fill="currentColor" d="M12 2.5a4.6 4.6 0 0 1 4.3 6.2 4.6 4.6 0 1 1-1.6 7.4L15.5 21.5h-7l.8-5.4a4.6 4.6 0 1 1-1.6-7.4A4.6 4.6 0 0 1 12 2.5z" />,
];

function Glyphs({ reduce, delay }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((v) => (v + 1) % SHAPES.length), 2600);
    return () => clearInterval(t);
  }, [reduce]);

  const pop = (n) => ({
    initial: reduce ? false : { scale: 0, rotate: -90 },
    animate: { scale: 1, rotate: 0 },
    transition: { type: "spring", stiffness: 260, damping: 16, delay: delay + n * 0.09 },
  });

  return (
    <div className="glyphs" aria-hidden="true">
      <motion.svg viewBox="0 0 24 24" {...pop(0)}>
        <g className={reduce ? "" : "glyph__spin"}>
          <polygon points={burst} fill="currentColor" />
        </g>
      </motion.svg>
      <motion.svg viewBox="0 0 24 24" {...pop(1)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.g
            key={i}
            style={{ originX: "12px", originY: "12px" }}
            initial={{ scale: 0, rotate: -60 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, rotate: 60 }}
            transition={{ duration: 0.28, ease: EASE }}
          >
            {SHAPES[i]}
          </motion.g>
        </AnimatePresence>
      </motion.svg>
      <motion.svg viewBox="0 0 24 24" {...pop(2)}>
        <rect x="1" y="1" width="22" height="22" rx="5.5" fill="currentColor" />
        <path fill="#fff" d="M9.5 7.2v9.6l7.4-4.8z" />
      </motion.svg>
    </div>
  );
}

export default function Poster() {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const titleY = useTransform(scrollYProgress, [0, 1], [0, 50]);
  const titleScale = useTransform(scrollYProgress, [0, 1], [1, 0.95]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0.25]);

  const fadeUp = (delay) => ({
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: EASE },
  });

  const letters = ["P", "O", "R", "T", "F"];
  const tail = ["L", "I", "O"];
  const base = 0.25;
  const step = 0.06;

  return (
    <div className="poster" ref={ref}>
      <motion.div className="wrap poster__in" style={reduce ? undefined : { opacity: fade }}>
        <h1 className="poster__head" aria-label="GWHAT Portfolio 2026">
          <span className="poster__row poster__row--top" aria-hidden="true">
            <Rise reduce={reduce} delay={0.05} className="poster__brand"><span className="g">G</span>WHAT</Rise>
            <motion.span className="poster__year" {...fadeUp(0.35)}>2026</motion.span>
          </span>
          <motion.span
            className="poster__title"
            aria-hidden="true"
            style={reduce ? undefined : { y: titleY, scale: titleScale }}
          >
            {letters.map((l, n) => (
              <Rise key={n} reduce={reduce} delay={base + n * step}>{l}</Rise>
            ))}
            <Lens reduce={reduce} delay={base + letters.length * step + 0.05} />
            {tail.map((l, n) => (
              <Rise key={`t${n}`} reduce={reduce} delay={base + (letters.length + 1 + n) * step}>{l}</Rise>
            ))}
          </motion.span>
        </h1>
        <motion.div className="poster__row" {...fadeUp(1.0)}>
          <span>Videografiya · Montaj · Motion dizayn</span>
        </motion.div>
        <Glyphs reduce={reduce} delay={1.15} />
      </motion.div>
    </div>
  );
}
