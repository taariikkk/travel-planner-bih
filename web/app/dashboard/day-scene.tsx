"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import Link from "next/link";
import { type CSSProperties, type FocusEvent, type Ref, useRef, useState } from "react";
import { BihLocator } from "../components/bih-locator";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo } from "../components/tok/motion-presets";
import { MagneticLink } from "../components/tok/magnetic-link";
import { bridgeTabId } from "../components/trips/day-bridge";
import { formatDistance } from "../destinations/[slug]/place-format";
import type { TripDetails } from "../lib/api";
import { nextStop, stopsOver } from "../lib/dashboard";
import { sarajevoOffset, sunTimes } from "../lib/day-light";
import { ANY_DAY, freePath, minuteAt, skyAt, skyClock, type SkyStop, stopHours, type Sun, sunHeight, sunPath } from "../lib/day-sky";
import { sceneTopAt } from "../lib/held-scene";
import { formatLongDay, formatMonths, formatPlaceCategory, type Language, text } from "../lib/i18n";
import { defaultDuration, destinationOfDay, formatClock, formatDuration, itemName, placeOfDay, type Suggestion } from "../lib/itinerary";
import { type LightOfDay, useDayLight } from "../trips/[id]/use-day-light";
import { useSarajevoMinutes } from "../trips/[id]/use-sarajevo-now";
import { House, Sky } from "./sky";
import { measureScene, useIsHeld, useScene } from "./use-scene";
import styles from "./day-scene.module.css";

export const DAY_PANEL = "dashboard-day";
/** The light starts to move while the last third of the scene is still coming in. */
const EARLY = 0.3;
/** Past the edge of a stop, so its dot is lit when the page stands on it. */
const JUST_PAST = 0.012;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const capital = (words: string, language: Language) => words.charAt(0).toLocaleUpperCase(language) + words.slice(1);

function sunOfDay(trip: TripDetails, dayNumber: number): Sun | null {
  const date = trip.days[dayNumber - 1].date;
  const place = date && placeOfDay(trip, dayNumber);
  return date && place ? sunTimes(date, place, sarajevoOffset(date)) : null;
}

type Props = {
  trip: TripDetails;
  /** The date in Sarajevo. */
  today: string;
  dayNumber: number;
  onFindStay(dayNumber: number): void;
  /** Saved places near a day that is still free. */
  suggestions: readonly Suggestion[];
  /** The saving whose place is being added. */
  adding: string | null;
  /** `from` is the button that was pressed: the place leaves from there. */
  onAdd(suggestion: Suggestion, from: HTMLElement): void;
  ref?: Ref<HTMLDivElement>;
};

/**
 * The chosen day as a sky: while the page scrolls, the sun goes from stop to stop and the sky takes the colour of that hour.
 * Without motion, and on a very low screen, it stands at the hour of the first stop until another one is chosen.
 */
