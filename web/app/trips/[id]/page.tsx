import { TripView } from "./trip-view";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Mapbox GL runs in the browser and requires a public pk.* token. Never serialize a secret sk.* token.
  const token = process.env.MAPBOX_ACCESS_TOKEN?.trim();
  // The key starts a fresh view for another trip instead of showing the previous one while it loads.
  return <TripView key={id} id={id} mapToken={token?.startsWith("pk.") ? token : null} />;
}
