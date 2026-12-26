"use client";

import { motion, useIsPresent, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FocusEvent, type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useAuth } from "../components/auth-provider";
import { BrandMark } from "../components/brand-mark";
import { useLanguage } from "../components/language-provider";
import { LanguageSwitcher } from "../components/language-switcher";
import { MagneticButton } from "../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../components/tok/motion-presets";
import { Tick } from "../components/tok/tick";
import tok from "../components/tok/tok.module.css";
import { apiFetch, type AuthResponse } from "../lib/api";
import { AUTH_FIELDS, AUTH_LIMITS, type AuthField as FieldName, type AuthMode, type AuthProblem, authProblem, charactersLeft, looksLikeEmail, validateAuth } from "../lib/auth-form";
import { getAuthModeHref, getSafeReturnTo } from "../lib/auth-return-to";
import { text } from "../lib/i18n";
import { AuthField } from "./auth-field";
import styles from "./auth.module.css";
import { Unfold } from "./unfold";
import { CROSSING, type RiverMotion } from "./use-river";

/** How the form comes in: with the page, from under the river, or in place of the other one (phones). */
type Entrance = "arrive" | "uncover" | "swap";
type Shared = { displayName: string; email: string };

type Props = {
  mode: AuthMode;
  wide: boolean;
  entrance: Entrance;
  river: RiverMotion;
  shared: Shared;
  onShare(change: Partial<Shared>): void;
};

const TITLE_DELAY: Record<Entrance, number> = { arrive: 0.45, uncover: CROSSING * 0.4, swap: 0.15 };
const DROPS = Array.from({ length: AUTH_LIMITS.passwordMin }, (_, index) => index);

