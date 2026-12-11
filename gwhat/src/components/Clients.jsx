import { partners } from "../data.js";
import { initials, logoSrc } from "../lib.js";
import { InstagramIcon, YouTubeIcon } from "./Icons.jsx";
import { Reveal, SectionHead } from "./ui.jsx";

function Partner({ p, big }) {
  return (
    <li className={`partner${big ? " partner--big" : ""}`}>
      {p.logo ? (
        <img className="partner__logo" src={logoSrc(p.logo)} alt="" width="64" height="64" loading="lazy" decoding="async" />
      ) : (
        <span className="partner__logo partner__logo--txt" aria-hidden="true">{initials(p.name)}</span>
      )}
      <div className="partner__info">
        <p className="partner__name">{p.name}</p>
        <p className="partner__platforms">
          <InstagramIcon />
          <YouTubeIcon />
          <span>Instagram & YouTube</span>
        </p>
      </div>
      <p className="partner__reach">
        <b>~{p.reach}</b>
        <small>auditoriya</small>
      </p>
    </li>
  );
}

export default function Clients() {
  return (
    <section className="section section--soft section--tb" id="clients" aria-labelledby="clients-h">
      <div className="wrap">
        <SectionHead num="02" label="Hamkorlar" id="clients-h" title="Biz kimlar bilan ishlaganmiz">
          Umumiy auditoriyasi <strong>10 milliondan ortiq</strong> boʻlgan yetakchi blogerlar, kontent-meykerlar va brendlar
          bilan muvaffaqiyatli hamkorlik qilib kelmoqdamiz.
        </SectionHead>

        {partners.map((g, gi) => (
          <Reveal key={g.group} className={`pgroup${gi === 0 ? " pgroup--top" : ""}`}>
            <h3 className="pgroup__title">{g.group}</h3>
            <ul className="plist">
              {g.items.map((p) => (
                <Partner key={p.name} p={p} big={gi === 0} />
              ))}
            </ul>
          </Reveal>
        ))}
        <p className="clients__more">…shuningdek, koʻplab boshqa tijoriy va shaxsiy loyihalar. Raqamlar — Instagram va YouTube'dagi umumiy auditoriya.</p>
      </div>
    </section>
  );
}
