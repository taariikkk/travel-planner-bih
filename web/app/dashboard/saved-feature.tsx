"use client";

import { type MouseEvent, useRef } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { PhotoCredit } from "../components/tok/photo-credit";
import { DestinationPhoto } from "../destinations/[slug]/destination-photo";
import type { SavedTown } from "../lib/dashboard";
import { formatDestinationType, formatLocation, text } from "../lib/i18n";
import type { CreditedPhoto } from "../lib/photo-credit";
import { HeartButton } from "./heart-button";
import styles from "./saved-feature.module.css";
import { useIsHeld, useScene } from "./use-scene";

/** The arch starts to open while half of the scene is still coming in, and is open a little before the end. */
const EARLY = 0.55;
const OPEN_AT = 0.86;

type Props = {
  saved: SavedTown;
  photo: CreditedPhoto;
  /** Saved places that belong to it. */
  closeBy: readonly string[];
  /** It is on its way off the list. */
  leaving: boolean;
  onPlan(): void;
  onRemove(event: MouseEvent<HTMLButtonElement>): void;
  onUnavailable(): void;
};

/** A saved destination behind an arch, which opens with the scroll until the photo fills the screen. */
export function SavedFeature({ saved: { destination }, photo, closeBy, leaving, onPlan, onRemove, onUnavailable }: Props) {
  const language = useLanguage();
  const labels = text[language].dashboard;
  const held = useIsHeld();
  const scene = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { name, type, region } = destination;

  useScene(scene, stage, EARLY, (progress) => {
    const closed = held ? Math.max(0, 1 - progress / OPEN_AT) : 0;
    stage.current?.style.setProperty("--closed", closed.toFixed(4));
  });

  return (
    <div ref={scene} className={styles.feature}>
      <div ref={stage} className={styles.stage}>
        <div className={styles.photo} aria-hidden="true">
          <DestinationPhoto src={photo.src} alt="" sizes="100vw" className={styles.image} onUnavailable={onUnavailable} />
        </div>
        <span className={styles.shade} aria-hidden="true" />
        <div className={styles.words}>
          <p>{labels.saved.waiting}</p>
          <h2>{name}</h2>
          <p>{formatDestinationType(type, language)}, {formatLocation(region, language)}</p>
          {closeBy.length > 0 && <p className={styles.close}>{labels.saved.closeBy(closeBy.join(", "))}</p>}
          <div className={styles.actions}>
            <MagneticButton aria-label={labels.saved.planTripLabel(name)} aria-haspopup="dialog" onClick={onPlan}>{labels.saved.planTrip}</MagneticButton>
            <HeartButton name={name} large busy={leaving} onClick={onRemove} />
          </div>
        </div>
        <p className={styles.credit}><PhotoCredit label={labels.photo} credit={photo.credit} /></p>
      </div>
    </div>
  );
}
