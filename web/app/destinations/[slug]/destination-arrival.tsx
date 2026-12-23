"use client";

import Link from "next/link";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Arrow } from "../../components/tok/arrow";
import { easeOutExpo, LINE_HIDDEN } from "../../components/tok/motion-presets";
import { PhotoCredit } from "../../components/tok/photo-credit";
import tok from "../../components/tok/tok.module.css";
import { BIH_PROJECTION, BIH_SIZE } from "../../lib/bih-geo";
import { projectToBih } from "../../lib/bih-projection";
import { formatDestinationType, formatLocation, type Language, text } from "../../lib/i18n";
import {
  ARRIVAL_TIMING, arrivalMode, calloutSide, lensFrame, plateLayout, plateToStage, shouldDrawSarajevoLine, type Size,
} from "./arrival-geometry";
import { ArrivalPlate } from "./arrival-plate";
import { DestinationPhoto } from "./destination-photo";
import type { ArrivalFacts } from "./destination-statistics";
import type { Destination } from "./types";
import styles from "./arrival.module.css";

type Props = {
  name: string;
  type?: string;
  region: string;
  latitude?: number | null;
  longitude?: number | null;
  imageUrl?: string | null;
  imageAttribution?: Destination["imageAttribution"];
  /** Alt text of a curated photo in the page language; a generic one otherwise. */
  imageAlt?: string | null;
  facts: ArrivalFacts;
  distanceFromSarajevoKm?: number | null;
  weather: ReactNode;
  favorite: ReactNode;
  addToPlan: ReactNode;
  language: Language;
};

const ASPECT = BIH_SIZE.width / BIH_SIZE.height;
const COMPACT_BELOW = 720;
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
/** False on the server and while hydrating, true afterwards, without a state update in an effect. */
const subscribeNothing = () => () => {};

/**
 * The arrival. A full-screen photo that, on scroll, rounds off, shrinks and sails into a lens on the
 * destination's real spot on the BiH outline; the facts and the line to Sarajevo appear around it.
 * Without a photo the outline itself is the hero. The DOM is the same with reduced motion: CSS turns
 * the sequence into a still photo followed by a still plate.
 */
