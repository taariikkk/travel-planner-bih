"use client";

import { type CSSProperties, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton, MagneticLink } from "../components/tok/magnetic-link";
import { PhotoCredit } from "../components/tok/photo-credit";
import { useMedia } from "../dashboard/use-media";
import { DestinationPhoto } from "../destinations/[slug]/destination-photo";
import { photoFocus } from "../lib/commons-image";
import { formatBestTime, joinNames, text } from "../lib/i18n";
import { WIDE_QUERY } from "../lib/landscape-strips";
import type { LiveSnapshot } from "../lib/live-results";
import { creditedPhoto } from "../lib/photo-credit";
import { leadOf, whyOf } from "../lib/place-sentences";
import { type Choice, INTERESTS, type Interest, savedInterests } from "../lib/recommendation-choice";
import { type Layer, nextLayers, nextRows, type Row, withoutCovered, withoutRow } from "../lib/shown-places";
import { listWords } from "../lib/word-list";
import type { GroundStore } from "./ground";
import { interestPhotos } from "./interest-photos";
import { OPEN_SIZES, PlacePhoto, ROW_SIZES } from "./place-photo";
import { createPlacesDrawing, type PlacesDrawing } from "./places-drawing";
import styles from "./places.module.css";
import type { RankedPlace } from "./use-recommendations";

/** What a place offers of the interests that were asked for. */
const hitsOf = (place: RankedPlace) => savedInterests(place.reasons.matchingTags);

/** On a phone the large photo is in the row of its place, so there are none beside the list. */
const NO_LAYERS: readonly Layer<RankedPlace>[] = [];

/** The place whose photo fills the page: the first one, until another is opened. An answer with other places starts over. */
function useOpenPlace(places: readonly RankedPlace[], remembered: string | null) {
  const answer = places.map(({ id }) => id).join();
  const [opened, setOpened] = useState(() => (remembered ? { answer: "", slug: remembered } : null));
  // What the address remembers belongs to the first answer.
  if (opened && answer !== "" && opened.answer !== answer) setOpened(opened.answer === "" ? { ...opened, answer } : null);
  const open = places.find(({ slug }) => slug === opened?.slug) ?? places[0] ?? null;
  return [open, useCallback((slug: string) => setOpened({ answer, slug }), [answer])] as const;
}

type Props = Pick<LiveSnapshot<RankedPlace>, "status" | "stale"> & {
  places: readonly RankedPlace[];
  choice: Choice;
  /** The slug of the place that was open when the page was left. */
  remembered: string | null;
  /** The place that is open now; null while it is the first one. */
  onRemember: (slug: string | null) => void;
  /** Where the landscapes stand. */
  ground: GroundStore;
  onRetry: () => void;
};

/**
 * The answer: a list of up to five places on the left bank and the photo of the open one on the right, with a ribbon from every
 * picked landscape that the open place answers. On a phone the photo of the open place is in the list. These are only the parts:
 * places-drawing.ts gives them their place and outline. The old places stay until the new ones are here.
 */
