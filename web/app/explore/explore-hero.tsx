"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { type MouseEvent, useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { Arrow } from "../components/tok/arrow";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import { useExplore } from "./explore-context";
import { SearchField } from "./search-field";
import { activeFilterKeys } from "./search-params";
import styles from "./explore.module.css";

type Suggestion = { slug: string; name: string };
type Props = { suggestions: Suggestion[]; count: number };

/** Below this much of the hero scrolled away, its search is still the one in view. */
const SEARCH_FADE_POINT = 0.36;

/**
 * Opening shot of the atlas. The photo holds still on load; scrolling bends its lower edge into
 * a shallow arch, like a bridge's reflection, while the picture sinks into the night below.
 */
export function ExploreHero({ suggestions, count }: Props) {
  const labels = text[useLanguage()].explore;
  const { params, setHeroSearchVisible } = useExplore();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchVisible = useRef(true);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const radius = useTransform(scrollYProgress, [0, 0.75], ["0% 0%", "50% 16%"]);
  const keylineOpacity = useTransform(scrollYProgress, [0.05, 0.4], [0, 1]);
  const imageY = useTransform(scrollYProgress, [0, 1], ["0%", "16%"]);
  const imageScale = useTransform(scrollYProgress, [0, 1], [1.02, 1.1]);
  const nightOpacity = useTransform(scrollYProgress, [0.1, 0.8], [0, 0.6]);
  const copyY = useTransform(scrollYProgress, [0, 0.55], ["0%", "-12%"]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0]);
  const copyPointer = useTransform(copyOpacity, (opacity): "none" | "auto" => (opacity < 0.15 ? "none" : "auto"));

  // The filter bar docks its own search once this one has faded or left the screen.
  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const rect = searchRef.current?.getBoundingClientRect();
    const onScreen = rect ? rect.bottom > 96 : true;
    const visible = onScreen && (reduce || progress < SEARCH_FADE_POINT);
    if (visible === searchVisible.current) return;
    searchVisible.current = visible;
    setHeroSearchVisible(visible);
  });

  function toResults(event: MouseEvent<HTMLAnchorElement>) {
    const results = document.getElementById("results");
    if (!results) return;
    event.preventDefault();
    results.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    results.focus({ preventScroll: true });
  }

  const showStarters = suggestions.length > 0 && activeFilterKeys(params).length === 0;
  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1, delay, ease: easeOutExpo },
  });

  return (
    <section ref={ref} className={styles.hero} aria-labelledby="explore-title">
      <motion.div
        className={styles.heroFrame}
        style={reduce ? undefined : { borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}
      >
        <motion.div
          className={styles.heroImageWrap}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        >
          <motion.div className={styles.heroImageMove} style={reduce ? undefined : { y: imageY, scale: imageScale }}>
            <Image
              src="/explore-lukomir-mujo-hasanovic.jpg"
              alt={labels.photoAlt}
              fill
              sizes="100vw"
              preload
              className={styles.heroImage}
            />
          </motion.div>
        </motion.div>
        <div className={styles.heroShade} aria-hidden="true" />
        {!reduce && <motion.div className={styles.heroNight} style={{ opacity: nightOpacity }} aria-hidden="true" />}
        <div className={tok.grain} aria-hidden="true" />
        {!reduce && <motion.span className={styles.heroKeyline} style={{ opacity: keylineOpacity }} aria-hidden="true" />}
      </motion.div>

      <motion.div
        className={styles.heroCopy}
        style={reduce ? undefined : { y: copyY, opacity: copyOpacity, pointerEvents: copyPointer }}
      >
        <div className={styles.heroHeading}>
          <motion.p
            className={tok.eyebrow}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            {labels.eyebrow}
          </motion.p>
          <h1 id="explore-title" className={styles.heroTitle}>
            {labels.title.map((line, index) => (
              <span key={line} className={tok.lineMask}>
                <motion.span
                  className={tok.line}
                  initial={reduce ? false : { y: LINE_HIDDEN }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 1.2, delay: 0.35 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
        </div>

        <div className={styles.heroLower}>
          <motion.div ref={searchRef} className={styles.heroSearch} {...reveal(0.95)}>
            <SearchField id="explore-search" variant="hero" examples={suggestions.map((suggestion) => suggestion.name)} />
            <div className={styles.starters}>
              <AnimatePresence initial={false}>
                {showStarters && (
                  <motion.div
                    key="starters"
                    className={styles.startersRow}
                    initial={{ opacity: 0, y: reduce ? 0 : 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reduce ? 0 : -6 }}
                    transition={{ duration: 0.45, ease: easeOutExpo }}
                  >
                    <span className={styles.startersLabel} id="explore-starters">{labels.startWith}</span>
                    <ul aria-labelledby="explore-starters">
                      {suggestions.map((suggestion) => (
                        <li key={suggestion.slug}>
                          <Link href={`/destinations/${suggestion.slug}`} className={styles.starter}>
                            {suggestion.name}
                            <span className={styles.starterIcon} aria-hidden="true"><Arrow size={13} /></span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
          <motion.p className={styles.heroDescription} {...reveal(1.05)}>{labels.description}</motion.p>
        </div>
      </motion.div>

      <motion.a
        href="#results"
        className={styles.toResults}
        onClick={toResults}
        style={reduce ? undefined : { opacity: copyOpacity, pointerEvents: copyPointer }}
      >
        <motion.span
          className={styles.toResultsInner}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.5, duration: 0.8 }}
        >
          <span>{labels.toResults}</span>
          <strong>{count}</strong>
          <i aria-hidden="true" />
        </motion.span>
      </motion.a>

      <p className={styles.heroCredit}>
        <span>{labels.photoPlace}</span>
        <small>{labels.photoCaption}</small>
      </p>
    </section>
  );
}