export function DayScene({ ref, ...plan }: Props) {
  const { trip, dayNumber } = plan;
  const day = trip.days[dayNumber - 1];
  const held = useIsHeld();
  const still = useReducedMotion() ?? false;
  const light = useDayLight(trip, [dayNumber]).get(dayNumber);
  const scene = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const key = `${trip.id} ${dayNumber}`;

  /** The day comes in from the side where it lies. Another trip only takes its place. */
  const [shown, setShown] = useState({ key, tripId: trip.id, dayNumber, direction: 0, asked: null as number | null });
  if (shown.key !== key) setShown({ key, tripId: trip.id, dayNumber, direction: shown.tripId === trip.id ? Math.sign(dayNumber - shown.dayNumber) : 0, asked: null });
  const { direction, asked } = shown;

  const stops: SkyStop[] = day.items.map((item) => ({ time: item.startTime && formatClock(item.startTime), minutes: item.durationMinutes ?? defaultDuration(item) }));
  const known = sunOfDay(trip, dayNumber);
  const sun = known ?? ANY_DAY;
  const hours = stops.length > 0 ? stopHours(stops, sun) : null;
  const path = hours ? sunPath(hours, sun) : freePath(sun);
  /** The stops and the evening after them share the track evenly. */
  const columns = stops.length + 1;

  function paint(progress: number) {
    const box = stage.current;
    if (!box) return;
    const all = <T extends HTMLElement | SVGElement>(name: string) => [...box.querySelectorAll<T>(`[data-part="${name}"]`)];
    const [plan] = [...box.querySelectorAll<HTMLElement>("[data-plan]")].filter((one) => one.dataset.plan === key);
    const [side, track] = ["side", "track"].map((name) => plan?.querySelector<HTMLElement>(`[data-part="${name}"]`));
    const [start] = path[0];
    const x = held ? start + (1 - start) * progress : hours ? (asked ?? 0) / columns : 0.5;
    const minute = minuteAt(path, x);
    const up = sunHeight(minute, sun);

    // A long day goes aside while the light passes over it.
    const wide = box.clientWidth;
    const inside = plan?.clientWidth || wide;
    const margin = (wide - inside) / 2;
    const long = Math.max(inside, track?.offsetWidth ?? 0);
    const aside = held ? (long - inside) * clamp((x * columns) / Math.max(1, columns - 1), 0, 1) : 0;
    if (track) track.style.transform = aside > 0 ? `translateX(${-aside.toFixed(1)}px)` : "";
    const left = margin + x * long - aside + 8;

    const air = skyAt(minute, sun);
    all("air").forEach((layer, index) => { layer.style.opacity = air[index].toFixed(3); });
    const night = air[5];
    const [sky] = all<HTMLElement>("air").map((layer) => layer.offsetHeight);
    // Next to the words the sun stays under them, and climbs once it is past them.
    const past = clamp((left - margin - (side?.offsetWidth ?? 0) - 40) / 220, 0, 1);
    const free = sky * 0.2;
    const top = free + (Math.min(sky * 0.72, (side?.offsetHeight ?? 0) + 58) - free) * (1 - past * past * (3 - 2 * past));
    const horizon = sky * 0.93;
    const style = (name: string, change: Partial<CSSStyleDeclaration>) => { for (const element of all(name)) Object.assign(element.style, change); };
    style("sun", { transform: `translate(${left.toFixed(1)}px, ${(horizon - up * (horizon - top)).toFixed(1)}px)` });
    style("stars", { opacity: Math.max(night, 1 - air[1]).toFixed(3) });
    style("stream", { opacity: (1 - 0.45 * night).toFixed(3) });
    style("moon", { opacity: night.toFixed(3), transform: `translateY(${((1 - night) * 60).toFixed(1)}px)` });
    style("glint", { opacity: clamp(up * 2.4 + 0.12, 0, 0.9).toFixed(3), transform: `translateX(${left.toFixed(1)}px)` });
    for (const ridge of all<SVGElement>("ridge")) ridge.style.transform = `translateX(${(-Number(ridge.dataset.drift) * clamp(x, 0, 1)).toFixed(1)}px)`;
    // A stop without a fixed time never gets an hour, so nothing is written while the light only stands over it.
    const [clock] = all<HTMLElement>("clock");
    if (clock) clock.textContent = !held && (!hours || (stops[asked ?? 0] && stops[asked ?? 0].time === null)) ? "" : skyClock(minute);
    track?.querySelectorAll(":scope > li").forEach((stop, index) => stop.toggleAttribute("data-reached", !held || (hours !== null && minute >= hours[index] - 1)));
  }

  useScene(scene, stage, EARLY, paint);

  /** Takes the day to one of its stops: by scrolling to its hour, or at once where nothing follows the scroll. */
  function goTo(index: number) {
    if (!held || !scene.current || !stage.current) return setShown((current) => ({ ...current, asked: index }));
    const measures = measureScene(scene.current, stage.current, EARLY);
    const [start] = path[0];
    const progress = (index / columns + JUST_PAST - start) / (1 - start);
    window.scrollTo({ top: window.scrollY + measures.top - sceneTopAt({ ...measures, progress }), behavior: "smooth" });
  }

  return (
    <div
      ref={(element) => {
        scene.current = element;
        if (typeof ref === "function") return ref(element);
        if (ref) ref.current = element;
      }}
      id={DAY_PANEL} role="tabpanel" aria-labelledby={bridgeTabId(DAY_PANEL, dayNumber)} tabIndex={-1}
      className={styles.day} data-free={stops.length > 0 ? undefined : plan.suggestions.length > 0 ? "ideas" : "none"}
    >
      <div ref={stage} className={styles.stage}>
        <Sky />
        <div className={styles.plans}>
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={key} data-plan={key} className={styles.plan} custom={direction}
              variants={{
                before: (from: number) => (from && !still ? { x: 46 * from, opacity: 0 } : { x: 0, opacity: 0 }),
                here: { x: 0, opacity: 1, transition: still ? { duration: 0 } : { duration: 0.46, delay: 0.06, ease: easeOutExpo } },
                after: (to: number) => ({ x: still ? 0 : -34 * to, opacity: 0, transition: { duration: still ? 0 : 0.17, ease: "easeIn" } }),
              }}
              initial="before" animate="here" exit="after"
            >
              <Plan {...plan} stops={stops} sunset={known?.set ?? null} light={light} onStop={goTo} />
            </motion.div>
          </AnimatePresence>
        </div>
        <p data-part="clock" className={styles.clock} aria-hidden="true" />
      </div>
    </div>
  );
}

