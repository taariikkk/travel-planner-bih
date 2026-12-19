"use client";

import { motion, useReducedMotion } from "motion/react";
import { type Ref, useEffect, useId } from "react";
import { springSnappy } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { text, type Language } from "../../lib/i18n";
import { PlaceIcon } from "./place-detail";
import { PLACE_GROUPS, type PlaceGroup, type PlaceSort } from "./place-explorer-data";
import type { Place } from "./types";
import styles from "./places-explorer.module.css";

type Props = {
  language: Language;
  /** Places after the category and search filters, in the chosen order. */
  places: readonly Place[];
  total: number;
  counts: Record<PlaceGroup, number>;
  distanceOf(place: Place): string;
  query: string;
  onQuery(value: string): void;
  group: PlaceGroup;
  onGroup(group: PlaceGroup): void;
  sort: PlaceSort;
  onSort(sort: PlaceSort): void;
  hoveredId: string | null;
  onHover(id: string | null): void;
  onOpen(id: string): void;
  /** Row to focus when the list comes back from the details. */
  focusId: string | null;
  status: "loading" | "ready" | "error";
  onRetry(): void;
  showAttribution: boolean;
  searchRef: Ref<HTMLInputElement>;
};

export function rowId(placeId: string) {
  return `place-row-${placeId}`;
}

export function PlaceList({ language, places, total, counts, distanceOf, query, onQuery, group, onGroup, sort, onSort, hoveredId, onHover, onOpen, focusId, status, onRetry, showAttribution, searchRef }: Props) {
  const labels = text[language].destinationPage.explorer;
  const extras = text[language].destinationExtras;
  const reduce = useReducedMotion();
  const chipCapsule = `${useId()}-chip`;
  const sortCapsule = `${useId()}-sort`;
  const capsuleTransition = reduce ? { duration: 0 } : springSnappy;
  const trimmed = query.trim();

  // Coming back from the details, focus returns to the row that was opened.
  useEffect(() => {
    if (focusId) document.getElementById(rowId(focusId))?.focus({ preventScroll: false });
  }, [focusId]);

  return <div className={styles.list}>
    <div className={styles.listTools}>
      <label className={styles.search}>
        <span className={styles.searchIcon} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
        </span>
        <span className={tok.visuallyHidden}>{labels.searchLabel}</span>
        <input ref={searchRef} type="search" value={query} placeholder={labels.searchPlaceholder} enterKeyHint="search" onChange={(event) => onQuery(event.target.value)} />
        {query ? <button type="button" className={styles.searchClear} aria-label={labels.clearSearch} onClick={() => onQuery("")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button> : null}
      </label>

      <div className={styles.chips} role="group" aria-label={labels.groupsLabel}>
        {PLACE_GROUPS.filter((item) => item === "all" || item === group || counts[item] > 0).map((item) => {
          const active = item === group;
          return <button key={item} type="button" className={styles.chip} aria-pressed={active} onClick={() => onGroup(item)}>
            {active ? <motion.span layoutId={chipCapsule} className={styles.capsule} transition={capsuleTransition} /> : null}
            <span className={styles.chipLabel}>{labels.groups[item]}</span>
            <span className={styles.chipCount}>{counts[item]}</span>
          </button>;
        })}
      </div>

      <div className={styles.listMeta}>
        <p className={styles.count} aria-live="polite">{labels.count(places.length)}</p>
        <div className={styles.sort} role="group" aria-label={labels.sort}>
          {(["distance", "name"] as const).map((item) => {
            const active = item === sort;
            return <button key={item} type="button" className={styles.sortOption} aria-pressed={active} onClick={() => onSort(item)}>
              {active ? <motion.span layoutId={sortCapsule} className={styles.sortCapsule} transition={capsuleTransition} /> : null}
              <span className={styles.chipLabel}>{item === "distance" ? labels.nearest : labels.alphabetical}</span>
            </button>;
          })}
        </div>
      </div>
    </div>

    <div className={styles.listScroll}>
      {places.length > 0 ? <ul className={styles.rows}>
        {places.map((place) => {
          const distance = distanceOf(place);
          return <li key={place.id}>
            <button id={rowId(place.id)} type="button" className={styles.row} data-hovered={hoveredId === place.id || undefined}
              onMouseEnter={() => onHover(place.id)} onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(place.id)} onBlur={() => onHover(null)} onClick={() => onOpen(place.id)}>
              <span className={styles.rowIcon}><PlaceIcon category={place.category} /></span>
              <span className={styles.rowText}>
                <span className={styles.rowName}>{place.name}</span>
                <span className={styles.rowCategory}>{extras.categories[place.category as keyof typeof extras.categories] ?? place.category}</span>
              </span>
              {distance ? <span className={styles.rowDistance}>{distance}</span> : null}
            </button>
          </li>;
        })}
      </ul> : <div className={styles.empty}>
        {trimmed && total > 0 ? <>
          <p>{labels.noResults(trimmed)}</p>
          <button type="button" className={styles.textButton} onClick={() => onQuery("")}>{labels.clearSearch}</button>
        </> : total > 0 ? <p>{labels.emptyGroup}</p>
          : status === "loading" ? <p role="status">{labels.loading}</p>
          : status === "error" ? <>
            <p role="status">{labels.error}</p>
            <button type="button" className={styles.textButton} onClick={onRetry}>{labels.retry}</button>
          </> : <p>{text[language].destinationPage.compass.empty}</p>}
      </div>}
      {showAttribution ? <p className={styles.attribution}><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{extras.osmAttribution}</a></p> : null}
    </div>
  </div>;
}
