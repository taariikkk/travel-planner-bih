"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { type CSSProperties, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useAuth } from "../../../components/auth-provider";
import { BridgeGauge } from "../../../components/budget/bridge-gauge";
import { useShowEur } from "../../../components/budget/use-show-eur";
import { useLanguage } from "../../../components/language-provider";
import { MagneticButton } from "../../../components/tok/magnetic-link";
import { easeOutExpo, LINE_HIDDEN } from "../../../components/tok/motion-presets";
import tok from "../../../components/tok/tok.module.css";
import { TripDialog } from "../../../components/trips/trip-dialog";
import type { Expense, ExpenseRequest, TripBudget } from "../../../lib/api";
import { findAdded, perPerson, planState, toEur } from "../../../lib/budget";
import { formatEur, formatKm, type Language, text } from "../../../lib/i18n";
import type { TripProblem } from "../../../lib/trips";
import { addExpense, getBudget, removeExpense, setBudgetPlan, type TripResult, updateExpense, useSessionExpiry } from "../../trip-api";
import { MissingTrip, TripState } from "../trip-state";
import trip from "../trip.module.css";
import styles from "./budget.module.css";
import { CategoryBars } from "./category-bars";
import { ExpenseForm } from "./expense-form";
import { ExpenseList } from "./expense-list";
import { PlanForm } from "./plan-form";
import type { ChangeProblem } from "./use-sending";

type Load = { status: "loading" | "error" | "not-found" } | { status: "ready"; budget: TripBudget };

/** The budget of one trip: what was planned, what was spent and on what, and the forms that change it. */
export function BudgetView({ id }: { id: string }) {
  const labels = text[useLanguage()].budget;
  const { token } = useAuth();
  const expireSession = useSessionExpiry(`/trips/${id}/budget`);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const onSessionExpired = useEffectEvent(expireSession);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getBudget(token, id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRetrying(false);
        if (result.ok) setLoad({ status: "ready", budget: result.data });
        else if (result.problem.kind === "session") onSessionExpired();
        else setLoad({ status: result.problem.kind === "not-found" ? "not-found" : "error" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
      });
    return () => controller.abort();
  }, [attempt, id, token]);

  if (load.status === "ready" && token) return <BudgetScreen id={id} token={token} loaded={load.budget} onSessionExpired={expireSession} />;
  if (load.status === "not-found") return <MissingTrip />;
  if (load.status === "error") {
    return (
      <TripState title={labels.loadError}>
        <MagneticButton variant="ghost" pending={retrying} onClick={() => { setRetrying(true); setAttempt((current) => current + 1); }}>{labels.retry}</MagneticButton>
      </TripState>
    );
  }
  return <main className={trip.state}><p role="status">{labels.loading}</p></main>;
}

/** "Ukupno 436,40 KM, ostalo 363,60 KM.": how the budget stands, for those who cannot see the bridge. */
function standing({ plannedKm, totalKm }: TripBudget, language: Language): string {
  const { said } = text[language].budget;
  const { kind, amountKm } = planState(plannedKm, totalKm);
  return said[kind](formatKm(totalKm, language), formatKm(amountKm, language));
}

type Dialog = { kind: "plan" } | { kind: "expense"; expense?: Expense };
type ScreenProps = { id: string; token: string; loaded: TripBudget; onSessionExpired(): void };

