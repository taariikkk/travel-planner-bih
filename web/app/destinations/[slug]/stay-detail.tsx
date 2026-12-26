"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useShowEur } from "../../components/budget/use-show-eur";
import { Arrow } from "../../components/tok/arrow";
import { PhotoCredit } from "../../components/tok/photo-credit";
import tok from "../../components/tok/tok.module.css";
import { isPriceOld } from "../../lib/accommodations";
import type { Accommodation } from "../../lib/api";
import { toEur } from "../../lib/budget";
import { formatDate, formatEurRange, formatKmRange, text, type Language } from "../../lib/i18n";
import { creditedPhoto } from "../../lib/photo-credit";
import { AddedStayCost, AddStayCostButton } from "./add-to-plan";
import { DestinationPhoto } from "./destination-photo";
import { PlaceIcon } from "./place-detail";
import { formatDistance } from "./place-format";
import { directionsUrl, safeExternalUrl, telHref } from "./place-links";
import explorer from "./places-explorer.module.css";
import styles from "./stays.module.css";
import { sarajevoDate } from "./weather-presentation";

type FactsProps = {
  stay: Accommodation;
  language: Language;
  /** Stands before the directions. */
  children?: ReactNode;
};

/** What we know about one object: its description and photo, then the address, the price with its source, and what to do next. */
export function StayFacts({ stay, language, children }: FactsProps) {
  const labels = text[language].destinationPage.stays;
  const { address, phone, directions } = text[language].destinationPage.explorer;
  const [showEur] = useShowEur();
  const [photoFailed, setPhotoFailed] = useState(false);
  const { minKm, maxKm, isApproximate, checkedOn, sourceUrl } = stay.pricePerNight;
  const photo = photoFailed ? null : creditedPhoto(stay.imageUrl, stay.imageAttribution);
  const site = safeExternalUrl(stay.contactLink);
  const phoneHref = telHref(stay.phone);
  const priceSource = safeExternalUrl(sourceUrl);
  const location = safeExternalUrl(stay.sourceUrl);

  return <div className={styles.facts}>
    <div className={styles.about}>
      <p className={styles.description}>{language === "en" ? stay.descriptionEn : stay.descriptionBs}</p>
      {photo ? <figure className={styles.photo}>
        <div className={styles.arch}>
          <DestinationPhoto src={photo.src} alt={(language === "en" ? stay.imageAltEn : stay.imageAltBs) ?? stay.name} sizes="(min-width: 640px) 360px, 90vw"
            className={styles.image} onUnavailable={() => setPhotoFailed(true)} />
        </div>
        <figcaption><PhotoCredit label={text[language].destinationPage.arrival.photo} credit={photo.credit} /></figcaption>
      </figure> : null}
    </div>

    <div className={styles.practical}>
      <dl className={styles.list}>
        <div>
          <dt>{labels.price}</dt>
          <dd>
            <strong>{formatKmRange({ min: minKm, max: maxKm }, language)}</strong>
            {showEur ? <span> ({formatEurRange({ min: toEur(minKm), max: toEur(maxKm) }, language)})</span> : null}
            <p>{isApproximate ? labels.roomApproximate : labels.room}</p>
            <p>{labels.checked(formatDate(checkedOn, language))}{" "}
              {priceSource ? <a href={priceSource} target="_blank" rel="noopener noreferrer">{labels.priceSource}</a> : null}</p>
            {isPriceOld(checkedOn, sarajevoDate()) ? <p className={styles.old}>{labels.oldPrice}</p> : null}
          </dd>
        </div>
        <div><dt>{address}</dt><dd>{stay.address}</dd></div>
        {phoneHref ? <div><dt>{phone}</dt><dd><a href={phoneHref}>{stay.phone}</a></dd></div> : null}
      </dl>
      <div>
        <div className={styles.actions}>
          {site ? <a className={`${tok.primary} ${tok.small}`} href={site} target="_blank" rel="noopener noreferrer">
            <span className={tok.buttonLabel}>{labels.site}</span>
            <span className={tok.buttonIcon}><Arrow size={15} /></span>
          </a> : null}
          <AddStayCostButton stay={stay} />
          {children}
          <a className={`${tok.ghost} ${tok.small}`} href={directionsUrl(stay.latitude, stay.longitude)} target="_blank" rel="noopener noreferrer">
            <span className={tok.buttonLabel}>{directions}</span>
            <span className={tok.buttonIcon}><Arrow size={15} /></span>
          </a>
        </div>
        <AddedStayCost stayId={stay.id} />
      </div>
      {location ? <p className={styles.source}><a href={location} target="_blank" rel="noopener noreferrer">{labels.location}</a></p> : null}
    </div>
  </div>;
}

/** One object in the panel of the map. Its name takes the focus, so keyboard and screen reader users land on it. */
export function StayDetail({ stay, language, onBack }: { stay: Accommodation; language: Language; onBack(): void }) {
  const { types, back } = text[language].destinationPage.stays;
  const { fromCentre } = text[language].destinationPage.explorer;
  const heading = useRef<HTMLHeadingElement>(null);
  const distance = formatDistance(stay.distanceKm, language);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);

  return <div className={explorer.detail}>
    <button type="button" className={explorer.back} onClick={onBack}>
      <span className={explorer.backIcon}><Arrow size={15} /></span>
      {back}
    </button>
    <div className={explorer.detailScroll}>
      <p className={explorer.detailCategory}><PlaceIcon category="accommodation" size={16} />{types[stay.type] ?? stay.type}</p>
      <h3 ref={heading} tabIndex={-1} className={explorer.detailName} data-detail-heading="">{stay.name}</h3>
      {distance ? <p className={explorer.detailDistance}>{fromCentre(distance)}</p> : null}
      <div className={styles.inPanel}><StayFacts stay={stay} language={language} /></div>
    </div>
  </div>;
}
