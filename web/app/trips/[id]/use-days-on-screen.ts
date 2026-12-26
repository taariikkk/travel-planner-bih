import { useEffect, useState } from "react";

export const dayElementId = (dayNumber: number, part?: "title" | "add" | "night") => (part ? `day-${dayNumber}-${part}` : `day-${dayNumber}`);

/** Tells which days are inside the screen, cut by `rootMargin`, in order and again on every change. Returns a way to stop. */
export function observeDays(dayCount: number, rootMargin: string, onChange: (dayNumbers: readonly number[]) => void): () => void {
  const inside = new Set<number>();
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const dayNumber = Number((target as HTMLElement).dataset.day);
      if (isIntersecting) inside.add(dayNumber);
      else inside.delete(dayNumber);
    }
    onChange([...inside].sort((a, b) => a - b));
  }, { rootMargin });
  for (let dayNumber = 1; dayNumber <= dayCount; dayNumber += 1) {
    const section = document.getElementById(dayElementId(dayNumber));
    if (section) observer.observe(section);
  }
  return () => observer.disconnect();
}

/** The header covers the top of the screen, and a day that only shows its edge has nothing to read yet. */
const VISIBLE = "-10% 0px -10% 0px";

/** The days the traveller can see. */
export function useDaysOnScreen(dayCount: number): readonly number[] {
  const [days, setDays] = useState<readonly number[]>([]);
  useEffect(() => observeDays(dayCount, VISIBLE, setDays), [dayCount]);
  return days;
}
