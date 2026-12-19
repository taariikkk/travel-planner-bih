"use client";

import { useInView } from "motion/react";
import Link from "next/link";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import tok from "../../components/tok/tok.module.css";
import { CardPlaceholder } from "../../explore/card-placeholder";
import { apiFetch, type NearbyDestination } from "../../lib/api";
import { formatDestinationType, formatLocation, text, type Language } from "../../lib/i18n";
import { DestinationPhoto } from "./destination-photo";
import { formatDistance } from "./place-format";
import styles from "./nearby.module.css";

const LIMIT = 4;

type Load = { status: "loading" } | { status: "ready"; items: NearbyDestination[] } | { status: "error" };

/** "Next stop": the closest destinations as stops on a dashed route, fetched as the section comes near. */
export function NearbyDestinations({ slug, language }: { slug: string; language: Language }) {
  const labels = text[language].destinationPage.nearby;
  const photoLabel = text[language].destinationPage.arrival.photo;
  const titleId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const near = useInView(sectionRef, { once: true, margin: "400px 0px" });
  // The route draws once the stops are on screen; a keyframe animation also runs when the data arrives late.
  const drawn = useInView(sectionRef, { once: true, amount: 0.35 });
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!near) return;
    const controller = new AbortController();
    apiFetch(`/api/destinations/${encodeURIComponent(slug)}/nearby?limit=${LIMIT}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Nearby destinations request failed (HTTP ${response.status})`);
        const items: NearbyDestination[] = await response.json();
        setLoad({ status: "ready", items });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoad({ status: "error" });
      });
    return () => controller.abort();
  }, [attempt, near, slug]);

  if (load.status === "ready" && load.items.length === 0) return null;

  function retry() {
    setLoad({ status: "loading" });
    setAttempt((current) => current + 1);
  }

  return <section ref={sectionRef} className={styles.section} aria-labelledby={titleId}>
    <div className={styles.head}>
      <h2 id={titleId} className={styles.title}>{labels.title}</h2>
      <p className={styles.intro}>{labels.intro}</p>
    </div>

    {load.status === "loading" ? <>
      <ol className={styles.stops} aria-hidden="true">
        {Array.from({ length: LIMIT }, (_, index) => <li key={index} className={styles.stop} data-skeleton="">
          <div className={styles.lens}><div className={styles.lensFrame} /></div>
          <span className={styles.skeletonLine} />
          <span className={styles.skeletonLine} data-short="" />
        </li>)}
      </ol>
      <p className={tok.visuallyHidden} role="status">{labels.loading}</p>
    </> : load.status === "error" ? <div className={styles.error}>
      <p role="status">{labels.error}</p>
      <button type="button" className={`${tok.ghost} ${tok.small}`} onClick={retry}>
        <span className={tok.buttonLabel}>{labels.retry}</span>
        <span className={tok.buttonIcon}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5" /></svg>
        </span>
      </button>
    </div> : <ol className={styles.stops} data-drawn={drawn || undefined}>
      {load.items.map((item, index) => {
        const photo = item.imageUrl && item.imageAttribution && !failed.has(item.slug) ? { src: item.imageUrl, credit: item.imageAttribution } : null;
        const distance = formatDistance(item.distanceKm, language);
        return <li key={item.id} className={styles.stop} style={{ "--i": index } as CSSProperties}>
          <Link href={`/destinations/${encodeURIComponent(item.slug)}`} className={styles.station}>
            <div className={styles.lens}>
              <div className={styles.lensFrame}>
                <div className={styles.lensInner}>
                  {photo
                    ? <DestinationPhoto src={photo.src} alt="" sizes="152px" className={styles.photo}
                      onUnavailable={() => setFailed((current) => new Set(current).add(item.slug))} />
                    : <CardPlaceholder type={item.type} latitude={item.latitude} longitude={item.longitude} showType={false} />}
                </div>
              </div>
            </div>
            {distance ? <span className={styles.distance}>{distance}</span> : null}
            <span className={styles.name}>{item.name}</span>
            <span className={styles.meta}>
              <span>{formatDestinationType(item.type, language)}</span>
              <span>{formatLocation(item.region, language)}</span>
            </span>
          </Link>
          {photo ? <p className={styles.credit}>
            <a href={photo.credit.url} target="_blank" rel="noreferrer">{photoLabel}: {photo.credit.author}, {photo.credit.license}</a>
          </p> : null}
        </li>;
      })}
    </ol>}
  </section>;
}
