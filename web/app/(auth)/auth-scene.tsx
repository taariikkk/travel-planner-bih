"use client";

import { AnimatePresence } from "motion/react";
import { useSelectedLayoutSegment } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../components/language-provider";
import type { AuthMode } from "../lib/auth-form";
import { text } from "../lib/i18n";
import styles from "./auth.module.css";
import { AuthPanel } from "./auth-panel";
import { River } from "./river";
import { useRiver } from "./use-river";
import { useWide } from "./use-wide";

/**
 * Login and registration as the two banks of one river. Changing the form sends the river across the screen: it
 * passes over the form it leaves and uncovers the other one, so neither form has to move.
 */
export function AuthScene() {
  const mode: AuthMode = useSelectedLayoutSegment() === "register" ? "register" : "login";
  const labels = text[useLanguage()].auth;
  const wide = useWide();
  const river = useRiver(mode);
  // What both forms ask for survives the crossing. The password does not.
  const [shared, setShared] = useState({ displayName: "", email: "" });
  const [landed] = useState(mode);
  const [crossed, setCrossed] = useState(false);
  if (mode !== landed && !crossed) setCrossed(true);

  return (
    <main className={styles.scene}>
      <River motion={river} labels={labels} />
      <AnimatePresence>
        <AuthPanel
          key={mode}
          mode={mode}
          wide={wide}
          entrance={!crossed ? "arrive" : wide ? "uncover" : "swap"}
          river={river}
          shared={shared}
          onShare={(change) => setShared((current) => ({ ...current, ...change }))}
        />
      </AnimatePresence>
    </main>
  );
}
