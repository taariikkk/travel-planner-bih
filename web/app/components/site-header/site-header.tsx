"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useRef, useState } from "react";
import { getNavigationItems, isActivePath } from "../../lib/navigation";
import { text } from "../../lib/i18n";
import { BrandMark } from "../brand-mark";
import { LanguageSwitcher } from "../language-switcher";
import { useLanguage } from "../language-provider";
import { MagneticLink } from "../tok/magnetic-link";
import { springSnappy } from "../tok/motion-presets";
import { MobileMenu } from "./mobile-menu";
import type { HeaderState } from "./use-header-state";
import styles from "./site-header.module.css";

type Theme = "night" | "paper";

/** Label that rolls up to a second copy on hover; the copy is hidden from assistive tech. */
export function RollLabel({ children }: { children: string }) {
  return <span className={styles.roll}><span>{children}</span><span aria-hidden="true">{children}</span></span>;
}

/** The active route's dot slides between links; a link that is still loading pulses its own dot. */
function NavDot({ active }: { active: boolean }) {
  const { pending } = useLinkStatus();
  return <>
    {active && <motion.span layoutId="nav-active" className={styles.navDot} transition={springSnappy} aria-hidden="true" />}
    <span className={styles.navPending} data-pending={pending || undefined} aria-hidden="true" />
  </>;
}

type Props = {
  theme: Theme;
  state: HeaderState;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
};

export function SiteHeader({ theme, state, menuOpen, onMenuOpenChange }: Props) {
  const pathname = usePathname();
  const labels = text[useLanguage()].navigation;
  const reduce = useReducedMotion();
  const [hovered, setHovered] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 160, damping: 30, mass: 0.3 });

  const items = getNavigationItems(false);
  const navItems = items.filter((item) => item.key === "how" || item.key === "publicExplore");

  function closeMenu(restoreFocus: boolean) {
    onMenuOpenChange(false);
    if (restoreFocus) menuButtonRef.current?.focus();
  }

  return (
    <header ref={headerRef} className={styles.header} data-theme={theme} data-state={menuOpen ? "top" : state} data-menu={menuOpen ? "open" : undefined}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label={`Travel Planner BiH — ${labels.home}`}>
          <BrandMark size={34} />
          <span className={styles.brandText}><span className={styles.brandName}>Travel Planner&nbsp;</span><strong>BiH</strong></span>
        </Link>

        <nav className={styles.nav} aria-label={labels.main} onPointerLeave={() => setHovered(null)}>
          {navItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <Link
                key={item.key}
                href={item.href}
                className={styles.navLink}
                aria-current={active ? "page" : undefined}
                onPointerEnter={() => setHovered(item.key)}
                onFocus={() => setHovered(item.key)}
                onBlur={() => setHovered(null)}
              >
                <AnimatePresence>
                  {hovered === item.key && (
                    <motion.span
                      layoutId="nav-hover"
                      className={styles.navHover}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={reduce ? { duration: 0 } : springSnappy}
                      aria-hidden="true"
                    />
                  )}
                </AnimatePresence>
                <RollLabel>{labels[item.key]}</RollLabel>
                <NavDot active={active} />
              </Link>
            );
          })}
        </nav>

        <div className={styles.actions}>
          <Link href="/login" className={styles.login} aria-current={isActivePath(pathname, "/login") ? "page" : undefined}>
            <RollLabel>{labels.login}</RollLabel>
          </Link>
          <LanguageSwitcher className={styles.language} />
          <MagneticLink href="/register" size="sm">{labels.register}</MagneticLink>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          className={styles.menuButton}
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => (menuOpen ? closeMenu(false) : onMenuOpenChange(true))}
        >
          <span>{labels.menuLabel}</span>
          <span className={styles.menuIcon} aria-hidden="true">
            <motion.i animate={menuOpen ? { y: 3, rotate: 45 } : { y: 0, rotate: 0 }} transition={reduce ? { duration: 0 } : springSnappy} />
            <motion.i animate={menuOpen ? { y: -3, rotate: -45 } : { y: 0, rotate: 0 }} transition={reduce ? { duration: 0 } : springSnappy} />
          </span>
        </button>

        <motion.span className={styles.progress} style={{ scaleX: reduce ? scrollYProgress : smoothProgress }} aria-hidden="true" />
      </div>

      <MobileMenu open={menuOpen} onClose={closeMenu} theme={theme} trapRef={headerRef} />
    </header>
  );
}
