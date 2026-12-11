import { motion, useReducedMotion } from "framer-motion";

/** Sokin paydo boʻlish: bir marta, kichik masofa — diqqatni tortmaydi. */
export function Reveal({ as = "div", delay = 0, children, ...rest }) {
  const reduce = useReducedMotion();
  const M = motion[as];
  if (reduce) return <M {...rest}>{children}</M>;
  return (
    <M
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -10% 0px" }}
      transition={{ duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] }}
      {...rest}
    >
      {children}
    </M>
  );
}

export function SectionHead({ num, label, title, id, small = false, children }) {
  return (
    <Reveal as="header" className={`shead${small ? " shead--sm" : ""}`}>
      <p className="eyebrow">
        <span className="eyebrow__num">{num}</span>
        {label}
      </p>
      <h2 id={id}>{title}</h2>
      {children && <p className="shead__desc">{children}</p>}
    </Reveal>
  );
}
