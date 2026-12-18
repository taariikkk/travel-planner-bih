"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import { text } from "../lib/i18n";
import { useExplore } from "./explore-context";
import styles from "./explore.module.css";

type Props = { id: string; variant: "hero" | "compact"; examples: string[] };

function SearchIcon() {
  return (
    <svg className={styles.searchIcon} width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Search runs on Enter or the button, not while typing: each new word could otherwise start an
 * import from Wikidata. While the field is empty and idle it cycles through curated names.
 */
export function SearchField({ id, variant, examples }: Props) {
  const { params, navigate, pending, heroSearchVisible } = useExplore();
  const labels = text[useLanguage()].explore;
  const reduce = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(params.q);
  const [syncedQuery, setSyncedQuery] = useState(params.q);
  const [focused, setFocused] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);

  // Follow the URL when it changes elsewhere: back/forward, a removed filter chip, the other field.
  if (params.q !== syncedQuery) {
    setSyncedQuery(params.q);
    setValue(params.q);
  }

  const showExamples = !reduce && examples.length > 0 && value === "" && !focused;
  const example = examples.length > 0 ? examples[exampleIndex % examples.length] : "";

  useEffect(() => {
    if (!showExamples || examples.length < 2) return;
    const timer = window.setInterval(() => setExampleIndex((index) => index + 1), 2600);
    return () => window.clearInterval(timer);
  }, [showExamples, examples.length]);

  // "/" jumps to search: to this field when it is the one on screen.
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
    if ((variant === "hero") !== heroSearchVisible) return;
    event.preventDefault();
    inputRef.current?.focus();
  });

  useEffect(() => {
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    navigate({ ...params, q: value.trim() }, { scrollToResults: true });
    inputRef.current?.blur();
  }

  function clear() {
    setValue("");
    inputRef.current?.focus();
  }

  return (
    <form role="search" action="/explore" className={styles.search} data-variant={variant} onSubmit={onSubmit}>
      <label htmlFor={id} className={tok.visuallyHidden}>{labels.searchLabel}</label>
      <div className={styles.searchRow}>
        <div className={styles.searchField}>
          <SearchIcon />
          <div className={styles.inputWrap}>
            <input
              ref={inputRef}
              id={id}
              name="q"
              type="search"
              value={value}
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              placeholder={labels.searchPlaceholder}
              data-examples={showExamples || undefined}
              onChange={(event) => setValue(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
            />
            {showExamples && (
              <span className={styles.examples} aria-hidden="true">
                <span className={styles.examplesHint}>{labels.searchHint}</span>
                <span className={styles.exampleSlot}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={example}
                      className={styles.example}
                      initial={{ y: "100%", opacity: 0 }}
                      animate={{ y: "0%", opacity: 1 }}
                      exit={{ y: "-100%", opacity: 0 }}
                      transition={{ duration: 0.6, ease: easeOutExpo }}
                    >
                      {example}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </span>
            )}
          </div>
          <AnimatePresence initial={false}>
            {value && (
              <motion.button
                key="clear"
                type="button"
                className={styles.clear}
                aria-label={labels.clear}
                onClick={clear}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, rotate: -90 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, rotate: 90 }}
                transition={{ duration: 0.35, ease: easeOutExpo }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </motion.button>
            )}
          </AnimatePresence>
          {variant === "hero" && <kbd className={styles.kbd} title={labels.shortcutHint} aria-hidden="true">/</kbd>}
        </div>
        <MagneticButton type="submit" pending={pending} size={variant === "compact" ? "sm" : "md"} className={styles.searchButton}>
          {variant === "compact" ? <span className={tok.visuallyHidden}>{labels.search}</span> : labels.search}
        </MagneticButton>
      </div>
    </form>
  );
}
