"use client";

import { useCallback, useState } from "react";
import type { Language } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import { useDestinationPlaces } from "./destination-places-context";
import { PlacesCompass, type ExplorerRequest } from "./places-compass";
import type { LatLng } from "./places-compass-geometry";
import { PlacesExplorer } from "./places-explorer";

type Props = {
  slug: string;
  destinationName: string;
  center: LatLng | null;
  photoUrl: string | null;
  photoCredit: PhotoCredit | null;
  mapboxToken: string | null;
  language: Language;
};

// The places map with its compass dial is always on the page (it loads Mapbox once
// it comes near the viewport). The full-screen explorer mounts on the first open
// and then stays mounted, so it loads its own map at most once a visit.
export function PlacesSection({ slug, destinationName, center, photoUrl, photoCredit, mapboxToken, language }: Props) {
  const { places } = useDestinationPlaces();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<ExplorerRequest | null>(null);

  const openExplorer = useCallback((next: ExplorerRequest) => {
    setRequest(next);
    setMounted(true);
    setOpen(true);
  }, []);
  const closeExplorer = useCallback(() => setOpen(false), []);

  return <>
    <PlacesCompass destinationName={destinationName} center={center} photoUrl={photoUrl} photoCredit={photoCredit}
      mapboxToken={mapboxToken} language={language} onOpenExplorer={openExplorer} />
    {mounted ? <PlacesExplorer open={open} request={request} onClose={closeExplorer} slug={slug} destinationName={destinationName}
      center={center} photoUrl={photoUrl} photoCredit={photoCredit} mapboxToken={mapboxToken} places={places} language={language} /> : null}
  </>;
}
