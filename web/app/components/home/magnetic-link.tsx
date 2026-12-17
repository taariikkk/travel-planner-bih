"use client";

import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import type { PointerEvent, ReactNode } from "react";
import { Arrow } from "./arrow";
import styles from "../../home.module.css";

type Props = { href: string; children: ReactNode; variant?: "primary" | "ghost" };

/** Link that leans toward the pointer and fills from the left on hover. */
export function MagneticLink({ href, children, variant = "primary" }: Props) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 220, damping: 18, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 220, damping: 18, mass: 0.4 });

  function onPointerMove(event: PointerEvent<HTMLSpanElement>) {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - rect.left - rect.width / 2) * 0.28);
    y.set((event.clientY - rect.top - rect.height / 2) * 0.4);
  }

  function reset() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.span className={styles.magnet} style={{ x: springX, y: springY }} onPointerMove={onPointerMove} onPointerLeave={reset}>
      <Link href={href} className={variant === "primary" ? styles.primary : styles.ghost}>
        <span className={styles.buttonLabel}>{children}</span>
        <span className={styles.buttonIcon}><Arrow /></span>
      </Link>
    </motion.span>
  );
}
