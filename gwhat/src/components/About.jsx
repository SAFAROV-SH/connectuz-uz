import { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { asset } from "../lib.js";

/* Behance referensidagi "About me" kompozitsiyasi:
   qora yuguruvchi tasma → katak qogʻoz (tahrirlash ramkasidagi rasm | SALOM + matn | koʻnikmalar + tajriba)
   → yirtilgan qogʻoz cheti → qora tasma va "Jamoaviy tandem" natijalari. */

const PEOPLE = [
  {
    id: "timur",
    name: "Timur",
    age: 20,
    role: "Lead Cinematographer & Graphic Designer",
    bio: "Videografiya va grafik dizayn sohasida vizual uslub hamda kadr estetikasi uchun masʼul mutaxassisman.",
    focus: "Syomka jarayonini boshqarish, kadrlar kompozitsiyasi, brending hamda vizual identika yaratish.",
    mission: "Loyihaning vizual poydevorini qurish, kadr ortidagi muhitni toʻgʻri muhrlash va grafik yechimlarni taʼminlash.",
    apps: ["premiere", "photoshop", "audition", "aftereffects"],
    exp: [
      { years: "3 yil", what: "Videooperatorlik & Videomontaj" },
      { years: "2 yil", what: "Grafik dizayn" },
    ],
    photo: "", // shaffof fonli boʻyi bilan rasm: "img/team/timur.png"
  },
  {
    id: "ravshan",
    name: "Ravshan",
    age: 18,
    role: "Lead Video Editor & Motion Designer",
    bio: "Post-prodakshn, dinamik montaj va murakkab grafik animatsiyalar (motion graphics) orqali kadrga jon kirituvchi mutaxassisman.",
    focus: "Dinamik va ritmik montaj, 2D/3D motion grafikalar, vizual effektlar hamda syomka.",
    mission: "Videolarga yuqori dinamika berish, tomoshabin diqqatini ushlab turuvchi animatsion elementlar va rang-tasvir ishlovini berish.",
    apps: ["premiere", "audition", "aftereffects"],
    exp: [
      { years: "3 yil", what: "Videomontaj" },
      { years: "2 yil", what: "Motion Design" },
      { years: "1 yil", what: "Videooperatorlik" },
    ],
    photo: "img/team/ravshan-comic10.webp", // komiks 10% (foto bilan aralash); 35%: ravshan-comic35.webp, 50%: ravshan-comic50b.webp, 100%: ravshan-comic.webp, oddiy foto: ravshan.webp
  },
  {
    id: "fayozbek",
    name: "Fayozbek",
    age: 18,
    role: "Lead Graphic Designer",
    bio: "Grafik dizayn sohasida zamonaviy vizual yechimlar, brend identikasi va eʼtiborni tortuvchi dizaynlar yaratish boʻyicha masʼul mutaxassisman.",
    focus: "Brending, vizual identika, ijtimoiy tarmoqlar uchun dizaynlar va kompozitsion yechimlar.",
    mission: "Loyihaning tashqi koʻrinishiga mukammal estetik qiyofa berish va brend obrazini vizual orqali kuchaytirish.",
    apps: ["photoshop", "illustrator", "aitools"],
    exp: [{ years: "4 yil", what: "Grafik dizayn" }],
    photo: "",
  },
];

const EASE = [0.2, 0.75, 0.15, 1];

/* Dastur ikonkalari: public/img/apps/<id>.svg (Wikimedia Commons) */
const APPS = {
  premiere: "Premiere Pro",
  photoshop: "Photoshop",
  audition: "Audition",
  aftereffects: "After Effects",
  illustrator: "Illustrator",
  aitools: "AI Tools",
};

const Club = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5a4.6 4.6 0 0 1 4.3 6.2 4.6 4.6 0 1 1-1.6 7.4L15.5 21.5h-7l.8-5.4a4.6 4.6 0 1 1-1.6-7.4A4.6 4.6 0 0 1 12 2.5z" /></svg>
);
const Diamond = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" transform="rotate(45 12 12)" /></svg>
);
const Sparkle = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 0c1 8 3.6 11 12 12-8.4 1-11 4-12 12-1-8-3.6-11-12-12 8.4-1 11-4 12-12z" /></svg>
);

/* Yuguruvchi tasma — kontent ikki marta takrorlanadi, -50% ga siljiydi */
function Ticker({ items, className = "", big = false }) {
  const row = (k) => (
    <div className="ticker__row" key={k} aria-hidden={k === 1}>
      {Array.from({ length: big ? 2 : 4 }).flatMap((_, i) =>
        items.map((t, j) => (
          <span className="ticker__item" key={`${i}-${j}`}>
            {t}
            {big ? <Sparkle /> : <><Club /><Diamond /></>}
          </span>
        ))
      )}
    </div>
  );
  return (
    <div className={`ticker ${big ? "ticker--big" : ""} ${className}`}>
      <div className="ticker__track">{row(0)}{row(1)}</div>
    </div>
  );
}

