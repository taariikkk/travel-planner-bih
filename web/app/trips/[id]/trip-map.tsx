"use client";

import type { GeoJSONSource, LineLayerSpecification, Map as MapboxMap } from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../components/language-provider";
import tok from "../../components/tok/tok.module.css";
import { MAP_COLORS, observeMapSize } from "../../destinations/[slug]/map-presentation";
import { formatCountdown, getMapRecovery, MAP_BASEMAP, MAP_STYLES, mapHttpStatus } from "../../destinations/[slug]/map-recovery";
import { text } from "../../lib/i18n";
import { createPinLayout, type MapFrame, type MapLayout, mapPadding, type MapStop, type PinGroup, type routeFeatures } from "../../lib/trip-map";
import { useCountdown } from "../../lib/use-countdown";
import { type Hover, hoverHandlers, useHovered } from "./hover";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./trip-map.module.css";

const ROUTE = "day-route";
const STALL_MS = 40_000;
const FLY_MS = 1100;
const ZOOM_MS = 350;
/** One press of a zoom button makes the ground 1.6 times as large. */
const ZOOM_STEP = Math.log2(1.6);

export type MapControls = { zoom(direction: 1 | -1): void; fit(): void };

type Props = {
  ref: Ref<MapControls>;
  /** Mapbox's public token. */
  token: string | null;
  /** The name of the map for a screen reader. */
  label: string;
  view: MapLayout;
  /** False while it is out of sight: it keeps what it has and asks Mapbox for nothing. */
  shown: boolean;
  stops: readonly MapStop[];
  lines: ReturnType<typeof routeFeatures>;
  /** The camera moves when `key` changes, and never by itself when only the data does. */
  frame: MapFrame & { key: string };
  focusId: string | null;
  hover: Hover;
  /** The traveller has moved the map away from `frame`. */
  moved: boolean;
  onMoved(): void;
  onPick(group: PinGroup): void;
};

type State = { phase: "loading" | "unavailable" | "stalled" } | { phase: "ready"; map: MapboxMap; pins: HTMLElement };

/** Over the whole screen there is no page to scroll, so there the wheel zooms by itself. */
const coversPage = (view: MapLayout) => view === "full" || view === "low";

function lookAt(map: MapboxMap, { bounds, maxZoom }: MapFrame, view: MapLayout, duration: number) {
  // The frame can have changed its size in this very moment, before the observer hears of it.
  map.resize();
  const { clientWidth, clientHeight } = map.getContainer();
  map.fitBounds(bounds, { padding: mapPadding(view, clientWidth, clientHeight), retainPadding: false, maxZoom, duration });
}

/** Zooms around the middle of what the card and the buttons leave free. */
function zoomBy(map: MapboxMap, view: MapLayout, direction: 1 | -1) {
  const { clientWidth, clientHeight } = map.getContainer();
  const { top, right, bottom, left } = mapPadding(view, clientWidth, clientHeight);
  const middle = map.unproject([(left + clientWidth - right) / 2, (top + clientHeight - bottom) / 2]);
  map.easeTo({ zoom: map.getZoom() + direction * ZOOM_STEP, around: middle, duration: ZOOM_MS });
}

/** The colour of a way that is hovered or chosen, else its own. */
const litOr = (colour: string) => ["case", ["boolean", ["feature-state", "lit"], false], MAP_COLORS.limestone, colour];

function addRoute(map: MapboxMap) {
  map.addSource(ROUTE, { type: "geojson", promoteId: "id", data: { type: "FeatureCollection", features: [] } });
  const layer = (id: string, kind: string | null, paint: Record<string, unknown>, layout: Record<string, unknown> = {}) => map.addLayer({
    id: `${ROUTE}-${id}`, type: "line", source: ROUTE, slot: "middle", ...(kind && { filter: ["==", ["get", "kind"], kind] }),
    layout: { "line-cap": "round", "line-join": "round", ...layout },
    // The night light of the style would dim the lines; emissive strength keeps the Tok colours exact.
    paint: { "line-emissive-strength": 1, ...paint },
  } as LineLayerSpecification);
  layer("casing", null, { "line-color": "#0b1815", "line-width": ["match", ["get", "kind"], "straight", 5, 9], "line-opacity": 0.85 });
  layer("straight", "straight", { "line-color": litOr(MAP_COLORS.stone), "line-width": 2, "line-dasharray": [3.5, 3.5] }, { "line-cap": "butt" });
  layer("walk", "walk", { "line-color": litOr(MAP_COLORS.jade), "line-width": 4.5, "line-dasharray": [0, 1.9] });
  layer("drive", "drive", { "line-color": litOr(MAP_COLORS.jade), "line-width": 4 });
}

