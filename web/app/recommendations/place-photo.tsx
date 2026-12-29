"use client";

import { useState } from "react";
import { useLanguage } from "../components/language-provider";
import { PhotoCredit } from "../components/tok/photo-credit";
import { DestinationPhoto } from "../destinations/[slug]/destination-photo";
import { BIH_OUTLINE_PATH, BIH_PROJECTION, BIH_SIZE } from "../lib/bih-geo";
import { projectToBih } from "../lib/bih-projection";
import { formatLocation, text } from "../lib/i18n";
import { creditedPhoto } from "../lib/photo-credit";
import type { Layer } from "../lib/shown-places";
import styles from "./places.module.css";
import type { RankedPlace } from "./use-recommendations";

/** The photo in a row of the list, about as wide as the left bank. The large photo begins with the same copy. */
const BESIDE_COMPUTER = "(max-width: 1007px) 430px, (max-width: 1775px) 43vw, 750px";
/** On a phone it is as wide as the page, but low and in the shade. So this asks for less: the copy of 960 pixels, half as heavy. */
export const ROW_SIZES = `(max-width: 899px) 62vw, ${BESIDE_COMPUTER}`;
/** On a phone it grows into the photo of the open place. That is taller than a landscape photo as wide as the page. */
export const OPEN_SIZES = `(max-width: 421px) 160vw, (max-width: 675px) 675px, (max-width: 899px) 100vw, ${BESIDE_COMPUTER}`;
/** The large photo covers a box that is taller than wide, so it has to be wider than the box. */
const LARGE_SIZES = "(min-width: 1600px) 1480px, 1200px";
const WIDEST = 1920;

/** Around the outline of the country, so that its border is not cut off. */
const PAD = 14;
const VIEW_BOX = `${-PAD} ${-PAD} ${BIH_SIZE.width + 2 * PAD} ${BIH_SIZE.height + 2 * PAD}`;

type Props = { layers: readonly Layer<RankedPlace>[]; places: readonly RankedPlace[]; open: RankedPlace | null };

/** The large photo of the open place, over the ones before it, with its credit and a map of where the places are. */
export function PlacePhoto({ layers, places, open }: Props) {
  const language = useLanguage();
  const t = text[language];
  const top = layers[layers.length - 1];
  const credit = creditedPhoto(top?.place.imageUrl, top?.place.imageAttribution)?.credit;

  return (
    <div className={styles.photo} data-part="photo">
      <div className={styles.shore} data-part="shore">
        {layers.map(({ key, place }) => <LargePhoto key={key} layer={key} place={place} covered={key !== top.key} />)}
      </div>
      <svg className={styles.map} viewBox={VIEW_BOX} role="img" aria-label={open ? formatLocation(open.region, language) : t.destination.country}>
        <path d={BIH_OUTLINE_PATH} />
        {places.map(({ id, latitude, longitude }) => {
          const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude);
          return point && <circle key={id} data-part="dot" data-id={id} cx={point[0]} cy={point[1]} r={44} />;
        })}
      </svg>
      {credit && <PhotoCredit className={styles.credit} label={t.rec.photoBy} credit={credit} />}
    </div>
  );
}

function LargePhoto({ layer, place, covered }: { layer: number; place: RankedPlace; covered: boolean }) {
  const t = text[useLanguage()];
  const [sharp, setSharp] = useState(false);
  const photo = creditedPhoto(place.imageUrl, place.imageAttribution);

  return (
    <div className={styles.layer} data-part="layer" data-key={layer} aria-hidden={covered || undefined}>
      {/* The copy from the list is there at once, and the sharp one comes over it. Without either the place keeps a dark surface. */}
      <div className={styles.large} data-part="layer-picture">
        {photo && <DestinationPhoto src={photo.src} alt="" sizes={ROW_SIZES} loading="eager" className={styles.image} />}
        {photo && (
          <div className={styles.sharp} data-loaded={sharp || undefined}>
            <DestinationPhoto
              src={photo.src} alt={place.imageAlt ?? t.explore.imageAlt(place.name)} sizes={LARGE_SIZES} widest={WIDEST} className={styles.image}
              loading="eager" fetchPriority="high" onReady={() => setSharp(true)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
