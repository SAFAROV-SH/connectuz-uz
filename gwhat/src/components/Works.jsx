import { logoSrc, mediaOf } from "../lib.js";
import { InstagramIcon, PlayIcon, YouTubeIcon } from "./Icons.jsx";
import { useLightbox } from "./Lightbox.jsx";
import { Reveal } from "./ui.jsx";

/* kind: "h" — 16:9, "v" — 9:16 (Reels), "sq" — 4:5 (dizayn) */

function WorkCard({ item, kind, external }) {
  const open = useLightbox();
  const m = mediaOf(item);
  const caption = [item.title, item.channel].filter(Boolean).join(" — ");
  const isIg = !!item.instagram && !item.yt && !item.video;
  // external: YouTube videosi sayt ichida emas, YouTube'ning oʻzida (yangi oynada) ochiladi
  const toYouTube = external && item.yt;
  const Tag = toYouTube ? "a" : "button";
  const props = toYouTube
    ? { href: `https://www.youtube.com/watch?v=${item.yt}`, target: "_blank", rel: "noopener noreferrer", "aria-label": `YouTube'da ochish: ${caption}` }
    : {
        type: "button",
        onClick: () => open({ ...m, kind, caption }),
        "aria-label": `${m.type === "img" ? "Koʻrish" : "Videoni koʻrish"}: ${caption || "ish"}`,
      };

  return (
    <Tag className={`work work--${kind}`} {...props}>
      <span className="work__thumb">
        {m.thumb ? (
          <img
            src={m.thumb}
            alt=""
            loading="lazy"
            decoding="async"
            onError={item.yt ? (e) => { e.currentTarget.onerror = null; e.currentTarget.src = `https://i.ytimg.com/vi/${item.yt}/hqdefault.jpg`; } : undefined}
          />
        ) : (
          <span className="work__ph">
            <InstagramIcon />
            <b>{item.channel || "Instagram"}</b>
          </span>
        )}
        {isIg && (
          <span className="work__badge">
            <InstagramIcon /> Instagram
          </span>
        )}
        {toYouTube && (
          <span className="work__badge work__badge--yt">
            <YouTubeIcon /> YouTube'da ochish ↗
          </span>
        )}
        {m.type !== "img" && (
          <span className="work__play">
            <PlayIcon />
          </span>
        )}
      </span>
      {(item.title || item.channel) && (
        <span className="work__meta">
          {item.logo && <img className="work__avatar" src={logoSrc(item.logo)} alt="" width="32" height="32" loading="lazy" />}
          <span className="work__text">
            {item.title && <span className="work__title">{item.title}</span>}
            {item.channel && <span className="work__channel">{item.channel}</span>}
          </span>
        </span>
      )}
    </Tag>
  );
}

/* Media hali qoʻshilmagan joy — sokin, bosilmaydigan boʻsh katak */
function Slot({ kind, label }) {
  return (
    <div className={`work work--${kind} work--slot`} aria-hidden="true">
      <span className="work__thumb">
        <span className="work__ph">
          <InstagramIcon />
          <b>{label}</b>
        </span>
      </span>
    </div>
  );
}

/** Faqat media qoʻshilgan ishlar chiqadi; hech biri boʻlmasa — ixcham "tez orada" qatori.
 *  slots: media yoʻq elementlar oʻrniga boʻsh kataklar koʻrsatiladi (joy saqlanadi). */
export function WorkGrid({ items = [], kind, external = false, cols = 3, slots = false, slotLabel = "Tez orada" }) {
  const ready = items.filter((it) => mediaOf(it));
  if (!ready.length && !slots) {
    const Icon = kind === "h" ? YouTubeIcon : InstagramIcon;
    return (
      <Reveal className="soon">
        <Icon />
        <p>
          <b>Ishlar yangilanmoqda</b>
          <span>Bu boʻlimdagi {kind === "sq" ? "dizayn ishlari" : "videolar"} tez orada qoʻshiladi.</span>
        </p>
      </Reveal>
    );
  }
  const list = slots ? items : ready;
  return (
    <div className={`grid grid--${kind}${cols === 4 ? " grid--4" : ""}`}>
      {list.map((it, i) => (
        <Reveal key={(it.yt || it.video || it.instagram || it.image || "slot") + i} delay={(i % cols) * 0.06}>
          {mediaOf(it) ? <WorkCard item={it} kind={kind} external={external} /> : <Slot kind={kind} label={slotLabel} />}
        </Reveal>
      ))}
    </div>
  );
}

/** Yoʻnalishlar boʻyicha guruhlangan ishlar: har guruh tepasida sarlavha */
export function WorkGroups({ groups = [], kind, external = false, cols = 3, slots = false }) {
  return groups.map((g, i) => (
    <div className="wgroup" key={g.title}>
      <h3 className="wgroup__title">
        <span className="wgroup__num">{String(i + 1).padStart(2, "0")}</span>
        {g.title}
      </h3>
      <WorkGrid
        items={g.items}
        kind={kind}
        external={external}
        cols={cols}
        slots={slots}
        slotLabel={g.cover ? "Thumbnail tez orada" : "Video tez orada"}
      />
    </div>
  ));
}
