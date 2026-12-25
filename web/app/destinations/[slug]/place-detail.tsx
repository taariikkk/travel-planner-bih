"use client";

import { useEffect, useRef, useState } from "react";
import { Arrow } from "../../components/tok/arrow";
import tok from "../../components/tok/tok.module.css";
import { text, type Language } from "../../lib/i18n";
import { AddedToDay, AddToDayButton } from "./add-to-plan";
import { MAP_ICON_PATHS, validMapPlace } from "./map-presentation";
import { getPlaceMarkerKind } from "./place-explorer-data";
import { placeDescription } from "./place-format";
import { directionsUrl, priceDots, safeExternalUrl, telHref, websiteLabel } from "./place-links";
import type { Place } from "./types";
import styles from "./places-explorer.module.css";

type Props = {
  place: Place;
  /** Formatted distance from the centre, empty when unknown. */
  distance: string;
  language: Language;
  saved: boolean;
  savePending: boolean;
  saveDisabled: boolean;
  saveMessage: string;
  onToggleSave(): void;
  onBack(): void;
};

export function PlaceIcon({ category, size = 18 }: { category: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={MAP_ICON_PATHS[getPlaceMarkerKind(category)]} />
  </svg>;
}

function HeartIcon({ filled }: { filled: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>;
}

export function PlaceDetail({ place, distance, language, saved, savePending, saveDisabled, saveMessage, onToggleSave, onBack }: Props) {
  const labels = text[language].destinationPage.explorer;
  const notes = text[language].destinationPage.story.languageNote;
  const categories = text[language].destinationExtras.categories;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);
  const metadata = place.metadata;
  const description = placeDescription(place, language);
  const address = metadata?.address?.trim() || null;
  const cuisine = metadata?.cuisine?.trim() || null;
  const dots = priceDots(metadata?.priceLevel);
  const priceLevel = metadata?.priceLevel?.toLowerCase() as keyof typeof labels.prices | undefined;
  const phoneHref = telHref(metadata?.phone);
  const phoneText = metadata?.phone?.split(/[;,]/)[0].trim() ?? "";
  const website = safeExternalUrl(metadata?.website);
  const sourceUrl = safeExternalUrl(metadata?.sourceUrl);
  const verifiedAt = metadata?.lastVerifiedAt ? new Date(metadata.lastVerifiedAt) : null;
  const verified = verifiedAt && Number.isFinite(verifiedAt.getTime())
    ? new Intl.DateTimeFormat(language, { day: "numeric", month: "long", year: "numeric" }).format(verifiedAt)
    : null;
  const category = categories[place.category as keyof typeof categories] ?? place.category;

  // The heading takes focus when the details open, so keyboard and screen reader
  // users land on the place they chose.
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);

  async function copyAddress(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Clipboard access denied: the address stays visible and selectable.
    }
  }

  return <div className={styles.detail}>
    <button type="button" className={styles.back} onClick={onBack}>
      <span className={styles.backIcon}><Arrow size={15} /></span>
      {labels.back}
    </button>

    <div className={styles.detailScroll}>
      <p className={styles.detailCategory}><PlaceIcon category={place.category} size={16} />{category}</p>
      <h3 ref={headingRef} tabIndex={-1} className={styles.detailName} data-detail-heading="">{place.name}</h3>
      {distance ? <p className={styles.detailDistance}>{labels.fromCentre(distance)}</p> : null}

      {description ? <div className={styles.description}>
        <p lang={description.language}>{description.text}</p>
        {description.language !== language ? <p className={styles.languageNote}>{notes[description.language]}</p> : null}
      </div> : null}

      <dl className={styles.facts}>
        {address ? <div className={styles.fact}>
          <dt>{labels.address}</dt>
          <dd className={styles.factValue}>
            <span>{address}</span>
            <button type="button" className={styles.copy} onClick={() => void copyAddress(address)}>{copied ? labels.addressCopied : labels.copyAddress}</button>
          </dd>
        </div> : null}
        {cuisine ? <div className={styles.fact}><dt>{labels.cuisine}</dt><dd>{cuisine}</dd></div> : null}
        {dots && priceLevel ? <div className={styles.fact}>
          <dt>{labels.price}</dt>
          <dd>
            <span className={styles.dots} aria-hidden="true">{[1, 2, 3].map((dot) => <span key={dot} data-on={dot <= dots || undefined} />)}</span>
            <span className={tok.visuallyHidden}>{labels.prices[priceLevel]}</span>
          </dd>
        </div> : null}
        {phoneHref ? <div className={styles.fact}><dt>{labels.phone}</dt><dd><a href={phoneHref}>{phoneText}</a></dd></div> : null}
        {website ? <div className={styles.fact}><dt>{labels.website}</dt><dd><a href={website} target="_blank" rel="noopener noreferrer">{websiteLabel(website)}</a></dd></div> : null}
      </dl>
      <p className={tok.visuallyHidden} aria-live="polite">{copied ? labels.addressCopied : ""}</p>

      <div className={styles.actions}>
        <button type="button" className={`${tok.primary} ${tok.small}`} aria-pressed={saved} aria-busy={savePending || undefined} disabled={saveDisabled} onClick={onToggleSave}>
          <span className={tok.buttonLabel}>{saved ? labels.saved : labels.save}</span>
          <span className={tok.buttonIcon}><HeartIcon filled={saved} /></span>
        </button>
        <AddToDayButton place={place} />
        {validMapPlace(place) ? <a className={`${tok.ghost} ${tok.small}`} href={directionsUrl(place.latitude, place.longitude)} target="_blank" rel="noopener noreferrer">
          <span className={tok.buttonLabel}>{labels.directions}</span>
          <span className={tok.buttonIcon}><Arrow size={15} /></span>
        </a> : null}
      </div>
      <AddedToDay placeId={place.id} />
      <p className={styles.saveStatus} aria-live="polite">{saveMessage}</p>

      {metadata?.source === "manual" || metadata?.source === "osm" ? <p className={styles.source}>
        {metadata.source === "manual"
          ? labels.sourceManual
          : sourceUrl ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer">{labels.sourceOsm}</a> : labels.sourceOsm}
        {verified ? `, ${labels.verified(verified)}` : null}
      </p> : null}
    </div>
  </div>;
}
