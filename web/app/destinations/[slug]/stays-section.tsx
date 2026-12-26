"use client";

import { useInView } from "motion/react";
import { type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { MagneticButton } from "../../components/tok/magnetic-link";
import tok from "../../components/tok/tok.module.css";
import { STAYS_ANCHOR } from "../../lib/accommodations";
import { formatKm, text, type Language } from "../../lib/i18n";
import { StayBoard } from "./stay-board";
import { StayFacts } from "./stay-detail";
import { useStays } from "./stays-context";
import styles from "./stays.module.css";

const FIRST_ROWS = 8;

type Props = {
  count: number;
  fromKm: number | null;
  language: Language;
  /** Opens the full-screen map, on one object or on all of them. */
  onOpenMap(event: MouseEvent<Element>, id: string | null): void;
};

/** "Where to stay". The heading comes with the page; the objects load as the section comes near. */
export function StaysSection({ count, fromKm, language, onOpenMap }: Props) {
  const labels = text[language].destinationPage.stays;
  const titleId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const near = useInView(sectionRef, { once: true, margin: "600px 0px" });
  const { status, all } = useStays();
  const [openId, setOpenId] = useState<string | null>(null);

  // The section comes after the loading screen, so a link that leads to it has nothing to scroll to before this.
  useEffect(() => {
    if (window.location.hash === `#${STAYS_ANCHOR}`) sectionRef.current?.scrollIntoView();
  }, []);

  // They were all taken off since the page was made.
  if (status === "ready" && all.length === 0) return null;

  return <section ref={sectionRef} id={STAYS_ANCHOR} className={styles.section} aria-labelledby={titleId}>
    <header className={styles.head}>
      <h2 id={titleId} className={styles.title}>{labels.title}</h2>
      {fromKm !== null ? <p className={styles.intro}>{labels.intro(count, formatKm(fromKm, language))}</p> : null}
    </header>
    <StayBoard language={language} needed={near} expected={count} firstRows={FIRST_ROWS}
      openId={openId} onPick={(id) => setOpenId((current) => (current === id ? null : id))}
      details={(stay) => <StayFacts stay={stay} language={language}>
        <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={(event) => onOpenMap(event, stay.id)}>
          <span className={tok.buttonLabel}>{labels.showOnMap}</span>
          <span className={tok.buttonIcon}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2Z M9 4v14m6-12v14" /></svg>
          </span>
        </button>
      </StayFacts>}
      action={<MagneticButton onClick={(event) => onOpenMap(event, null)}>{labels.openMap}</MagneticButton>} />
  </section>;
}
