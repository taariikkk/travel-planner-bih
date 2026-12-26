"use client";

import type { InputHTMLAttributes, ReactNode } from "react";
import styles from "./auth.module.css";
import { Unfold } from "./unfold";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "placeholder" | "className" | "aria-invalid" | "aria-describedby"> & {
  id: string;
  label: string;
  /** What is wrong with the value, in words. */
  problem?: string;
  /** Id of a hint that belongs to the field. */
  hintId?: string;
  /** Stands inside the pill, after the input. */
  trailing?: ReactNode;
  /** Stands below the pill, above the problem. */
  children?: ReactNode;
};

/**
 * A pill field whose label steps up when there is something to write above. On focus a jade line runs around the pill,
 * starting on the side of the river. `data-shore` marks it as a place the river leans toward.
 */
export function AuthField({ id, label, problem, hintId, trailing, children, ...input }: Props) {
  const problemId = `${id}-problem`;
  return (
    <div className={styles.field} data-problem={problem ? "" : undefined}>
      <div className={styles.control} data-shore="">
        {/* The blank placeholder tells the stylesheet whether the field is empty. */}
        <input
          {...input}
          id={id}
          placeholder=" "
          aria-invalid={problem ? true : undefined}
          aria-describedby={[problem && problemId, hintId].filter(Boolean).join(" ") || undefined}
        />
        <label htmlFor={id}>{label}</label>
        <span className={styles.flow} aria-hidden="true" />
        {trailing}
      </div>
      {children}
      <Unfold>{problem && <p id={problemId} className={styles.problem}>{problem}</p>}</Unfold>
    </div>
  );
}
