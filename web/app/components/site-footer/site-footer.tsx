"use client";

import Link from "next/link";
import { BIH_OUTLINE_PATH, BIH_SIZE } from "../../lib/bih-geo";
import { text } from "../../lib/i18n";
import { getNavigationItems } from "../../lib/navigation";
import { BrandMark } from "../brand-mark";
import { useLanguage } from "../language-provider";
import styles from "./site-footer.module.css";

/** Footer for pages in the night design: brand, the two public links and where the data and photos come from. */
export function SiteFooter() {
  const t = text[useLanguage()];
  const links = getNavigationItems(false).filter((item) => item.key === "publicExplore" || item.key === "how");

  return (
    <footer className={styles.footer}>
      <svg className={styles.outline} viewBox={`0 0 ${BIH_SIZE.width} ${BIH_SIZE.height}`} aria-hidden="true">
        <path d={BIH_OUTLINE_PATH} />
      </svg>
      <div className={styles.top}>
        <div className={styles.brandBlock}>
          <Link href="/" className={styles.brand}>
            <BrandMark size={30} />
            <span>Travel Planner <strong>BiH</strong></span>
          </Link>
          <p className={styles.tagline}>{t.home.footer}</p>
        </div>
        <ul className={styles.links}>
          {links.map((item) => (
            <li key={item.key}><Link href={item.href}>{t.navigation[item.key]}</Link></li>
          ))}
        </ul>
      </div>
      <p className={styles.sources}>
        <span>{t.site.data}</span>
        <span>{t.site.photos}</span>
      </p>
    </footer>
  );
}
