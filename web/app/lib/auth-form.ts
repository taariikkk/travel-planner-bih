export type AuthMode = "login" | "register";
export type AuthField = "displayName" | "email" | "password";
export type AuthValues = Record<AuthField, string>;
export type AuthFieldProblem = "required" | "invalid" | "short" | "long";
export type AuthProblem = "credentials" | "email-taken" | "invalid" | "too-many" | "network" | "unknown";

/** The API's own limits (AuthService): the form explains what the server would reject. */
export const AUTH_LIMITS = { displayName: 100, email: 254, passwordMin: 8, passwordMax: 128 } as const;

/** The fields of a form, in the order they stand on the screen. */
export const AUTH_FIELDS: Record<AuthMode, readonly AuthField[]> = {
  login: ["email", "password"],
  register: ["displayName", "email", "password"],
};

function fieldProblem(mode: AuthMode, field: AuthField, value: string): AuthFieldProblem | null {
  if (field === "password") {
    if (!value) return "required";
    // An existing password is only checked by the server; the rules are for choosing a new one.
    if (mode === "login") return null;
    if (value.length < AUTH_LIMITS.passwordMin) return "short";
    return value.length > AUTH_LIMITS.passwordMax ? "long" : null;
  }
  if (!value.trim()) return "required";
  return field === "email" && !/^[^\s@]+@[^\s@]+$/.test(value.trim()) ? "invalid" : null;
}

export function validateAuth(mode: AuthMode, values: AuthValues): Partial<Record<AuthField, AuthFieldProblem>> {
  const problems: Partial<Record<AuthField, AuthFieldProblem>> = {};
  for (const field of AUTH_FIELDS[mode]) {
    const problem = fieldProblem(mode, field, values[field]);
    if (problem) problems[field] = problem;
  }
  return problems;
}

/** Stricter than the server, which takes "amra@example": the tick appears once the address looks finished. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(value.trim());
}

/** Characters still missing from a new password. */
export function charactersLeft(password: string): number {
  return Math.max(0, AUTH_LIMITS.passwordMin - password.length);
}

/** The API answers in English, so the screen explains the status in its own language instead. */
export function authProblem(mode: AuthMode, status: number): AuthProblem {
  if (status === 401 && mode === "login") return "credentials";
  if (status === 409) return "email-taken";
  if (status === 400) return "invalid";
  if (status === 429) return "too-many";
  return "unknown";
}
