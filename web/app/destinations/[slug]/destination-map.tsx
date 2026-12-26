"use client";

import { motion, useReducedMotion } from "motion/react";
import { type CSSProperties, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { GeoJSONSource, Map as MapboxMap, MapMouseEvent, SymbolLayerSpecification } from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { springSnappy } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { photoThumbnail } from "../../lib/commons-image";
import { text, type Language } from "../../lib/i18n";
import { creditHtml, type PhotoCredit } from "../../lib/photo-credit";
import { useCountdown } from "../../lib/use-countdown";
import { createClusteredPlaceSource, createPlaceFeatureCollection, getMapBoundsCoordinates } from "./destination-map-data";
import { MAP_COLORS, MAP_ICON_PATHS, mapAnimationDuration, mapFitPadding, mapFocusPadding, markerSvg, observeMapSize, selectedMapPlace, type MapIconKind } from "./map-presentation";
import { formatCountdown, getMapRecovery, MAP_BASEMAP, MAP_STYLES, mapHttpStatus, rateLimitedMode, type MapMode } from "./map-recovery";
import { getPlaceMarkerKind } from "./place-explorer-data";
import type { LatLng } from "./places-compass-geometry";
import type { MapPoint } from "./types";
import styles from "./destination-map.module.css";

const SOURCE = "destination-places";
const SELECTED = "selected-place";
const HOVER = "hovered-place";
const CLUSTERS = "place-clusters";
const MARKERS = "place-markers";
/** What a point says under its pin, such as the price of a stay. */
const LABELS = "marker-labels";
const HIT_LAYERS = [SELECTED, HOVER, MARKERS];
/** The explorer opens close in; the inline map on the page shows a little more of the town. */
const START_ZOOM = { explorer: 14, inline: 13 } as const;
const STALL_MS = 40_000;
const MODES: readonly MapMode[] = ["night", "satellite"];

export type DestinationMapProps = {
  token: string | null;
  center: LatLng | null;
  destinationName: string;
  lensPhotoUrl: string | null;
  /** Credit for the lens photo; it joins the map attribution whenever the lens shows the photo. */
  lensCredit: PhotoCredit | null;
  places: readonly MapPoint[];
  selectedPlaceId: string | null;
  hoveredPlaceId: string | null;
  onSelectPlace(id: string | null): void;
  onHoverPlace(id: string | null): void;
  panelInset: number;
  active: boolean;
  language: Language;
  /**
   * `inline` sits in the page: page scrolling never zooms or pans it (cooperative gestures),
   * and it has no night/satellite switch. Defaults to the full-screen explorer map.
   */
  variant?: "explorer" | "inline";
};

type Phase = "loading" | "ready" | "unavailable" | "stalled";
type SavedView = { latitude: number; longitude: number; center: [number, number]; zoom: number };
type Sprite = { id: string; image: HTMLImageElement };

function iconData(places: readonly MapPoint[]) {
  const data = createPlaceFeatureCollection(places);
  return { ...data, features: data.features.map(feature => ({ ...feature, properties: { ...feature.properties, icon: getPlaceMarkerKind(feature.properties.category) } })) };
}

const ICONS = {
  in: "M5 12h14M12 5v14",
  out: "M5 12h14",
  all: "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 9h6v6H9Z",
  reset: "M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0",
} as const;

export default function DestinationMap({ token, center, destinationName, lensPhotoUrl, lensCredit, places, selectedPlaceId, hoveredPlaceId, onSelectPlace, onHoverPlace, panelInset, active, language, variant = "explorer" }: DestinationMapProps) {
  const copy = text[language].destinationPage.map;
  const osmAttribution = text[language].destinationExtras.osmAttribution;
  const coordinatesEmpty = text[language].destinationExtras.mapCoordinatesEmpty;
  const reduce = useReducedMotion();
  const capsuleId = `${useId()}-mode`;
  const timerId = useId();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const sync = useRef<(() => void) | null>(null);
  const applyMode = useRef<((mode: MapMode) => void) | null>(null);
  const savedView = useRef<SavedView | null>(null);
  const latest = useRef({ places, selectedPlaceId, hoveredPlaceId, onSelectPlace, onHoverPlace, panelInset, active });
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);

  const recovery = getMapRecovery(token ?? "");
  const { mode, satelliteRetryAt, blockedUntil } = useSyncExternalStore(recovery.subscribe, recovery.state, recovery.serverState);
  const blocked = blockedUntil !== null;
  const satelliteSeconds = useCountdown(satelliteRetryAt, active);
  const blockedSeconds = useCountdown(blockedUntil, active);
  const latitude = center?.latitude ?? null;
  const longitude = center?.longitude ?? null;
  const hasCenter = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const lensSrc = lensPhotoUrl ? photoThumbnail(lensPhotoUrl, 120) ?? lensPhotoUrl : null;
  const lensAttribution = lensSrc && lensCredit ? creditHtml(text[language].destinationPage.arrival.photo, lensCredit) : null;
  const inline = variant === "inline";
  const startZoom = START_ZOOM[variant];

  useEffect(() => {
    latest.current = { places, selectedPlaceId, hoveredPlaceId, onSelectPlace, onHoverPlace, panelInset, active };
    sync.current?.();
  }, [places, selectedPlaceId, hoveredPlaceId, onSelectPlace, onHoverPlace, panelInset, active]);

  // Style changes only ever come from the recovery (`select` or a satellite 429).
  useEffect(() => { applyMode.current?.(mode); }, [mode]);

  useEffect(() => {
    const element = container.current;
    if (!token || !hasCenter || latitude === null || longitude === null || blocked || !element) return;
    let disposed = false;
    let map: MapboxMap | undefined;
    let styleMode: MapMode = "night";
    let installed = false;
    let styleLoads = 0;
    let stallTimer = 0;
    let focusedId: string | null = null;
    let shown: { places?: readonly MapPoint[]; selected?: string; hovered?: string } = {};
    let hoverFromMap: string | null = null;
    let stopObserving: (() => void) | undefined;
    const saved = savedView.current;
    const view = saved && saved.latitude === latitude && saved.longitude === longitude ? saved : null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const duration = () => mapAnimationDuration(reducedMotion.matches);

    const release = () => {
      window.clearTimeout(stallTimer);
      sync.current = null;
      applyMode.current = null;
      mapRef.current = null;
      stopObserving?.();
      stopObserving = undefined;
      if (!map) return;
      savedView.current = { latitude, longitude, center: map.getCenter().toArray() as [number, number], zoom: map.getZoom() };
      map.remove();
      map = undefined;
    };
    // Leave the current Mapbox event stack before destroying its renderer; the
    // list of places keeps working whatever happens to the map.
    const stop = (next: Phase) => {
      if (disposed) return;
      setPhase(next);
      queueMicrotask(() => { if (!disposed) release(); });
    };
    const armStall = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => stop("stalled"), STALL_MS);
    };
    armStall();

    import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (disposed) return;
      if (!mapboxgl.supported()) { stop("unavailable"); return; }
      // Read the mode now: it may have changed while GL JS was loading.
      styleMode = recovery.state().mode;
      const created = new mapboxgl.Map({
        container: element,
        accessToken: token,
        style: MAP_STYLES[styleMode],
        config: { basemap: MAP_BASEMAP[styleMode] },
        projection: "mercator",
        center: view?.center ?? [longitude, latitude],
        zoom: view?.zoom ?? startZoom,
        pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
        cooperativeGestures: inline,
        attributionControl: false,
        locale: {
          "AttributionControl.ToggleAttribution": copy.attribution,
          "ScrollZoomBlocker.CtrlMessage": copy.ctrlScroll,
          "ScrollZoomBlocker.CmdMessage": copy.cmdScroll,
          "TouchPanBlocker.Message": copy.twoFingers,
        },
      });
      map = created;
      mapRef.current = created;
      created.touchZoomRotate.disableRotation();
      created.keyboard.disableRotation();
      created.addControl(new mapboxgl.AttributionControl({ compact: true, customAttribution: lensAttribution ?? undefined }), "bottom-right");
      created.addControl(new mapboxgl.ScaleControl({ maxWidth: 100, unit: "metric" }), "bottom-left");
      stopObserving = observeMapSize(element, () => { if (!disposed) created.resize(); });

      // The destination is a small photo lens with a jade ring, as in the compass.
      const lens = document.createElement("div");
      lens.className = styles.lens;
      lens.setAttribute("role", "img");
      lens.setAttribute("aria-label", destinationName);
      if (lensSrc) {
        const photo = document.createElement("img");
        photo.src = lensSrc;
        photo.alt = "";
        photo.decoding = "async";
        photo.addEventListener("error", () => photo.remove(), { once: true });
        lens.append(photo);
      }
      new mapboxgl.Marker({ element: lens, anchor: "center" }).setLngLat([longitude, latitude]).addTo(created);

      // A small fixed sprite set scales to thousands of GeoJSON points; decode it once
      // and add it again after every style change.
      const sprites: Promise<Sprite[]> = Promise.all((Object.keys(MAP_ICON_PATHS) as MapIconKind[]).flatMap(kind => [false, true].map(async selected => {
        const image = new Image(80, 88);
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markerSvg(kind, selected))}`;
        await image.decode();
        return { id: `${kind}${selected ? "-selected" : ""}`, image };
      })));

      const setSingle = (id: string, place?: MapPoint) => {
        (created.getSource(id) as GeoJSONSource | undefined)?.setData(iconData(place ? [place] : []));
      };

      const syncNow = () => {
        if (disposed || !map || !installed) return;
        const current = latest.current;
        const selected = selectedMapPlace(current.places, current.selectedPlaceId);
        const hovered = current.hoveredPlaceId === current.selectedPlaceId ? undefined : selectedMapPlace(current.places, current.hoveredPlaceId);
        if (shown.places !== current.places) (created.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(iconData(current.places));
        if (shown.places !== current.places || shown.selected !== selected?.id) setSingle(SELECTED, selected);
        if (shown.places !== current.places || shown.hovered !== hovered?.id) setSingle(HOVER, hovered);
        if (shown.selected !== selected?.id || shown.hovered !== hovered?.id || shown.places !== current.places) {
          // The selected and hovered points have their own sources, so they stay
          // visible on top of clusters; hide their copies in the main layer.
          created.setFilter(MARKERS, ["all", ["!", ["has", "point_count"]], ["!=", ["get", "id"], selected?.id ?? ""], ["!=", ["get", "id"], hovered?.id ?? ""]]);
          // The selected point says it beside its name.
          created.setFilter(LABELS, ["all", ["has", "label"], ["!=", ["get", "id"], selected?.id ?? ""]]);
        }
        shown = { places: current.places, selected: selected?.id, hovered: hovered?.id };
        if (!current.active) {
          focusedId = null;
          return;
        }
        if (current.selectedPlaceId === focusedId) return;
        focusedId = current.selectedPlaceId;
        if (selected) created.easeTo({ center: [selected.longitude, selected.latitude], zoom: Math.max(created.getZoom(), 15), padding: mapFocusPadding(current.panelInset), retainPadding: false, duration: duration() });
      };

      const install = (images: Sprite[]) => {
        for (const { id, image } of images) if (!created.hasImage(id)) created.addImage(id, image, { pixelRatio: 2 });
        created.addSource(SOURCE, { ...createClusteredPlaceSource([]), attribution: `<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">${osmAttribution}</a>` });
        for (const id of [SELECTED, HOVER]) created.addSource(id, { type: "geojson", data: iconData([]) });
        // Standard's night lighting dims custom layers; emissive strength keeps the Tok colours exact.
        created.addLayer({ id: CLUSTERS, type: "circle", source: SOURCE, filter: ["has", "point_count"], paint: {
          "circle-color": MAP_COLORS.raised, "circle-stroke-color": MAP_COLORS.jade, "circle-stroke-width": 1.5,
          "circle-radius": ["step", ["get", "point_count"], 18, 10, 22, 30, 27], "circle-emissive-strength": 1,
        } });
        created.addLayer({ id: "cluster-count", type: "symbol", source: SOURCE, filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Inter Medium"], "text-size": 13, "text-allow-overlap": true },
          paint: { "text-color": MAP_COLORS.limestone, "text-emissive-strength": 1 } });
        const markerLayout: SymbolLayerSpecification["layout"] = { "icon-image": ["get", "icon"], "icon-anchor": "bottom", "icon-size": 0.8, "icon-allow-overlap": true, "icon-ignore-placement": true };
        created.addLayer({ id: MARKERS, type: "symbol", source: SOURCE, filter: ["!", ["has", "point_count"]], layout: markerLayout, paint: { "icon-emissive-strength": 1 } });
        created.addLayer({ id: LABELS, type: "symbol", source: SOURCE, filter: ["has", "label"],
          layout: { "text-field": ["get", "label"], "text-font": ["Inter Medium"], "text-size": 12, "text-anchor": "top", "text-offset": [0, 0.2], "text-padding": 4 },
          paint: { "text-color": MAP_COLORS.limestone, "text-halo-color": MAP_COLORS.night, "text-halo-width": 1.5, "text-emissive-strength": 1 } });
        created.addLayer({ id: HOVER, type: "symbol", source: HOVER, layout: { ...markerLayout, "icon-size": 0.95 }, paint: { "icon-emissive-strength": 1 } });
        created.addLayer({ id: SELECTED, type: "symbol", source: SELECTED, layout: { ...markerLayout, "icon-image": ["concat", ["get", "icon"], "-selected"], "icon-size": 1 }, paint: { "icon-emissive-strength": 1 } });
        created.addLayer({ id: "selected-label", type: "symbol", source: SELECTED,
          layout: { "text-field": ["case", ["has", "label"], ["concat", ["get", "name"], "\n", ["get", "label"]], ["get", "name"]], "text-font": ["Inter Medium"], "text-size": 13, "text-max-width": 12, "text-variable-anchor": ["left", "right", "top"], "text-radial-offset": 2.2, "text-padding": 6, "text-allow-overlap": true },
          paint: { "text-color": MAP_COLORS.limestone, "text-halo-color": MAP_COLORS.night, "text-halo-width": 1.5, "text-emissive-strength": 1 } });
        installed = true;
        shown = {};
        window.clearTimeout(stallTimer);
        syncNow();
        setPhase("ready");
      };

      created.on("style.load", () => {
        const load = ++styleLoads;
        installed = false;
        sprites.then(images => {
          if (disposed || !map || load !== styleLoads) return;
          install(images);
        }).catch(() => stop("unavailable"));
      });

      const hitPlace = (event: MapMouseEvent) => {
        if (!installed) return undefined;
        const feature = created.queryRenderedFeatures(event.point, { layers: HIT_LAYERS })[0]?.toJSON();
        return selectedMapPlace(latest.current.places, String(feature?.properties?.id ?? ""));
      };
      created.on("mousemove", event => {
        if (!installed) return;
        const place = hitPlace(event);
        const overCluster = !place && created.queryRenderedFeatures(event.point, { layers: [CLUSTERS] }).length > 0;
        created.getCanvas().style.cursor = place || overCluster ? "pointer" : "";
        const id = place?.id ?? null;
        if (id === hoverFromMap) return;
        hoverFromMap = id;
        latest.current.onHoverPlace(id);
      });
      created.getCanvas().addEventListener("mouseleave", () => {
        if (hoverFromMap === null) return;
        hoverFromMap = null;
        latest.current.onHoverPlace(null);
      });
      created.on("click", event => {
        if (!installed) return;
        const place = hitPlace(event);
        if (place) {
          latest.current.onSelectPlace(place.id);
          return;
        }
        const cluster = created.queryRenderedFeatures(event.point, { layers: [CLUSTERS] })[0]?.toJSON();
        const clusterId = Number(cluster?.properties?.cluster_id);
        if (cluster && Number.isFinite(clusterId) && cluster.geometry.type === "Point") {
          const target = cluster.geometry.coordinates as [number, number];
          (created.getSource(SOURCE) as GeoJSONSource).getClusterExpansionZoom(clusterId, (error, zoom) => {
            if (!disposed && map && !error && zoom != null) created.easeTo({ center: target, zoom, duration: duration() });
          });
          return;
        }
        if (latest.current.selectedPlaceId !== null) latest.current.onSelectPlace(null);
      });
      created.on("error", event => {
        if (disposed) return;
        const status = mapHttpStatus(event.error);
        if (status === 429) recovery.rateLimited(rateLimitedMode(event.error, styleMode));
        else if (status === 401 || status === 403) stop("unavailable");
        // Isolated missing tiles are recoverable; the stall timer handles a style
        // that never loads instead of hiding an otherwise usable map.
      });

      sync.current = syncNow;
      applyMode.current = (next: MapMode) => {
        if (disposed || !map || next === styleMode) return;
        styleMode = next;
        installed = false;
        hoverFromMap = null;
        armStall();
        // The font options are GL JS's own defaults (this map never changes them);
        // the d.ts marks them as required.
        created.setStyle(MAP_STYLES[next], { config: { basemap: MAP_BASEMAP[next] }, localFontFamily: null, localIdeographFontFamily: "sans-serif" });
      };
    }).catch(() => stop("stalled"));

    return () => {
      disposed = true;
      release();
    };
  }, [attempt, blocked, copy.attribution, copy.cmdScroll, copy.ctrlScroll, copy.twoFingers, destinationName, hasCenter, inline, latitude, lensAttribution, lensSrc, longitude, osmAttribution, recovery, startZoom, token]);

  function move(action: "in" | "out" | "all" | "reset") {
    const map = mapRef.current;
    if (!map || phase !== "ready" || latitude === null || longitude === null) return;
    const duration = mapAnimationDuration(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (action === "in") map.zoomIn({ duration });
    else if (action === "out") map.zoomOut({ duration });
    else if (action === "reset") map.easeTo({ center: [longitude, latitude], zoom: startZoom, padding: mapFocusPadding(panelInset), retainPadding: false, duration });
    else {
      const bounds: [[number, number], [number, number]] = [[longitude, latitude], [longitude, latitude]];
      for (const [lng, lat] of getMapBoundsCoordinates({ latitude, longitude }, places)) {
        bounds[0][0] = Math.min(bounds[0][0], lng);
        bounds[0][1] = Math.min(bounds[0][1], lat);
        bounds[1][0] = Math.max(bounds[1][0], lng);
        bounds[1][1] = Math.max(bounds[1][1], lat);
      }
      const box = map.getContainer();
      map.fitBounds(bounds, { maxZoom: 15, padding: mapFitPadding(box.clientWidth, box.clientHeight, panelInset), retainPadding: false, duration });
    }
  }

  function retryLoad() {
    if (blocked && !recovery.retry()) return;
    setPhase("loading");
    setAttempt(value => value + 1);
  }

  const message = !hasCenter ? coordinatesEmpty
    : !token || phase === "unavailable" ? copy.unavailable
    : phase === "stalled" ? copy.stalled
    : null;
  const showOverlay = blocked || message !== null;
  const ready = phase === "ready" && !showOverlay;
  const satelliteCooling = satelliteSeconds > 0;
  const inset = Number.isFinite(panelInset) && panelInset > 0 ? panelInset : 0;

  return <div className={styles.root} data-ready={ready || undefined} style={{ "--map-panel-inset": `${inset}px` } as CSSProperties}>
    <div ref={container} className={styles.canvas} role="region" aria-label={copy.region(destinationName)} />

    {phase === "loading" && !showOverlay ? <div className={styles.loading} role="status">
      <span className={tok.ring} aria-hidden="true" />
      <span className={tok.visuallyHidden}>{copy.loading}</span>
    </div> : null}

    {showOverlay ? <div className={styles.overlay}>
      <div className={styles.overlayCard}>
        <svg className={styles.overlayIcon} viewBox="0 0 24 24" aria-hidden="true"><path d={MAP_ICON_PATHS.other} /></svg>
        {blocked
          // A countdown is a timer: it is not announced on every tick.
          ? <p className={styles.overlayText} role="timer">{copy.busy(formatCountdown(blockedSeconds * 1000))}</p>
          : <p className={styles.overlayText} role="status">{message}</p>}
        {(blocked && blockedSeconds === 0) || (!blocked && phase === "stalled" && hasCenter && token)
          ? <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={retryLoad}><span className={tok.buttonLabel}>{copy.retry}</span></button>
          : null}
      </div>
    </div> : null}

    {!showOverlay && !inline ? <div className={styles.modeBar}>
      <div className={styles.modes} role="radiogroup" aria-label={copy.mode} onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const next: MapMode = mode === "night" ? "satellite" : "night";
        if (recovery.select(next) === next) event.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus();
      }}>
        {MODES.map(option => {
          const checked = mode === option;
          const cooling = option === "satellite" && satelliteCooling;
          return <button key={option} type="button" role="radio" data-mode={option} aria-checked={checked} tabIndex={checked ? 0 : -1}
            aria-disabled={cooling || undefined} aria-describedby={cooling ? timerId : undefined} className={styles.mode}
            onClick={() => { recovery.select(option); }}>
            {checked ? <motion.span layoutId={capsuleId} className={styles.modeCapsule} transition={reduce ? { duration: 0 } : springSnappy} /> : null}
            <span className={styles.modeLabel}>{option === "night" ? copy.night : copy.satellite}</span>
          </button>;
        })}
      </div>
      {satelliteCooling ? <p id={timerId} className={styles.modeNote} role="timer">{copy.satelliteAgain(formatCountdown(satelliteSeconds * 1000))}</p> : null}
    </div> : null}

    {ready ? <div className={styles.controls} role="group" aria-label={copy.controls}>
      {([["in", copy.zoomIn], ["out", copy.zoomOut], ["all", copy.showAll], ["reset", copy.reset]] as const).map(([action, label]) => (
        <button key={action} type="button" className={styles.control} aria-label={label} title={label} onClick={() => move(action)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[action]} /></svg>
        </button>
      ))}
    </div> : null}
  </div>;
}
