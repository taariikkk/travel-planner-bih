import { useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { type Choice, choiceQuery, readChoice, readPlace } from "../lib/recommendation-choice";

const write = (query: string) => {
  if (query !== window.location.search) window.history.replaceState(null, "", `${window.location.pathname}${query}`);
};

/**
 * What the traveller picked, kept in the address, so that the way back from a destination, a refresh and a login all find it
 * again. The page changes first and the address follows it: a click never waits for the router.
 */
export function useChoice() {
  const params = useSearchParams();
  const address = choiceQuery(readChoice(params));
  const [state, setState] = useState(() => ({ address, choice: readChoice(params) }));
  /** The place that was open when the page was left. */
  const [place] = useState(() => readPlace(params));
  const { choice } = state;

  // The router tells about every new address, also about the ones written here. Anything else is a link that leads to this page.
  if (state.address !== address) {
    setState({ address, choice: choiceQuery(choice) === address ? choice : readChoice(params) });
  }

  const change = useCallback((next: Choice) => {
    setState((current) => ({ ...current, choice: next }));
    write(choiceQuery(next));
  }, []);
  /** Null for the first place, which is open anyway. */
  const keepPlace = useCallback((slug: string | null) => write(choiceQuery(choice, slug)), [choice]);

  return { choice, change, place, keepPlace };
}
