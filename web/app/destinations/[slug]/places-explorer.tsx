"use client";

import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Arrow } from "../../components/tok/arrow";
import { easeOutExpo } from "../../components/tok/motion-presets";
import tok from "../../components/tok/tok.module.css";
import { stayPoints } from "../../lib/accommodations";
import { formatKm, formatKmRange, text, type Language } from "../../lib/i18n";
import type { PhotoCredit } from "../../lib/photo-credit";
import { lockPageScroll } from "../../lib/scroll-lock";
import DestinationMap from "./destination-map";
import { useDestinationPlaces } from "./destination-places-context";
import { PlaceDetail, PlaceIcon } from "./place-detail";
import { countPlaceGroups, filterPlaces, sortPlaces, type PlaceGroup, type PlaceSort } from "./place-explorer-data";
import { formatDistance, irisCircle } from "./place-format";
import { PlaceList } from "./place-list";
import { haversineKm, type LatLng } from "./places-compass-geometry";
import { StayBoard } from "./stay-board";
import { StayDetail } from "./stay-detail";
import { useStays } from "./stays-context";
import type { ExplorerMode, ExplorerRequest, MapPoint, Place } from "./types";
import { useSavedPlaces } from "./use-saved-places";
import styles from "./places-explorer.module.css";
import stayStyles from "./stays.module.css";

const DESKTOP = "(min-width: 960px)";
const HISTORY_HASH = "#mjesta";
const easeInExpo = [0.7, 0, 0.84, 0] as const;

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const desktopSnapshot = () => window.matchMedia(DESKTOP).matches;
const circle = (x: number, y: number, radius: number) => `circle(${radius}px at ${x}px ${y}px)`;
/** The chosen one stays on the map even when the filters hide it from the list. */
const withChosen = <Item extends { id: string }>(items: readonly Item[], chosen: Item | null) =>
  (chosen && !items.some(({ id }) => id === chosen.id) ? [...items, chosen] : items);
const ownsHistoryEntry = () => (window.history.state as { placesExplorer?: unknown } | null)?.placesExplorer === true;

type Props = {
  open: boolean;
  request: ExplorerRequest | null;
  onClose(): void;
  slug: string;
  destinationName: string;
  center: LatLng | null;
  photoUrl: string | null;
  photoCredit: PhotoCredit | null;
  mapboxToken: string | null;
  places: readonly Place[];
  /** How many places to stay the destination has; without any there is only the list of places. */
  stayCount: number;
  language: Language;
};

