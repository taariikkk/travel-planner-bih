"use client";

import { useRef, useState } from "react";
import { type Language, text } from "../../lib/i18n";
import { lockPageScroll } from "../../lib/scroll-lock";
import type { WeatherResponse } from "./types";
import { WeatherIcon } from "./weather-icon";
import { type SheetKind, WeatherPanel } from "./weather-panel";
import { weatherCondition, weatherViewState } from "./weather-presentation";
import styles from "./weather.module.css";

type Props = { data: WeatherResponse | null; destinationName: string; language: Language };

/** Today's weather as a pill in the arrival toolbar; it opens the 7-day forecast. */
export function WeatherPill({ data, destinationName, language }: Props) {
  const labels = text[language].destinationPage.weather;
  const conditions = text[language].destinationExtras.weatherDetails.conditions;
  const pillRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const restoreScroll = useRef<(() => void) | null>(null);
  const [visible, setVisible] = useState(false);
  const [sheet, setSheet] = useState<SheetKind>("side");

  const state = weatherViewState(data);
  if (!data || state === "unavailable" || state === "noCoordinates") {
    return <p className={styles.pillQuiet}>{labels.unavailable}</p>;
  }

  const today = data.forecast?.data[0];
  const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });

  function open() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setSheet(window.matchMedia("(min-width: 720px)").matches ? "side" : "bottom");
    restoreScroll.current = lockPageScroll(document.documentElement, window.innerWidth);
    dialog.showModal();
    setVisible(true);
  }

  function unlockScroll() {
    restoreScroll.current?.();
    restoreScroll.current = null;
  }

  function exited() {
    // The sheet also reports a finished "hidden" state on mount; only an open dialog has anything to close.
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    dialog.close();
    unlockScroll();
    pillRef.current?.focus();
  }

  const summary = today
    ? `${today.maxTemperatureC == null ? "—" : `${whole.format(today.maxTemperatureC)}°`} ${conditions[weatherCondition(today.weatherCode)]}`
    : labels.average(whole.format(data.climate?.data.averageTemperatureC ?? 0));

  return (
    <>
      <button
        ref={pillRef}
        type="button"
        className={styles.pill}
        aria-haspopup="dialog"
        aria-expanded={visible}
        aria-label={`${summary}. ${labels.open}`}
        onClick={open}
      >
        {today ? (
          <>
            <span className={styles.pillIcon}><WeatherIcon condition={weatherCondition(today.weatherCode)} size={18} /></span>
            <span className={styles.pillTemperature}>{today.maxTemperatureC == null ? "—" : `${whole.format(today.maxTemperatureC)}°`}</span>
            <span className={styles.pillText}>{conditions[weatherCondition(today.weatherCode)]}</span>
          </>
        ) : (
          <>
            <span className={styles.pillIcon}><WeatherIcon condition="thermometer" size={18} /></span>
            <span className={styles.pillText}>{labels.average(whole.format(data.climate?.data.averageTemperatureC ?? 0))}</span>
          </>
        )}
      </button>
      <WeatherPanel
        ref={dialogRef}
        data={data}
        destinationName={destinationName}
        language={language}
        visible={visible}
        sheet={sheet}
        onRequestClose={() => setVisible(false)}
        onExited={exited}
        onClosed={() => {
          setVisible(false);
          unlockScroll();
        }}
      />
    </>
  );
}
