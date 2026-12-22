"use client";

import { useInView } from "motion/react";
import { type ReactNode, useCallback, useRef } from "react";
import { type Language, text } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import DestinationMap from "./destination-map";
import type { ExplorerRequest } from "./places-compass";
import type { LatLng } from "./places-compass-geometry";
import type { Place } from "./types";
import styles from "./places-compass.module.css";

type Props = {
  destinationName: string;
  center: LatLng;
  photoUrl: string | null;
  photoCredit: PhotoCredit | null;
  mapboxToken: string | null;
  /** The places to draw; the legend may narrow them to one category. Keep the array stable between renders. */
  places: readonly Place[];
  hoveredId: string | null;
  onHover(id: string | null): void;
  /** The compass dial, laid over the map's upper-left corner. */
  dial: ReactNode;
  language: Language;
  onOpenExplorer(request: ExplorerRequest): void;
};

const EXPAND_ICON = "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7";

/**
 * The places map on the page, with its compass. Mapbox loads once the section comes near the viewport,
 * so a visit that never scrolls this far costs no map load. A place on the map opens the explorer on it.
 */
export function PlacesMapPreview({ destinationName, center, photoUrl, photoCredit, mapboxToken, places, hoveredId, onHover, dial, language, onOpenExplorer }: Props) {
  const label = text[language].destinationPage.compass.open;
  const frame = useRef<HTMLDivElement>(null);
  const near = useInView(frame, { once: true, margin: "600px 0px" });

  const open = useCallback((placeId: string | null) => {
    const rect = frame.current?.getBoundingClientRect();
    const origin = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    onHover(null);
    onOpenExplorer({ placeId, origin });
  }, [onHover, onOpenExplorer]);
  const selectPlace = useCallback((id: string | null) => { if (id) open(id); }, [open]);

  return (
    <div ref={frame} className={styles.map}>
      <div className={styles.mapCanvas}>
        {near ? (
          <DestinationMap variant="inline" token={mapboxToken} center={center} destinationName={destinationName} lensPhotoUrl={photoUrl} lensCredit={photoCredit}
            places={places} selectedPlaceId={null} hoveredPlaceId={hoveredId} onSelectPlace={selectPlace} onHoverPlace={onHover}
            panelInset={0} active language={language} />
        ) : null}
      </div>
      {dial}
      <button type="button" className={styles.mapExpand} aria-label={`${label}: ${destinationName}`} title={label} onClick={() => open(null)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={EXPAND_ICON} /></svg>
      </button>
    </div>
  );
}