export function PlacesExplorer({ open, request, onClose, slug, destinationName, center, photoUrl, photoCredit, mapboxToken, places, stayCount, language }: Props) {
  const { explorer: labels, stays: stayLabels } = text[language].destinationPage;
  const categories = text[language].destinationExtras.categories;
  const { status, reload } = useDestinationPlaces();
  const reduce = useReducedMotion() ?? false;
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const phase = useRef<"closed" | "open" | "closing">("closed");
  const historyEntry = useRef(false);
  const onCloseRef = useRef(onClose);
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const isDesktop = useSyncExternalStore(subscribeDesktop, desktopSnapshot, () => true);
  const saved = useSavedPlaces(slug, language);
  const { all: allStays, shown: shownStays } = useStays();

  const [mode, setMode] = useState<ExplorerMode>("places");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [group, setGroup] = useState<PlaceGroup>("all");
  const [sort, setSort] = useState<PlaceSort>("distance");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "detail">("list");
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [returnRow, setReturnRow] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [panelRight, setPanelRight] = useState(0);

  // Every open starts from what was clicked: one object opens its details, the
  // general button opens the list. The page already lists the accommodation, so
  // on a phone it opens on the map. Adjusted while rendering, not in an effect.
  const [seenRequest, setSeenRequest] = useState<ExplorerRequest | null>(null);
  if (request !== seenRequest) {
    setSeenRequest(request);
    setHoveredId(null);
    setReturnRow(null);
    const onMap = request?.mode === "stays" && !isDesktop;
    setMode(request?.mode ?? "places");
    setMobileView(onMap ? "map" : "list");
    setSelectedId(request?.id ?? null);
    setView(request?.id && !onMap ? "detail" : "list");
    if (request?.mode === "places" && request.id) {
      setQuery("");
      setGroup("all");
    }
  }

  const counts = useMemo(() => countPlaceGroups(places), [places]);
  const visible = useMemo(() => sortPlaces(filterPlaces(places, group, deferredQuery), language, sort), [deferredQuery, group, language, places, sort]);
  const inStays = mode === "stays";
  const place = inStays ? null : places.find(({ id }) => id === selectedId) ?? null;
  const stay = inStays ? allStays.find(({ id }) => id === selectedId) ?? null : null;
  const selected = place ?? stay;
  const showDetail = view === "detail" && selected !== null;
  const mapPoints = useMemo<readonly MapPoint[]>(() => (inStays
    ? stayPoints(withChosen(shownStays, stay), (km) => stayLabels.from(formatKm(km, language)))
    : withChosen(visible, place)), [inStays, language, place, shownStays, stay, stayLabels, visible]);
  const distanceOf = useCallback((place: Place) => formatDistance(place.distanceKm ?? (center ? haversineKm(center, place) : null), language), [center, language]);
  const mapShown = !isDesktop && mobileView === "map" && !showDetail;
  const card = !mapShown ? null
    : place ? { ...place, kind: categories[place.category as keyof typeof categories] ?? place.category, side: distanceOf(place) }
    : stay ? { ...stay, category: "accommodation", kind: stayLabels.types[stay.type] ?? stay.type, side: formatKmRange({ min: stay.pricePerNight.minKm, max: stay.pricePerNight.maxKm }, language) }
    : null;

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  const beginClose = useCallback(() => {
    if (phase.current !== "open") return;
    phase.current = "closing";
    setClosing(true);
  }, []);

  // Closing through the UI goes back through our own history entry, so the back
  // button and the close button end in the same place.
  const requestClose = useCallback(() => {
    if (phase.current !== "open") return;
    if (!ownsHistoryEntry()) {
      beginClose();
      return;
    }
    historyEntry.current = false;
    window.history.back();
    // popstate closes the explorer; this only covers a browser that ignores back().
    window.setTimeout(beginClose, 400);
  }, [beginClose]);

  const finish = useCallback(() => {
    if (phase.current === "closed") return;
    phase.current = "closed";
    if (dialogRef.current?.open) dialogRef.current.close();
    setClosing(false);
    setHoveredId(null);
    onCloseRef.current();
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    }
    phase.current = "open";
    const unlockScroll = lockPageScroll(document.documentElement, window.innerWidth);
    if (!historyEntry.current) {
      window.history.pushState({ placesExplorer: true }, "", HISTORY_HASH);
      historyEntry.current = true;
    }
    // Back while open: the entry is already gone, so close without touching history.
    const onPopState = () => {
      historyEntry.current = false;
      beginClose();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      unlockScroll();
    };
  }, [beginClose, open]);

  // Iris in from the clicked element, then land focus on the object, the search or the switch.
  useEffect(() => {
    const surface = scope.current;
    const dialog = dialogRef.current;
    if (!open || !surface || !dialog) return;
    const { x, y, radius } = irisCircle(request?.origin ?? null, window.innerWidth, window.innerHeight);
    const controls = reduce
      ? animate(surface, { opacity: [0, 1] }, { duration: 0.18 })
      : animate(surface, { clipPath: [circle(x, y, 0), circle(x, y, radius)] }, { duration: 0.65, ease: easeOutExpo });
    let stopped = false;
    void controls.then(() => {
      if (stopped) return;
      // Fully open: drop the clip so a resized window is never cut off.
      if (reduce) surface.style.opacity = "1";
      else surface.style.clipPath = "none";
    });
    const frame = requestAnimationFrame(() => {
      const chosen = request?.id ? dialog.querySelector<HTMLElement>("[data-detail-heading]") : null;
      const start = request?.mode === "stays" ? dialog.querySelector<HTMLElement>("[data-opening-focus]") : searchRef.current;
      (chosen ?? start)?.focus({ preventScroll: true });
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      controls.stop();
    };
  }, [animate, open, reduce, request, scope]);

  // Iris out to the same point, then hand focus back to what opened the explorer.
  useEffect(() => {
    const surface = scope.current;
    if (!closing || !surface) return;
    const { x, y, radius } = irisCircle(request?.origin ?? null, window.innerWidth, window.innerHeight);
    const controls = reduce
      ? animate(surface, { opacity: 0 }, { duration: 0.18 })
      : animate(surface, { clipPath: [circle(x, y, radius), circle(x, y, 0)] }, { duration: 0.38, ease: easeInExpo });
    let stopped = false;
    void controls.then(() => {
      if (stopped) return;
      if (reduce) surface.style.opacity = "0";
      else surface.style.clipPath = circle(x, y, 0);
      finish();
    });
    return () => {
      stopped = true;
      controls.stop();
    };
  }, [animate, closing, finish, reduce, request, scope]);

  // The floating panel covers the left of the map on desktop; the map keeps
  // places clear of it.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !isDesktop) return;
    const observer = new ResizeObserver(() => setPanelRight(Math.round(panel.getBoundingClientRect().right)));
    observer.observe(panel);
    return () => observer.disconnect();
  }, [isDesktop]);

  function switchMode(next: ExplorerMode) {
    if (next === mode) return;
    setMode(next);
    setHoveredId(null);
    setReturnRow(null);
    setSelectedId(null);
    setView("list");
  }

  function openDetail(id: string) {
    setHoveredId(null);
    setReturnRow(null);
    setSelectedId(id);
    setView("detail");
  }

  function backToList() {
    setHoveredId(null);
    setView("list");
    // On the phone map the card for the place comes back; elsewhere the list does.
    if (!isDesktop && mobileView === "map") return;
    setReturnRow(selectedId);
    setSelectedId(null);
  }

  const selectFromMap = useCallback((id: string | null) => {
    setHoveredId(null);
    setSelectedId(id);
    if (isDesktop) setView(id ? "detail" : "list");
  }, [isDesktop]);

  const slide = (direction: 1 | -1) => ({
    initial: { opacity: 0, x: reduce ? 0 : 24 * direction },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: reduce ? 0 : 24 * direction },
    transition: { duration: reduce ? 0.12 : 0.22, ease: easeOutExpo },
  });

  return <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); requestClose(); }}
    onClose={() => { if (phase.current !== "closed") requestClose(); }}>
    <div ref={scope} className={styles.surface} data-layout={isDesktop ? "desktop" : "mobile"}
      data-view={mapShown ? "map" : "list"} data-card={card ? "" : undefined}>
      <div className={styles.mapLayer} inert={!isDesktop && !mapShown}>
        <DestinationMap token={mapboxToken} center={center} destinationName={destinationName} lensPhotoUrl={photoUrl} lensCredit={photoCredit}
          places={mapPoints} selectedPlaceId={selected?.id ?? null} hoveredPlaceId={hoveredId}
          onSelectPlace={selectFromMap} onHoverPlace={setHoveredId}
          panelInset={isDesktop && open ? panelRight : 0} active={open} language={language} />
      </div>

      <section ref={panelRef} className={styles.panel} aria-labelledby={titleId} data-hidden={mapShown || undefined} inert={mapShown}>
        <header className={styles.panelHead}>
          <div>
            <h2 id={titleId} className={styles.panelTitle}>{stayCount > 0 ? destinationName : labels.title}</h2>
            {stayCount > 0 ? null : <p className={styles.panelPlace}>{destinationName}</p>}
          </div>
          <button type="button" className={styles.close} aria-label={labels.close} title={labels.close} onClick={requestClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        {stayCount > 0 ? <div className={styles.modes} role="group" aria-label={stayLabels.view}>
          {(["places", "stays"] as const).map((item) => (
            <button key={item} type="button" className={styles.modeOption} aria-pressed={mode === item} data-opening-focus={mode === item && !mapShown ? "" : undefined}
              onClick={() => switchMode(item)}>{item === "places" ? labels.title : stayLabels.name}</button>
          ))}
        </div> : null}
        <div className={styles.panelBody}>
          <AnimatePresence mode="wait" initial={false}>
            {showDetail && place ? <motion.div key={`detail-${place.id}`} className={styles.view} {...slide(1)}>
              <PlaceDetail place={place} distance={distanceOf(place)} language={language}
                saved={saved.savedIds.has(place.id)} savePending={saved.pendingId === place.id}
                saveDisabled={saved.checking || saved.pendingId !== null} saveMessage={saved.message}
                onToggleSave={() => void saved.toggle(place.id)} onBack={backToList} />
            </motion.div> : showDetail && stay ? <motion.div key={`detail-${stay.id}`} className={styles.view} {...slide(1)}>
              <StayDetail stay={stay} language={language} onBack={backToList} />
            </motion.div> : inStays ? <motion.div key="stays" className={styles.view} {...slide(-1)}>
              <div className={stayStyles.panel}>
                <StayBoard language={language} needed expected={stayCount} onPick={openDetail} hoveredId={hoveredId} onHover={setHoveredId} focusId={returnRow} />
              </div>
            </motion.div> : <motion.div key="list" className={styles.view} {...slide(-1)}>
              <PlaceList language={language} places={visible} total={places.length} counts={counts} distanceOf={distanceOf}
                query={query} onQuery={setQuery} group={group} onGroup={setGroup} sort={sort} onSort={setSort}
                hoveredId={hoveredId} onHover={setHoveredId} onOpen={openDetail} focusId={returnRow}
                status={status} onRetry={reload} showAttribution={places.some((place) => place.metadata?.source === "osm")} searchRef={searchRef} />
            </motion.div>}
          </AnimatePresence>
        </div>
      </section>

      {mapShown ? <button type="button" className={styles.floatingClose} data-opening-focus="" aria-label={labels.close} title={labels.close} onClick={requestClose}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button> : null}

      <AnimatePresence>
        {card ? <motion.div key={card.id} className={styles.card}
          initial={{ opacity: 0, y: reduce ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduce ? 0 : 16 }}
          transition={{ duration: reduce ? 0.12 : 0.28, ease: easeOutExpo }}>
          <span className={styles.rowIcon}><PlaceIcon category={card.category} /></span>
          <span className={styles.rowText}>
            <span className={styles.rowName}>{card.name}</span>
            <span className={styles.rowCategory}>{card.kind}</span>
          </span>
          {card.side ? <span className={styles.rowDistance}>{card.side}</span> : null}
          <div className={styles.cardAction}>
            <button type="button" className={`${tok.primary} ${tok.small}`} onClick={() => setView("detail")}>
              <span className={tok.buttonLabel}>{labels.details}</span>
              <span className={tok.buttonIcon}><Arrow size={15} /></span>
            </button>
          </div>
        </motion.div> : null}
      </AnimatePresence>

      {!isDesktop && !showDetail ? <div className={styles.viewToggle}>
        <button type="button" className={`${tok.primary} ${tok.small}`} onClick={() => setMobileView((current) => (current === "list" ? "map" : "list"))}>
          <span className={tok.buttonLabel}>{mobileView === "list" ? labels.showMap : labels.showList}</span>
          <span className={tok.buttonIcon}>
            {mobileView === "list"
              ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2Z M9 4v14m6-12v14" /></svg>
              : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>}
          </span>
        </button>
      </div> : null}
    </div>
  </dialog>;
}
