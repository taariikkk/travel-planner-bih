"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type MouseEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticLink } from "../components/tok/magnetic-link";
import { TripArch } from "../components/trips/trip-arch";
import type { SavedPlace, TripDestination, TripDetails } from "../lib/api";
import { isSavedSpot, isSavedTown, savedCloseBy, savedFeature, savedLists, type SavedSpot, type SavedTown } from "../lib/dashboard";
import { formatDestinationType, formatLocation, formatPlaceCategory, text } from "../lib/i18n";
import { creditedPhoto } from "../lib/photo-credit";
import page from "./dashboard.module.css";
import { HeartButton } from "./heart-button";
import { type MapPlace, PlacesMap } from "./places-map";
import { SavedFeature } from "./saved-feature";
import styles from "./saved-section.module.css";

type Props = {
  saved: readonly SavedPlace[];
  trip: TripDetails | null;
  /** The savings that are on their way off the list. */
  leaving: readonly string[];
  onPlan(town: SavedTown): void;
  onAddToDay(spot: SavedSpot): void;
  onRemove(saved: SavedPlace): void;
};

const photoOf = ({ imageUrl, imageAttribution }: TripDestination) => creditedPhoto(imageUrl, imageAttribution);

function mapPlaces(saved: readonly SavedPlace[]): MapPlace[] {
  return saved.flatMap((one) => {
    const place = isSavedSpot(one) ? one.place : isSavedTown(one) ? one.destination : null;
    return place ? [{ id: one.id, name: place.name, latitude: place.latitude, longitude: place.longitude, major: !isSavedSpot(one) }] : [];
  });
}

