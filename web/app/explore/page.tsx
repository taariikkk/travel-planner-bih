import { cookies } from "next/headers";
import { SiteFooter } from "../components/site-footer/site-footer";
import { apiFetch, type DestinationSearchResponse } from "../lib/api";
import { getLanguage, LANGUAGE_COOKIE } from "../lib/i18n";
import { ExploreClosing } from "./explore-closing";
import { ExploreProvider } from "./explore-context";
import { ExploreHero } from "./explore-hero";
import { ExploreResults } from "./explore-results";
import { FilterBar } from "./filter-bar";
import { parseExploreSearchParams } from "./search-params";
import styles from "./explore.module.css";

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const language = getLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);
  const params = parseExploreSearchParams(await searchParams);
  const apiParams = new URLSearchParams({ language });
  if (params.q) apiParams.set("q", params.q);
  if (params.type) apiParams.set("type", params.type);
  if (params.region) apiParams.set("region", params.region);
  const response = await apiFetch(`/api/search?${apiParams}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Destination search request failed");
  const result: DestinationSearchResponse = await response.json();
  // Hero suggestions come from the curated layer of the current results, never from code.
  const suggestions = result.items
    .filter((item) => item.source === "manual")
    .slice(0, 4)
    .map(({ slug, name }) => ({ slug, name }));

  return (
    <ExploreProvider params={params}>
      <main className={styles.page}>
        <ExploreHero suggestions={suggestions} count={result.items.length} />
        <div className={styles.atlasSection}>
          <FilterBar types={result.filters.types} regions={result.filters.regions} />
          <ExploreResults items={result.items} usedFallback={result.usedFallback} />
        </div>
        <ExploreClosing />
      </main>
      <SiteFooter />
    </ExploreProvider>
  );
}
