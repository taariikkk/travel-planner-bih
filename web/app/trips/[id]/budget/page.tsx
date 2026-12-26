import { BudgetView } from "./budget-view";

export default async function TripBudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The key starts a fresh view for another trip instead of showing the previous one while it loads.
  return <BudgetView key={id} id={id} />;
}
