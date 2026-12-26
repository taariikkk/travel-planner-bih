"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../components/language-provider";
import { formatDistance } from "../../destinations/[slug]/place-format";
import type { DayLeg, LegMode, StopTimes } from "../../lib/day-schedule";
import { text } from "../../lib/i18n";
import { formatDuration } from "../../lib/itinerary";
import { ItineraryIcon } from "./itinerary-icon";
import styles from "./itinerary.module.css";

/** Shorter gaps before a fixed time are not worth a line. */
const FREE_FROM_MINUTES = 5;

/** The longer the way, the longer the river, up to a point. */
const riverHeight = (leg: DayLeg) => Math.round(Math.min(108, 46 + (leg.minutes ?? 0) * 1.3));

type Props = {
  id: string;
  /** The name of the place it leads to. */
  name: string;
  stop: StopTimes;
  /** While an item is held nothing may grow or shrink under it, so every way keeps the height it had. */
  height: number | null;
  onMode(mode: LegMode): void;
};

/** What lies before a stop: the way from the last place, as a stretch of the river, and time to spare. */
export function LegRow({ id, name, stop, height, onMode }: Props) {
  const labels = text[useLanguage()].trips.itinerary;
  const { leg, wait } = stop;
  const free = wait >= FREE_FROM_MINUTES;
  if (height === null && !leg && !free) return null;

  return (
    <div id={id} className={styles.way} style={height === null ? undefined : { height }}>
      {leg && (
        <River leg={leg}>
          {leg.straightKm > 0 && (
            <div className={styles.modes} role="group" aria-label={labels.leg.modes(name)}>
              <ModeButton mode="walk" label={labels.leg.onFoot} leg={leg} onMode={onMode} />
              <ModeButton mode="drive" label={labels.leg.byCar} leg={leg} onMode={onMode} />
            </div>
          )}
        </River>
      )}
      {free && <p className={styles.free}><ItineraryIcon name="clock" size={15} />{labels.free(formatDuration(wait))}</p>}
    </div>
  );
}

/** The way to where the night is spent. It is always the usual one: a choice is stored with the place a way leads to. */
export function WayBack({ leg }: { leg: DayLeg }) {
  return <div className={styles.way}><River leg={leg} /></div>;
}

function River({ leg, children }: { leg: DayLeg; children?: ReactNode }) {
  return (
    <div className={styles.leg} style={{ minHeight: riverHeight(leg) }}>
      <svg className={styles.river} data-kind={leg.state === "ok" ? leg.mode : leg.state} viewBox="0 0 28 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M14 0C14 14 19 22 19 36S9 58 9 72 14 90 14 100" vectorEffect="non-scaling-stroke" />
      </svg>
      <LegText leg={leg} />
      {children}
    </div>
  );
}

function LegText({ leg }: { leg: DayLeg }) {
  const language = useLanguage();
  const labels = text[language].trips.itinerary.leg;
  if (leg.straightKm === 0) return <p className={styles.legText}>{labels.same}</p>;
  if (leg.state === "pending") return <p className={styles.legText}>{labels.pending}</p>;
  if (leg.minutes === null || leg.metres === null) return <p className={styles.legText}>{labels.straight(formatDistance(leg.straightKm, language))}</p>;
  return (
    <p className={styles.legText}>
      {labels[leg.mode](formatDuration(leg.minutes), formatDistance(leg.metres / 1000, language))}
      {leg.gapMetres !== null && <small>{labels.gap(formatDistance(leg.gapMetres / 1000, language))}</small>}
    </p>
  );
}

function ModeButton({ mode, label, leg, onMode }: { mode: LegMode; label: string; leg: DayLeg; onMode(mode: LegMode): void }) {
  return (
    <button type="button" className={styles.mode} aria-pressed={leg.mode === mode} aria-label={label} title={label} onClick={() => onMode(mode)}>
      <ItineraryIcon name={mode} size={19} />
    </button>
  );
}
