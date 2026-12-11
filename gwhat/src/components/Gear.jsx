import { gear } from "../data.js";
import { asset } from "../lib.js";
import { Reveal, SectionHead } from "./ui.jsx";

/* 06 — Bizning texnikalarimiz: yuqorida kamera va mikrofon (katta kartalar), pastda yoritish. */

function GearCard({ g, n }) {
  return (
    <article className={`gear${g.size === "lg" ? " gear--lg" : ""}`}>
      <div className="gear__media">
        <span className="gear__type">{g.type}</span>
        {g.kit && <span className="gear__kit">{g.kit}</span>}
        <img src={asset(g.image)} alt={`${g.brand ? g.brand + " " : ""}${g.name}`} loading="lazy" decoding="async" />
      </div>
      <div className="gear__body">
        <p className="gear__head">
          <span className="gear__n">{String(n).padStart(2, "0")}</span>
          {g.brand && <span className="gear__brand">{g.brand}</span>}
        </p>
        <h3 className="gear__name">{g.name}</h3>
        {g.desc && <p className="gear__desc">{g.desc}</p>}
        {g.specs?.length > 0 && (
          <ul className="gear__specs" aria-label="Xususiyatlar">
            {g.specs.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

export default function Gear() {
  return (
    <section className="section section--soft" id="gear" aria-labelledby="gear-h">
      <div className="wrap">
        <SectionHead num="06" label="Texnika" id="gear-h" title="Bizning texnikalarimiz">
          Har bir syomka professional texnikada: kinematografik kamera, stabilizator, simsiz mikrofon va studiya yoritgichlari.
        </SectionHead>

        <ul className="gears">
          {gear.map((g, i) => (
            <Reveal as="li" key={g.name} delay={(i % 3) * 0.06}>
              <GearCard g={g} n={i + 1} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
