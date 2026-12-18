"use client";

import { AnimatePresence, motion, type MotionStyle, useInView, useMotionTemplate, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo, springSnappy } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import type { DestinationSearchItem } from "../lib/api";
import { formatDestinationType, formatRegion, text } from "../lib/i18n";
import { AnimatedCount } from "./animated-count";
import { AtlasMap } from "./atlas-map";
import { DestinationCard } from "./destination-card";
import { EmptyResults } from "./empty-results";
import { useExplore } from "./explore-context";
import { activeFilterKeys, type ExploreFilterKey, SEARCH_RESULT_LIMIT, withoutFilter } from "./search-params";
import styles from "./explore.module.css";

type Props = { items: DestinationSearchItem[]; usedFallback: boolean };
type View = "list" | "map";

function InfoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12 11v5.5M12 7.6v.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Results of the current search: a count, the filters as removable chips, the arch cards and,
 * beside them on wide screens, the atlas. Narrow screens switch between list and map.
 */
export function ExploreResults({ items, usedFallback }: Props) {
  const language = useLanguage();
  const labels = text[language].explore;
  const { params, pending, navigate } = useExplore();
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLOListElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>("list");
  const [split, setSplit] = useState(false);
  const inView = useInView(sectionRef, { margin: "0px 0px -40% 0px" });
  const count = items.length;

  // Cards in the second column drift against the scroll, so the two columns never line up.
  const { scrollYProgress } = useScroll({ target: gridRef, offset: ["start end", "end start"] });
  const stagger = useTransform(scrollYProgress, [0, 1], [72, -16]);
  const staggerPx = useMotionTemplate`${stagger}px`;
  // Motion animates CSS custom properties, but its style type only lists standard ones.
  const staggerStyle = { "--stagger": staggerPx } as MotionStyle;

  // Mirrors the 1040px container query: list and atlas side by side, so no switch is needed.
  useEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;
    const observer = new ResizeObserver(([entry]) => setSplit((entry?.contentRect.width ?? 0) >= 1040));
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const filterLabel = (key: ExploreFilterKey) =>
    key === "q" ? labels.query(params.q) : key === "type" ? formatDestinationType(params.type, language) : formatRegion(params.region, language);
  const filters = activeFilterKeys(params);

  function toggleView() {
    setView((current) => (current === "list" ? "map" : "list"));
    const section = sectionRef.current;
    if (section && section.getBoundingClientRect().top < 0) {
      section.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  }

  return (
    <section
      ref={sectionRef}
      id="results"
      className={styles.results}
      tabIndex={-1}
      aria-labelledby="results-title"
    >
      <div ref={innerRef} className={styles.resultsInner}>
        <header className={styles.resultsHead}>
          <h2 id="results-title" className={styles.resultsTitle}>
            <span className={styles.resultsCount}><AnimatedCount value={count} /></span>
            <span aria-hidden="true">{labels.resultsWord(count)}</span>
            <span className={tok.visuallyHidden}>{labels.results(count)}</span>
          </h2>

          <ul className={styles.activeFilters}>
            <AnimatePresence initial={false} mode="popLayout">
              {filters.map((key) => {
                const label = filterLabel(key);
                return (
                  <motion.li
                    key={key}
                    layout={!reduce}
                    initial={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: reduce ? 1 : 0.85 }}
                    transition={reduce ? { duration: 0.2 } : springSnappy}
                  >
                    <button
                      type="button"
                      className={styles.filterChip}
                      aria-label={labels.removeFilter(label)}
                      onClick={() => navigate(withoutFilter(params, key))}
                    >
                      <span className={styles.filterChipLabel}>{label}</span>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>

          {(usedFallback || count === SEARCH_RESULT_LIMIT) && (
            <div className={styles.notes}>
              {usedFallback && <p><InfoIcon />{labels.fallback}</p>}
              {count === SEARCH_RESULT_LIMIT && <p><InfoIcon />{labels.limitNote}</p>}
            </div>
          )}
          <p role="status" className={tok.visuallyHidden}>{pending ? labels.loading : labels.announce(count)}</p>
        </header>

        {/* Busy covers only the cards and the map, so the status line above is still announced. */}
        <div className={styles.resultsLayout} data-view={view} aria-busy={pending || undefined}>
          <div className={styles.listColumn}>
            {count > 0 ? (
              <motion.ol
                key={items.map((item) => item.id).join()}
                ref={gridRef}
                className={styles.cardGrid}
                data-pending={pending || undefined}
                style={reduce ? undefined : staggerStyle}
              >
                {items.map((item, index) => (
                  <li key={item.id}><DestinationCard item={item} index={index} /></li>
                ))}
              </motion.ol>
            ) : (
              <EmptyResults />
            )}
          </div>
          <div className={styles.mapColumn}>
            <AtlasMap items={items} />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {inView && count > 0 && !split && (
          <motion.button
            key="view-toggle"
            type="button"
            className={styles.viewToggle}
            onClick={toggleView}
            initial={{ opacity: 0, y: reduce ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : 24 }}
            transition={{ duration: 0.5, ease: easeOutExpo }}
          >
            {view === "list" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M9 4.5 3.5 6.6v13l5.5-2.1 6 2.1 5.5-2.1v-13L15 6.6 9 4.5ZM9 4.5v13M15 6.6v13" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12M4 6.5h.5M4 12h.5M4 17.5h.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            )}
            <span>{view === "list" ? labels.view.showMap : labels.view.showList}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}