export function Places({ status, places, stale, choice, remembered, onRemember, ground, onRetry }: Props) {
  const language = useLanguage();
  const t = text[language].rec;
  const wide = useMedia(WIDE_QUERY);
  const root = useRef<HTMLElement>(null);
  const drawing = useRef<PlacesDrawing | null>(null);
  const titleId = useId();
  const riverId = useId();
  const [open, setOpen] = useOpenPlace(places, remembered);
  const [answer, setAnswer] = useState(places);
  const [rows, setRows] = useState<readonly Row<RankedPlace>[]>(() => nextRows([], places));
  const [layers, setLayers] = useState(NO_LAYERS);

  if (answer !== places) {
    setAnswer(places);
    setRows(nextRows(rows, places));
  }
  const photos = wide ? nextLayers(layers, open) : NO_LAYERS;
  if (photos !== layers) setLayers(photos);

  useLayoutEffect(() => {
    const made = createPlacesDrawing(root.current!, ground, {
      onRowGone: (id) => setRows((current) => withoutRow(current, id)),
      onCovered: (key) => setLayers((current) => withoutCovered(current, key)),
      onFaded: () => setLayers([]),
    });
    drawing.current = made;
    return () => {
      drawing.current = null;
      made.destroy();
    };
  }, [ground]);

  useLayoutEffect(() => {
    drawing.current?.show({
      rows: rows.map(({ place, leaving }) => ({
        id: place.id, leaving, hits: hitsOf(place).filter((interest) => choice.interests.includes(interest)).map((interest) => INTERESTS.indexOf(interest)),
      })),
      open: open?.id ?? null,
      waiting: status === "searching",
    });
  });

  const slug = open && open !== places[0] ? open.slug : null;
  useEffect(() => {
    if (places.length > 0 && !stale) onRemember(slug);
  }, [onRemember, places.length, slug, stale]);

  const news = status === "searching" ? t.searching : status !== "done" ? "" : places.length === 0 ? t.emptyResultsTitle : t.found(joinNames(places.map(({ name }) => name), language));

  return (
    <section ref={root} className={styles.places} aria-labelledby={titleId} aria-busy={stale || status === "searching"} data-stale={stale || undefined}>
      <h2 id={titleId} className={styles.visuallyHidden}>{t.placesTitle}</h2>
      <p role="status" className={styles.visuallyHidden}>{news}</p>
      {status === "searching" && <p className={styles.searching} aria-hidden="true">{t.searching}</p>}
      {status === "error" && (
        <div className={styles.message} role="alert">
          <p className={styles.messageTitle}>{t.unavailable}</p>
          <MagneticButton variant="ghost" onClick={onRetry}>{t.retry}</MagneticButton>
        </div>
      )}
      {status === "done" && places.length === 0 && (
        <div className={styles.message}>
          <p className={styles.messageTitle}>{t.emptyResultsTitle}</p>
          <p>{t.emptyResultsText}</p>
          <MagneticLink href="/explore" variant="ghost">{t.exploreAll}</MagneticLink>
        </div>
      )}

      <div className={styles.below} data-part="below">
        <ol className={styles.rows} data-part="rows">
          {rows.map(({ place, leaving }) => (
            <PlaceRow
              key={place.id}
              place={place}
              leaving={leaving}
              open={place.id === open?.id}
              wide={wide}
              onOpen={() => {
                drawing.current?.bring(place.id);
                setOpen(place.slug);
              }}
              onLook={(near) => drawing.current?.look(near ? place.id : null)}
            />
          ))}
        </ol>
        <PlacePhoto layers={photos} places={places} open={open} />
        <svg className={styles.river} aria-hidden="true">
          {INTERESTS.map((interest) => (
            <g key={interest} color={interestPhotos[interest].line}>
              {/* At the foot of the photo the ribbons run off into the night, like the photo itself. */}
              <linearGradient id={`${riverId}-${interest}`} data-part="mouth" gradientUnits="userSpaceOnUse" x1="0" x2="0">
                <stop stopColor="currentColor" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
              <path data-part="ribbon" stroke={`url(#${riverId}-${interest})`} />
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}

/** Wide enough for the photo of an open place on a sharp phone. */
const ROW_WIDEST = 1920;

/** A word in the colour of its landscape. */
const tinted = (interest: Interest) => ({ "--tint": interestPhotos[interest].tint }) as CSSProperties;

type RowProps = {
  place: RankedPlace;
  /** It is no longer in the answer, and only stays until it has closed. */
  leaving: boolean;
  open: boolean;
  /** Its photo fills the other side of the page when it is open. On a phone it is here. */
  wide: boolean;
  onOpen: () => void;
  /** The mouse or the keyboard came to the row, or left it. */
  onLook: (near: boolean) => void;
};

function PlaceRow({ place, leaving, open, wide, onOpen, onLook }: RowProps) {
  const language = useLanguage();
  const t = text[language].rec;
  const id = useId();
  const { reasons, trip } = place;
  const photo = creditedPhoto(place.imageUrl, place.imageAttribution);
  const credit = photo && { ...photo.credit, license: photo.credit.license.replace(" License", "") };
  const hits = hitsOf(place);
  const suits = { season: reasons.matchesSeason, budget: reasons.matchesBudget, duration: reasons.matchesDuration };
  const lead = leadOf(hits, suits, t.place, t.wantWords);
  const why = whyOf({ suits, bestTime: formatBestTime(place.bestMonths, place.bestSeasons, language), stay: place.stay }, trip, t.place);

  return (
    <li className={styles.place} data-part="place" data-id={place.id} inert={leaving}>
      <div className={styles.strip} data-part="strip">
        <span className={styles.picture} data-part="picture" data-focus={photoFocus(photo?.src ?? "")}>
          {/* Not lazy: a few rows are the whole answer, and they stand in the first screens. */}
          {photo && (
            <DestinationPhoto
              src={photo.src} alt={open && !wide ? place.imageAlt ?? text[language].explore.imageAlt(place.name) : ""}
              sizes={open ? OPEN_SIZES : ROW_SIZES} widest={ROW_WIDEST} className={styles.image} loading="eager"
            />
          )}
        </span>
        <span className={styles.shade} data-part="shade" />
      </div>
      <h3 className={styles.title}>
        <button
          type="button"
          className={styles.row}
          aria-expanded={open}
          aria-controls={`${id}-words`}
          aria-describedby={hits.length > 0 ? `${id}-tags` : undefined}
          // One place is always open, so the open one cannot be closed.
          aria-disabled={open || undefined}
          onClick={() => { if (!open) onOpen(); }}
          onPointerEnter={(event) => { if (event.pointerType === "mouse") onLook(true); }}
          onPointerLeave={() => onLook(false)}
          onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) onLook(true); }}
          onBlur={() => onLook(false)}
        >
          <span className={styles.name} data-part="name">{place.name}</span>
        </button>
      </h3>
      {/* The open place says the same in a sentence. */}
      <p id={`${id}-tags`} className={styles.tags} data-part="tags" aria-hidden={open || undefined}>
        {hits.length > 0
          ? listWords(hits, t.list).map(({ item, before, after }) => (
              <span key={item}>{before}<b style={tinted(item)}>{t.wantWords[item]}</b>{after} </span>
            ))
          : lead.before}
      </p>
      <div id={`${id}-words`} className={styles.words} data-part="words" inert={!open}>
        <p className={styles.lead}>
          {lead.before}
          {listWords(lead.words, t.list).map(({ item: { interest, word }, before, after }, index) => (
            <span key={interest}>{index > 0 && " "}{before}<b style={tinted(interest)}>{word}</b>{after}</span>
          ))}
          {lead.after}
        </p>
        <p className={styles.why}>{why}</p>
        <MagneticLink href={`/destinations/${place.slug}`} className={styles.go}>{t.open}</MagneticLink>
      </div>
      <small className={styles.by} data-part="credit">
        {credit && (open && !wide ? <PhotoCredit label={t.photoBy} credit={credit} /> : <><span>{t.photoBy}: </span>{credit.author}, {credit.license}</>)}
      </small>
    </li>
  );
}