/** Where the traveller still wants to go: one destination behind an arch, the others below it, and all of it on the map. */
export function SavedSection({ saved, trip, leaving, onPlan, onAddToDay, onRemove }: Props) {
  const language = useLanguage();
  const labels = text[language].dashboard.saved;
  const [all, setAll] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [failed, setFailed] = useState<readonly string[]>([]);
  const title = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);

  const shownPhoto = (destination: TripDestination) => {
    const photo = photoOf(destination);
    return photo && !failed.includes(photo.src) ? photo : null;
  };
  const feature = savedFeature(saved, trip, (destination) => shownPhoto(destination) !== null);
  const photo = feature && shownPhoto(feature.destination);
  const { towns, places, hidden } = savedLists(saved, feature, all);
  const pins = useMemo(() => mapPlaces(saved), [saved]);

  /** Where the focus goes when the row that has it leaves the page. */
  const heir = useRef<{ id: string; element: HTMLElement | null } | null>(null);
  useEffect(() => {
    const next = heir.current;
    if (!next || saved.some(({ id }) => id === next.id)) return;
    heir.current = null;
    const focused = document.activeElement;
    if (focused === document.body || focused?.closest(`[data-saved="${next.id}"]`)) (next.element?.isConnected ? next.element : title.current)?.focus({ preventScroll: true });
  }, [saved]);

  function remove(one: SavedPlace, event: MouseEvent<HTMLButtonElement>) {
    const row = event.currentTarget.closest("li");
    const beside = row?.nextElementSibling ?? row?.previousElementSibling;
    heir.current = { id: one.id, element: beside?.querySelector<HTMLElement>("button:last-of-type") ?? null };
    onRemove(one);
  }

  /** The button goes away, so the focus goes to the first of those that came. */
  const revealed = useRef<string | null>(null);
  function showAll() {
    const before = new Set([...towns, ...places].map(({ id }) => id));
    const next = savedLists(saved, feature, true);
    revealed.current = [...next.towns, ...next.places].find(({ id }) => !before.has(id))?.id ?? null;
    setAll(true);
  }
  useEffect(() => {
    if (!revealed.current) return;
    section.current?.querySelector<HTMLElement>(`[data-saved="${revealed.current}"] button`)?.focus({ preventScroll: true });
    revealed.current = null;
  }, [all]);

  if (saved.length === 0) {
    return (
      <section id="saved" className={styles.low} aria-labelledby="saved-title">
        <h2 id="saved-title" ref={title} tabIndex={-1}>{labels.title}</h2>
        <p className={styles.empty}>{labels.empty}</p>
        <MagneticLink href="/explore" variant="ghost">{labels.explore}</MagneticLink>
      </section>
    );
  }

  const row = (one: SavedPlace) => ({ saved: one, active: active === one.id, leaving: leaving.includes(one.id), onActive: setActive });
  const heart = (one: SavedPlace, name: string) => <HeartButton name={name} busy={leaving.includes(one.id)} onClick={(event) => remove(one, event)} />;

  return (
    <section ref={section} aria-labelledby="saved-title">
      {feature && photo && (
        <SavedFeature
          key={feature.id} saved={feature} photo={photo} closeBy={savedCloseBy(saved, feature)} leaving={leaving.includes(feature.id)}
          onPlan={() => onPlan(feature)} onRemove={(event) => remove(feature, event)} onUnavailable={() => setFailed((current) => [...current, photo.src])}
        />
      )}
      <div id="saved" className={styles.low} data-after-photo={feature ? "" : undefined}>
        <h2 id="saved-title" ref={title} tabIndex={-1}>{labels.title}</h2>
        <div className={styles.grid}>
          <div className={styles.lists}>
            {towns.length > 0 && (
              <ul className={styles.towns}>
                <AnimatePresence initial={false}>
                  {towns.map((one) => (
                    <Row key={one.id} {...row(one)}>
                      <TripArch destination={one.destination} sizes="(min-width: 960px) 340px, 72vw" />
                      <span className={styles.name}><b>{one.destination.name}</b><small>{formatDestinationType(one.destination.type, language)}, {formatLocation(one.destination.region, language)}</small></span>
                      <span className={styles.actions}>
                        <button type="button" className={page.link} aria-haspopup="dialog" aria-label={labels.planTripLabel(one.destination.name)} onClick={() => onPlan(one)}>{labels.planTrip}</button>
                        {heart(one, one.destination.name)}
                      </span>
                    </Row>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {places.length > 0 && (
              <ul className={styles.places}>
                <AnimatePresence initial={false}>
                  {places.map((one) => (
                    <Row key={one.id} {...row(one)}>
                      <span className={styles.name}><b>{one.place.name}</b><small>{[formatPlaceCategory(one.place.category, language), one.destination?.name].filter(Boolean).join(", ")}</small></span>
                      <span className={styles.actions}>
                        <button type="button" className={page.link} aria-haspopup="dialog" aria-label={labels.addToDayLabel(one.place.name)} onClick={() => onAddToDay(one)}>{labels.addToDay}</button>
                        {heart(one, one.place.name)}
                      </span>
                    </Row>
                  ))}
                </AnimatePresence>
              </ul>
            )}
            {hidden > 0 && <button type="button" className={`${page.link} ${styles.all}`} onClick={showAll}>{labels.showAll(saved.length)}</button>}
          </div>
          <div className={styles.atlas}><PlacesMap places={pins} activeId={active} onActive={setActive} /></div>
        </div>
      </div>
    </section>
  );
}

type RowProps = { saved: SavedPlace; active: boolean; leaving: boolean; onActive(id: string | null): void; children: ReactNode };

/** One saving. It lights up together with its pin, under the mouse and with the focus. */
function Row({ saved: { id }, active, leaving, onActive, children }: RowProps) {
  const still = useReducedMotion() ?? false;
  const onMouse = (next: string | null) => (event: PointerEvent) => { if (event.pointerType === "mouse") onActive(next); };
  return (
    <motion.li
      data-saved={id} data-active={active || undefined} data-leaving={leaving || undefined}
      onPointerEnter={onMouse(id)} onPointerLeave={onMouse(null)} onFocus={() => onActive(id)} onBlur={() => onActive(null)}
      exit={{ opacity: 0, x: still ? 0 : 24, transition: { duration: still ? 0 : 0.2, ease: "easeIn" } }}
    >
      {children}
    </motion.li>
  );
}
