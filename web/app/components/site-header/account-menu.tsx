"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FocusEvent, useEffect, useRef, useState } from "react";
import { getAccountItems, isActivePath } from "../../lib/navigation";
import { text } from "../../lib/i18n";
import { useAuth } from "../auth-provider";
import { useLanguage } from "../language-provider";
import { easeOutExpo } from "../tok/motion-presets";
import styles from "./site-header.module.css";

/** The signed-in user's initial, in the editorial italic; a dot when the profile could not load. */
export function UserInitial({ className }: { className?: string }) {
  const language = useLanguage();
  const { user } = useAuth();
  const initial = user?.displayName.trim().slice(0, 1).toLocaleUpperCase(language) || "·";
  return <span className={className} aria-hidden="true">{initial}</span>;
}

/**
 * Avatar button in the bar that opens a small panel with the account: who is signed in,
 * settings and signing out. A disclosure, not an ARIA menu, so Tab moves through it as usual.
 */
export function AccountMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const language = useLanguage();
  const labels = text[language].navigation;
  const { user, signOut } = useAuth();
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The panel belongs to the page it was opened on, so any navigation closes it.
  const [panel, setPanel] = useState({ open: false, path: pathname });
  const open = panel.open && panel.path === pathname;

  function close(restoreFocus: boolean) {
    setPanel({ open: false, path: pathname });
    if (restoreFocus) buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      setPanel((current) => ({ ...current, open: false }));
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPanel((current) => ({ ...current, open: false }));
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
    if (open) close(false);
  }

  return (
    <div ref={rootRef} className={styles.account} onBlur={onBlur}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.avatar}
        aria-expanded={open}
        aria-controls="account-panel"
        aria-label={user ? `${labels.account}: ${user.displayName}` : labels.account}
        onClick={() => (open ? close(false) : setPanel({ open: true, path: pathname }))}
      >
        <UserInitial />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="account-panel"
            className={styles.accountPanel}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6, transition: { duration: 0.2 } }}
            transition={{ duration: reduce ? 0.15 : 0.45, ease: easeOutExpo }}
          >
            <div className={styles.accountUser}>
              <UserInitial className={styles.accountInitial} />
              <div>
                <strong>{user?.displayName}</strong>
                <small>{user?.email}</small>
              </div>
            </div>
            <ul className={styles.accountLinks}>
              {getAccountItems().map((item) => (
                <li key={item.key}>
                  <Link href={item.href} aria-current={isActivePath(pathname, item.href) ? "page" : undefined} onClick={() => close(false)}>
                    {labels[item.key]}
                  </Link>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => { close(false); signOut(); router.replace("/"); }}>
                  {labels.logout}
                </button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
