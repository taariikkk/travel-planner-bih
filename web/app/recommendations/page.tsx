import { Suspense } from "react";
import { SiteFooter } from "../components/site-footer/site-footer";
import { RecommendationsView } from "./recommendations-view";

export default function RecommendationsPage() {
  return (
    <>
      {/* The choice is in the address, which is only known in the browser. */}
      <Suspense>
        <RecommendationsView />
      </Suspense>
      <SiteFooter />
    </>
  );
}
