export type ExploreSearchParams = {
  q: string;
  type: string;
  region: string;
};

export type ExploreFilterKey = keyof ExploreSearchParams;

const FILTER_KEYS: readonly ExploreFilterKey[] = ["q", "type", "region"];

/** The most results /api/search returns; mirrors DestinationSearchService.ResultLimit. */
export const SEARCH_RESULT_LIMIT = 12;

type RawSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export function parseExploreSearchParams(params: RawSearchParams): ExploreSearchParams {
  return { q: first(params.q), type: first(params.type), region: first(params.region) };
}

export function buildExploreHref(values: Partial<ExploreSearchParams>): string {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = values[key]?.trim();
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/explore?${query}` : "/explore";
}

export function activeFilterKeys(params: ExploreSearchParams): ExploreFilterKey[] {
  return FILTER_KEYS.filter((key) => params[key].trim() !== "");
}

export function withoutFilter(params: ExploreSearchParams, key: ExploreFilterKey): ExploreSearchParams {
  return { ...params, [key]: "" };
}
