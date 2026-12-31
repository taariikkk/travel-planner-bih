"use client";

import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { ButtonHTMLAttributes, MouseEvent, PointerEvent, ReactNode } from "react";
import { Arrow } from "./arrow";
import { Tick } from "./tick";
import styles from "./tok.module.css";

type PillVariant = "primary" | "ghost";
type PillSize = "md" | "sm";

/** How far the pill follows the pointer, as a share of the pointer's offset from its centre. */
const PULL: Record<PillSize, readonly [x: number, y: number]> = { md: [0.28, 0.4], sm: [0.18, 0.25] };

function useMagnet(size: PillSize, maxPull = Infinity) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 220, damping: 18, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 220, damping: 18, mass: 0.4 });
  const [pullX, pullY] = PULL[size];

  function onPointerMove(event: PointerEvent<HTMLSpanElement>) {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const wanted = (event.clientX - rect.left - rect.width / 2) * pullX;
    x.set(Math.max(-maxPull, Math.min(maxPull, wanted)));
    y.set((event.clientY - rect.top - rect.height / 2) * pullY);
  }

  function onPointerLeave() {
    x.set(0);
    y.set(0);
  }

  return { style: { x: springX, y: springY }, onPointerMove, onPointerLeave };
}

function pillClass(variant: PillVariant, size: PillSize) {
  const base = variant === "primary" ? styles.primary : styles.ghost;
  return size === "sm" ? `${base} ${styles.small}` : base;
}

function magnetClass(className?: string) {
  return className ? `${styles.magnet} ${className}` : styles.magnet;
}

type MagneticLinkProps = { href: string; children: ReactNode; variant?: PillVariant; size?: PillSize; className?: string };

/** Link that leans toward the pointer and fills from the left on hover. */
export function MagneticLink({ href, children, variant = "primary", size = "md", className }: MagneticLinkProps) {
  const magnet = useMagnet(size);
  return (
    <motion.span className={magnetClass(className)} {...magnet}>
      <Link href={href} className={pillClass(variant, size)}>
        <span className={styles.buttonLabel}>{children}</span>
        <span className={styles.buttonIcon}><Arrow size={size === "sm" ? 15 : 18} /></span>
      </Link>
    </motion.span>
  );
}

type MagneticButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
  children: ReactNode;
  variant?: PillVariant;
  size?: PillSize;
  /** Shows a turning ring instead of the arrow and ignores presses until the work is done. */
  pending?: boolean;
  /** Stands in the button instead of the arrow. */
  icon?: ReactNode;
  /** The work succeeded: a tick replaces the arrow while the next screen loads. Presses are ignored here too. */
  done?: boolean;
  /** Most pixels the pill may lean sideways; for one as wide as its column, where the usual share is too far. */
  maxPull?: number;
  className?: string;
};

/** Button twin of MagneticLink. While pending it stays focusable, so keyboard users keep their place. */
export function MagneticButton({ children, variant = "primary", size = "md", icon, pending = false, done = false, maxPull, className, onClick, type = "button", ...rest }: MagneticButtonProps) {
  const magnet = useMagnet(size, maxPull);

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (pending || done) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <motion.span className={magnetClass(className)} {...magnet}>
      <button {...rest} type={type} className={pillClass(variant, size)} aria-busy={pending || undefined} onClick={handleClick}>
        <span className={styles.buttonLabel}>{children}</span>
        <span className={styles.buttonIcon} data-own={icon ? "" : undefined}>
          {done ? <Tick size={size === "sm" ? 15 : 18} /> : pending ? <span className={styles.spinner} aria-hidden="true" /> : icon ?? <Arrow size={size === "sm" ? 15 : 18} />}
        </span>
      </button>
    </motion.span>
  );
}