/** The map of one day: its places as numbered pins, its hotels as beds, and the way between them. What stands over it belongs to the panel. */
export function TripMap({ ref, token, label, view, shown, stops, lines, frame, focusId, hover, moved, onMoved, onPick }: Props) {
  const language = useLanguage();
  const copy = text[language].destinationPage.map;
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ phase: "loading" });
  const [attempt, setAttempt] = useState(0);
  const recovery = getMapRecovery(token ?? "");
  const { blockedUntil } = useSyncExternalStore(recovery.subscribe, recovery.state, recovery.serverState);
  const blocked = blockedUntil !== null;
  const wait = useCountdown(blockedUntil, shown);
  const ready = state.phase === "ready" && !blocked ? state : null;
  const map = ready?.map ?? null;

  const start = useEffectEvent((element: HTMLElement) => ({
    bounds: frame.bounds,
    fitBoundsOptions: { padding: mapPadding(view, element.clientWidth, element.clientHeight), maxZoom: frame.maxZoom },
  }));
  const wheelZooms = useEffectEvent(() => coversPage(view));
  const movedByHand = useEffectEvent(() => onMoved());
  /** The map whose camera stands where it should, and in which view. A fresh one, or one that was out of sight, jumps there. */
  const placed = useRef<{ map: MapboxMap; view: MapLayout } | null>(null);
  const follow = useEffectEvent((target: MapboxMap) => {
    const flies = placed.current?.map === target && placed.current.view === view;
    lookAt(target, frame, view, flies ? FLY_MS : 0);
    placed.current = { map: target, view };
  });
  const refit = useEffectEvent((target: MapboxMap) => {
    if (placed.current?.map === target && !moved) lookAt(target, frame, view, 0);
    else target.resize();
  });

  useEffect(() => {
    const element = container.current;
    if (!token || blocked || !element) return;
    let disposed = false;
    let created: MapboxMap | undefined;
    let stopObserving: (() => void) | undefined;
    const stall = window.setTimeout(() => stop("stalled"), STALL_MS);

    function release() {
      window.clearTimeout(stall);
      stopObserving?.();
      created?.remove();
      created = undefined;
    }

    /** Mapbox reports trouble from inside its own work, so its map is only taken away after that. */
    function stop(phase: "unavailable" | "stalled") {
      if (disposed) return;
      disposed = true;
      setState({ phase });
      queueMicrotask(release);
    }

    import("mapbox-gl").then(({ default: mapboxgl }) => {
      if (disposed) return;
      if (!mapboxgl.supported()) return stop("unavailable");
      const next = created = new mapboxgl.Map({
        container: element, accessToken: token,
        style: MAP_STYLES.night, config: { basemap: MAP_BASEMAP.night }, projection: "mercator",
        ...start(element),
        pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false,
        attributionControl: false, locale: { "LogoControl.Title": "Mapbox" },
      });
      next.touchZoomRotate.disableRotation();
      next.keyboard.disableRotation();
      next.addControl(new mapboxgl.AttributionControl({ compact: false }), "bottom-right");
      stopObserving = observeMapSize(element, () => refit(next));

      next.once("style.load", () => {
        if (disposed) return;
        window.clearTimeout(stall);
        addRoute(next);
        setState({ phase: "ready", map: next, pins: next.getCanvasContainer() });
      });
      // On the page the wheel scrolls the page. A pinch on a trackpad arrives as a wheel with Ctrl.
      next.on("wheel", (event) => {
        if (!wheelZooms() && !event.originalEvent.ctrlKey && !event.originalEvent.metaKey) event.preventDefault();
      });
      next.on("movestart", (event) => { if (event.originalEvent) movedByHand(); });
      next.on("error", (event) => {
        const status = mapHttpStatus(event.error);
        if (status === 401 || status === 403) stop("unavailable");
        if (status !== 429 || disposed) return;
        recovery.rateLimited("night");
        // The pause starts only for the style that the session shows. After the satellite map of a destination that is another one.
        if (recovery.state().blockedUntil === null) stop("stalled");
      });
    }).catch(() => stop("stalled"));

    return () => {
      disposed = true;
      release();
    };
  }, [attempt, blocked, recovery, token]);

  useEffect(() => { map?.getCanvas().setAttribute("aria-label", label); }, [label, map]);

  useEffect(() => {
    if (map && shown) map.getSource<GeoJSONSource>(ROUTE)?.setData(lines);
  }, [lines, map, shown]);

  useEffect(() => {
    if (map && shown) follow(map);
    else placed.current = null;
  }, [frame.key, map, shown]);

  /** The way that is lit now. A new map starts dark, and one that was removed must not be touched. */
  const lit = useRef<{ map: MapboxMap; id: string } | null>(null);
  useEffect(() => {
    if (!map) return;
    const light = () => {
      const id = hover.get() ?? focusId;
      const before = lit.current?.map === map ? lit.current.id : null;
      if (id === before) return;
      if (before !== null) map.removeFeatureState({ source: ROUTE, id: before });
      if (id !== null) map.setFeatureState({ source: ROUTE, id }, { lit: true });
      lit.current = id === null ? null : { map, id };
    };
    light();
    return hover.subscribe(light);
  }, [focusId, hover, map]);

  useImperativeHandle(ref, () => ({
    zoom(direction) { if (map) zoomBy(map, view, direction); },
    fit() { if (map) lookAt(map, frame, view, FLY_MS); },
  }), [frame, map, view]);

  function retry() {
    if (blocked && !recovery.retry()) return;
    setState({ phase: "loading" });
    setAttempt((current) => current + 1);
  }

  const message = !token || state.phase === "unavailable" ? text[language].trips.itinerary.map.unavailable : state.phase === "stalled" ? copy.stalled : null;
  return (
    <div className={styles.root} data-ready={ready !== null || undefined}>
      <div ref={container} className={styles.canvas} />
      {ready && createPortal(<Pins map={ready.map} stops={stops} focusId={focusId} hover={hover} onPick={onPick} />, ready.pins)}
      {!ready && (
        <div className={styles.overlay}>
          {blocked
            // A countdown is a timer: it is not announced on every tick.
            ? <p role="timer">{copy.busy(formatCountdown(wait * 1000))}</p>
            : message ? <p role="status">{message}</p> : <p role="status"><span className={tok.ring} aria-hidden="true" /><span className={tok.visuallyHidden}>{copy.loading}</span></p>}
          {(blocked ? wait === 0 : token && state.phase === "stalled") && (
            <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={retry}><span className={tok.buttonLabel}>{copy.retry}</span></button>
          )}
        </div>
      )}
    </div>
  );
}

