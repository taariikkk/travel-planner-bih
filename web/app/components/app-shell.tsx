"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getAuthModeHref } from "../lib/auth-return-to";
import { hasSiteHeader, isNightRoute, isProtectedPath } from "../lib/navigation";
import { text } from "../lib/i18n";
import { useAuth } from "./auth-provider";
import { BrandMark } from "./brand-mark";
import { useLanguage } from "./language-provider";
import { shouldRenderNeutralShell } from "./app-shell-state";
import { SiteHeader } from "./site-header/site-header";
import { useHeaderState } from "./site-header/use-header-state";
import styles from "./app-shell.module.css";

const subscribeToHydration = () => () => {};

/**
 * One shell for every visitor: the floating header island above the page, signed in or not.
 * The header itself chooses its links from the session. Login and register go without it (hasSiteHeader).
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const language = useLanguage();
  const labels = text[language].navigation;
  const { status } = useAuth();
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const protectedPage = isProtectedPath(pathname);
  const theme = isNightRoute(pathname) ? "night" : "paper";
  const withHeader = hasSiteHeader(pathname);
  const headerState = useHeaderState();
  // The menu belongs to the page it was opened on, so any navigation closes it.
  const [menu, setMenu] = useState({ open: false, path: pathname });
  const menuOpen = menu.open && menu.path === pathname;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    // With its query: what was picked on /recommendations is in the address.
    if (status === "guest" && protectedPage) router.replace(getAuthModeHref("/login", `${pathname}${window.location.search}`));
  }, [pathname, protectedPage, router, status]);

  if (shouldRenderNeutralShell(hydrated, status, protectedPage)) {
    return <div className={styles.neutral} data-theme={theme}>
      <Link href="/" className={styles.neutralBrand}><BrandMark /><span>Travel Planner <strong>BiH</strong></span></Link>
      <p role="status">{labels.loading}</p>
    </div>;
  }

  // Without a header there is nothing to skip either. The page keeps its place in the tree, so it is not mounted twice.
  return <div className={styles.shell} data-theme={theme} data-header={withHeader ? headerState : "none"}>
    {withHeader && <a className={styles.skip} href="#main-content" inert={menuOpen}>{text[language].home.skip}</a>}
    {withHeader && <SiteHeader theme={theme} state={headerState} menuOpen={menuOpen} onMenuOpenChange={(open) => setMenu({ open, path: pathname })} />}
    <div id="main-content" className={styles.content} inert={menuOpen}>{children}</div>
  </div>;
}