type PlanProps = Omit<Props, "ref"> & { stops: readonly SkyStop[]; sunset: number | null; light: LightOfDay | undefined; onStop(index: number): void };

function Plan({ trip, today, dayNumber, stops, sunset, light, suggestions, adding, onAdd, onStop, onFindStay }: PlanProps) {
  const language = useLanguage();
  const labels = text[language].dashboard.day;
  const present = useIsPresent();
  const day = trip.days[dayNumber - 1];
  const isToday = day.date === today;
  const date = day.date && formatLongDay(day.date, language);
  const name = !date ? text[language].dashboard.bridge.day(dayNumber) : isToday ? labels.today(date) : capital(date, language);
  const place = destinationOfDay(trip, dayNumber)?.name;
  const weather = light?.weather;
  const degrees = !weather ? null : weather.kind === "forecast" ? labels.upTo(weather.degrees) : labels.average(formatMonths([weather.month], language) ?? "", weather.degrees);

  return (
    <div className={styles.inside} inert={!present}>
      <div data-part="side" className={styles.side}>
        <h3>{name}</h3>
        {(place || degrees) && <p className={styles.place}>{[place, degrees].filter(Boolean).join(", ")}</p>}
        {sunset !== null && <p className={styles.sunset}>{labels.sunset(skyClock(sunset))}</p>}
        {degrees && (
          <p className={styles.source}>
            {labels.weatherSource}: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
          </p>
        )}
        <MagneticLink href={`/trips/${trip.id}#day-${dayNumber}`} variant="ghost" size="sm" className={styles.open}>{labels.open}</MagneticLink>
      </div>
      {day.items.length > 0
        ? <Track trip={trip} today={today} dayNumber={dayNumber} stops={stops} onStop={onStop} onFindStay={onFindStay} />
        : (
          <div className={styles.free}>
            <p className={styles.freeTitle}>{labels.free}</p>
            <Ideas suggestions={suggestions} adding={adding} onAdd={onAdd} />
            <div className={styles.freeEnd}>
              <Link href={`/trips/${trip.id}#day-${dayNumber}`} className={styles.quiet}>{labels.other}</Link>
              <Night trip={trip} today={today} dayNumber={dayNumber} onFindStay={onFindStay} />
            </div>
          </div>
        )}
    </div>
  );
}

