"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { DestinationPhoto } from "../../destinations/[slug]/destination-photo";
import { CardPlaceholder } from "../../explore/card-placeholder";
import type { TripDestination } from "../../lib/api";
import { text } from "../../lib/i18n";
import { creditedPhoto } from "../../lib/photo-credit";
import { useLanguage } from "../language-provider";
import { easeOutExpo } from "../tok/motion-presets";
import { PhotoCredit } from "../tok/photo-credit";
import styles from "./trip-arch.module.css";

type Props = {
  /** The trip's first destination; without one the arch holds the outline of BiH. */
  destination: TripDestination | undefined;
  sizes: string;
  className?: string;
};

/**
 * A trip's photo in the span of a stone bridge, with its credit below. The alt text is empty because the
 * destination is always named in the text beside it. `--arch-line` recolours the inner line from outside.
 */
export function TripArch({ destination, sizes, className }: Props) {
  const reduce = useReducedMotion();
  const label = text[useLanguage()].trips.photo;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const credited = creditedPhoto(destination?.imageUrl, destination?.imageAttribution);
  const photo = credited && credited.src !== failedSrc ? credited : null;

  return (
    <div className={className ? `${styles.figure} ${className}` : styles.figure}>
      <div className={styles.arch}>
        <motion.div
          className={styles.reveal}
          initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
          whileInView={{ clipPath: "circle(150% at 50% 100%)" }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 1.4, ease: easeOutExpo }}
        >
          {photo
            ? <DestinationPhoto src={photo.src} alt="" sizes={sizes} className={styles.image} onUnavailable={() => setFailedSrc(photo.src)} />
            : <CardPlaceholder type={destination?.type ?? ""} latitude={destination?.latitude ?? null} longitude={destination?.longitude ?? null} showType={false} />}
        </motion.div>
      </div>
      {photo && <p className={styles.credit}><PhotoCredit label={label} credit={photo.credit} /></p>}
    </div>
  );
}
