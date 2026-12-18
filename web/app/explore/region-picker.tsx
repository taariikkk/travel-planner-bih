"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type KeyboardEvent, type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { useLanguage } from "../components/language-provider";
import { easeOutExpo, springSnappy } from "../components/tok/motion-presets";
import { formatRegion, text } from "../lib/i18n";
import styles from "./explore.module.css";

type Props = { regions: string[]; value: string; onChange: (region: string) => void };

/** Case- and diacritic-insensitive, so typing "c" finds "Čapljina". */
function fold(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("bs");
}

/**
 * Select-only combobox (WAI-ARIA pattern): focus stays on the button, the list follows the
 * arrow keys, Home/End and typed letters; Enter or Space chooses, Escape and Tab close.
 */
export function RegionPicker({ regions, value, onChange }: Props) {
  const language = useLanguage();
  const labels = text[language].explore;
  const reduce = useReducedMotion();
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  // A region from the URL that the filter list no longer offers still shows as chosen.
  const options = value && !regions.includes(value) ? ["", ...regions, value] : ["", ...regions];
  const selectedIndex = Math.max(0, options.indexOf(value));
  const [activeIndex, setActiveIndex] = useState(selectedIndex);
  const last = options.length - 1;
  // The value stays the stored Bosnian name (it goes in the URL); only the label is localized.
  const optionLabel = (option: string) => (option ? formatRegion(option, language) : labels.allRegions);
  const optionId = (index: number) => `${id}-option-${index}`;

  function show(index: number) {
    setActiveIndex(index);
    setOpen(true);
  }

  function choose(index: number) {
    setOpen(false);
    buttonRef.current?.focus();
    const option = options[index];
    if (option !== undefined && option !== value) onChange(option);
  }

  /** Index of the next option starting with what was typed in the last 600 ms, or -1. */
  function match(key: string, from: number) {
    const now = Date.now();
    const buffer = now - typed.current.at < 600 ? typed.current.text + key : key;
    typed.current = { text: buffer, at: now };
    const needle = fold(buffer);
    const start = buffer.length > 1 ? from : from + 1;
    for (let step = 0; step < options.length; step += 1) {
      const index = (start + step) % options.length;
      if (fold(optionLabel(options[index] ?? "")).startsWith(needle)) return index;
    }
    return -1;
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const printable = event.key.length === 1 && event.key !== " " && !event.metaKey && !event.ctrlKey && !event.altKey;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        show(selectedIndex);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        show(event.key === "Home" ? 0 : last);
      } else if (printable) {
        const index = match(event.key, selectedIndex);
        if (index >= 0) show(index);
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((index) => Math.min(last, index + 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
        break;
      case "Home":
      case "PageUp":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
      case "PageDown":
        event.preventDefault();
        setActiveIndex(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(activeIndex);
        break;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (printable) {
          const index = match(event.key, activeIndex);
          if (index >= 0) setActiveIndex(index);
        }
    }
  }

  // Pointer presses toggle; keyboard presses (detail 0) are handled in onKeyDown.
  function onClick(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) return;
    if (open) setOpen(false);
    else show(selectedIndex);
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex, id]);

  return (
    <div ref={rootRef} className={styles.region}>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-activedescendant={open ? optionId(activeIndex) : undefined}
        className={styles.regionButton}
        data-chosen={value ? "" : undefined}
        onClick={onClick}
        onKeyDown={onKeyDown}
      >
        <span id={`${id}-label`} className={styles.regionLabel}>{labels.region}</span>
        <span id={`${id}-value`} className={styles.regionValue}>{optionLabel(value)}</span>
        <svg className={styles.regionChevron} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={`${id}-list`}
            role="listbox"
            aria-labelledby={`${id}-label`}
            className={styles.regionList}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -6 }}
            transition={{ duration: 0.28, ease: easeOutExpo }}
            onPointerDown={(event) => event.preventDefault()}
          >
            {options.map((option, index) => (
              <li
                key={option || "all"}
                id={optionId(index)}
                role="option"
                aria-selected={option === value}
                className={styles.regionOption}
                data-active={index === activeIndex || undefined}
                onPointerMove={() => { if (index !== activeIndex) setActiveIndex(index); }}
                onClick={() => choose(index)}
              >
                {index === activeIndex && (
                  <motion.span layoutId="region-hover" className={styles.regionHover} transition={reduce ? { duration: 0 } : springSnappy} />
                )}
                <span className={styles.regionOptionLabel}>{optionLabel(option)}</span>
                {option === value && (
                  <svg className={styles.regionCheck} width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