type PinsProps = Pick<Props, "stops" | "focusId" | "hover" | "onPick"> & { map: MapboxMap };

/** Buttons inside Mapbox's own layer, so a drag that starts on a pin moves the map like any other. */
function Pins({ map, stops, focusId, hover, onPick }: PinsProps) {
  const labels = text[useLanguage()].trips.itinerary.map;
  const layout = useMemo(() => createPinLayout(map, stops), [map, stops]);
  const groups = useSyncExternalStore(layout.subscribe, layout.getGroups);
  const pointed = useHovered(hover) ?? focusId;

  // A pin that goes away under a mouse that stands still never says that it was left.
  useEffect(() => () => hover.set(null), [hover, stops]);

  // After a press the choice speaks for the pin, not the stop it was pointed at by.
  function pick(group: PinGroup) {
    hover.set(null);
    onPick(group);
  }

  return groups.map((group) => {
    const members = stops.filter((stop) => group.ids.includes(stop.id));
    const [first] = members;
    const named = members.find((stop) => stop.id === pointed);
    // One hotel in the morning and in the evening is one bed, not several stops.
    const oneBed = group.label === "" && (members.length === 1 || group.samePlace);
    const label = oneBed ? labels.bed(first.name)
      : group.samePlace && !group.bed ? labels.again(group.label, first.name)
      : first.number !== null && members.length === 1 ? labels.stop(first.number, first.name) : labels.near(group.label, group.bed);
    return (
      // Known by its first stop: the pin that was pressed stays, with the focus, when its stops part.
      <button
        key={first.id} ref={(element) => (element ? layout.attach(first.id, element) : undefined)} type="button" className={styles.pin}
        data-many={(members.length > 1 && !oneBed) || undefined} data-bed={oneBed || undefined} data-on={named ? "" : undefined} aria-pressed={focusId !== null && group.ids.includes(focusId)}
        aria-label={label}
        {...hoverHandlers(hover, first.id)} onFocus={() => hover.set(first.id)} onBlur={() => hover.set(null)} onClick={() => pick(group)}
      >
        <span className={styles.number}>{group.label}{group.bed && <ItineraryIcon name="bed" size={17} />}</span>
        {named && <span className={styles.name}>{named.name}</span>}
      </button>
    );
  });
}
