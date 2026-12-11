const BASE = import.meta.env.BASE_URL;

/** public/ ichidagi faylga toʻliq yoʻl */
export const asset = (p) => (!p ? "" : /^(https?:)?\/\//.test(p) ? p : BASE + p.replace(/^\//, ""));
export const logoSrc = (key) => (key ? asset(`img/logos/${key}.webp`) : "");
export const thumbSrc = (id) => asset(`img/thumbs/${id}.webp`);

export const initials = (name = "?") =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** Instagram post/reel havolasini embed manziliga aylantiradi */
export function igEmbed(url) {
  const m = /instagram\.com\/(?:[^/]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/.exec(url || "");
  if (!m) return "";
  return `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/embed/`;
}

/** Element qaysi media orqali ochilishini aniqlaydi; media yoʻq boʻlsa null */
export function mediaOf(item) {
  if (item.yt) return { type: "yt", src: item.yt, thumb: thumbSrc(item.yt) };
  if (item.video) return { type: "video", src: asset(item.video), thumb: asset(item.poster) };
  if (item.image) return { type: "img", src: asset(item.image), thumb: asset(item.poster || item.image) };
  const ig = igEmbed(item.instagram);
  if (ig) return { type: "ig", src: ig, thumb: asset(item.poster) };
  return null;
}
