import { TripView } from "./trip-view";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The key starts a fresh view for another trip instead of showing the previous one while it loads.
  return <TripView key={id} id={id} />;
}