export function AuthPanel({ mode, wide, entrance, river, shared, onShare }: Props) {
  const router = useRouter();
  const returnTo = getSafeReturnTo(useSearchParams().get("returnTo"));
  const { establishSession } = useAuth();
  const t = text[useLanguage()].auth;
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const ids = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  /** `phase` blocks the next render's submit, this one a second submit before that render. */
  const sending = useRef(false);
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const [phase, setPhase] = useState<"idle" | "pending" | "done">("idle");
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  const isRegister = mode === "register";
  const values = { ...shared, password };
  const problems = checked ? validateAuth(mode, values) : {};
  const left = charactersLeft(password);
  const fieldId = (field: FieldName) => `${ids}-${field}`;

  // The link that was pressed is gone with the other form, so the focus goes to the new heading.
  useEffect(() => {
    if (entrance === "arrive") return;
    window.scrollTo(0, 0);
    titleRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the form comes in.
  }, []);

  function problemText(field: FieldName): string | undefined {
    switch (problems[field]) {
      case "required": return t.required[field];
      case "invalid": return t.invalidEmail;
      case "short": return t.shortPassword;
      case "long": return t.longPassword;
      default: return undefined;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    setChecked(true);
    setProblem(null);
    const found = validateAuth(mode, values);
    const wrong = AUTH_FIELDS[mode].find((field) => found[field]);
    if (wrong) {
      document.getElementById(fieldId(wrong))?.focus();
      river.wave();
      return;
    }

    sending.current = true;
    setPhase("pending");
    const failure = await send();
    if (failure) {
      sending.current = false;
      setPhase("idle");
      setProblem(failure);
      river.wave();
    }
  }

  async function send(): Promise<AuthProblem | null> {
    const email = shared.email.trim();
    let response: Response;
    try {
      response = await apiFetch(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(isRegister ? { email, password, displayName: shared.displayName.trim() } : { email, password }),
      });
    } catch {
      return "network";
    }
    if (!response.ok) return authProblem(mode, response.status);
    const result = await response.json().catch(() => null) as AuthResponse | null;
    if (!result) return "unknown";
    setPhase("done");
    establishSession(result.accessToken, result.user);
    router.replace(returnTo);
    return null;
  }

  function leanToField(event: FocusEvent<HTMLFormElement>) {
    const control = event.target.closest("[data-shore]");
    if (!control || !wide) {
      river.rest();
      return;
    }
    const { top, height } = control.getBoundingClientRect();
    river.leanTo(top + height / 2);
  }

  const reveal = (delay: number) => (reduce || entrance === "uncover" ? {} : {
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay: entrance === "arrive" ? delay : delay * 0.3, ease: easeOutExpo },
  });
  // Under the river nothing has to fade: the form stays until it is covered. Without a crossing it makes room at once.
  const leave = reduce ? { duration: 0 } : wide ? { duration: 0.01, delay: CROSSING } : { duration: 0.18 };
  const title = isRegister ? t.registerTitle : t.loginTitle;
  const label = phase === "pending" ? t.submitting : phase === "done" ? (isRegister ? t.registered : t.loggedIn) : isRegister ? t.register : t.login;

  return (
    <motion.section
      className={styles.bank}
      data-mode={mode}
      inert={!present}
      aria-labelledby={`${ids}-title`}
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: leave }}
    >
      <div className={styles.top}>
        <Link href="/" className={styles.brand} aria-label={t.home}>
          <BrandMark size={34} />
          <span>Travel Planner <strong>BiH</strong></span>
        </Link>
        <LanguageSwitcher className={styles.language} />
      </div>

      <div className={styles.inner}>
        <h1 ref={titleRef} id={`${ids}-title`} className={styles.title} tabIndex={-1}>
          {title.map((line, index) => (
            <span key={line} className={tok.lineMask}>
              <motion.span
                className={tok.line}
                initial={reduce ? false : { y: LINE_HIDDEN }}
                animate={{ y: "0%" }}
                transition={{ duration: 1.1, delay: TITLE_DELAY[entrance] + index * 0.12, ease: easeOutExpo }}
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.p className={styles.lead} {...reveal(0.75)}>{isRegister ? t.registerDescription : t.loginDescription}</motion.p>

        <motion.form
          className={styles.form}
          noValidate
          onSubmit={submit}
          onFocus={leanToField}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) river.rest(); }}
          onInput={river.drop}
          {...reveal(0.9)}
        >
          {isRegister && (
            <AuthField
              id={fieldId("displayName")} label={t.displayName} problem={problemText("displayName")}
              required autoComplete="nickname" maxLength={AUTH_LIMITS.displayName}
              value={shared.displayName} onChange={(event) => onShare({ displayName: event.target.value })}
            />
          )}
          <AuthField
            id={fieldId("email")} label={t.email} problem={problemText("email")}
            required type="email" autoComplete="email" inputMode="email" spellCheck={false} maxLength={AUTH_LIMITS.email}
            value={shared.email} onChange={(event) => onShare({ email: event.target.value })}
            trailing={looksLikeEmail(shared.email) && <span className={styles.accepted}><Tick size={20} /></span>}
          />
          <AuthField
            id={fieldId("password")} label={t.password} problem={problemText("password")} hintId={isRegister ? `${ids}-hint` : undefined}
            required type={visible ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"}
            autoCapitalize="none" spellCheck={false}
            value={password} onChange={(event) => setPassword(event.target.value)}
            trailing={
              <button type="button" className={styles.eye} data-open={visible} aria-label={visible ? t.hidePassword : t.showPassword} aria-controls={fieldId("password")} onClick={() => setVisible((shown) => !shown)}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path className={styles.lashes} d="m5.5 16-1.4 1.8M12 18v2.2M18.5 16l1.4 1.8" />
                  <path className={styles.lid} d="M3 12q9-11 18 0" />
                  <path d="M3 12q9 11 18 0" />
                  <circle className={styles.pupil} cx="12" cy="12" r="2.6" />
                </svg>
              </button>
            }
          >
            {isRegister && (
              <p id={`${ids}-hint`} className={styles.hint}>
                <span className={styles.drops} aria-hidden="true">
                  {DROPS.map((drop) => <i key={drop} data-full={drop < password.length || undefined} />)}
                </span>
                {left > 0 ? t.passwordLeft(left) : t.passwordEnough}
              </p>
            )}
          </AuthField>

          <Unfold>
            {problem && (
              <p role="alert" className={styles.error}>
                <span className={styles.errorMark} aria-hidden="true">!</span>
                <span>{t.problems[problem]}</span>
              </p>
            )}
          </Unfold>

          <MagneticButton type="submit" className={styles.submit} pending={phase === "pending"} done={phase === "done"} maxPull={10}>{label}</MagneticButton>
        </motion.form>

        <motion.p className={styles.switch} {...reveal(1.05)}>
          {isRegister ? t.hasAccount : t.noAccount} <Link href={getAuthModeHref(isRegister ? "/login" : "/register", returnTo)}>{isRegister ? t.login : t.register}</Link>
        </motion.p>
      </div>
    </motion.section>
  );
}
