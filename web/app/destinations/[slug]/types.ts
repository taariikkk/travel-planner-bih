/** `licenseUrl` is set for curated photos only. */
export type ImageAttribution = { author: string; license: string; url: string; licenseUrl?: string | null };
/** KM (BAM) per person per day; `excludes` holds keys: accommodation, transport, activities. */
export type DailyBudget = {
  total: { min: number; max: number };
  mealsAndDrinks: { min: number; max: number } | null;
  admissions: { min: number; max: number } | null;
  excludes: string[];
};
export type TextAttribution = { license: string; url: string };
export type Place = { id: string; name: string; category: string; latitude: number; longitude: number; imageUrl?: string | null; imageAttribution?: ImageAttribution | null;
  metadata?: { descriptionBs: string | null; descriptionEn: string | null; description: string | null;
    descriptionLanguage: string | null; address: string | null; cuisine: string | null; priceLevel: string | null;
    website: string | null; phone: string | null; email: string | null; source: string;
    externalId: string | null; sourceUrl: string | null; importedAt: string | null; lastVerifiedAt: string | null } | null;
  distanceKm?: number | null;
};
export type Destination = {
  id: string; slug: string; name: string; region: string; description: string;
  bestTimeToVisit: string; suggestedStayMinDays: number; suggestedStayMaxDays: number;
  tags: string[]; latitude?: number | null; longitude?: number | null; places: Place[];
  distanceFromSarajevoKm?: number | null; elevationMeters?: number | null; averageTemperatureC?: number | null;
  population?: number | null; imageUrl?: string | null; imageAttribution?: ImageAttribution | null;
  descriptionAttribution?: TextAttribution | null; descriptionLanguage?: "bs" | "en" | null;
  type?: string; bestSeasons?: string[]; bestTimeToVisitLanguage?: "bs" | "en" | null;
  /** Curated best months (1 = January); empty or missing when only seasons are known. */
  bestMonths?: number[] | null; suggestedStayRecommendedDays?: number | null;
  dailyBudget?: DailyBudget | null; imageAlt?: string | null;
};

export type WeatherForecastDay = {
  date: string; weatherCode: number; minTemperatureC: number | null; maxTemperatureC: number | null;
  precipitationProbabilityPercent: number | null; precipitationMm: number | null; maxWindSpeedKmh: number | null;
};
export type WeatherResponse = {
  latitude: number; longitude: number; requestedDate: string; timezone: string;
  forecast: { data: WeatherForecastDay[]; fetchedAt: string; isStale: boolean } | null;
  climate: { data: { month: number; averageTemperatureC: number; referencePeriod: string }; fetchedAt: string; isStale: boolean } | null;
  attribution: { name: string; url: string; license: string };
};
