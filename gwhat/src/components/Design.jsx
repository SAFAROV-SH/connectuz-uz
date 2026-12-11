import { design } from "../data.js";
import { asset } from "../lib.js";
import { useLightbox } from "./Lightbox.jsx";
import { Reveal, SectionHead } from "./ui.jsx";

/* 05 — Grafik dizayn. YouTube/Instagram'dan ataylab farq qiladi: qora "kanvas" fon va
   Photoshop'dagi tanlash ramkasi (qizil chiziq, tutqichlar, qatlam nomi). Birinchi ish doim
   "tanlangan" turadi, qolganlarida ramka hover/fokusda paydo boʻladi. */

const HANDLES = ["tl", "tc", "tr", "ml", "mr", "bl", "bc", "br"];

function Art({ item, kind, layer, selected }) {
  const open = useLightbox();
  const src = asset(item.image);
  const caption = item.title || "";
  return (
    <button
      type="button"
      className={`art art--${kind}${selected ? " is-sel" : ""}`}
      onClick={() => open({ type: "img", src, kind, caption })}
      aria-label={`Kattalashtirish: ${caption || layer}`}
    >
      <span className="art__img">
        <img src={src} alt={caption} loading="lazy" decoding="async" />
      </span>
      <span className="art__sel" aria-hidden="true">
        <span className="art__layer">{layer}</span>
        {HANDLES.map((h) => (
          <i key={h} className={`art__h art__h--${h}`} />
        ))}
      </span>
    </button>
  );
}

export default function Design() {
  return (
    <section className="section design" id="design" aria-labelledby="design-h">
      <div className="wrap">
        <SectionHead num="05" label="Grafik dizayn" id="design-h" title="Grafik dizayn">
          Bosishga undaydigan YouTube prevyu va Reels thumbnaillari — video koʻrilishidan oldin ishlaydigan birinchi kadr.
        </SectionHead>

        {design.map((g, gi) => {
          const prefix = g.kind === "h" ? "prevyu" : "thumbnail";
          return (
            <div className="dgroup" key={g.title}>
              <h3 className="dgroup__title">
                <span className="dgroup__num">{String(gi + 1).padStart(2, "0")}</span>
                {g.title}
                <span className="dgroup__count">{g.items.length} ta ish</span>
              </h3>
              <div className={`arts arts--${g.kind}`}>
                {g.items.map((it, i) => (
                  <Reveal key={it.image} delay={(i % 4) * 0.06} className="arts__cell">
                    <Art
                      item={it}
                      kind={g.kind}
                      layer={`${prefix}_${String(i + 1).padStart(2, "0")}.psd`}
                      selected={gi === 0 && i === 0}
                    />
                  </Reveal>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
