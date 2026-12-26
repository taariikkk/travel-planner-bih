"use client";

import { useSyncExternalStore } from "react";
import { createEurPreference } from "../../lib/eur-preference";

const preference = createEurPreference(() => window.localStorage);

/** Whether EUR stands beside KM, on every budget screen alike, and how to change that. */
export function useShowEur(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(preference.subscribe, preference.get, () => false), preference.set];
}
