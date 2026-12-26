"use client";

import { type MouseEvent, useCallback, useState } from "react";
import type { Language } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import { useDestinationPlaces } from "./destination-places-context";
import { centreOf } from "./place-format";
import { PlacesCompass } from "./places-compass";
import type { LatLng } from "./places-compass-geometry";
import { PlacesExplorer } from "./places-explorer";
import { StaysProvider } from "./stays-context";
import { StaysSection } from "./stays-section";
import type { AccommodationSummary, ExplorerRequest } from "./types";

type Props = {
  destinationId: string;
  slug: string;
  destinationName: string;
  center: LatLng | null;
  photoUrl: string | null;
  photoCredit: PhotoCredit | null;
  accommodation: AccommodationSummary | null;
  mapboxToken: string | null;
  language: Language;
};

// Places and accommodation share the full-screen explorer. The places map with its compass dial is always on the page
// (it loads Mapbox once it comes near the viewport); the explorer mounts on the first open and then stays mounted, so
// it loads its own map at most once a visit.
export function PlacesSection({ destinationId, slug, destinationName, center, photoUrl, photoCredit, accommodation, mapboxToken, language }: Props) {
  const { places } = useDestinationPlaces();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<ExplorerRequest | null>(null);
  const stayCount = accommodation?.count ?? 0;

  const openExplorer = useCallback((next: ExplorerRequest) => {
    setRequest(next);
    setMounted(true);
    setOpen(true);
  }, []);
  const closeExplorer = useCallback(() => setOpen(false), []);
  const openStays = (event: MouseEvent<Element>, id: string | null) => openExplorer({ mode: "stays", id, origin: centreOf(event.currentTarget) });

  return <StaysProvider key={destinationId} destinationId={destinationId}>
    <PlacesCompass destinationName={destinationName} center={center} photoUrl={photoUrl} photoCredit={photoCredit}
      mapboxToken={mapboxToken} language={language} onOpenExplorer={openExplorer} />
    {stayCount > 0 ? <StaysSection count={stayCount} fromKm={accommodation?.fromKm ?? null} language={language} onOpenMap={openStays} /> : null}
    {mounted ? <PlacesExplorer open={open} request={request} onClose={closeExplorer} slug={slug} destinationName={destinationName}
      center={center} photoUrl={photoUrl} photoCredit={photoCredit} mapboxToken={mapboxToken} places={places} stayCount={stayCount} language={language} /> : null}
  </StaysProvider>;
}
