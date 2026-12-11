import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CloseIcon } from "./Icons.jsx";

/* Video ochilganda sahifa qorongʻilashadi — diqqat faqat videoda qoladi. */

const Ctx = createContext(() => {});
export const useLightbox = () => useContext(Ctx);

function Media({ item }) {
  const { type, src, kind } = item;
  if (type === "yt") {
    return (
      <div className="lb__media is-h">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(src)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
          title="YouTube video"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  }
  if (type === "video") {
    return (
      <div className={`lb__media ${kind === "h" ? "is-h" : "is-v"}`}>
        <video src={src} controls autoPlay playsInline />
      </div>
    );
  }
  if (type === "ig") {
    return (
      <div className="lb__media is-ig">
        <iframe src={src} title="Instagram" allow="autoplay; encrypted-media" scrolling="no" />
      </div>
    );
  }
  return (
    <div className="lb__media is-img">
      <img src={src} alt={item.caption || ""} />
    </div>
  );
}

export function LightboxProvider({ children }) {
  const [item, setItem] = useState(null);
  const closeRef = useRef(null);
  const lastFocus = useRef(null);

  const open = useCallback((it) => {
    lastFocus.current = document.activeElement;
    setItem(it);
  }, []);
  const close = useCallback(() => setItem(null), []);

  useEffect(() => {
    if (!item) {
      lastFocus.current?.focus?.({ preventScroll: true });
      return;
    }
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = sbw ? `${sbw}px` : "";
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [item, close]);

  return (
    <Ctx.Provider value={open}>
      {children}
      <AnimatePresence>
        {item && (
          <motion.div
            className="lb"
            role="dialog"
            aria-modal="true"
            aria-label={item.caption || "Video"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
          >
            <div className="lb__backdrop" onClick={close} />
            <button ref={closeRef} className="lb__close" type="button" onClick={close} aria-label="Yopish">
              <CloseIcon />
            </button>
            <motion.div
              className="lb__box"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
            >
              <Media item={item} />
              {item.caption && <p className="lb__caption">{item.caption}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}