/* Yirtilgan qogʻoz cheti (bir xil boʻlishi uchun aniqlangan "tasodif") */
const TORN = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  let d = "M0,100 L0,46";
  for (let x = 0; x <= 1440; x += 18 + rnd() * 26) {
    d += ` L${x.toFixed(0)},${(30 + rnd() * 42).toFixed(0)}`;
  }
  return d + " L1440,40 L1440,100 Z";
})();

function SelBox({ p }) {
  return (
    <figure className="selbox">
      <span className="selbox__layer">{p.id}.{p.photo ? "psd" : "png"}</span>
      {["tl", "tc", "tr", "ml", "mr", "bl", "bc", "br"].map((h) => (
        <i key={h} className={`selbox__h selbox__h--${h}`} aria-hidden="true" />
      ))}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={p.id}
          className="selbox__in"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.3, ease: EASE }}
        >
          {p.photo ? (
            <img className="selbox__photo" src={asset(p.photo)} alt={p.name} />
          ) : (
            <span className="selbox__name" aria-hidden="true">{p.name}</span>
          )}
        </motion.div>
      </AnimatePresence>
    </figure>
  );
}

export default function About() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const refs = useRef([]);
  const p = PEOPLE[active];

  const onKey = (e, i) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const n = (i + d + PEOPLE.length) % PEOPLE.length;
    setActive(n);
    refs.current[n]?.focus();
  };

  const fade = {
    initial: reduce ? false : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -6 },
    transition: { duration: 0.28, ease: EASE },
  };

  return (
    <section className="about" id="about" aria-labelledby="about-h">
      <h2 id="about-h" className="sr-only">Biz haqimizda</h2>
      <Ticker items={["Biz haqimizda"]} />

      <div className="about__paper">
        <div className="wrap">
          <div className="about__tabs" role="tablist" aria-label="Mutaxassislar">
            {PEOPLE.map((x, i) => {
              const on = i === active;
              return (
                <button
                  key={x.id}
                  ref={(el) => (refs.current[i] = el)}
                  className={`atab${on ? " is-on" : ""}`}
                  role="tab"
                  id={`tab-${x.id}`}
                  aria-controls="about-panel"
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setActive(i)}
                  onKeyDown={(e) => onKey(e, i)}
                >
                  <span className="atab__num">0{i + 1}</span>
                  {x.name}
                  {on && <motion.span layoutId="atab-line" className="atab__line" transition={{ duration: 0.35, ease: EASE }} />}
                </button>
              );
            })}
            <span className="about__hint">Ismni tanlang</span>
          </div>

          <div className="about__grid" role="tabpanel" id="about-panel" aria-labelledby={`tab-${p.id}`}>
            <SelBox p={p} />

            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`m-${p.id}`} className="about__main" {...fade}>
                <p className="hello" aria-hidden="true">Salom</p>
                <p className="about__intro">
                  Ismim {p.name}, {p.age} yoshdaman. <span>{p.role}</span>
                </p>
                <p className="about__text">{p.bio}</p>

                <h3 className="heavy">Yo‘nalish</h3>
                <p className="about__text">{p.focus}</p>

                <h3 className="heavy">Vazifa</h3>
                <p className="about__text">{p.mission}</p>
              </motion.div>
            </AnimatePresence>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`s-${p.id}`} className="about__side" {...fade} transition={{ ...fade.transition, delay: 0.05 }}>
                <h3 className="heavy">Dasturlar</h3>
                <ul className="tiles">
                  {p.apps.map((id) => (
                    <li key={id}>
                      <img className="tile" src={asset(`img/apps/${id}.svg?v=3`)} alt="" width="64" height="62" />
                      <small>{APPS[id]}</small>
                    </li>
                  ))}
                </ul>

                <h3 className="heavy">Tajriba</h3>
                <ul className="xp">
                  {p.exp.map((e) => (
                    <li key={e.what}>
                      <b>{e.years}</b>
                      <span>{e.what}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <svg className="torn" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={TORN} fill="#0c0c0d" />
        </svg>
      </div>

      {/* Barcha tablar ostida doimiy turadigan natijalar bloki */}
      <div className="band">
        <Ticker big items={["Syomka", "Montaj", "Motion design", "Grafik dizayn"]} />
        <div className="wrap">
          <div className="tandem">
            <div className="tandem__head">
              <h3>Jamoaviy harakat va natija</h3>
              <p>
                Biz shunchaki alohida frilanserlar emas, balki bir-birini toʻldiruvchi <strong>Full-Cycle Production</strong>{" "}
                jamoasimiz.
              </p>
            </div>
            <ul className="tandem__grid">
              <li>
                <b className="tandem__big">300+</b>
                <p>muvaffaqiyatli topshirilgan tijoriy va shaxsiy loyihalar</p>
              </li>
              <li>
                <ol className="pipeline" aria-label="Ish bosqichlari">
                  <li>Syomka</li>
                  <li>Montaj</li>
                  <li>Motion Design</li>
                  <li>Grafik dizayn</li>
                </ol>
                <p>Gʻoyadan tayyor mahsulotgacha barcha bosqichlar bir joyda.</p>
              </li>
              <li>
                <b className="tandem__big">3×</b>
                <p>Har bir loyiha 3 ta professional nigohdan va sifat nazoratidan oʻtadi.</p>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
