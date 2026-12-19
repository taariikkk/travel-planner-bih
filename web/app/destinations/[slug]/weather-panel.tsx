"use client";

import { motion, useReducedMotion } from "motion/react";
import { type Ref, useId, useState } from "react";
import { easeOutExpo, springSnappy } from "../../components/tok/motion-presets";
import { type Language, text } from "../../lib/i18n";
import type { WeatherResponse } from "./types";
import { WeatherIcon } from "./weather-icon";
import { formatWeatherDate, temperatureRangeScale, weatherCondition } from "./weather-presentation";
import styles from "./weather.module.css";

export type SheetKind = "side" | "bottom";

type Props = {
  ref: Ref<HTMLDialogElement>;
  data: WeatherResponse;
  destinationName: string;
  language: Language;
  visible: boolean;
  sheet: SheetKind;
  onRequestClose(): void;
  /** The exit animation finished; the dialog can close. */
  onExited(): void;
  /** The dialog closed by any route (also one that skipped the exit animation). */
  onClosed(): void;
};

/** The 7-day forecast in a native modal dialog: a side sheet on wide screens, a bottom sheet on phones. */
export function WeatherPanel({ ref, data, destinationName, language, visible, sheet, onRequestClose, onExited, onClosed }: Props) {
  const labels = text[language].destinationPage.weather;
  const conditions = text[language].destinationExtras.weatherDetails.conditions;
  const reduce = useReducedMotion();
  const titleId = useId();
  const capsuleId = `${useId()}-day`;
  const [selected, setSelected] = useState(0);

  const days = data.forecast?.data ?? [];
  const day = days[Math.min(selected, Math.max(0, days.length - 1))];
  const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
  const tenth = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const degrees = (value: number | null) => (value == null ? "—" : `${whole.format(value)}°`);
  const ranged = days.flatMap((item) => item.minTemperatureC != null && item.maxTemperatureC != null
    ? [{ minTemperatureC: item.minTemperatureC, maxTemperatureC: item.maxTemperatureC }] : []);
  const scale = temperatureRangeScale(ranged);
  let barIndex = 0;
  const bars = days.map((item) => (item.minTemperatureC != null && item.maxTemperatureC != null ? scale.bars[barIndex++] : null));

  const climate = data.climate?.data;
  const month = climate
    ? new Intl.DateTimeFormat(language, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, climate.month - 1, 15)))
    : null;
  const staleAt = data.forecast?.isStale ? data.forecast.fetchedAt : data.climate?.isStale ? data.climate.fetchedAt : null;
  const staleTime = staleAt
    ? new Intl.DateTimeFormat(language, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Sarajevo" })
      .format(new Date(staleAt))
    : null;

  const hidden = reduce ? { opacity: 0 } : sheet === "side" ? { opacity: 0, x: 40 } : { opacity: 0, y: "100%" };
  const shown = reduce ? { opacity: 1 } : sheet === "side" ? { opacity: 1, x: 0 } : { opacity: 1, y: "0%" };
  const transition = reduce ? { duration: 0.18 } : { duration: visible ? 0.55 : 0.32, ease: easeOutExpo };

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-visible={visible || undefined}
      aria-labelledby={titleId}
      onClose={onClosed}
      onCancel={(event) => {
        // Escape plays the exit animation instead of closing at once.
        event.preventDefault();
        onRequestClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onRequestClose();
      }}
    >
      <motion.div
        className={styles.sheet}
        data-sheet={sheet}
        initial={hidden}
        animate={visible ? shown : hidden}
        transition={transition}
        onAnimationComplete={() => {
          if (!visible) onExited();
        }}
      >
        <header className={styles.panelHeader}>
          <div>
            <h2 id={titleId} className={styles.panelTitle}>{labels.title}</h2>
            <p className={styles.panelPlace}>{destinationName}</p>
          </div>
          <button type="button" className={styles.close} onClick={onRequestClose} aria-label={labels.close}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {day ? (
          <>
            <section className={styles.today} aria-live="polite">
              <div className={styles.todayMain}>
                <p className={styles.todayDate}><time dateTime={day.date}>{formatWeatherDate(day.date, language)}</time></p>
                <p className={styles.todayTemperature}>
                  <span className={styles.todayMax}>{degrees(day.maxTemperatureC)}</span>
                  <span className={styles.todayMin}><span className={styles.visuallyHidden}>{labels.low} </span>{degrees(day.minTemperatureC)}</span>
                </p>
                <p className={styles.todayCondition}>{conditions[weatherCondition(day.weatherCode)]}</p>
              </div>
              <WeatherIcon condition={weatherCondition(day.weatherCode)} size={48} animated className={styles.todayIcon} />
              <dl className={styles.todayFacts}>
                <div><dt>{labels.precipitation}</dt><dd>{day.precipitationProbabilityPercent == null ? "—" : `${whole.format(day.precipitationProbabilityPercent)} %`}</dd></div>
                <div><dt>{labels.amount}</dt><dd>{day.precipitationMm == null ? "—" : `${tenth.format(day.precipitationMm)} mm`}</dd></div>
                <div><dt>{labels.wind}</dt><dd>{day.maxWindSpeedKmh == null ? "—" : `${whole.format(day.maxWindSpeedKmh)} km/h`}</dd></div>
              </dl>
            </section>

            <ol className={styles.days} aria-label={labels.days}>
              {days.map((item, index) => {
                const bar = bars[index];
                const active = item === day;
                return (
                  <li key={item.date}>
                    <button type="button" className={styles.dayRow} aria-pressed={active} onClick={() => setSelected(index)}>
                      {active && <motion.span layoutId={capsuleId} className={styles.capsule} transition={reduce ? { duration: 0 } : springSnappy} />}
                      <time className={styles.dayName} dateTime={item.date}>{formatWeatherDate(item.date, language)}</time>
                      <span className={styles.dayIcon}>
                        <WeatherIcon condition={weatherCondition(item.weatherCode)} size={20} />
                        <span className={styles.visuallyHidden}>{conditions[weatherCondition(item.weatherCode)]}</span>
                      </span>
                      <span className={styles.dayMin}><span className={styles.visuallyHidden}>{labels.low} </span>{degrees(item.minTemperatureC)}</span>
                      <span className={styles.track} aria-hidden="true">
                        {bar && <span className={styles.bar} style={{ left: `${bar.left}%`, width: `${bar.width}%` }} />}
                      </span>
                      <span className={styles.dayMax}><span className={styles.visuallyHidden}>{labels.high} </span>{degrees(item.maxTemperatureC)}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <p className={styles.panelNote}>{labels.unavailable}</p>
        )}

        {climate && month && (
          <p className={styles.climate}>{labels.climate(month, tenth.format(climate.averageTemperatureC), climate.referencePeriod)}</p>
        )}
        {staleTime && <p className={styles.panelNote}>{labels.stale(staleTime)}</p>}
        <p className={styles.source}>
          {text[language].destinationExtras.weatherDetails.attribution}:{" "}
          <a href={data.attribution.url} target="_blank" rel="noreferrer">{data.attribution.name}</a>, {data.attribution.license}
        </p>
      </motion.div>
    </dialog>
  );
}
