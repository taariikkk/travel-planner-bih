"use client";

import { motion, useReducedMotion } from "motion/react";
import { FormEvent, useId, useState } from "react";
import { apiFetch, getErrorMessage } from "../lib/api";
import { text } from "../lib/i18n";
import { useAuth } from "../components/auth-provider";
import { useLanguage } from "../components/language-provider";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import tok from "../components/tok/tok.module.css";
import styles from "./settings.module.css";

// Mirrors the API limit for the display name (AuthEndpoints); the browser stops what the server would reject.
const DISPLAY_NAME_MAX = 100;

/**
 * Profile and interests in the night "Tok" design. The title lines rise once on load; the only
 * other motion answers the person: an interest fills with jade from the left when chosen.
 */
export default function SettingsPage() {
  const language = useLanguage();
  const copy = text[language].settings;
  const options = text[language].rec.interestOptions;
  const { token, user, profileError, updateUser } = useAuth();
  const reduce = useReducedMotion();
  const ids = useId();
  const [displayName, setDisplayName] = useState(() => user?.displayName ?? "");
  const [preferences, setPreferences] = useState<string[]>(() => user?.preferences ?? []);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const titleId = `${ids}-title`;
  const emailHintId = `${ids}-email-hint`;
  const interestsHintId = `${ids}-interests-hint`;
  const statusId = `${ids}-status`;

  function togglePreference(preference: string) {
    setSaved(false);
    setPreferences((current) => current.includes(preference) ? current.filter((item) => item !== preference) : [...current, preference]);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || isSaving) return;
    setError("");
    setSaved(false);
    setIsSaving(true);
    try {
      const response = await apiFetch("/api/users/me", { method: "PUT", body: JSON.stringify({ displayName, preferences }) }, token);
      if (!response.ok) throw new Error(await getErrorMessage(response, copy.saveError));
      updateUser(await response.json());
      setSaved(true);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : copy.saveError);
    } finally {
      setIsSaving(false);
    }
  }

  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.9, delay, ease: easeOutExpo },
  });

  if (profileError) return <main className={styles.state}><p role="alert">{copy.loadError}</p></main>;
  if (!user) return <main className={styles.state}><p role="status">{text[language].navigation.loading}</p></main>;

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <header className={styles.intro}>
          <h1 id={titleId} className={styles.title}>
            {copy.title.map((line, index) => (
              <span key={line} className={tok.lineMask}>
                <motion.span
                  className={tok.line}
                  initial={reduce ? false : { y: LINE_HIDDEN }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 1.1, delay: 0.1 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.p className={styles.lead} {...reveal(0.45)}>{copy.description}</motion.p>
        </header>

        <motion.form className={styles.form} onSubmit={save} aria-labelledby={titleId} {...reveal(0.6)}>
          <div className={styles.field}>
            <label htmlFor={`${ids}-name`}>{copy.name}</label>
            <div className={styles.control}>
              <input
                id={`${ids}-name`} required maxLength={DISPLAY_NAME_MAX} autoComplete="name" value={displayName}
                onChange={(event) => { setDisplayName(event.target.value); setSaved(false); }}
              />
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor={`${ids}-email`}>{copy.email}</label>
            <div className={`${styles.control} ${styles.readOnly}`}>
              <input id={`${ids}-email`} readOnly value={user.email} aria-describedby={emailHintId} />
            </div>
            <p id={emailHintId} className={styles.hint}>{copy.emailHint}</p>
          </div>

          <div className={styles.section}>
            <fieldset className={styles.interests} aria-describedby={interestsHintId}>
              <legend>{copy.interests}</legend>
              <p id={interestsHintId} className={styles.hint}>{copy.interestsHint}</p>
              <ul className={styles.chips}>
                {options.map(([value, label]) => {
                  const chosen = preferences.includes(value);
                  return (
                    <li key={value}>
                      <button type="button" className={styles.chip} aria-pressed={chosen} onClick={() => togglePreference(value)}>
                        <span className={styles.chipMark} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className={styles.count} aria-live="polite">{copy.selectedCount(preferences.length)}</p>
            </fieldset>
          </div>

          <div className={styles.actions}>
            <MagneticButton type="submit" pending={isSaving} aria-describedby={statusId}>{isSaving ? copy.saving : copy.save}</MagneticButton>
            <div id={statusId} className={styles.status} aria-live="polite">
              {error
                ? <p role="alert" className={styles.error}><span className={styles.errorMark} aria-hidden="true">!</span><span>{error}</span></p>
                : saved ? <p className={styles.saved}><span className={styles.savedMark} aria-hidden="true" />{copy.saved}</p> : null}
            </div>
          </div>
        </motion.form>
      </div>
    </main>
  );
}