export function DestinationArrival({
  name, type, region, latitude, longitude, imageUrl, imageAttribution, imageAlt, facts, distanceFromSarajevoKm, weather, favorite, addToPlan, language,
}: Props) {
  const labels = text[language].destinationPage.arrival;
  const reduce = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Size | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [scrolledIn, setScrolledIn] = useState(false);
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const point = projectToBih(BIH_PROJECTION, BIH_SIZE, latitude, longitude, 0);
  const attributed = Boolean(imageUrl && imageAttribution?.author && imageAttribution.license && imageAttribution.url);
  const mode = arrivalMode({ hasPhoto: attributed && !photoFailed, hasCoordinates: point !== null });
  const sequence = mode === "lens";
  const location = formatLocation(region, language);

  const compact = (stage?.width ?? COMPACT_BELOW) < COMPACT_BELOW;
  const lensRadius = compact ? 32 : 44;
  const plate = stage ? plateLayout(stage, compact, ASPECT) : null;
  const pin = plate && point ? plateToStage(plate, point, BIH_SIZE) : null;
  const side = pin && stage ? calloutSide(pin, stage) : "right";

  useIsomorphicLayoutEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const measure = () => setStage({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);


  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ["start start", "end end"] });
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const clipPath = useMotionValue("none");
  const copyOpacity = useTransform(scrollYProgress, [ARRIVAL_TIMING.copyFadeStart, ARRIVAL_TIMING.copyFadeEnd], [1, 0]);
  const copyY = useTransform(scrollYProgress, [ARRIVAL_TIMING.copyFadeStart, ARRIVAL_TIMING.copyFadeEnd], [0, -24]);
  const plateOpacity = useTransform(scrollYProgress, [ARRIVAL_TIMING.irisStart, ARRIVAL_TIMING.irisEnd * 0.9], [0, 1]);
  const copyPointer = useTransform(copyOpacity, [0, 0.15, 1], ["none", "auto", "auto"]);

  const stageWidth = stage?.width;
  const stageHeight = stage?.height;
  const pinX = pin?.x;
  const pinY = pin?.y;
  const apply = useCallback((progress: number) => {
    if (stageWidth === undefined || stageHeight === undefined || pinX === undefined || pinY === undefined) return;
    const t = clamp01((progress - ARRIVAL_TIMING.irisStart) / (ARRIVAL_TIMING.irisEnd - ARRIVAL_TIMING.irisStart));
    const frame = lensFrame({ width: stageWidth, height: stageHeight }, { x: pinX, y: pinY }, lensRadius, t);
    x.set(frame.x);
    y.set(frame.y);
    scale.set(frame.scale);
    clipPath.set(`circle(${frame.clipRadius.toFixed(2)}px at 50% 50%)`);
  }, [clipPath, lensRadius, pinX, pinY, scale, stageHeight, stageWidth, x, y]);

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    if (!sequence || reduce) return;
    apply(progress);
    const reached = progress >= ARRIVAL_TIMING.revealAt;
    setScrolledIn((current) => (current === reached ? current : reached));
  });

  // A resize or a late measurement moves the pin; the photo follows without waiting for the next scroll.
  useEffect(() => {
    if (sequence && !reduce) apply(scrollYProgress.get());
  }, [apply, reduce, scrollYProgress, sequence]);

  // `mounted` keeps the first client render identical to the server's, whatever the motion preference.
  const revealed = sequence ? (mounted && Boolean(reduce)) || scrolledIn : mounted;
  const plateStyle = plate ? ({
    "--plate-left": `${plate.left}px`, "--plate-top": `${plate.top}px`, "--plate-width": `${plate.width}px`,
  } as CSSProperties) : undefined;
  const credit = attributed && !photoFailed && imageAttribution ? imageAttribution : null;
  const showPhoto = attributed && !photoFailed && imageUrl;

  return (
    <section
      ref={sectionRef}
      className={styles.arrival}
      data-mode={mode}
      data-compact={compact || undefined}
      aria-labelledby="destination-title"
    >
      <div ref={stageRef} className={styles.stage}>
        {(mode === "lens" || mode === "map" || mode === "plain") && (
          <motion.div className={styles.plateLayer} style={sequence ? { opacity: plateOpacity } : undefined}>
            <ArrivalPlate
              className={styles.platePlaced}
              style={plateStyle}
              point={mode === "plain" ? null : point}
              name={name}
              location={location}
              facts={facts}
              factsLabel={labels.facts}
              seaLabel={text[language].home.heroBorders.sea}
              showSarajevoLine={shouldDrawSarajevoLine(distanceFromSarajevoKm)}
              revealed={revealed}
              side={side}
              compact={compact}
              pulse={mode === "map"}
              lensPhoto={sequence && imageUrl ? (
                <DestinationPhoto src={imageUrl} alt="" sizes="120px" className={styles.photoImage} />
              ) : null}
            />
          </motion.div>
        )}

        {showPhoto && (
          <motion.div
            className={styles.photoLayer}
            style={sequence ? { x, y, scale, clipPath } : undefined}
          >
            <DestinationPhoto
              src={imageUrl}
              alt={imageAlt?.trim() || labels.photoAlt(name)}
              sizes="100vw"
              preload
              fetchPriority="high"
              className={styles.photoImage}
              onUnavailable={() => setPhotoFailed(true)}
            />
            <span className={styles.photoShade} aria-hidden="true" />
          </motion.div>
        )}

        <motion.div
          className={styles.copy}
          style={sequence ? { opacity: copyOpacity, y: copyY, pointerEvents: copyPointer } : undefined}
        >
          <Link href="/explore" className={`${tok.ghost} ${tok.small} ${styles.back}`}>
            <span className={tok.buttonIcon}><span className={styles.flip}><Arrow size={15} /></span></span>
            <span className={tok.buttonLabel}>{labels.back}</span>
          </Link>
          <p className={styles.location}>{location}</p>
          <h1 id="destination-title" className={styles.title}>
            <span className={tok.lineMask}>
              <motion.span
                className={tok.line}
                initial={{ y: LINE_HIDDEN }}
                animate={{ y: "0%" }}
                transition={reduce ? { duration: 0 } : { duration: 1.2, delay: 0.25, ease: easeOutExpo }}
              >
                {name}
              </motion.span>
            </span>
          </h1>
          {type && <p className={styles.type}>{formatDestinationType(type, language)}</p>}
        </motion.div>

        <div className={styles.toolbar}>
          {weather}
          {favorite}
          {addToPlan}
          {credit && <PhotoCredit className={styles.credit} label={labels.photo} credit={credit} />}
        </div>
      </div>
    </section>
  );
}
