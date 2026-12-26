import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteFooter } from "../../components/site-footer/site-footer";
import { apiFetch, getErrorMessage } from "../../lib/api";
import { getLanguage, LANGUAGE_COOKIE, text } from "../../lib/i18n";
import { creditedPhoto } from "../../lib/photo-credit";
import { AddToPlanButton, AddToPlanProvider } from "./add-to-plan";
import { DestinationArrival } from "./destination-arrival";
import { DestinationClosing } from "./destination-closing";
import { DestinationFavoriteButton, FavoriteDestinationProvider } from "./destination-favorite-button";
import { DestinationPlacesProvider } from "./destination-places-context";
import { arrivalFacts } from "./destination-statistics";
import { DestinationStory } from "./destination-story";
import DestinationWeather, { WeatherPillFallback } from "./destination-weather";
import { NearbyDestinations } from "./nearby-destinations";
import { PlacesSection } from "./places-section";
import type { Destination } from "./types";
import { sarajevoDate } from "./weather-presentation";
import styles from "./destination.module.css";

export default async function DestinationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const language = getLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);
  const response = await apiFetch(`/api/destinations/${encodeURIComponent(slug)}?language=${language}`, { cache: "no-store" });
  if (response.status === 404) notFound();
  if (!response.ok) {
    const message = await getErrorMessage(response, "Destination request failed");
    throw new Error(`${message} (HTTP ${response.status})`);
  }
  const destination: Destination = await response.json();
  // Mapbox GL runs in the browser and requires a public pk.* token. Never serialize a secret sk.* token.
  const token = process.env.MAPBOX_ACCESS_TOKEN?.trim();
  const publicToken = token?.startsWith("pk.") ? token : null;
  const { latitude, longitude } = destination;
  const center = latitude != null && longitude != null ? { latitude, longitude } : null;
  // The photo only appears in the compass and the map lens with its full credit.
  const photo = creditedPhoto(destination.imageUrl, destination.imageAttribution);
  const currentMonth = Number(sarajevoDate().slice(5, 7));

  return (
    <FavoriteDestinationProvider destinationId={destination.id} slug={destination.slug}>
      <AddToPlanProvider
        id={destination.id}
        slug={destination.slug}
        name={destination.name}
        suggestedStayMinDays={destination.suggestedStayMinDays}
        suggestedStayRecommendedDays={destination.suggestedStayRecommendedDays}
      >
        <DestinationPlacesProvider slug={destination.slug} initialPlaces={destination.places}>
          <main className={styles.page}>
            <DestinationArrival
              name={destination.name}
              type={destination.type}
              region={destination.region}
              latitude={latitude}
              longitude={longitude}
              imageUrl={destination.imageUrl}
              imageAttribution={destination.imageAttribution}
              imageAlt={destination.imageAlt}
              facts={arrivalFacts(destination, language, text[language].destinationPage.arrival)}
              distanceFromSarajevoKm={destination.distanceFromSarajevoKm}
              weather={center ? (
                <Suspense fallback={<WeatherPillFallback />}>
                  <DestinationWeather latitude={center.latitude} longitude={center.longitude} destinationName={destination.name} language={language} />
                </Suspense>
              ) : null}
              favorite={<DestinationFavoriteButton />}
              addToPlan={<AddToPlanButton />}
              language={language}
            />
            <DestinationStory destination={destination} language={language} currentMonth={currentMonth} />
            <PlacesSection destinationId={destination.id} slug={destination.slug} destinationName={destination.name} center={center} photoUrl={photo?.src ?? null} photoCredit={photo?.credit ?? null} accommodation={destination.accommodation ?? null} mapboxToken={publicToken} language={language} />
            <NearbyDestinations slug={destination.slug} language={language} />
            <DestinationClosing
              name={destination.name}
              region={destination.region}
              latitude={latitude}
              longitude={longitude}
              imageUrl={destination.imageUrl}
              imageAttribution={destination.imageAttribution}
              accommodation={destination.accommodation ?? null}
              language={language}
            />
          </main>
          <SiteFooter />
        </DestinationPlacesProvider>
      </AddToPlanProvider>
    </FavoriteDestinationProvider>
  );
}
