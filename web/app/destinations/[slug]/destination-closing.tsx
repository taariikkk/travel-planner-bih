"use client";

import { type CSSProperties, useId, useState } from "react";
import { MagneticLink } from "../../components/tok/magnetic-link";
import tok from "../../components/tok/tok.module.css";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_RIVERS, BIH_SIZE } from "../../lib/bih-geo";
import { projectToBih } from "../../lib/bih-projection";
import { formatLocation, text, type Language } from "../../lib/i18n";
import { creditedPhoto } from "../../lib/photo-credit";
import { DestinationFavoriteButton } from "./destination-favorite-button";
import { DestinationPhoto } from "./destination-photo";
import type { Destination } from "./types";
import styles from "./destination.module.css";

type Props = {
  name: string;
  region: string;
  latitude?: number | null;
  longitude?: number | null;
  imageUrl?: string | null;
  imageAttribution?: Destination["imageAttribution"];
  language: Language;
};

const at = ([x, y]: readonly [number, number]): CSSProperties => ({
  left: `${(x / BIH_SIZE.width) * 100}%`,
  top: `${(y / BIH_SIZE.height) * 100}%`,
});

/**
 * The end of the page mirrors the arrival: a small still plate of BiH with the destination's lens,
 * then what to do next (save it, the planner that is coming, back to Explore).
 */
export function DestinationClosing({ name, region, latitude, longitude, imageUrl, imageAttribution, language }: Props) {
  const labels = text[language].destinationPage.closing;
  const photoLabel = text[language].destinationPage.arrival.photo;
  const titleId = useId();
  const plannerId = useId();
  const [photoFailed, setPhotoFailed] = useState(false);
  const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude ?? null, longitude ?? null);
  const photo = photoFailed ? null : creditedPhoto(imageUrl, imageAttribution);

  return <section className={styles.closing} aria-labelledby={titleId}>
    <div className={styles.closingInner}>
      <figure className={styles.closingPlate}>
        <div className={styles.plateFrame} style={{ aspectRatio: `${BIH_SIZE.width} / ${BIH_SIZE.height}` }}>
          <svg className={styles.plateMap} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
            <path d={BIH_OUTLINE_PATH} className={styles.plateLand} />
            {BIH_RIVERS.map((river) => <path key={river.name} d={river.d} className={styles.plateRiver} />)}
          </svg>
          {point ? <div className={styles.plateLens} style={at(point)} aria-hidden="true">
            {photo
              ? <span className={styles.plateLensPhoto}>
                <DestinationPhoto src={photo.src} alt="" sizes="88px" className={styles.plateLensImage} onUnavailable={() => setPhotoFailed(true)} />
              </span>
              : <span className={styles.plateDot} />}
            <span className={styles.plateRing} />
          </div> : null}
        </div>
        <figcaption className={styles.plateCaption}>
          <em>{name}</em>
          <span>{formatLocation(region, language)}</span>
          {photo ? <a className={styles.plateCredit} href={photo.credit.url} target="_blank" rel="noreferrer">
            {photoLabel}: {photo.credit.author}, {photo.credit.license}
          </a> : null}
        </figcaption>
      </figure>

      <div className={styles.closingCopy}>
        <div className={styles.closingHead}>
          <h2 id={titleId} className={styles.closingTitle}>{labels.title}</h2>
          <p id={plannerId} className={styles.closingText}>{labels.planner}</p>
        </div>
        <div className={styles.closingActions}>
          <DestinationFavoriteButton />
          <button type="button" className={`${tok.ghost} ${tok.small} ${styles.soonButton}`} aria-disabled="true" aria-describedby={plannerId}>
            <span className={tok.buttonLabel}>{labels.addToPlan}</span>
            <span className={styles.soon}>{labels.soon}</span>
          </button>
        </div>
        <MagneticLink href="/explore" variant="ghost">{labels.backToExplore}</MagneticLink>
        <p className={styles.closingQuiet}>{labels.accommodation}</p>
      </div>
    </div>
  </section>;
}
