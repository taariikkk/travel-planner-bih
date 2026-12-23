"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useId, useState } from "react";
import { apiFetch, AuthResponse, getErrorMessage } from "../lib/api";
import { getAuthModeHref, getSafeReturnTo } from "../lib/auth-return-to";
import { text } from "../lib/i18n";
import { useAuth } from "./auth-provider";
import { useLanguage } from "./language-provider";
import { MagneticButton } from "./tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "./tok/motion-presets";
import tok from "./tok/tok.module.css";
import styles from "./auth-form.module.css";

type AuthFormProps = { mode: "login" | "register" };

// Input limits mirror the API (AuthEndpoints): the browser stops what the server would reject.
const LIMITS = { displayName: 100, email: 254, passwordMin: 8, passwordMax: 128 } as const;

/**
 * Login and registration in the night "Tok" design: Stari Most rises into a stone-bridge arch
 * beside a short form. The arch reveal and the title lines are the page's only load motion.
 */
export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { establishSession } = useAuth();
  const reduce = useReducedMotion();
  const ids = useId();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRegister = mode === "register";
  const t = text[useLanguage()].auth;
  const returnTo = getSafeReturnTo(searchParams.get("returnTo"));
  const otherModeHref = getAuthModeHref(isRegister ? "/login" : "/register", returnTo);
  const title = isRegister ? t.registerTitle : t.loginTitle;
  const titleId = `${ids}-title`;
  const hintId = `${ids}-password-hint`;
  const errorId = `${ids}-error`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError("");
    setIsSubmitting(true);
    try {
      const response = await apiFetch(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(isRegister ? { email, password, displayName } : { email, password }) });
      if (!response.ok) throw new Error(await getErrorMessage(response, t.loginFailed));
      const result = (await response.json()) as AuthResponse;
      establishSession(result.accessToken, result.user);
      router.replace(returnTo);
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : t.unexpectedError);
    } finally {
      setIsSubmitting(false);
    }
  }

  const reveal = (delay: number) => (reduce ? {} : {
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.9, delay, ease: easeOutExpo },
  });

  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <figure className={styles.photo}>
          <div className={styles.arch}>
            <motion.div
              className={styles.archReveal}
              initial={reduce ? false : { clipPath: "circle(0% at 50% 100%)" }}
              animate={{ clipPath: "circle(150% at 50% 100%)" }}
              transition={{ duration: 1.6, delay: 0.1, ease: easeOutExpo }}
            >
              <Image src="/auth-mostar-yu-siang-teo.jpg" alt={t.photoAlt} fill preload sizes="(min-width: 960px) 46vw, 100vw" className={styles.image} />
            </motion.div>
          </div>
          <figcaption className={styles.credit}>
            <span>{t.photoPlace}</span>
            <small>{t.photoCaption}</small>
          </figcaption>
        </figure>

        <section className={styles.panel} aria-labelledby={titleId}>
          <h1 id={titleId} className={styles.title}>
            {title.map((line, index) => (
              <span key={line} className={tok.lineMask}>
                <motion.span
                  className={tok.line}
                  initial={reduce ? false : { y: LINE_HIDDEN }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 1.1, delay: 0.3 + index * 0.12, ease: easeOutExpo }}
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>
          <motion.p className={styles.lead} {...reveal(0.6)}>{isRegister ? t.registerDescription : t.loginDescription}</motion.p>

          <motion.form className={styles.form} onSubmit={submit} aria-describedby={error ? errorId : undefined} {...reveal(0.75)}>
            {isRegister ? (
              <div className={styles.field}>
                <label htmlFor={`${ids}-name`}>{t.displayName}</label>
                <div className={styles.control}>
                  <input id={`${ids}-name`} required autoComplete="nickname" maxLength={LIMITS.displayName} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
                </div>
              </div>
            ) : null}
            <div className={styles.field}>
              <label htmlFor={`${ids}-email`}>{t.email}</label>
              <div className={styles.control}>
                <input id={`${ids}-email`} required type="email" autoComplete="email" inputMode="email" spellCheck={false} maxLength={LIMITS.email} value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
            </div>
            <div className={styles.field}>
              <label htmlFor={`${ids}-password`}>{t.password}</label>
              <div className={styles.control}>
                <input
                  id={`${ids}-password`}
                  required
                  type={showPassword ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  minLength={isRegister ? LIMITS.passwordMin : undefined}
                  maxLength={LIMITS.passwordMax}
                  aria-describedby={isRegister ? hintId : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button type="button" className={styles.reveal} aria-label={showPassword ? t.hidePassword : t.showPassword} aria-controls={`${ids}-password`} onClick={() => setShowPassword((shown) => !shown)}>
                  {showPassword ? t.hide : t.show}
                </button>
              </div>
              {isRegister ? <p id={hintId} className={styles.hint}>{t.passwordHint}</p> : null}
            </div>

            {error ? (
              <p id={errorId} role="alert" className={styles.error}>
                <span className={styles.errorMark} aria-hidden="true">!</span>
                <span>{error}</span>
              </p>
            ) : null}

            <div className={styles.actions}>
              <MagneticButton type="submit" pending={isSubmitting}>{isSubmitting ? t.submitting : isRegister ? t.register : t.login}</MagneticButton>
            </div>
          </motion.form>

          <motion.p className={styles.switch} {...reveal(0.9)}>
            {isRegister ? t.hasAccount : t.noAccount} <Link href={otherModeHref}>{isRegister ? t.login : t.register}</Link>
          </motion.p>
        </section>
      </div>
    </main>
  );
}
