"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type RefObject, useEffect, useEffectEvent, useRef } from "react";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../../lib/bih-geo";
import { text } from "../../lib/i18n";
import { getAccountItems, getNavigationItems, isActivePath } from "../../lib/navigation";
import { useAuth } from "../auth-provider";
import { LanguageSwitcher } from "../language-switcher";
import { useLanguage } from "../language-provider";
import { MagneticLink } from "../tok/magnetic-link";
import { easeInOutQuart, easeOutExpo } from "../tok/motion-presets";
import { UserInitial } from "./account-menu";
import styles from "./site-header.module.css";

type Props = {
  open: boolean;
  onClose: (restoreFocus: boolean) => void;
  theme: "night" | "paper";
  /** The header that holds both the menu toggle and this panel; Tab cycles inside it. */
  trapRef: RefObject<HTMLElement | null>;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Full-screen navigation below 960 px. The rest of the page is inert while it is open (AppShell),
 * so the toggle in the bar stays the visible, reachable way to close it.
 */
export function MobileMenu({ open, onClose, theme, trapRef }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const language = useLanguage();
  const labels = text[language].navigation;
  const { status, user, signOut } = useAuth();
  const reduce = useReducedMotion();
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const signedIn = status === "authenticated";
  const links = signedIn
    ? [...getNavigationItems(true), ...getAccountItems()]
    : getNavigationItems(false).filter((item) => item.key !== "register");

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose(true);
      return;
    }
    const root = trapRef.current;
    if (event.key !== "Tab" || !root) return;
    const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => element.getClientRects().length > 0);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const previousOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    firstLinkRef.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const curtain = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } }
    : {
        initial: { clipPath: "inset(0% 0% 100% 0%)" },
        animate: { clipPath: "inset(0% 0% 0% 0%)" },
        exit: { clipPath: "inset(0% 0% 100% 0%)", transition: { duration: 0.55, ease: easeInOutQuart } },
        transition: { duration: 0.8, ease: easeOutExpo },
      };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="site-menu"
          className={styles.menu}
          data-theme={theme}
          data-dense={links.length > 4 || undefined}
          role="dialog"
          aria-label={labels.menuLabel}
          onClick={(event) => {
            // Any link closes the menu, including one to the page that is already open.
            if (event.target instanceof Element && event.target.closest("a")) onClose(false);
          }}
          {...curtain}
        >
          <svg className={styles.menuOutline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
            <motion.path
              d={BIH_OUTLINE_PATH}
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.8, delay: 0.2, ease: easeInOutQuart }}
            />
          </svg>

          <ol className={styles.menuList}>
            {links.map((item, index) => {
              const active = isActivePath(pathname, item.href);
              return (
                <li key={item.key} className={styles.menuItem}>
                  <span className={styles.menuIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <span className={styles.menuMask}>
                    <motion.span
                      className={styles.menuLine}
                      initial={reduce ? false : { y: "110%" }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.9, delay: 0.18 + index * 0.07, ease: easeOutExpo }}
                    >
                      <Link
                        ref={index === 0 ? firstLinkRef : undefined}
                        href={item.href}
                        className={styles.menuLink}
                        aria-current={active ? "page" : undefined}
                      >
                        {labels[item.key]}
                      </Link>
                    </motion.span>
                  </span>
                </li>
              );
            })}
          </ol>

          <motion.div
            className={styles.menuFooter}
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.45, ease: easeOutExpo }}
          >
            {signedIn ? (
              <>
                <div className={styles.menuUser}>
                  <UserInitial className={styles.accountInitial} />
                  <div><strong>{user?.displayName}</strong><small>{user?.email}</small></div>
                </div>
                <div className={styles.menuFooterRow}>
                  <LanguageSwitcher className={styles.language} />
                  <button type="button" className={styles.menuLogout} onClick={() => { onClose(false); signOut(); router.replace("/"); }}>
                    {labels.logout}
                  </button>
                </div>
              </>
            ) : (
              <>
                <LanguageSwitcher className={styles.language} />
                <MagneticLink href="/register" className={styles.menuCta}>{labels.register}</MagneticLink>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
