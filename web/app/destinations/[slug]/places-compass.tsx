"use client";

import { useInView } from "motion/react";
import { type CSSProperties, type MouseEvent, useId, useRef, useState } from "react";
import { MagneticButton } from "../../components/tok/magnetic-link";
import { commonsThumbnail } from "../../lib/commons-image";
import { type Language, text } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import { useDestinationPlaces } from "./destination-places-context";
import { MAP_ICON_PATHS } from "./map-presentation";
import { formatDistance } from "./place-format";
import { countPlaceGroups, getPlaceGroup, getPlaceMarkerKind, PLACE_GROUPS, type PlaceGroup, selectBalancedPlaces } from "./place-explorer-data";
import { bearingDegrees, compassPoint, compassRings, formatRingLabel, haversineKm, type LatLng } from "./places-compass-geometry";
import type { Place } from "./types";
import styles from "./places-compass.module.css";

export type ExplorerRequest = { placeId: string | null; origin: { x: number; y: number } };

type Props = {
  destinationName: string;
  center: LatLng | null;
  photoUrl: string | null;
  /** Shown beside the compass whenever the photo is in its lens. */
  photoCredit: PhotoCredit | null;
  language: Language;
  onOpenExplorer(request: ExplorerRequest): void;
};

const RADIUS = 100;
const LENS = 14;
/** The whole dot reveal fits in this many milliseconds, nearest places first. */
const DOT_REVEAL_MS = 900;
const TICKS = Array.from({ length: 12 }, (_, index) => index * 30);

type CompassDot = { place: Place; distance: number; x: number; y: number; group: Exclude<PlaceGroup, "all"> };
type Tooltip = { place: Place; distance: number; x: number; y: number };

const centreOf = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/**
 * "Places around the centre": every place at its real bearing and distance, with rings, a category legend
 * and a few featured places. Opening a dot, a featured row or the button opens the full-screen explorer.
 */
