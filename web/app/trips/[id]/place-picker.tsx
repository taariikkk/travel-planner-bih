"use client";

import { type ReactNode, useDeferredValue, useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "../../components/auth-provider";
import { useLanguage } from "../../components/language-provider";
import { PlaceIcon } from "../../destinations/[slug]/place-detail";
import { filterPlaces, PLACE_GROUPS, getPlaceGroup, type PlaceGroup } from "../../destinations/[slug]/place-explorer-data";
import { formatDistance } from "../../destinations/[slug]/place-format";
import { apiFetch, type DestinationSearchResponse, type TripDetails, type TripPlace } from "../../lib/api";
import { formatDestinationType, text } from "../../lib/i18n";
import {
  distanceBetween, insertPosition, ITINERARY_LIMITS, itemName, lastPlaceBefore, nearestTo, normalizeTitle, plannedDays,
} from "../../lib/itinerary";
import type { ItinerarySync } from "../../lib/itinerary-sync";
import { searchQueryReady } from "../../lib/trips";
import { ItineraryIcon } from "./itinerary-icon";
import { fetchSavedPlaces, type PickablePlace } from "./place-source";
import styles from "./place-picker.module.css";

type Props = {
  trip: TripDetails;
  dayNumber: number;
  /** The item to add after, or null for the end of the day. */
  afterId: string | null;
  titleId: string;
  /** Why the last change did not go through; the page's own message is behind this dialog. */
  problem: string | null;
  sync: ItinerarySync;
  /** The places of a destination, kept between openings. */
  loadPlaces(slug: string): Promise<PickablePlace[]>;
};

type Town = { slug: string; name: string };
type Loaded = PickablePlace[] | "error";
/** A destination by its slug, the saved places, or the search for a destination that is not on the trip. */
type Source = { slug: string } | "saved" | "other";
type Row = { place: PickablePlace; town: string | null };

const PAGE = 60;
const SEARCH_DEBOUNCE_MS = 300;
/** Longer queries are rejected by /api/search. */
const QUERY_MAX = 100;
const SAVED = "saved:";

/** Adds places and free items to a day, one after another, until it is closed. */
export function PlacePicker({ trip, dayNumber, afterId, titleId, problem, sync, loadPlaces }: Props) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary;
  const explorer = text[language].destinationPage.explorer;
  const extras = text[language].destinationExtras;
  const { token } = useAuth();
  const ids = useId();
  const items = useMemo(() => trip.days.find((day) => day.dayNumber === dayNumber)?.items ?? [], [dayNumber, trip.days]);
  const itemIds = items.map((item) => item.id);

  // Fixed while the picker is open: a list that re-sorts after every added place would move under the finger.
  const [start] = useState(() => {
    const position = afterId === null ? null : insertPosition(itemIds, [afterId]);
    const own = trip.days.filter((day) => day.dayNumber === dayNumber);
    const from = lastPlaceBefore(trip.days, dayNumber, position);
    const town = (from && nearestTo(trip.destinations, from)) ?? trip.destinations[0];
    return { origin: lastPlaceBefore(own, dayNumber, position), source: (town ? { slug: town.slug } : "other") as Source };
  });
  const [source, setSource] = useState<Source>(start.source);
  const [visited, setVisited] = useState<Town[]>([]);
  const [group, setGroup] = useState<PlaceGroup>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Loaded>>(() => new Map());
  const [attempt, setAttempt] = useState(0);
  const [destinations, setDestinations] = useState<{ query: string; items: DestinationSearchResponse["items"] | null } | null>(null);
  /** What was added since the picker opened: its order, and which row it came from. */
  const [added, setAdded] = useState<{ itemId: string; placeId: string | null }[]>([]);
  const [said, setSaid] = useState("");

  const towns: Town[] = [...trip.destinations, ...visited];
  const needle = useDeferredValue(query.trim());
  const full = items.length >= ITINERARY_LIMITS.itemsPerDay;
  const planned = useMemo(() => plannedDays(trip.days), [trip.days]);

  // Words in the search look through every destination of the trip, not only the open one.
  const wanted = source === "other" ? [] : source === "saved" ? [SAVED] : needle ? towns.map((town) => town.slug) : [source.slug];
  const wantedKey = wanted.join("|");

  useEffect(() => {
    let stale = false;
    for (const key of wantedKey ? wantedKey.split("|") : []) {
      const request = key === SAVED
        ? fetchSavedPlaces((path, init) => apiFetch(path, init, token ?? undefined))
        : loadPlaces(key);
      request.catch((): Loaded => "error").then((places) => {
        if (!stale) setLoaded((current) => new Map(current).set(key, places));
      });
    }
    return () => { stale = true; };
  }, [attempt, loadPlaces, token, wantedKey]);

  const searchingTown = source === "other" && searchQueryReady(needle);
  useEffect(() => {
    if (!searchingTown) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: needle, language });
      apiFetch(`/api/search?${params}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Search failed (HTTP ${response.status})`);
          return (await response.json() as DestinationSearchResponse).items;
        })
        .catch(() => null)
        .then((found) => { if (!controller.signal.aborted) setDestinations({ query: needle, items: found }); });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [language, needle, searchingTown]);

  function choose(next: Source) {
    setSource(next);
    setQuery("");
    setGroup("all");
    setShown(PAGE);
  }

  function visit(town: Town) {
    if (!towns.some((known) => known.slug === town.slug)) setVisited((current) => [...current, { slug: town.slug, name: town.name }]);
    choose({ slug: town.slug });
  }

  const position = () => (afterId === null ? null : insertPosition(itemIds, [afterId, ...added.map((entry) => entry.itemId)]));

  function addPlace({ id, name, category, latitude, longitude }: TripPlace) {
    if (full) return;
    const itemId = sync.add({ dayNumber, position: position(), place: { id, name, category, latitude, longitude } });
    setAdded((current) => [...current, { itemId, placeId: id }]);
    setSaid(labels.picker.added(name, dayNumber));
  }

  function addFree(title: string) {
    if (full) return;
    const itemId = sync.add({ dayNumber, position: position(), title });
    setAdded((current) => [...current, { itemId, placeId: null }]);
    setSaid(labels.picker.added(title, dayNumber));
    setQuery("");
  }

  function takeBack(itemId: string, name: string) {
    sync.takeBack(itemId);
    setAdded((current) => current.filter((entry) => entry.itemId !== itemId));
    setSaid(labels.picker.takenBack(name));
  }

  /* ---------- What the list shows ---------- */

  const results = wanted.map((key) => ({ key, places: loaded.get(key) }));
  const seen = new Set<string>();
  const all: Row[] = results.flatMap(({ key, places }) => (Array.isArray(places) ? places : []).flatMap((place) => {
    // Destinations close to each other share places.
    if (seen.has(place.id)) return [];
    seen.add(place.id);
    return { place, town: wanted.length > 1 ? towns.find((town) => town.slug === key)?.name ?? null : null };
  }));
  const kmTo = (place: PickablePlace) => (start.origin ? distanceBetween(start.origin, place) : null);
  const kept = new Set(filterPlaces(all.map((row) => row.place), group, needle).map((place) => place.id));
  const rows = all.filter((row) => kept.has(row.place.id));
  if (start.origin) rows.sort((left, right) => (kmTo(left.place) ?? 0) - (kmTo(right.place) ?? 0));
  const groups = PLACE_GROUPS.filter((item) => item === "all" || item === group || all.some((row) => getPlaceGroup(row.place.category) === item));
  const loading = results.some(({ places }) => places === undefined);
  const failed = results.some(({ places }) => places === "error");

  function rowFacts({ place, town }: Row): string {
    const category = extras.categories[place.category as keyof typeof extras.categories] ?? place.category;
    const fromLast = formatDistance(kmTo(place), language);
    const fromCentre = formatDistance(place.distanceKm, language);
    const distance = fromLast ? labels.picker.fromLast(fromLast) : fromCentre && explorer.fromCentre(fromCentre);
    return [category, town, distance].filter(Boolean).join(", ");
  }

  function placeRows(): ReactNode {
    if (rows.length === 0) {
      if (loading) return <p role="status" className={styles.state}>{labels.picker.loading}</p>;
      if (failed) return (
        <div className={styles.state}>
          <p role="alert">{source === "saved" ? labels.picker.savedError : labels.picker.error}</p>
          <button type="button" className={styles.quiet} onClick={() => { setLoaded(new Map()); setAttempt((current) => current + 1); }}>{text[language].trips.retry}</button>
        </div>
      );
      return <p className={styles.state}>{all.length > 0 ? labels.picker.noMatch : source === "saved" ? labels.picker.noSaved : labels.picker.empty}</p>;
    }
    return (
      <>
        <ul className={styles.rows}>
          {rows.slice(0, shown).map((row) => {
            const { id, name, category } = row.place;
            const mine = added.find((entry) => entry.placeId === id && itemIds.includes(entry.itemId));
            const dayNumbers = planned.get(id);
            return (
              <li key={id} className={styles.row}>
                <span className={styles.rowIcon}><PlaceIcon category={category} /></span>
                <span className={styles.rowText}>
                  <span className={styles.rowName}>{name}</span>
                  <span className={styles.rowFacts}>{rowFacts(row)}</span>
                  {dayNumbers && !mine && <span className={styles.rowPlanned}>{labels.picker.planned(dayNumbers)}</span>}
                </span>
                {/* One button in both states, so it keeps the focus. */}
                <button
                  type="button" className={mine ? styles.undo : styles.add} aria-disabled={(full && !mine) || undefined}
                  aria-label={mine ? labels.picker.undoAdd(name) : labels.picker.add(name)}
                  onClick={() => (mine ? takeBack(mine.itemId, name) : addPlace(row.place))}
                >
                  <ItineraryIcon name={mine ? "check" : "plus"} size={mine ? 16 : 18} />{mine && labels.picker.undo}
                </button>
              </li>
            );
          })}
        </ul>
        {loading && <p role="status" className={styles.state}>{labels.picker.loading}</p>}
        {rows.length > shown && <button type="button" className={styles.quiet} onClick={() => setShown((current) => current + PAGE)}>{labels.picker.more}</button>}
        <p className={styles.attribution}>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{extras.osmAttribution}</a>
        </p>
      </>
    );
  }

  function destinationRows(): ReactNode {
    const answer = searchingTown && destinations?.query === needle ? destinations.items : undefined;
    if (!searchingTown) return <p className={styles.state}>{labels.picker.otherHint}</p>;
    if (answer === undefined) return <p role="status" className={styles.state}>{text[language].trips.form.searching}</p>;
    if (answer === null) return <p role="alert" className={styles.state}>{text[language].trips.form.searchError}</p>;
    if (answer.length === 0) return <p role="status" className={styles.state}>{labels.picker.noDestination}</p>;
    return (
      <ul className={styles.rows}>
        {answer.map((destination) => (
          <li key={destination.id}>
            <button type="button" className={`${styles.row} ${styles.town}`} onClick={() => visit(destination)}>
              <span className={styles.rowIcon}><PlaceIcon category="" /></span>
              <span className={styles.rowText}>
                <span className={styles.rowName}>{destination.name}</span>
                <span className={styles.rowFacts}>{formatDestinationType(destination.type, language)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const chip = (label: ReactNode, pressed: boolean, onClick: () => void, key?: string) => (
    <button key={key} type="button" className={styles.chip} aria-pressed={pressed} onClick={onClick}>{label}</button>
  );
  const after = afterId === null ? undefined : items.find((item) => item.id === afterId);
  const title = source === "other" ? null : normalizeTitle(query);
  const searchLabel = source === "other" ? labels.picker.searchDestination : labels.picker.search;

  return (
    <div className={styles.picker}>
      <header className={styles.head}>
        <h2 id={titleId} tabIndex={-1}>{labels.picker.title(dayNumber)}</h2>
        {after && <p>{labels.picker.after(itemName(after))}</p>}
      </header>

      <div className={styles.search}>
        <ItineraryIcon name="search" />
        <input
          id={`${ids}-search`} type="search" autoComplete="off" enterKeyHint="search" maxLength={QUERY_MAX} aria-label={searchLabel} placeholder={searchLabel}
          value={query} onChange={(event) => { setQuery(event.target.value); setShown(PAGE); }}
        />
        {query && (
          <button type="button" className={styles.clear} aria-label={labels.picker.clear} onClick={() => { setQuery(""); document.getElementById(`${ids}-search`)?.focus(); }}>
            <ItineraryIcon name="close" size={16} />
          </button>
        )}
      </div>

      <div className={styles.chips} role="group" aria-label={labels.picker.sources}>
        {towns.map((town) => chip(town.name, typeof source === "object" && source.slug === town.slug && !needle, () => choose({ slug: town.slug }), town.slug))}
        {chip(<><ItineraryIcon name="heart" size={15} />{labels.picker.saved}</>, source === "saved", () => choose("saved"))}
        {chip(<><ItineraryIcon name="plus" size={15} />{labels.picker.other}</>, source === "other", () => choose("other"))}
      </div>
      {source !== "other" && groups.length > 1 && (
        <div className={`${styles.chips} ${styles.kinds}`} role="group" aria-label={labels.picker.groups}>
          {groups.map((item) => chip(explorer.groups[item], item === group, () => { setGroup(item); setShown(PAGE); }, item))}
        </div>
      )}

      <div className={styles.list}>{source === "other" ? destinationRows() : placeRows()}</div>

      <footer className={styles.free}>
        <p>{labels.picker.freeHint}</p>
        <div className={styles.chips}>
          {(title ? [title] : labels.picker.freeIdeas).map((idea) => (
            <button key={idea} type="button" className={styles.chip} aria-disabled={full || undefined} aria-label={labels.picker.add(idea)} onClick={() => addFree(idea)}>
              <ItineraryIcon name="plus" size={15} />{idea}
            </button>
          ))}
        </div>
        <p role="status" className={styles.said}>{problem ?? (full ? labels.dayFull(ITINERARY_LIMITS.itemsPerDay) : said)}</p>
      </footer>
    </div>
  );
}
