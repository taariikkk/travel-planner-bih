import type { CSSProperties } from "react";
import type { ExpenseCategory } from "../../lib/api";
import { CATEGORY_COLORS } from "../../lib/budget-bands";

/** The colours of a category for everything inside: `--fill`, `--light` for thin marks, and `--ink` for text on the fill. */
export function categoryStyle(category: ExpenseCategory): CSSProperties {
  const { fill, light, ink } = CATEGORY_COLORS[category];
  return { "--fill": fill, "--light": light, "--ink": ink } as CSSProperties;
}
