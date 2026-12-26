"use client";

import Image from "next/image";
import { motion, type MotionStyle, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type BankState, riverLine, riverPath, type RiverRun } from "../lib/river-bank";
import styles from "./auth.module.css";
import type { RiverMotion } from "./use-river";
import { WIDE } from "./use-wide";

type Box = { width: number; height: number; run: RiverRun };
type Labels = { videoAlt: string; videoCredit: string; pauseVideo: string; playVideo: string };

/** People who save data get the photograph only. */
const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * The river between the two banks: Helifilm's reel clipped to a living bank line (lib/river-bank). It stands left of the
 * login form and right of the register form, and crosses the screen when the route changes.
 */
export function River({ motion: river, labels }: { motion: RiverMotion; labels: Labels }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();
  const [moving] = useState(() => !savesData());
  const [playing, setPlaying] = useState(false);
  /** Once the first frame is there the video stays on top of the photograph, paused or not. */
  const [started, setStarted] = useState(false);
  const box = useMotionValue<Box>({ width: 0, height: 0, run: "upright" });
  const withVideo = moving && !reduce;

  // Before the first paint, so the water never shows with straight edges.
  useLayoutEffect(() => {
    const element = boxRef.current;
    if (!element) return;
    const measure = () => box.set({ width: element.offsetWidth, height: element.offsetHeight, run: window.matchMedia(WIDE).matches ? "upright" : "across" });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);

  // Autoplay can be refused (low power mode); then the photograph stays and the button offers to play.
  useEffect(() => {
    videoRef.current?.play()?.catch(() => undefined);
  }, [withVideo]);

  const bank = (): BankState => ({
    surge: river.surge.get(),
    phase: river.phase.get(),
    lean: river.lean.get() + river.ripple.get(),
    leanAt: river.leanAt.get(),
  });
  const clipPath = useTransform(() => {
    const { width, height, run } = box.get();
    const d = riverPath(width, height, bank(), run);
    return d ? `path("${d}")` : "none";
  });
  const line = (inset: number) => {
    const { width, height, run } = box.get();
    return riverLine(width, height, bank(), run, inset);
  };
  const nearLine = useTransform(() => line(9));
  const farLine = useTransform(() => line(21));

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play()?.catch(() => undefined);
    else video.pause();
  }

  return (
    <div className={styles.channel}>
      <motion.div ref={boxRef} className={styles.river} style={{ clipPath, "--cross": river.cross, "--away": river.away } as MotionStyle}>
        <Image src="/auth-bih-helifilm.jpg" alt={labels.videoAlt} fill preload sizes="(min-width: 960px) 58vw, 100vw" className={styles.footage} />
        {withVideo && (
          <video
            ref={videoRef}
            className={styles.footage}
            data-started={started}
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
            onPlaying={() => { setStarted(true); setPlaying(true); }}
            onPause={() => setPlaying(false)}
          >
            <source src="/auth-bih-helifilm.mp4" type="video/mp4" />
          </video>
        )}
        <div className={styles.shade} aria-hidden="true" />
        <svg className={styles.depths} aria-hidden="true">
          <motion.path d={nearLine} />
          <motion.path d={farLine} />
        </svg>
        <div className={styles.caption}>
          {withVideo && (
            <button type="button" className={styles.playback} aria-label={playing ? labels.pauseVideo : labels.playVideo} onClick={toggle}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d={playing ? "M4 2.5v9M10 2.5v9" : "M4 2.2 11.4 7 4 11.8Z"} fill={playing ? "none" : "currentColor"} stroke="currentColor" strokeWidth={playing ? 2 : 1} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          <small>{labels.videoCredit}</small>
        </div>
      </motion.div>
    </div>
  );
}
