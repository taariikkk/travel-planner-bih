"use client";

import { type MouseEvent, useMemo, useState } from "react";
import { MagneticButton } from "../../components/tok/magnetic-link";
import { type Language, text } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import { useDestinationPlaces } from "./destination-places-context";
import { MAP_ICON_PATHS } from "./map-presentation";
import { formatDistance } from "./place-format";
import { countPlaceGroups, getPlaceGroup, getPlaceMarkerKind, PLACE_GROUPS, type PlaceGroup, selectBalancedPlaces } from "./place-explorer-data";
import { CompassDial, dialRadiusKm } from "./places-compass-dial";
import { formatRingLabel, haversineKm, type LatLng } from "./places-compass-geometry";
import { PlacesMapPreview } from "./places-map-preview";
import type { Place } from "./types";
import styles from "./places-compass.module.css";

export type ExplorerRequest = { placeId: string | null; origin: { x: number; y: number } };

type Props = {
  destinationName: string;
  center: LatLng | null;
  photoUrl: string | null;
  /** Joins the map attribution whenever the map's lens shows the photo. */
  photoCredit: PhotoCredit | null;
  mapboxToken: string | null;
  language: Language;
  onOpenExplorer(request: ExplorerRequest): void;
};

type Group = Exclude<PlaceGroup, "all">;

const centreOf = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/**
 * "Places around the centre": the map with its compass dial on one side, the categories and a few
 * featured places on the other. A place, the expand button or the main button opens the full-screen explorer.
 * Hovering a place anywhere (dial, map or featured row) highlights it in the other two.
 */
export function PlacesCompass({ destinationName, center, photoUrl, photoCredit, mapboxToken, language, onOpenExplorer }: Props) {
  const labels = text[language].destinationPage.compass;
  const extras = text[language].destinationExtras;
  const groupLabels = text[language].destinationPage.explorer.groups;
  const { places, status, reload } = useDestinationPlaces();
  const [pressed, setPressed] = useState<Group | null>(null);
  const [preview, setPreview] = useState<Group | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const counts = countPlaceGroups(places);
  const groups = PLACE_GROUPS.filter((group): group is Group => group !== "all" && counts[group] > 0);
  const active = preview ?? pressed;
  // The map shows the pressed category only; a stable array keeps Mapbox from re-uploading its source.
  const mapPlaces = useMemo(() => (pressed ? places.filter((place) => getPlaceGroup(place.category) === pressed) : places), [places, pressed]);
  const featured = selectBalancedPlaces(places, 4);
  const categoryOf = (place: Place) => extras.categories[place.category as keyof typeof extras.categories] ?? place.category;
  const distanceOf = (place: Place) => formatDistance(place.distanceKm ?? (center ? haversineKm(center, place) : null), language);
  const empty = status !== "loading" && places.length === 0;
  const radius = places.length > 0 ? dialRadiusKm(center, places) : null;
  const title = radius !== null ? labels.title(formatRingLabel(radius)) : labels.titlePlain;

  function openFrom(event: MouseEvent<Element>, placeId: string | null) {
    setHoveredId(null);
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
        <p className={styles.intro}>{center ? labels.intro : labels.introNoMap}</p>
      </header>

      {center && (
        <PlacesMapPreview
          destinationName={destinationName}
          center={center}
          photoUrl={photoUrl}
          photoCredit={photoCredit}
          mapboxToken={mapboxToken}
          places={mapPlaces}
          hoveredId={hoveredId}
          onHover={setHoveredId}
          language={language}
          onOpenExplorer={onOpenExplorer}
          dial={places.length > 0 ? (
            <CompassDial center={center} places={places} loading={status === "loading"} activeGroup={active}
              hoveredId={hoveredId} onHover={setHoveredId} onOpen={openFrom} language={language} />
          ) : null}
        />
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
                  <button
                    type="button"
                    className={styles.featuredRow}
                    data-hovered={hoveredId === place.id || undefined}
                    onPointerEnter={() => setHoveredId(place.id)}
                    onPointerLeave={() => setHoveredId((current) => (current === place.id ? null : current))}
                    onClick={(event) => openFrom(event, place.id)}
                  >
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
