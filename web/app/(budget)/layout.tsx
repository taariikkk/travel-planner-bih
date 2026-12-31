import { BudgetScene } from "./budget-scene";

/**
 * The budgets share this layout, so that the photo, the number and the bands stay while the route changes. The scene reads
 * the route and shows the matching budget; the pages only make the addresses exist.
 */
export default function BudgetLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BudgetScene />
      {children}
    </>
  );
}