export function PlacesCompass({ destinationName, center, photoUrl, photoCredit, language, onOpenExplorer }: Props) {
  const labels = text[language].destinationPage.compass;
  const extras = text[language].destinationExtras;
  const groupLabels = text[language].destinationPage.explorer.groups;
  const { places, status, reload } = useDestinationPlaces();
  const clipId = `${useId().replace(/:/g, "")}-lens`;
  const compassRef = useRef<HTMLDivElement>(null);
  const revealed = useInView(compassRef, { once: true, amount: 0.4 });
  const [pressed, setPressed] = useState<Exclude<PlaceGroup, "all"> | null>(null);
  const [preview, setPreview] = useState<Exclude<PlaceGroup, "all"> | null>(null);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);

  const dots: CompassDot[] = [];
  let farthest = 0;
  if (center) {
    for (const place of places) {
      if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude)) continue;
      const distance = place.distanceKm ?? haversineKm(center, place);
      farthest = Math.max(farthest, distance);
      dots.push({ place, distance, x: 0, y: 0, group: getPlaceGroup(place.category) });
    }
  }
  const rings = compassRings(farthest);
  const outer = rings[rings.length - 1];
  for (const dot of dots) {
    const point = compassPoint(bearingDegrees(center!, dot.place), dot.distance, outer, RADIUS);
    dot.x = point.x;
    dot.y = point.y;
  }

  const counts = countPlaceGroups(places);
  const groups = PLACE_GROUPS.filter((group): group is Exclude<PlaceGroup, "all"> => group !== "all" && counts[group] > 0);
  const active = preview ?? pressed;
  const featured = selectBalancedPlaces(places, 4);
  const lensImage = photoUrl ? commonsThumbnail(photoUrl, 250) ?? photoUrl : null;
  const categoryOf = (place: Place) => extras.categories[place.category as keyof typeof extras.categories] ?? place.category;
  const distanceOf = (place: Place) => formatDistance(place.distanceKm ?? (center ? haversineKm(center, place) : null), language);
  const empty = status !== "loading" && places.length === 0;
  const title = center && places.length > 0 ? labels.title(formatRingLabel(outer)) : labels.titlePlain;

  function openFrom(event: MouseEvent<Element>, placeId: string | null) {
    onOpenExplorer({ placeId, origin: centreOf(event.currentTarget) });
  }

  return (
    <section
      className={styles.section}
      aria-labelledby="places-title"
      aria-busy={status === "loading" || undefined}
      data-centered={center ? "" : undefined}
    >
      <header className={styles.head}>
        <h2 id="places-title" className={styles.title}>{title}</h2>
        <p className={styles.intro}>{labels.intro}</p>
      </header>

      {center && (
        <div ref={compassRef} className={styles.compass} data-revealed={revealed || undefined} data-loading={status === "loading" || undefined}>
          <svg viewBox="-120 -120 240 240" className={styles.svg} aria-hidden="true">
            <defs>
              <clipPath id={clipId}><circle r={LENS} /></clipPath>
            </defs>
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
              const inner = compassPoint(angle, outer, outer, RADIUS);
              const outerTick = compassPoint(angle, outer, outer, RADIUS + 5);
              return <line key={angle} x1={inner.x} y1={inner.y} x2={outerTick.x} y2={outerTick.y} className={styles.tick} />;
            })}
            {rings.map((ring) => {
              const point = compassPoint(45, ring, outer, RADIUS);
              return <text key={ring} x={point.x + 3} y={point.y - 3} className={styles.ringLabel}>{formatRingLabel(ring)}</text>;
            })}
            {([["north", 0], ["east", 90], ["south", 180], ["west", 270]] as const).map(([direction, angle]) => {
              const point = compassPoint(angle, outer, outer, 112);
              return <text key={direction} x={point.x} y={point.y} className={styles.cardinal}>{labels.directions[direction]}</text>;
            })}
            {dots.map((dot) => (
              <g
                key={dot.place.id}
                className={styles.dot}
                data-active={active === dot.group || undefined}
                data-dim={(active !== null && active !== dot.group) || undefined}
                style={{ "--delay": `${300 + Math.round((Math.min(dot.distance, outer) / outer) * (DOT_REVEAL_MS - 300))}ms` } as CSSProperties}
                transform={`translate(${dot.x.toFixed(2)} ${dot.y.toFixed(2)})`}
                onPointerEnter={() => setTooltip({ place: dot.place, distance: dot.distance, x: dot.x, y: dot.y })}
                onPointerLeave={() => setTooltip((current) => (current?.place.id === dot.place.id ? null : current))}
                onClick={(event) => openFrom(event, dot.place.id)}
              >
                <circle r="7" className={styles.dotHit} />
                <circle r="2.4" className={styles.dotMark} />
              </g>
            ))}
            {lensImage ? (
              <g>
                <image href={lensImage} x={-LENS} y={-LENS} width={LENS * 2} height={LENS * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
                <circle r={LENS} className={styles.lensRing} />
              </g>
            ) : (
              <circle r="4" className={styles.centreDot} />
            )}
          </svg>
          {lensImage && photoCredit && (
            <a className={styles.credit} href={photoCredit.url} target="_blank" rel="noreferrer">
              {text[language].destinationPage.arrival.photo}: {photoCredit.author}, {photoCredit.license}
            </a>
          )}
          {tooltip && (
            <div
              className={styles.tooltip}
              style={{ left: `${((tooltip.x + 120) / 240) * 100}%`, top: `${((tooltip.y + 120) / 240) * 100}%` }}
              aria-hidden="true"
            >
              <strong>{tooltip.place.name}</strong>
              <span>{categoryOf(tooltip.place)}, {formatDistance(tooltip.distance, language)}</span>
            </div>
          )}
        </div>
      )}

      <div className={styles.side}>
        {status === "error" && (
          <div className={styles.state} role="status">
            <p>{labels.error}</p>
            <button type="button" className={styles.retry} onClick={reload}>{labels.retry}</button>
          </div>
        )}
        {empty && status !== "error" && <p className={styles.state}>{labels.empty}</p>}

        {places.length > 0 && (
          <>
            <div className={styles.legend} role="group" aria-label={labels.legend}>
              <button
                type="button"
                className={styles.legendItem}
                aria-pressed={pressed === null}
                onClick={() => setPressed(null)}
              >
                {labels.all}<span className={styles.count}>{counts.all}</span>
              </button>
              {groups.map((group) => (
                <button
                  key={group}
                  type="button"
                  className={styles.legendItem}
                  aria-pressed={pressed === group}
                  onPointerEnter={() => setPreview(group)}
                  onPointerLeave={() => setPreview(null)}
                  onFocus={() => setPreview(group)}
                  onBlur={() => setPreview(null)}
                  onClick={() => setPressed((current) => (current === group ? null : group))}
                >
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  {groupLabels[group]}<span className={styles.count}>{counts[group]}</span>
                </button>
              ))}
            </div>

            <h3 className={styles.featuredTitle}>{labels.featured}</h3>
            <ul className={styles.featured}>
              {featured.map((place) => (
                <li key={place.id}>
                  <button type="button" className={styles.featuredRow} onClick={(event) => openFrom(event, place.id)}>
                    <span className={styles.featuredIcon} aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                        <path d={MAP_ICON_PATHS[getPlaceMarkerKind(place.category)]} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className={styles.featuredText}>
                      <strong>{place.name}</strong>
                      <span>{categoryOf(place)}</span>
                    </span>
                    <span className={styles.featuredDistance}>{distanceOf(place)}</span>
                  </button>
                </li>
              ))}
            </ul>

            <MagneticButton className={styles.open} onClick={(event) => openFrom(event, null)} aria-label={`${labels.open}: ${destinationName}`}>
              {labels.open}
            </MagneticButton>
          </>
        )}
        <p className={styles.attribution}>{extras.osmAttribution}</p>
      </div>
    </section>
  );
}