function BudgetScreen({ id, token, loaded, onSessionExpired }: ScreenProps) {
  const language = useLanguage();
  const labels = text[language].budget;
  const reduce = useReducedMotion();
  const ids = useId();
  const [showEur, setShowEur] = useShowEur();
  const [budget, setBudget] = useState(loaded);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  /** What the last change did, for screen readers; the screen shows it by itself. */
  const [said, setSaid] = useState("");
  const [expenseGone, setExpenseGone] = useState(false);
  /** Counts the expenses that left the list: their button is gone, so the focus goes to the heading above it. */
  const [removals, setRemovals] = useState(0);
  const listHeading = useRef<HTMLHeadingElement>(null);
  /** The dialog stays while a change is being saved, so its outcome is never lost. */
  const saving = useRef(false);
  /** An expense that was sent but never answered, until it is known whether the server has it. */
  const unanswered = useRef<ExpenseRequest | null>(null);

  // After the dialog's own cleanup, which would give the focus back to a button that is still there.
  useEffect(() => {
    if (removals > 0) listHeading.current?.focus();
  }, [removals]);

  function open(next: Dialog) {
    setSaid("");
    setExpenseGone(false);
    unanswered.current = null;
    setDialog(next);
  }

  function closeForm() {
    if (!saving.current) setDialog(null);
  }

  function finish(next: TripBudget, what: string) {
    setBudget(next);
    setDialog(null);
    setSaid(`${what} ${standing(next, language)}`);
  }

  /** Every answer is the whole budget, so it replaces the one on the screen. */
  async function change(send: () => Promise<TripResult<TripBudget>>, what: string, removes = false): Promise<TripProblem | null> {
    saving.current = true;
    const result = await send();
    if (result.ok) {
      saving.current = false;
      finish(result.data, what);
      if (removes) setRemovals((count) => count + 1);
      return null;
    }
    if (result.problem.kind === "expense-not-found") return showWithoutGoneExpense(result.problem);
    saving.current = false;
    if (result.problem.kind === "session") onSessionExpired();
    return result.problem;
  }

  /** The expense was deleted in another tab. The rest of the budget may have changed there too, so it is read again. */
  async function showWithoutGoneExpense(problem: TripProblem): Promise<TripProblem | null> {
    const current = await getBudget(token, id);
    saving.current = false;
    if (current.ok) {
      setBudget(current.data);
      setDialog(null);
      setExpenseGone(true);
      setRemovals((count) => count + 1);
      return null;
    }
    if (current.problem.kind !== "session") return problem;
    onSessionExpired();
    return current.problem;
  }

  /**
   * Adding is the one change that must not be sent twice. When its answer is lost, the budget says whether the server has
   * the expense; while that cannot be read either, the next try looks before it sends.
   */
  async function add(request: ExpenseRequest): Promise<ChangeProblem | null> {
    const what = labels.said.added(nameOf(request.category, request.amountKm));
    const again = unanswered.current !== null;
    if (!again) {
      const problem = await change(() => addExpense(token, id, request), what);
      if (problem?.kind !== "unknown") return problem;
      unanswered.current = request;
    }
    saving.current = true;
    const current = await getBudget(token, id);
    saving.current = false;
    if (!current.ok) {
      if (current.problem.kind === "session") onSessionExpired();
      return current.problem.kind === "unknown" ? { kind: "unsure" } : current.problem;
    }
    const added = unanswered.current && findAdded(budget.expenses, current.data.expenses, unanswered.current);
    unanswered.current = null;
    if (!added) return again ? add(request) : { kind: "unknown" };
    if (!again) {
      finish(current.data, what);
      return null;
    }
    // The form may say something else by now. From here on it changes that expense, also if this fails.
    setBudget(current.data);
    setDialog({ kind: "expense", expense: added });
    return change(() => updateExpense(token, id, added.id, request), what);
  }

  const nameOf = (category: Expense["category"], amountKm: number) => `${labels.categories[category]}, ${formatKm(amountKm, language)}`;
  const money = (km: number) => (showEur ? `${formatKm(km, language)} (${formatEur(toEur(km), language)})` : formatKm(km, language));
  const { plannedKm, totalKm } = budget;
  const total = formatKm(totalKm, language);
  const plan = planState(plannedKm, totalKm);
  const each = totalKm > 0 ? perPerson(totalKm, budget.travelers) : null;

  return (
    <main className={styles.page}>
      <div className={styles.inner}>
        <Link href={`/trips/${encodeURIComponent(id)}`} className={styles.back}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M20 12H5m6 6-6-6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{budget.title}</span>
        </Link>
        <h1 className={styles.title}>
          <span className={tok.lineMask}>
            <motion.span
              className={tok.line}
              initial={reduce ? false : { y: LINE_HIDDEN }}
              animate={{ y: "0%" }}
              transition={{ duration: 1.1, delay: 0.1, ease: easeOutExpo }}
            >
              {labels.name}
            </motion.span>
          </span>
        </h1>

        <div className={styles.overview}>
          <BridgeGauge plannedKm={plannedKm} totalKm={totalKm} />
          <div className={styles.figures}>
            <p className={styles.total} style={{ "--chars": total.length } as CSSProperties}>{total}</p>
            {showEur && <p className={styles.totalEur}>{formatEur(toEur(totalKm), language)}</p>}
            <p className={styles.of}>{plannedKm === null ? labels.details.spentSoFar : labels.details.spentOf(money(plannedKm))}</p>
            {plan.kind !== "none" && (
              <p className={styles.standing} data-kind={plan.kind}>
                {plan.kind === "spent" ? labels.details.spent : labels.details[plan.kind](money(plan.amountKm))}
              </p>
            )}
            {each !== null && <p className={styles.each}>{labels.details.perPerson(money(each))}</p>}
            <div className={styles.actions}>
              <MagneticButton aria-haspopup="dialog" onClick={() => open({ kind: "expense" })}>{labels.details.add}</MagneticButton>
              <button type="button" className={styles.toggle} aria-haspopup="dialog" onClick={() => open({ kind: "plan" })}>
                {plannedKm === null ? labels.details.setPlan : labels.details.editPlan}
              </button>
              <button type="button" className={styles.toggle} aria-pressed={showEur} onClick={() => setShowEur(!showEur)}>
                <span className={styles.mark} aria-hidden="true" />{labels.details.withEur}
              </button>
            </div>
          </div>
        </div>

        <div className={styles.details}>
          <section aria-labelledby={`${ids}-categories`}>
            <h2 id={`${ids}-categories`} className={styles.heading}>{labels.details.byCategory}</h2>
            <CategoryBars byCategory={budget.byCategory} showEur={showEur} />
          </section>
          <section aria-labelledby={`${ids}-expenses`}>
            <h2 ref={listHeading} id={`${ids}-expenses`} tabIndex={-1} className={styles.heading}>{labels.details.expenses}</h2>
            <p role="status" className={styles.notice}>{expenseGone ? labels.details.expenseGone : ""}</p>
            <ExpenseList expenses={budget.expenses} showEur={showEur} onOpen={(expense) => open({ kind: "expense", expense })} />
          </section>
        </div>
        <p role="status" className={tok.visuallyHidden}>{said}</p>
      </div>

      <TripDialog open={dialog !== null} onClose={closeForm} labelledBy={`${ids}-form`}>
        {dialog?.kind === "plan" && (
          <PlanForm
            plannedKm={plannedKm} titleId={`${ids}-form`} onCancel={closeForm}
            save={(next) => change(() => setBudgetPlan(token, id, next), next === null ? labels.said.planRemoved : labels.said.planSet(formatKm(next, language)))}
          />
        )}
        {dialog?.kind === "expense" && (
          <ExpenseForm
            expense={dialog.expense} titleId={`${ids}-form`} onCancel={closeForm}
            save={(request) => {
              const { expense } = dialog;
              if (!expense) return add(request);
              return change(() => updateExpense(token, id, expense.id, request), labels.said.changed(nameOf(request.category, request.amountKm)));
            }}
            remove={(expense) => change(() => removeExpense(token, id, expense.id), labels.said.removed(nameOf(expense.category, expense.amountKm)), true)}
          />
        )}
      </TripDialog>
    </main>
  );
}