/** Saved places near a free day. One press puts the place into the plan. */
function Ideas({ suggestions, adding, onAdd }: Pick<Props, "suggestions" | "adding" | "onAdd">) {
  const language = useLanguage();
  const labels = text[language].dashboard.day;
  if (suggestions.length === 0) return <p className={styles.freeText}>{labels.noNearby}</p>;
  return (
    <>
      <p className={styles.freeText}>{labels.nearby(suggestions.length)}</p>
      <ul className={styles.ideas}>
        {suggestions.map((suggestion) => {
          const { savedId, place, distanceKm } = suggestion;
          return (
            <li key={savedId}>
              <BihLocator place={place} className={styles.locator} />
              <span className={styles.idea}><b>{place.name}</b><small>{formatPlaceCategory(place.category, language)}, {labels.away(formatDistance(distanceKm, language))}</small></span>
              <button type="button" className={styles.add} aria-label={labels.addLabel(place.name)} aria-busy={adding === savedId || undefined}
                onClick={(event) => { if (adding === null) onAdd(suggestion, event.currentTarget); }}>{labels.add}</button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Track({ trip, today, dayNumber, stops, onStop, onFindStay }: Pick<PlanProps, "trip" | "today" | "dayNumber" | "stops" | "onStop" | "onFindStay">) {
  const language = useLanguage();
  const labels = text[language].dashboard.day;
  const now = useSarajevoMinutes();
  const day = trip.days[dayNumber - 1];
  const isToday = day.date === today;
  const next = isToday ? nextStop(day, now)?.id : undefined;
  const over = day.date !== null && day.date < today ? stops.length : isToday ? stopsOver(stops, now) : 0;
  const isLast = dayNumber === trip.days.length;

  /** Somebody who moves by keyboard gets the hour of the stop they are on. */
  const follow = (event: FocusEvent, index: number) => {
    if (event.currentTarget.matches(":focus-visible")) onStop(index);
  };

  return (
    <div className={styles.trackHold}>
      <ol data-part="track" className={styles.track} style={{ "--columns": stops.length + 1 } as CSSProperties}>
        {day.items.map((item, index) => (
          <li key={item.id} className={styles.stopHold} data-over={index < over || undefined} data-next={item.id === next || undefined}>
            <button type="button" className={styles.stop} onClick={() => onStop(index)} onFocus={(event) => follow(event, index)}>
              <span className={styles.time}>{formatClock(item.startTime)}</span>
              <b>{itemName(item)}</b>
              <small>{[item.place && formatPlaceCategory(item.place.category, language), formatDuration(stops[index].minutes), item.id === next && labels.next].filter(Boolean).join(", ")}</small>
            </button>
          </li>
        ))}
        <li className={styles.evening}>
          {(!isLast || day.accommodation) && <House lit={day.accommodation !== null} />}
          <Night trip={trip} today={today} dayNumber={dayNumber} onFindStay={onFindStay} />
        </li>
      </ol>
    </div>
  );
}

/** Where the day ends. The night after the last day is usually spent at home, so nothing is missing there. */
function Night({ trip, today, dayNumber, onFindStay }: Pick<Props, "trip" | "today" | "dayNumber" | "onFindStay">) {
  const labels = text[useLanguage()].dashboard.day;
  const { accommodation, date } = trip.days[dayNumber - 1];
  if (accommodation) return <p className={styles.night}>{labels.night} <b>{accommodation.name}</b></p>;
  if (dayNumber === trip.days.length) return <p className={styles.night}>{labels.last}</p>;
  if (date !== null && date < today) return null;
  return (
    <p className={styles.night}>
      {labels.noStay} <button type="button" className={styles.quiet} aria-haspopup="dialog" onClick={() => onFindStay(dayNumber)}>{labels.findStay}</button>
    </p>
  );
}
