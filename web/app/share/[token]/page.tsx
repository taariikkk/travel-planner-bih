import type { Metadata } from "next";
import { cookies } from "next/headers";
import { SiteFooter } from "../../components/site-footer/site-footer";
import { getLanguage, LANGUAGE_COOKIE, text } from "../../lib/i18n";
import { SharedTrip } from "./shared-trip";

/** The address is the whole permission: it stays out of search engines, and no page or photo that is opened from here hears it. */
export async function generateMetadata(): Promise<Metadata> {
  const labels = text[getLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value)].shared;
  return { title: labels.metaTitle, description: labels.metaDescription, robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** A trip behind its link. The browser asks for it, so the limit of the API counts visitors and not this server. */
export default async function SharedTripPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <>
      <SharedTrip key={token} token={token} />
      <SiteFooter />
    </>
  );
}
