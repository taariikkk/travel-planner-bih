"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo, springSnappy } from "../components/tok/motion-presets";
import { formatDestinationType, text } from "../lib/i18n";
import { useExplore } from "./explore-context";
import { RegionPicker } from "./region-picker";
import { SearchField } from "./search-field";
import { activeFilterKeys, buildExploreHref } from "./search-params";
import { TypeIcon } from "./type-icon";
import styles from "./explore.module.css";

type Props = { types: string[]; regions: string[] };

function isPlainClick(event: MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/**
 * Sticky filter bar under the navigation. It docks a compact search once the hero's has gone,
 * and a jade line runs along its lower edge while new results load.
 */
export function FilterBar({ types, regions }: Props) {
  const language = useLanguage();
  const labels = text[language].explore;
  const { params, navigate, pending, heroSearchVisible } = useExplore();
  const reduce = useReducedMotion();
  const sentinelRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLUListElement>(null);
  const [stuck, setStuck] = useState(false);
  const docked = !heroSearchVisible;
  const hasFilters = activeFilterKeys(params).length > 0;
  // A type from the URL that the filter list no longer offers still shows as chosen.
  const typeOptions = params.type && !types.includes(params.type) ? [...types, params.type] : types;

  // Stuck = pushed down from its place in the flow, which the empty sentinel above it marks.
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const sentinel = sentinelRef.current;
      const bar = barRef.current;
      if (sentinel && bar) setStuck(bar.getBoundingClientRect().top - sentinel.getBoundingClientRect().top > 1);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Fade the chip row's edges only on the sides where chips are cut off.
  useEffect(() => {
    const list = chipsRef.current;
    if (!list) return;
    const update = () => {
      const hiddenLeft = list.scrollLeft > 2;
      const hiddenRight = list.scrollWidth - list.clientWidth - list.scrollLeft > 2;
      list.dataset.fade = hiddenLeft && hiddenRight ? "both" : hiddenLeft ? "start" : hiddenRight ? "end" : "none";
    };
    update();
    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  // Bring the chosen type into view inside the row, without moving the page.
  useEffect(() => {
    const list = chipsRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !active) return;
    const start = active.offsetLeft - 24;
    const end = active.offsetLeft + active.offsetWidth + 24 - list.clientWidth;
    if (list.scrollLeft > start) list.scrollTo({ left: start, behavior: reduce ? "auto" : "smooth" });
    else if (list.scrollLeft < end) list.scrollTo({ left: end, behavior: reduce ? "auto" : "smooth" });
  }, [params.type, reduce]);

  function chooseType(event: MouseEvent<HTMLAnchorElement>, type: string) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    if (type !== params.type) navigate({ ...params, type });
  }

  const chips = [{ value: "", label: labels.allTypes }, ...typeOptions.map((type) => ({ value: type, label: formatDestinationType(type, language) }))];

  return (
    <>
      <div ref={sentinelRef} className={styles.filterSentinel} aria-hidden="true" />
      <div ref={barRef} className={styles.filterBar} data-stuck={stuck || undefined} data-pending={pending || undefined}>
        <div className={styles.filterInner}>
          <div className={styles.dock} data-docked={docked || undefined} inert={!docked}>
            <SearchField id="explore-search-compact" variant="compact" examples={[]} />
          </div>
          <span className={styles.dockRule} data-docked={docked || undefined} aria-hidden="true" />

          <nav className={styles.typeNav} aria-label={labels.type}>
            <ul ref={chipsRef} className={styles.typeChips}>
              {chips.map((chip) => {
                const active = chip.value === params.type;
                return (
                  <li key={chip.value || "all"}>
                    <Link
                      href={buildExploreHref({ ...params, type: chip.value })}
                      prefetch={false}
                      scroll={false}
                      className={styles.typeChip}
                      aria-current={active ? "true" : undefined}
                      onClick={(event) => chooseType(event, chip.value)}
                    >
                      {active && (
                        <motion.span layoutId="type-active" className={styles.typeActive} transition={reduce ? { duration: 0 } : springSnappy} />
                      )}
                      {chip.value ? <TypeIcon type={chip.value} /> : null}
                      <span>{chip.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <RegionPicker regions={regions} value={params.region} onChange={(region) => navigate({ ...params, region })} />

          <AnimatePresence initial={false}>
            {hasFilters && (
              <motion.button
                key="reset"
                type="button"
                className={styles.reset}
                onClick={() => navigate({ q: "", type: "", region: "" })}
                initial={{ opacity: 0, x: reduce ? 0 : 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: reduce ? 0 : 8 }}
                transition={{ duration: 0.35, ease: easeOutExpo }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.8h3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span className={styles.resetLabel}>{labels.reset}</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        <span className={styles.filterProgress} aria-hidden="true"><i /></span>
      </div>
    </>
  );
}
