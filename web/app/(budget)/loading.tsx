import { PageTop } from "./page-top";

/**
 * The scene in the layout knows both pages already, so there is nothing to wait for. But only a page with a loading state is
 * fetched ahead, and that is what lets a photo open, or close, as soon as it is clicked.
 */
export default function LoadingBudgetPage() {
  return <PageTop />;
}
