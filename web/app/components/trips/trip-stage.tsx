"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { type ReactNode, useState } from "react";
import { DestinationPhoto } from "../../destinations/[slug]/destination-photo";
import type { TripDestination } from "../../lib/api";
import { formatTripDates, text } from "../../lib/i18n";
import { destinationOfDay } from "../../lib/itinerary";
import { creditedPhoto } from "../../lib/photo-credit";
import type { TripView } from "../../lib/shared-trip";
import { BihLocator } from "../bih-locator";
import { useLanguage } from "../language-provider";
import { PhotoCredit } from "../tok/photo-credit";
import styles from "./trip-stage.module.css";

type Props = {
  trip: TripView;
  /** The day whose place is in the photo. */
  dayNumber: number;
  titleId: string;
  /** The trip is one part of the overview, but all of the page behind its link. */
  heading?: "h1" | "h2";
  /** Another trip is on its way, so this one steps back. */
  leaving?: boolean;
  /** What stands above the name: how the trip is doing. */
  status?: ReactNode;
  /** What stands under the words: the next stop, the actions. */
  actions?: ReactNode;
  /** The bridge. */
  children: ReactNode;
};

/** A trip and its bridge, with the place of the chosen day behind them. The photo ends above the bridge: a flooded town is no ornament. */
export function TripStage({ trip, dayNumber, titleId, heading: Heading = "h2", leaving = false, status, actions, children }: Props) {
  const language = useLanguage();
  const { title, startDate, endDate, dayCount, travelers, destinations } = trip;
  const size = title.length > 60 ? "s" : title.length > 32 ? "m" : "l";
  return (
    <div className={styles.scene}>
      <PlacePhoto destination={destinationOfDay(trip, dayNumber)} />
      <div className={styles.head} data-leaving={leaving || undefined} inert={leaving}>
        <div className={styles.words}>
          {status}
          <Heading id={titleId} className={styles.title} data-size={size}>{title}</Heading>
          <p className={styles.dates}>{formatTripDates(startDate, endDate, dayCount, language)}, {text[language].trips.travelers(travelers)}</p>
          {destinations.length > 0 && <p className={styles.places}>{destinations.map(({ name }) => name).join(", ")}</p>}
          {actions}
        </div>
      </div>
      <div className={styles.bridge} inert={leaving}>{children}</div>
    </div>
  );
}

type Layer = { key: string; destination: TripDestination | null; photo: ReturnType<typeof creditedPhoto>; ready: boolean };

/**
 * The place of the chosen day, out of the mist. A photo stays until the next one is there to be seen, and only the one
 * that is seen is credited. Without a photo that may be shown it is the country with the place on it.
 */
function PlacePhoto({ destination }: { destination: TripDestination | null }) {
  const label = text[useLanguage()].dashboard.photo;
  const still = useReducedMotion() ?? false;
  const { scrollY } = useScroll();
  const drift = useTransform(scrollY, [0, 900], [-10, 60]);
  const [failed, setFailed] = useState<readonly string[]>([]);
  const credited = creditedPhoto(destination?.imageUrl, destination?.imageAttribution);
  const photo = credited && !failed.includes(credited.src) ? credited : null;
  const wanted: Layer = { key: photo?.src ?? `at ${destination?.id ?? "nowhere"}`, destination, photo, ready: !photo };

  const [layers, setLayers] = useState<readonly Layer[]>([wanted]);
  const top = layers[layers.length - 1];
  if (top.key !== wanted.key) {
    // What is on the screen stays under the new one; what never came up is dropped.
    const seen = layers.findLast(({ ready }) => ready);
    setLayers(seen && seen.key !== wanted.key ? [seen, wanted] : [seen ?? wanted]);
  }
  const seen = layers.findLast(({ ready }) => ready);

  return (
    <>
      <div className={styles.photo} aria-hidden="true">
        <motion.div className={styles.drift} style={still ? undefined : { y: drift }}>
          {layers.map((layer) => (
            <motion.div
              key={layer.key} className={styles.layer} data-map={layer.photo ? undefined : ""}
              initial={{ opacity: 0 }} animate={{ opacity: layer.ready ? 1 : 0 }} transition={{ duration: still ? 0 : 0.8, ease: "easeInOut" }}
              onAnimationComplete={() => setLayers((current) => (current.length > 1 && current[current.length - 1].key === layer.key && layer.ready ? current.slice(-1) : current))}
            >
              {layer.photo ? (
                <DestinationPhoto
                  src={layer.photo.src} alt="" sizes="(min-width: 720px) 68vw, 100vw" className={styles.image} fetchPriority="high"
                  onReady={() => setLayers((current) => current.map((one) => (one.key === layer.key ? { ...one, ready: true } : one)))}
                  onUnavailable={() => setFailed((current) => [...current, layer.key])}
                />
              ) : <BihLocator place={layer.destination} dot={26} className={styles.country} />}
            </motion.div>
          ))}
        </motion.div>
        {!still && layers.length > 1 && top.ready && <motion.span key={top.key} className={styles.mist} initial={{ opacity: 0 }} animate={{ opacity: [0, 0.55, 0] }} transition={{ duration: 0.8 }} />}
      </div>
      {seen?.photo && <p className={styles.credit}><PhotoCredit label={label} credit={seen.photo.credit} /></p>}
    </>
  );
}
