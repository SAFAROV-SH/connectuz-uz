import { useEffect, useRef, useState } from "react";
import { contact } from "../data.js";
import { ArrowIcon, CheckIcon, CopyIcon, InstagramIcon, PhoneIcon, TelegramIcon } from "./Icons.jsx";
import { Reveal } from "./ui.jsx";

/* Bogʻlanish: chapda katta sarlavha va ish tartibi, oʻngda bosiladigan kontakt kartalari. */

const STEPS = [
  { n: "01", t: "Yozasiz", d: "Gʻoya, maqsad va namunalar" },
  { n: "02", t: "Kelishamiz", d: "Vazifa, muddat va narx" },
  { n: "03", t: "Boshlaymiz", d: "Syomkadan tayyor videogacha" },
];

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  const t = useRef(0);
  useEffect(() => () => clearTimeout(t.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setDone(true);
    clearTimeout(t.current);
    t.current = setTimeout(() => setDone(false), 1800);
  };

  return (
    <button type="button" className={`cta__copy${done ? " is-done" : ""}`} onClick={copy} aria-label={`Raqamni nusxalash: ${text}`}>
      {done ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">{done ? "Nusxalandi" : "Nusxalash"}</span>
    </button>
  );
}

export default function Contact() {
  const tg = contact.telegram.replace(/^@/, "").trim();
  const ig = contact.instagram.replace(/^@/, "").trim();
  const ph = contact.phone.trim();
  const has = tg || ig || ph;

  return (
    <section className="contact" id="contact" aria-labelledby="contact-h">
      <Reveal className="wrap contact__in">
        <div className="contact__top">
          <p className="eyebrow">
            <span className="eyebrow__num">07</span>
            Bogʻlanish
          </p>
          <p className="contact__status">
            <span className="contact__rec" aria-hidden="true" />
            Yangi loyihalarga ochiqmiz
          </p>
        </div>

        <h2 id="contact-h">
          Keyingi loyihangizni <span className="contact__accent">birga</span> qilamiz
        </h2>

        <div className="contact__body">
          <div className="contact__info">
            <p className="contact__lead">
              Syomka, montaj, motion design yoki dizayn — gʻoyangizni yozing, vazifa va muddatni birga belgilab olamiz.
            </p>
            <ol className="steps" aria-label="Ish qanday boshlanadi">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <span className="steps__n">{s.n}</span>
                  <b>{s.t}</b>
                  <span>{s.d}</span>
                </li>
              ))}
            </ol>
          </div>

          {has && (
            <ul className="ctas">
              {tg && (
                <li className="cta cta--primary">
                  <a className="cta__link" href={`https://t.me/${encodeURIComponent(tg)}`} target="_blank" rel="noopener noreferrer">
                    <span className="cta__icon"><TelegramIcon /></span>
                    <span className="cta__text">
                      <small>Telegram'da yozing</small>
                      <b>@{tg}</b>
                    </span>
                    <ArrowIcon dir="ne" className="cta__arrow" />
                  </a>
                </li>
              )}
              {ph && (
                <li className="cta">
                  <a className="cta__link" href={`tel:${ph.replace(/[^\d+]/g, "")}`}>
                    <span className="cta__icon"><PhoneIcon /></span>
                    <span className="cta__text">
                      <small>Qoʻngʻiroq qiling</small>
                      <b>{ph}</b>
                    </span>
                  </a>
                  <CopyButton text={ph} />
                </li>
              )}
              {ig && (
                <li className="cta">
                  <a className="cta__link" href={`https://instagram.com/${encodeURIComponent(ig)}`} target="_blank" rel="noopener noreferrer">
                    <span className="cta__icon"><InstagramIcon /></span>
                    <span className="cta__text">
                      <small>Instagram</small>
                      <b>@{ig}</b>
                    </span>
                    <ArrowIcon dir="ne" className="cta__arrow" />
                  </a>
                </li>
              )}
            </ul>
          )}
        </div>
      </Reveal>
    </section>
  );
}
