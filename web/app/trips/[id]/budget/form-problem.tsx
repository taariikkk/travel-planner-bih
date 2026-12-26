import form from "../../../components/trips/trip-form.module.css";

/** Why a form stays open, said aloud when it appears. */
export function FormProblem({ text }: { text: string | null }) {
  return (
    <div role="alert">
      {text && <p className={form.problem}><span className={form.problemMark} aria-hidden="true">!</span><span>{text}</span></p>}
    </div>
  );
}
