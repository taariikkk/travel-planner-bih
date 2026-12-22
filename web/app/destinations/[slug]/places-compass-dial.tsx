"use client";

import { useInView } from "motion/react";
import { type CSSProperties, type MouseEvent, useRef } from "react";
import { type Language, text } from "../../lib/i18n";
import { formatDistance } from "./place-format";
import { getPlaceGroup, type PlaceGroup } from "./place-explorer-data";
import { bearingDegrees, compassPoint, compassRings, formatRingLabel, haversineKm, type LatLng } from "./places-compass-geometry";
import type { Place } from "./types";
import styles from "./places-compass.module.css";

type Group = Exclude<PlaceGroup, "all">;

type Props = {
  center: LatLng;
  places: readonly Place[];
  loading: boolean;
  /** The legend's highlighted category: its dots turn jade, the others dim. */
  activeGroup: Group | null;
  hoveredId: string | null;
  onHover(id: string | null): void;
  onOpen(event: MouseEvent<Element>, placeId: string): void;
  language: Language;
};

// Geometry in the -120..120 view box: rings inside 84, cardinals on the dial's rim.
const RADIUS = 84;
const TICK = 5;
const CARDINAL_RADIUS = 104;
/** The whole dot reveal fits in this many milliseconds, nearest places first. */
const DOT_REVEAL_MS = 900;
const TICKS = Array.from({ length: 12 }, (_, index) => index * 30);

type Dot = { place: Place; distance: number; x: number; y: number; group: Group };

/** The outer ring of the dial, in kilometres, for the section title. */
export function dialRadiusKm(center: LatLng | null, places: readonly Place[]): number | null {
  if (!center) return null;
  let farthest = 0;
  for (const place of places) {
    if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
    farthest = Math.max(farthest, place.distanceKm ?? haversineKm(center, place));
  }
  const rings = compassRings(farthest);
  return rings[rings.length - 1];
}

/**
 * The map's compass: every place at its real bearing and distance from the centre, including the ones
 * outside the map's view. Hovering a dot highlights the place on the map; clicking it opens the explorer.
 */
export function CompassDial({ center, places, loading, activeGroup, hoveredId, onHover, onOpen, language }: Props) {
  const labels = text[language].destinationPage.compass;
  const categories = text[language].destinationExtras.categories;
  const ref = useRef<HTMLDivElement>(null);
  const revealed = useInView(ref, { once: true, amount: 0.4 });

  const dots: Dot[] = [];
  let farthest = 0;
  for (const place of places) {
    if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
    const distance = place.distanceKm ?? haversineKm(center, place);
    farthest = Math.max(farthest, distance);
    dots.push({ place, distance, x: 0, y: 0, group: getPlaceGroup(place.category) });
  }
  const rings = compassRings(farthest);
  const outer = rings[rings.length - 1];
  for (const dot of dots) {
    const point = compassPoint(bearingDegrees(center, dot.place), dot.distance, outer, RADIUS);
    dot.x = point.x;
    dot.y = point.y;
  }
  const hovered = dots.find((dot) => dot.place.id === hoveredId) ?? null;
  const outerLabel = compassPoint(135, outer, outer, RADIUS + 2);

  return (
    <div ref={ref} className={styles.dial} data-revealed={revealed || undefined} data-loading={loading || undefined}>
      <svg viewBox="-120 -120 240 240" className={styles.svg} aria-hidden="true">
        {rings.map((ring, index) => (
          <circle
            key={ring}
            r={RADIUS * Math.sqrt(ring / outer)}
            className={styles.ring}
            data-inner={index < rings.length - 1 || undefined}
            style={{ "--delay": `${index * 120}ms` } as CSSProperties}
          />
        ))}
        {TICKS.map((angle) => {
          const from = compassPoint(angle, outer, outer, RADIUS);
          const to = compassPoint(angle, outer, outer, RADIUS + TICK);
          return <line key={angle} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className={styles.tick} />;
        })}
        <text x={outerLabel.x} y={outerLabel.y} className={styles.ringLabel}>{formatRingLabel(outer)}</text>
        {([["north", 0], ["east", 90], ["south", 180], ["west", 270]] as const).map(([direction, angle]) => {
          const point = compassPoint(angle, 1, 1, CARDINAL_RADIUS);
          return <text key={direction} x={point.x} y={point.y} className={styles.cardinal} data-north={direction === "north" || undefined}>{labels.directions[direction]}</text>;
        })}
        {dots.map((dot) => (
          <g
            key={dot.place.id}
            className={styles.dot}
            data-hovered={dot.place.id === hoveredId || undefined}
            data-active={activeGroup === dot.group || undefined}
            data-dim={(activeGroup !== null && activeGroup !== dot.group) || undefined}
            style={{ "--delay": `${300 + Math.round((Math.min(dot.distance, outer) / outer) * (DOT_REVEAL_MS - 300))}ms` } as CSSProperties}
            transform={`translate(${dot.x.toFixed(2)} ${dot.y.toFixed(2)})`}
            onPointerEnter={() => onHover(dot.place.id)}
            onPointerLeave={() => { if (hoveredId === dot.place.id) onHover(null); }}
            onClick={(event) => onOpen(event, dot.place.id)}
          >
            <circle r="10" className={styles.dotHit} />
            <circle r="3.6" className={styles.dotMark} />
          </g>
        ))}
        <circle r="9" className={styles.centreHalo} />
        <circle r="4.5" className={styles.centreDot} />
      </svg>
      {hovered && (
        <div
          className={styles.tooltip}
          data-above={hovered.y > 0 || undefined}
          style={{
            left: `${((hovered.x + 120) / 240) * 100}%`,
            top: `${((hovered.y + 120) / 240) * 100}%`,
            "--share-x": ((hovered.x + 120) / 240).toFixed(3),
          } as CSSProperties}
          aria-hidden="true"
        >
          <strong>{hovered.place.name}</strong>
          <span>{categories[hovered.place.category as keyof typeof categories] ?? hovered.place.category}, {formatDistance(hovered.distance, language)}</span>
        </div>
      )}
    </div>
  );
}
