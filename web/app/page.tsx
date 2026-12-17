import { cookies } from "next/headers";
import { BihRoute } from "./components/home/bih-route";
import { Closing } from "./components/home/closing";
import { HomeHero } from "./components/home/home-hero";
import { HowItWorks } from "./components/home/how-it-works";
import { Journey } from "./components/home/journey";
import { Statement } from "./components/home/statement";
import { getLanguage, LANGUAGE_COOKIE, text } from "./lib/i18n";
import styles from "./home.module.css";

export default async function Home() {
  const language = getLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);
  const t = text[language].home;
  return (
    <main className={styles.home}>
      <HomeHero t={t} />
      <Statement text={t.statement} />
      <Journey t={t} />
      <BihRoute t={t} />
      <HowItWorks t={t} />
      <Closing t={t} />
    </main>
  );
}
