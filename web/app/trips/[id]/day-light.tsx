"use client";

import type { CSSProperties } from "react";
import { useLanguage } from "../../components/language-provider";
import { WeatherIcon } from "../../destinations/[slug]/weather-icon";
import { weatherCondition } from "../../destinations/[slug]/weather-presentation";
import type { ItineraryItem } from "../../lib/api";
import { axisShare, type DayWeather, sarajevoOffset, skyBlocks, sunTimes } from "../../lib/day-light";
import { clockOf, type StopTimes } from "../../lib/day-schedule";
import { formatMonths, text } from "../../lib/i18n";
import { itemName } from "../../lib/itinerary";
import { type Hover, hoverHandlers, useIsHovered } from "./hover";
import { ItineraryIcon } from "./itinerary-icon";
import type { LightOfDay } from "./use-day-light";
import { useSarajevoMinutes } from "./use-sarajevo-now";
import styles from "./day-light.module.css";

/** Minutes before sunrise and after sunset in which it is not yet, or no longer, night. */
const TWILIGHT = 50;
/** How long the low sun colours the land. */
const LOW_SUN = 80;

const percent = (share: number) => `${Math.round(share * 10_000) / 100}%`;
const at = (minutes: number) => percent(axisShare(minutes));

type Props = {
  light: LightOfDay;
  /** The items of the day, for their names, and when the traveller is where. */
  items: readonly ItineraryItem[];
  stops: readonly StopTimes[];
  chosenId: string | null;
  hover: Hover;
};

/** The sky of a day from four in the morning to midnight, with the stops standing in it, and the weather above. */
export function DayLight({ light, items, stops, chosenId, hover }: Props) {
  const labels = text[useLanguage()].trips.itinerary.light;
  const { rise, set } = sunTimes(light.date, light, sarajevoOffset(light.date));
  const [riseTime, setTime] = [clockOf(rise).time, clockOf(set).time];
  const times = new Map(stops.map((stop) => [stop.id, stop]));
  // Only where the light changes is worked out here; its colours are in the CSS.
  const hours = {
    "--dawn": at(rise - TWILIGHT), "--rise": at(rise), "--morning": at(rise + LOW_SUN), "--noon": at((rise + set) / 2),
    "--evening": at(set - LOW_SUN), "--set": at(set), "--dusk": at(set + TWILIGHT),
  } as CSSProperties;

  return (
    <div className={styles.light} data-today={light.isToday || undefined} style={hours}>
      {/* Its line is there before the answer, so the plan below does not move when it comes. */}
      {light.request && <p className={styles.weather}>{light.weather && <Weather weather={light.weather} />}</p>}
      <div className={styles.sky} role="img" aria-label={labels.sun(riseTime, setTime)}>
        {skyBlocks(stops).map(({ id, from, to }) => {
          const item = items.find((one) => one.id === id);
          const stop = times.get(id);
          const name = item && stop ? labels.stop(itemName(item), clockOf(stop.arrive ?? 0).time, clockOf(stop.end ?? 0).time) : null;
          return <SkyBlock key={id} itemId={id} from={from} to={to} name={name} chosen={chosenId === id} hover={hover} />;
        })}
        {light.isToday && <Now />}
      </div>
      <p className={styles.sun} aria-hidden="true">
        <span data-at="rise"><ItineraryIcon name="rise" size={16} />{riseTime}</span>
        <span data-at="set"><ItineraryIcon name="set" size={16} />{setTime}</span>
      </p>
    </div>
  );
}

function Weather({ weather }: { weather: DayWeather }) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary.light;
  if (weather.kind === "average") {
    return <><WeatherIcon condition="thermometer" size={18} /><span>{labels.average(formatMonths([weather.month], language) ?? "", weather.degrees)}</span></>;
  }
  const condition = weatherCondition(weather.code);
  const words = text[language].destinationExtras.weatherDetails.conditions[condition].toLocaleLowerCase(language);
  return <><WeatherIcon condition={condition} size={18} /><span>{labels.forecast(weather.degrees, words)}</span></>;
}

type BlockProps = { itemId: string; from: number; to: number; /** With its times. */ name: string | null; chosen: boolean; hover: Hover };

/** One stop in the sky. It lights up with its item in the list and its pin on the map, and the other way round. */
function SkyBlock({ itemId, from, to, name, chosen, hover }: BlockProps) {
  const hovered = useIsHovered(hover, itemId);
  return (
    <span
      className={styles.block} data-on={hovered || chosen || undefined} style={{ "--from": percent(from), "--to": percent(to) } as CSSProperties}
      {...hoverHandlers(hover, itemId)}
    >
      {name && <span className={styles.name} data-side={from + to > 1 ? "left" : undefined}>{name}</span>}
    </span>
  );
}

/** Where the day of today has come to. Before four in the morning it has not begun yet. */
function Now() {
  const label = text[useLanguage()].trips.itinerary.light.now;
  const share = axisShare(useSarajevoMinutes());
  if (share === 0) return null;
  return <span className={styles.now} style={{ "--now": percent(share) } as CSSProperties}><b>{label}</b></span>;
}
