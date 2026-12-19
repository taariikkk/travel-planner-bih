# Redizajn stranice destinacije: plan implementacije

> **Za agente koji izvršavaju:** OBAVEZAN pod-skill: `superpowers:executing-plans` (Native) ili `superpowers:subagent-driven-development`. Koraci su checkboxovi (`- [ ]`).

## Kontekst

Stranica `/destinations/[slug]` je posljednji veliki ekran u starom krem/zelenom stilu. Korisnik traži sljedeće:

- Fotografija destinacije više ne smije biti u luku.
- Činjenice (stanovnici, visina, regija) trebaju prirodno mjesto.
- Prognoza ide iza ikonice koja otvara detalje.
- Opis treba ljepše izgledati.
- "Istraži mjesta" je najvažniji dio i treba mnogo bolje izgledati, posebno popup s detaljima i mapa.
- Animacije i tranzicije koje ne djeluju generički.
- Banner "Satellite imagery is currently unavailable…" ne smije se pojavljivati.
- **Lokacija se piše "Bosna i Hercegovina, {entitet}".** Korisnik je ovo naglasio kao vrlo bitno.
- Dozvoljeno je predložiti i uraditi korisne dodatke.

Odluke iz upitnika:

1. **Vrh stranice: leća na mapi BiH.** Fotografija preko cijelog ekrana se na skrol zatvara u malu leću tačno na lokaciji destinacije na obrisu BiH. Oko leće su visina, broj stanovnika i isprekidana linija do Sarajeva s udaljenošću. Bez fotografije, vrh stranice je sama mapa.
2. **Mjesta: kompas, pa mapa na klik.** Kompas "oko centra" prikazuje stvarni smjer i udaljenost svakog mjesta, s prstenovima, legendom kategorija i izdvojenim mjestima. Klik otvara explorer preko cijelog ekrana: mapa, pretraga, filteri i detalji u bočnom panelu. Mapbox se učitava tek tada.
3. **Mapa: noćna, s dugmetom Satelit.** Podrazumijevana je tamna Mapbox Standard mapa u Tok paleti, a satelit je na zahtjev. Kad satelit nije dostupan, prekidač to tiho kaže s odbrojavanjem, bez bannera.
4. **Dodatak: destinacije u blizini.** Prikazuju se 4 najbliže destinacije (PostGIS), preko novog javnog endpointa s rate limitom i testovima. Izlazak/zalazak sunca, vrijeme hoda i dijeljenje nisu odabrani.

**Goal:** Stranica destinacije u Tok noćnom stilu. Ima jedan kinematski trenutak (leća) i kartografski jezik kroz cijelu stranicu (leća, kompas, linija rute). Mapa je pouzdana i bez bannera, a lokacija je uvijek "Bosna i Hercegovina, entitet".

**Architecture:**
- Server `page.tsx` dohvata detalje i slaže klijentske sekcije: Arrival → Story → PlacesSection → Nearby → Closing.
- Geometrija i formatiranje su u čistim modulima sa node testovima.
- Mapbox živi samo u lijeno montiranom exploreru.
- Backend dobija 3 polja u postojećem DTO-u i jedan novi endpoint (repository + raw PostGIS SQL).

**Tech Stack:** Next.js 16 (App Router), React 19.2, TypeScript strict, CSS Modules, `motion/react`, `mapbox-gl` 3.31, ASP.NET Core (net10.0) minimal API, EF Core + Npgsql + PostGIS, xUnit, node test runner.

**Spec:** `docs/superpowers/specs/2026-12-19-destination-page-design.md`. Nastaje u Tasku 0 iz sekcija "Kontekst" i "Dizajn" ovog plana.

## Global Constraints

**Git i jezik**
- Rad ide na grani `redesign/destination`. Bez commita i pusha dok korisnik izričito ne zatraži. Svaki task završava provjerom, ne commitom.
- Kod, komentari i nazivi testova su na engleskom. Korisnički tekst ide samo kroz `text` u `web/app/lib/i18n.ts`, na BS i EN.
- Rečenice se pišu bez padeža imena destinacije: "Mjesta u krugu od 3 km", a ne "Mjesta oko Mostara".

**Paleta i tipografija**
- Paleta: `#10211d` noć, `#0b1815` dublja noć, `#152924` i `#1c332d` izdignute površine, `#ece6da` krečnjak, `#a89f8c` kamen. Jedini akcent je `#5dc1ac` žad. Tokeni su na `:root` u `globals.css`.
- Fraunces je za naslove. Kurziv ide samo za cijele redove i za nazive voda. Inter je za tekst. Bez novih fontova i bez krem sekcija.
- Bez luka za fotografiju destinacije. Bez numeracije sekcija 01–06, ALL-CAPS etiketa, nizova spojenih srednjom tačkom (·) i "→" na kraju teksta dugmeta (ikona je u redu).

**Animacije**
- Koristi se `motion/react`. Prije UI rada pročitati `web/.agents/skills/motion/SKILL.md`.
- Fotografije se pomjeraju samo uz skrol.
- `prefers-reduced-motion` je obavezan. DOM je isti u oba režima, a raspored se mijenja CSS media upitom, da ne bude razlike u hidrataciji.
- Ne animirati `width`, `height`, `padding` ni `backdrop-filter`.

**Podaci i atribucija**
- Lokacija se uvijek prikazuje kroz `formatLocation()`. Filteri regije (`region-picker.tsx`, filter chip u `explore-results.tsx`) ostaju samo entitet.
- Svaka prikazana fotografija ima vidljiv kredit (autor, licenca, link). Fotografija bez potpune atribucije se ne prikazuje.
- Wikipedia tekst, OSM podaci, Open-Meteo i Mapbox imaju vidljivu atribuciju.
- Commons slike se traže samo u standardnim širinama: 120, 250, 330, 500, 960, 1280, 1920, 3840. Wikimedia ograničava nestandardne širine (429).
- Mapbox: u browseru samo `pk.*` token. Najviše jedno učitavanje mape po posjeti, i to tek kad se explorer prvi put otvori. Mapbox podaci se ne spremaju u bazu. Nema satelitskog bannera.

**Backend i sigurnost**
- Novi anonimni endpoint koristi `RequireRateLimiting("destination-nearby")`. Konfiguracija: `RateLimiting:DestinationNearbyPermitLimit` = 30, `RateLimiting:DestinationNearbyWindowSeconds` = 60. Ulaz: `limit` 1–8 (podrazumijevano 4), `slug` najviše 180 znakova.
- Bez nove EF migracije; postojeće se ne diraju. `web/app/lib/bih-geo.ts` se samo importuje.
- Tajne se ne čitaju (`.env*`, `appsettings.Development.json`, fajl s tokenom u materijalima).

**Pravila za pisanje koda**
- Moduli koje testira node test runner nemaju runtime relativne importe, samo `import type`. Podaci kao projekcija i veličina idu kroz parametre (kao u `bih-projection.ts`).
- Next 16: prije koda pročitati `web/node_modules/next/dist/docs/app/api-reference/components/image.md` (`loader`, `preload`, `onError`) i vodič za native History API (`pushState`). API za `mapbox-gl` i `motion` provjeriti kroz Context7.
- `npm run lint` pokretati često; lint uključuje React Hooks pravila.

## Review Focus

1. **Nesigurni linkovi iz OSM podataka.** Website iz OSM-a može biti `javascript:` ili `data:`, a telefon može imati slova. Takav sadržaj nikad ne smije postati klikabilan link. Pokriveno testovima `place-links` (Task 10).
2. **Slika koja ne radi.** Destinacija može biti bez slike, ili Commons sličica može pasti (original manji od tražene širine), pa i sam original. Stranica tada pada na hero sa mapom, bez praznih okvira. Pokriveno testovima `commonsThumbnail` (Task 4) i `arrivalMode` (Task 5).
3. **Regija mimo tri entiteta.** Regija može biti prazna, "BiH" ili nepoznata. Država se nikad ne ponavlja i ne ispada. Pokriveno testovima `formatLocation` (Task 1).
4. **Mapbox 429 i greške tokena.** Nema bannera i lista mjesta radi. Prekidač satelita odbrojava, a zakašnjeli 429 ne produžava cooldown. Pokriveno testovima `map-recovery` (Task 9).
5. **Skraćenice i dugi Wikipedia tekstovi.** Tekst može imati skraćenice ("npr.", "sv.", inicijali) i jedan dugi pasus. Uvodna rečenica se ne smije prekinuti usred fraze. Pokriveno testovima `splitLede` (Task 7).

---

## Dizajn

**Tok stranice:** Dolazak (leća) → O mjestu → Mjesta (kompas + explorer) → Sljedeća stanica (u blizini) → Kraj → footer.

**Dolazak.** Na učitavanju se vidi fotografija preko cijelog ekrana i tekst dole lijevo:
- link "Sve destinacije";
- red lokacije "Bosna i Hercegovina, Federacija BiH";
- ogromno Fraunces ime s otkrivanjem kroz masku reda;
- chip tipa.

Dole desno su pill prognoze, Sačuvaj i kredit fotografije. Na skrol se fotografija zaokruži, smanji i "uplovi" u leću na stvarnoj lokaciji. Iza nje izranja obris BiH s rijekama. Na kraju se crta isprekidana linija do Sarajeva s udaljenošću, a uz leću iskoče visina i broj stanovnika.

```
┌───────────────────────────────────────────────────────────────┐
│ [navbar ostrvo]               ╭──── obris BiH ─────╮          │
│                              ╱  Una    ~Sava~       ╲         │
│  Mostar                     │          · Sarajevo    │        │
│  Bosna i Hercegovina,       │        ╱ 92 km od Sarajeva…     │
│  Federacija BiH             │   (◉)─╯    leća 88 px  │        │
│                             │    ├ 60 m nad morem    │        │
│                              ╲   └ 105.797 stanovnika╱        │
│ [☀ 24° Pretežno vedro] [♡ Sačuvaj]        Foto: autor, CC BY │
└───────────────────────────────────────────────────────────────┘
```

**Explorer (desktop).** Mapa je preko cijelog ekrana. Lijevo pluta stakleni panel od 400–440 px. Gore desno je prekidač "Mapa | Satelit", a desno kontrole mape.

```
┌───────────────────────────────────────────────────────────────┐
│ ╭ panel ───────────────╮                       [Mapa|Satelit] │
│ │ Mjesta          [×]  │        ·  ·  ●                   [+] │
│ │ Mostar               │     ·   (◉)   ·                  [−] │
│ │ (⌕ Traži …        )  │   ·   ·    ●                     [⤢] │
│ │ [Sva 34][Restorani]… │                                  [◎] │
│ │ 34 mjesta  Najbliže|A–Ž                                     │
│ │ ○ Kafana X     250 m │                                      │
│ ╰──────────────────────╯                       © Mapbox © OSM │
└───────────────────────────────────────────────────────────────┘
```

**Ključni tekstovi (BS / EN).** Executor ne izmišlja formulacije.

| Smisao | BS | EN |
|---|---|---|
| Povratak | Sve destinacije | All destinations |
| Visina | {n} m nad morem | {n} m above sea level |
| Stanovnici | {n} stanovnik / stanovnika (`pluralBs`) | {n} resident / residents |
| Udaljenost | {n} km od Sarajeva zračnom linijom | {n} km from Sarajevo as the crow flies |
| Priča | O mjestu · Pročitaj cijeli opis / Prikaži manje · Kada doći · Koliko ostati | About the place · Read the full description / Show less · When to go · How long to stay |
| Prazan opis | Opis za ovu destinaciju još nije dostupan. | A description for this destination isn't available yet. |
| Kompas | Mjesta u krugu od {r} | Places within {r} |
| Kompas, objašnjenje | Svaka tačka je mjesto iz OpenStreetMapa, postavljeno po stvarnom smjeru i udaljenosti od centra. | Each dot is a place from OpenStreetMap, set by its real direction and distance from the centre. |
| Kompas, akcije | Sva mjesta · Otvori mapu mjesta | All places · Open the places map |
| Kompas, stanja | Za ovu destinaciju još nemamo mjesta u blizini. · Mjesta se trenutno ne mogu učitati. · Pokušaj ponovo | We don't have nearby places for this destination yet. · Places can't be loaded right now. · Try again |
| Prognoza | Otvori prognozu za 7 dana (aria) · Narednih 7 dana · Prosjek za {mjesec}: {t} °C ({period}) · Prognoza trenutno nije dostupna · Prikazujemo posljednju prognozu od {vrijeme}. · Padavine · Količina · Vjetar | Open the 7-day forecast · The next 7 days · {Month} average: {t} °C ({period}) · Forecast unavailable right now · Showing the last forecast from {time}. · Chance of rain · Amount · Wind |
| Explorer | Mjesta · Traži po imenu, adresi ili kuhinji · Najbliže · A–Ž · Sva mjesta · {d} od centra · Upute · Sačuvaj / Sačuvano · Kopiraj adresu / Adresa je kopirana · Prikaži mapu / Prikaži listu · Detalji · Zatvori · Nema mjesta za „{q}“. · Očisti pretragu | Places · Search by name, address or cuisine · Nearest · A–Z · All places · {d} from the centre · Directions · Save / Saved · Copy address / Address copied · Show map / Show list · Details · Close · No places match "{q}". · Clear search |
| Izvor mjesta | Izvor: OpenStreetMap · Urednički unos · provjereno {datum} | Source: OpenStreetMap · Editorial entry · verified {date} |
| Mapa | Mapa / Satelit · Satelit ponovo za {m:ss} · Mapa je trenutno zauzeta. Pokušaj ponovo za {m:ss}. · Mapa trenutno nije dostupna. Lista mjesta radi normalno. · Mapa se ne učitava. · Uvećaj · Umanji · Prikaži sva mjesta · Vrati na centar | Map / Satellite · Satellite again in {m:ss} · The map is busy right now. Try again in {m:ss}. · The map isn't available right now. The list of places still works. · The map isn't loading. · Zoom in · Zoom out · Show all places · Back to centre |
| U blizini | Sljedeća stanica · Najbliže destinacije, mjereno zračnom linijom. · Destinacije u blizini se trenutno ne mogu učitati. | Next stop · The closest destinations, measured as the crow flies. · Nearby destinations can't be loaded right now. |
| Kraj | Sačuvaj ovu destinaciju za svoj put. · Planer putovanja po danima stiže uskoro. · Dodaj u plan (uskoro) · Smještaj za ovu destinaciju dodajemo uskoro. · Nazad na Istraži | Save this destination for your trip. · The day-by-day trip planner is coming soon. · Add to plan (soon) · Accommodation for this destination is coming soon. · Back to Explore |
| Nije pronađeno | Ova destinacija ne postoji ili je uklonjena. · Pogledaj sve destinacije | This destination doesn't exist or was removed. · See all destinations |

## Mapa fajlova

Folder `D` = `web/app/destinations/[slug]/`. Testovi su u `web/app/lib/*.test.mjs`.

| Fajl | Odgovornost |
|---|---|
| `web/app/lib/i18n.ts` | `formatLocation`, `formatStayRange`, novi namespace `destinationPage.*` |
| `web/app/lib/commons-image.ts` | Standardne Commons sličice + `next/image` loader |
| `D/destination-photo.tsx` | Slika s lancem: sličica → original → `onUnavailable` |
| `D/arrival-geometry.ts`, `D/destination-arrival.tsx`, `D/arrival-plate.tsx`, `D/arrival.module.css` | Dolazak (leća) |
| `D/destination-statistics.ts` | `arrivalFacts` (gotove fraze) |
| `D/weather-presentation.ts`, `D/destination-weather.tsx`, `D/weather-pill.tsx`, `D/weather-panel.tsx`, `D/weather-icon.tsx`, `D/weather.module.css` | Prognoza |
| `D/story-text.ts`, `D/destination-story.tsx`, `D/story.module.css` | O mjestu |
| `D/places-compass-geometry.ts`, `D/place-format.ts`, `D/places-compass.tsx`, `D/places-compass.module.css` | Kompas |
| `D/map-recovery.ts`, `D/map-presentation.ts`, `D/destination-map.tsx`, `D/destination-map.module.css` | Noćna mapa, satelit, oporavak |
| `D/places-section.tsx`, `D/places-explorer.tsx`, `D/place-list.tsx`, `D/place-detail.tsx`, `D/place-links.ts`, `D/use-saved-places.ts`, `D/places-explorer.module.css` | Explorer |
| `D/nearby-destinations.tsx`, `D/nearby.module.css` | Sljedeća stanica |
| `D/destination-closing.tsx`, `D/destination-favorite-button.tsx`, `D/page.tsx`, `D/destination.module.css`, `D/loading.tsx`, `D/error.tsx`, `D/not-found.tsx` | Sklapanje i stanja |
| Brišu se: `D/destination-places-explorer.tsx`, `D/destination-places-refresh.tsx` | Zamijenjeni |
| `api/.../DestinationDetailsResponse.cs`, `DestinationDetailsRepository.cs` | Type, BestSeasons, BestTimeToVisitLanguage |
| `api/.../DestinationNearbyResponse.cs`, `IDestinationNearbyRepository.cs`, `DestinationNearbyRepository.cs`, `DestinationEndpoints.cs`, `Program.cs`, `appsettings.json`, `DependencyInjection.cs` | Endpoint "u blizini" |

---

## Task 0: Priprema

- [ ] `git switch -c redesign/destination`. Polazi se od čistog `main`.
- [ ] Kreirati `docs/superpowers/specs/2026-12-19-destination-page-design.md` (sekcije "Kontekst" i "Dizajn" iz ovog plana).
- [ ] Kopirati ovaj plan u `docs/superpowers/plans/2026-12-19-destination-page-redesign.md`.
- [ ] Pročitati `web/.agents/skills/motion/SKILL.md` i `web/AGENTS.md`.

## Task 1: Lokacija "Bosna i Hercegovina, entitet"

**Files:**
- Modify: `web/app/lib/i18n.ts`
- Modify: `web/app/explore/destination-card.tsx` i `destination-card.module.css`
- Modify: `web/app/recommendations/recommendation-card.tsx` (`cardRegion`, red ~105)
- Modify: `web/app/recommendations/recommendation-map.tsx` (labela pina, red ~143)
- Modify: `D/page.tsx` (stari hero red `{region} · {country}`, dok ga Task 12 ne zamijeni)
- Test: `web/app/lib/location.test.mjs` (novi)

**Interfaces:**
- Produces: `formatLocation(region: string | null | undefined, language: Language): string`
- Produces: `formatStayRange(min: number, max: number, language: Language): string`

- [ ] **Step 1: Testovi koji padaju**

```js
test("formatLocation puts the country before the entity", () => {
  assert.equal(formatLocation("Federacija BiH", "bs"), "Bosna i Hercegovina, Federacija BiH");
  assert.equal(formatLocation("Republika Srpska", "bs"), "Bosna i Hercegovina, Republika Srpska");
  assert.equal(formatLocation("federacija bih", "en"), "Bosnia and Herzegovina, Federation of BiH");
  assert.equal(formatLocation("Brčko distrikt", "en"), "Bosnia and Herzegovina, Brčko District");
});
test("formatLocation never repeats or drops the country", () => {
  for (const empty of [null, undefined, "", "   "]) assert.equal(formatLocation(empty, "bs"), "Bosna i Hercegovina");
  assert.equal(formatLocation("Bosna i Hercegovina", "bs"), "Bosna i Hercegovina");
  assert.equal(formatLocation("BiH", "en"), "Bosnia and Herzegovina");
  assert.equal(formatLocation("Hercegovina", "bs"), "Bosna i Hercegovina, Hercegovina");
});
test("formatStayRange uses Bosnian plurals and an en dash", () => {
  assert.equal(formatStayRange(1, 1, "bs"), "1 dan");
  assert.equal(formatStayRange(1, 2, "bs"), "1–2 dana");
  assert.equal(formatStayRange(2, 4, "en"), "2–4 days");
  assert.equal(formatStayRange(1, 1, "en"), "1 day");
});
```

- [ ] **Step 2:** `npm test` u `web/`. Očekivano: FAIL (funkcije ne postoje).
- [ ] **Step 3: Implementacija u `i18n.ts`.**
  - Država dolazi iz `text[language].destination.country`, regija kroz postojeći `formatRegion`.
  - Ekvivalenti države ("bosna i hercegovina", "bih", "bosnia and herzegovina", poređenje malim slovima) daju samo državu.
  - `formatStayRange` koristi `pluralBs(max, "dan", "dana", "dana")`, a za EN "day"/"days".
- [ ] **Step 4: Primjena.**
  - Kartica na "Istraži": red meta ostaje samo `formatDestinationType`. Ispod `<h3 className={styles.title}>` ide `<p className={styles.location}>{formatLocation(item.region, language)}</p>` (Inter 13 px, `--stone`).
  - Kartica i mapa preporuka: `formatRegion` postaje `formatLocation`.
  - Stari hero stranice destinacije: `formatLocation(destination.region, language)`.
- [ ] **Step 5:** `npm test`, `npm run typecheck`. Očekivano: PASS.

## Task 2: API detalji dobijaju Type, BestSeasons i BestTimeToVisitLanguage

**Files:**
- Modify: `api/TravelPlanner.Application/DTOs/DestinationDetailsResponse.cs`
- Modify: `api/TravelPlanner.Infrastructure/Repositories/DestinationDetailsRepository.cs`
- Modify: `D/types.ts`
- Test: `api.tests/WebAPI/DestinationEndpointsTests.cs` (fake `Details` vraća nova polja)
- Test: `api.tests/Infrastructure/Persistence/DestinationDetailsRepositoryTests.cs` (novi, `[PostgisFact]`)

**Interfaces:**
- Produces (C#, na kraju pozicionog recorda, s podrazumijevanim vrijednostima):
  - `string Type = "other"`
  - `IReadOnlyList<string>? BestSeasons = null` (isti tip kolekcije kao `Tags` u istom recordu)
  - `string? BestTimeToVisitLanguage = null`
- Produces (TS, `Destination`): `type?: string; bestSeasons?: string[]; bestTimeToVisitLanguage?: "bs" | "en" | null`

- [ ] **Step 1: Testovi koji padaju**
  - `Details_returns_type_best_seasons_and_best_time_language`: fake za `mostar` vraća `Type "grad"`, `BestSeasons ["spring","summer"]`, `BestTimeToVisitLanguage "en"`. Odgovor endpointa ih sadrži.
  - PostGIS `Maps_type_seasons_and_best_time_language_from_seed`: `GetBySlugAsync("mostar","en")` daje `Type == "grad"`, `BestSeasons == ["spring","summer","autumn"]` i `BestTimeToVisitLanguage == "en"`. Za `"bs"` jezik je `"bs"`.
  - PostGIS `Imported_destination_without_translation_reports_bosnian_best_time`: insert u transakciji koja se ne commituje, po uzoru na `DestinationMapRepositoryTests`. Za zahtjev na `"en"` jezik je i dalje `"bs"`.
- [ ] **Step 2:** `dotnet test api.tests/TravelPlanner.Api.Tests.csproj`. Očekivano: FAIL (kompilacija).
- [ ] **Step 3: Mapiranje u repozitoriju.**
  - `Type` = `destination.Type`.
  - `BestSeasons` = `destination.BestSeasons`.
  - `BestTimeToVisitLanguage` = `translation?.LanguageCode ?? "bs"`. Netranslirani `BestTimeToVisit` je uvijek bosanski (`DestinationImportOptions` "proljeće-jesen").
- [ ] **Step 4:** `dotnet test …`. Očekivano: PASS; PostGIS testovi prolaze ili su skipped bez `TEST_POSTGIS_CONNECTION` (navesti koje).

## Task 3: API `GET /api/destinations/{slug}/nearby`

**Files:**
- Create: `api/TravelPlanner.Application/DTOs/DestinationNearbyResponse.cs`
- Create: `api/TravelPlanner.Application/Interfaces/IDestinationNearbyRepository.cs`
- Create: `api/TravelPlanner.Infrastructure/Repositories/DestinationNearbyRepository.cs`
- Modify: `api/TravelPlanner.Infrastructure/DependencyInjection.cs` (`AddScoped`, uz `IDestinationMapRepository`)
- Modify: `api/TravelPlanner.WebAPI/Endpoints/DestinationEndpoints.cs`
- Modify: `api/TravelPlanner.WebAPI/Program.cs` (politika po uzoru na `"weather"`)
- Modify: `api/TravelPlanner.WebAPI/appsettings.json`
- Test: `api.tests/WebAPI/DestinationEndpointsTests.cs` (fake `Nearby`; `ApiFactory` dobija `nearbyPermitLimit = 30` i oba config ključa)
- Test: `api.tests/Infrastructure/Persistence/DestinationNearbyRepositoryTests.cs`

**Interfaces:**

```csharp
public sealed record DestinationNearbyResponse(Guid Id, string Slug, string Name, string Type, string Region,
    double Latitude, double Longitude, double DistanceKm, string? ImageUrl, ImageAttributionResponse? ImageAttribution);

public interface IDestinationNearbyRepository
{
    /// <returns>null for an unknown slug; empty when the origin has no coordinates.</returns>
    Task<IReadOnlyList<DestinationNearbyResponse>?> GetNearbyAsync(string slug, int limit, CancellationToken cancellationToken);
}
```

Ruta: `destinations.MapGet("/{slug}/nearby", GetNearbyAsync).AllowAnonymous().RequireRateLimiting("destination-nearby")`. Handler prima `string slug, int? limit`.

- [ ] **Step 1: Endpoint testovi koji padaju**
  - `Nearby_is_public_and_keeps_repository_order`: bez auth headera vraća 200 i 2 stavke u redoslijedu iz fakea; `LastLimit == 4`.
  - `Nearby_passes_requested_limit`: `?limit=8` daje `LastLimit == 8`.
  - `[Theory] Nearby_rejects_invalid_limits`: `0`, `9`, `-1` i `abc` daju 400, a fake nije pozvan.
  - `Nearby_returns_404_for_unknown_or_oversized_slug`: `missing` i slug od 181 znaka daju 404; za predugi slug fake nije pozvan.
  - `Nearby_is_rate_limited`: `nearbyPermitLimit: 1`, drugi zahtjev daje 429.
- [ ] **Step 2: PostGIS testovi koji padaju**
  - Postavka: `CREATE TEMP TABLE "Destination" (LIKE public."Destination" INCLUDING ALL) ON COMMIT DROP`.
  - Podaci: ishodište (43.34, 17.81), A ~10 km, B ~40 km, C ~5 km s `IsRecommendationEligible = false`, D bez koordinata, E sa `ImageUrl` bez `ImageSourceUrl`, F s punom atribucijom.
  - Provjere:
    - redoslijed je po `DistanceKm`, pa `Name`, pa `Id`;
    - C, D i ishodište su isključeni;
    - `limit 2` vraća 2 stavke;
    - E ima `ImageUrl == null` i `ImageAttribution == null`;
    - F ima oboje;
    - `DistanceKm` je unutar ±0,5 km od očekivanog (`ST_Distance` geography).
  - Nepoznat slug daje `null`; ishodište bez koordinata daje prazno.
- [ ] **Step 3:** `dotnet test …`. Očekivano: FAIL.
- [ ] **Step 4: Implementacija.**
  - Ishodište (`Id`, `Latitude`, `Longitude`) se čita LINQ-om po `Slug`.
  - Lista se čita raw SQL-om (`SqlQuery` + `FormattableString`, kao `DestinationDistance`). Tabela je `"Destination"`, kolone kao u snapshotu.

```sql
SELECT d."Id", d."Slug", d."Name", d."Type", d."Region", d."Latitude", d."Longitude",
       d."ImageUrl", d."ImageAuthor", d."ImageLicense", d."ImageSourceUrl",
       ST_Distance(ST_SetSRID(ST_MakePoint(d."Longitude", d."Latitude"), 4326)::geography,
                   ST_SetSRID(ST_MakePoint({originLongitude}, {originLatitude}), 4326)::geography) / 1000.0 AS "DistanceKm"
FROM "Destination" AS d
WHERE d."Id" <> {originId} AND d."Latitude" IS NOT NULL AND d."Longitude" IS NOT NULL
  AND d."IsRecommendationEligible"
ORDER BY "DistanceKm", d."Name", d."Id"
LIMIT {limit}
```

  - Slika i atribucija se vraćaju samo kad postoje `ImageUrl`, autor, licenca i izvor; inače su obje `null`.
  - Na endpointu: `limit ?? 4` van 1–8 daje `Results.BadRequest()`; `slug.Length > 180` daje 404; `null` iz repozitorija daje 404.
  - U `appsettings.json` dodati `"DestinationNearbyPermitLimit": 30, "DestinationNearbyWindowSeconds": 60`.
- [ ] **Step 5:** `dotnet test …`. Očekivano: PASS ili PostGIS skipped (navesti).

## Task 4: Commons sličice i `DestinationPhoto`

**Files:**
- Create: `web/app/lib/commons-image.ts`
- Create: `D/destination-photo.tsx`
- Test: `web/app/lib/commons-image.test.mjs`

**Interfaces:**

```ts
export const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280, 1920, 3840] as const;
export function commonsWidth(requested: number): number;                       // smallest step ≥ requested, else 3840
export function commonsThumbnail(url: string, requested: number): string | null; // null = not a thumbable Commons original
export function commonsLoader(p: { src: string; width: number; quality?: number }): string; // thumbnail ?? src
// D/destination-photo.tsx (client)
export function DestinationPhoto(p: { src: string; alt: string; sizes: string; className?: string;
  preload?: boolean; onUnavailable?: () => void }): JSX.Element | null;           // always next/image `fill`
```

- [ ] **Step 1: Testovi koji padaju**

```js
const ORIGINAL = "https://upload.wikimedia.org/wikipedia/commons/a/ab/Stari_most_%282%29.JPG";
assert.equal(commonsThumbnail(ORIGINAL, 900),
  "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Stari_most_%282%29.JPG/960px-Stari_most_%282%29.JPG");
assert.deepEqual([1, 960, 961, 1921, 5000].map(commonsWidth), [120, 960, 1280, 3840, 3840]);
assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/960px-X.jpg", 500), null);
assert.equal(commonsThumbnail("https://example.org/a/ab/X.jpg", 500), null);
assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/a/ab/Map.svg", 500), null);
assert.equal(commonsThumbnail("https://upload.wikimedia.org/wikipedia/commons/a/ab/Scan.tif", 500), null);
assert.equal(commonsThumbnail("not a url", 500), null);
assert.equal(commonsLoader({ src: "https://example.org/x.jpg", width: 640 }), "https://example.org/x.jpg");
```

- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3: Implementacija.**
  - Prihvataju se samo `https://upload.wikimedia.org/wikipedia/commons/{h}/{hh}/{ime}` sa `.jpg`/`.jpeg`/`.png`/`.webp` (bez obzira na velika slova). Ime se ne dekodira.
  - `DestinationPhoto` ima tri stanja:
    1. `next/image` sa `loader={commonsLoader}`;
    2. na `onError` ista slika `unoptimized` sa originalom;
    3. na drugi `onError` vraća `null` i jednom zove `onUnavailable`.
- [ ] **Step 4:** `npm test`, `npm run typecheck`. Očekivano: PASS.

## Task 5: Dolazak: leća na mapi BiH

**Files:**
- Create: `D/arrival-geometry.ts`
- Modify: `D/destination-statistics.ts` (zamjenjuje `formatDestinationStatistics`)
- Create: `D/destination-arrival.tsx`, `D/arrival-plate.tsx`, `D/arrival.module.css`
- Modify: `i18n.ts` (`destinationPage.arrival.*`)
- Test: `web/app/lib/arrival-geometry.test.mjs` (novi), `web/app/lib/destination-statistics.test.mjs` (prepisati)

**Interfaces:**

```ts
// arrival-geometry.ts: no runtime imports; BIH_SIZE / BIH_PROJECTION are passed in by callers
export type Size = { width: number; height: number };
export type Point = { x: number; y: number };
export type Box = { left: number; top: number; width: number; height: number };
export type ArrivalMode = "lens" | "map" | "photo" | "plain";
export const ARRIVAL_TIMING = { copyFadeStart: 0.05, copyFadeEnd: 0.3, irisStart: 0.08, irisEnd: 0.62, revealAt: 0.6 } as const;
export function arrivalMode(i: { hasPhoto: boolean; hasCoordinates: boolean }): ArrivalMode;
export function plateLayout(stage: Size, compact: boolean, aspect: number): Box;
export function plateToStage(plate: Box, point: readonly [number, number], source: Size): Point;
export function lensFrame(stage: Size, pin: Point, lensRadius: number, t: number): { x: number; y: number; scale: number; clipRadius: number };
export function calloutSide(pin: Point, stage: Size): "left" | "right";
export function visibleWaterLabels<T extends { label: readonly [number, number] }>(rivers: readonly T[], pin: readonly [number, number], minDistance: number): T[];
export function shouldDrawSarajevoLine(distanceKm: number | null | undefined): boolean;
// destination-statistics.ts
export type ArrivalFacts = { elevation: string | null; population: string | null; distance: string | null };
export function arrivalFacts(d: Pick<Destination, "population" | "elevationMeters" | "distanceFromSarajevoKm">, language: Language): ArrivalFacts;
// destination-arrival.tsx (client)
export function DestinationArrival(p: { name: string; type?: string; region: string; latitude?: number | null; longitude?: number | null;
  imageUrl?: string | null; imageAttribution?: Destination["imageAttribution"]; facts: ArrivalFacts;
  distanceFromSarajevoKm?: number | null; weather: ReactNode; favorite: ReactNode; language: Language }): JSX.Element;
```

Algoritam `lensFrame`. Nije određen potpisom, zato je zapisan ovdje:

```
t = clamp(t, 0, 1); W, H = stage
startClip = hypot(W, H) / 2 * 1.02;  endClip = min(W, H) / 2;  endScale = lensRadius / endClip
scale = endScale ** t                                   // geometric: shrink reads as uniform
k = (1 - scale) / (1 - endScale)                        // 0 → 1 in step with the shrink
x = (pin.x - W / 2) * k;  y = (pin.y - H / 2) * k       // photo centre glides onto the pin
clipRadius = startClip + (endClip - startClip) * min(1, t / 0.35)   // corners round off first
```

`clip-path: circle(clipRadius px at 50% 50%)` je na istom elementu kao `translate(x,y) scale(scale)`. Na kraju vrijedi `clipRadius · scale = lensRadius`, a leća prikazuje cijelu fotografiju u malom.

- [ ] **Step 1: Testovi koji padaju (`arrival-geometry.test.mjs`)**
  - `lensFrame` na t=0 daje `{x:0, y:0, scale:1, clipRadius:startClip}`.
  - Na t=1 daje `x = pin.x − W/2`, `y = pin.y − H/2` i `clipRadius·scale ≈ lensRadius`.
  - Na t=0,5 je `scale = √endScale`. t=−1 daje isto kao t=0, a t=2 isto kao t=1. `scale` striktno opada na 11 uzoraka.
  - `plateLayout`:
    - čuva omjer `aspect` (±1e-6);
    - desktop kutija leži u x∈[0,38W; 0,95W] i y∈[0,12H; 0,9H], centrirana;
    - compact kutija leži u x∈[0,06W; 0,94W] i y∈[0,16H; 0,6H].
  - `plateToStage` slika uglove izvora na uglove kutije.
  - `calloutSide`: pin desno od 2/3 širine daje `"left"`, inače `"right"`.
  - `visibleWaterLabels`: labela na 50 jedinica uz min 80 se izbacuje, na 120 ostaje.
  - `shouldDrawSarajevoLine`: `null`, `undefined`, `NaN` i `2,9` daju false; `3` i `205` daju true.
  - `arrivalMode`: foto + koordinate daje `"lens"`, samo koordinate `"map"`, samo foto `"photo"`, ništa `"plain"`.
- [ ] **Step 2: Testovi koji padaju (`destination-statistics.test.mjs`, novi testovi uz postojeće)**
  - `arrivalFacts({elevationMeters: 1271, population: 31433, distanceFromSarajevoKm: 205.4}, "bs")` daje:
    - `"1.271 m nad morem"`
    - `"31.433 stanovnika"`
    - `"205 km od Sarajeva zračnom linijom"`
  - Za `"en"`: `"1,271 m above sea level"`, `"31,433 residents"`, `"205 km from Sarajevo as the crow flies"`.
  - Ostali slučajevi:
    - `population 21` daje `"21 stanovnik"`;
    - `distance 7.44` daje `"7,4 km od Sarajeva zračnom linijom"`;
    - `null` polja daju `null`.
  - `Intl.NumberFormat` koristi `useGrouping: "always"`. Ispod 10 km je 1 decimala, od 10 km cijeli broj.
- [ ] **Step 3:** `npm test`. Očekivano: FAIL.
- [ ] **Step 4:** Implementirati čiste funkcije i `arrivalFacts` pored postojećeg `formatDestinationStatistics`. Stari `page.tsx` ga koristi do Taska 12, kad se brišu i funkcija i njeni stari testovi.
- [ ] **Step 5: `DestinationArrival` i `ArrivalPlate`.** Ponašanje je opisano u sekciji "Dizajn".
  - **Struktura.** `<section data-mode>`. U režimu `lens` sekcija ima `220svh`, a stage je `sticky; top: 0; height: 100svh` (navbar ostrvo pluta preko njega).
  - **Skrol.** `useScroll({ target, offset: ["start start", "end end"] })` daje p. Vrijedi `t = clamp((p − irisStart)/(irisEnd − irisStart))`. Iz `lensFrame` nastaju `x`, `y`, `scale` i `clipPath` kao MotionValues. Stage i pin se mjere `ResizeObserver`-om; `compact = stage.width < 720`; `lensRadius` je 44 ili 32.
  - **Tekst.** Opacity tekstualnog bloka ide `[copyFadeStart, copyFadeEnd] → [1, 0]`, a y `0 → −24`.
  - **Ploča.** Opacity ploče ide `[irisStart, irisEnd·0,9] → [0, 1]`.
  - **Otkrivanje.** `p ≥ revealAt` postavlja `revealed`, a povratak skrolom ga skida. Nakon toga ide vremenska animacija:
    - jade prsten oko leće;
    - linija do Sarajeva `pathLength 0→1` za 900 ms (`easeOutExpo`);
    - oblačići se pojavljuju sa stagger 80 ms, samo opacity i y.
  - **Tekst (dole lijevo).**
    - Link "Sve destinacije" na `/explore` (ghost pill sa strelicom ulijevo).
    - Red lokacije: `formatLocation`, Inter 15 px, krečnjak 80 %, ne eyebrow.
    - `h1`: Fraunces `clamp(56px, 11vw, 168px)`, line-height 0,9; maska reda kao u `explore/explore-hero.tsx`.
    - Chip tipa: `formatDestinationType`.
  - **Toolbar (dole desno).** Slotovi `{weather}`, `{favorite}` i kredit fotografije ("Foto: {autor}, {licenca}", link na izvor). Uvijek je vidljiv.
  - **Ploča (`ArrivalPlate`, SVG).**
    - `BIH_OUTLINE_PATH`: ispuna `#152924` 60 %, linija hairline.
    - `BIH_RIVERS`: žad 35 %, 1 px `non-scaling-stroke`. Labele idu kroz `visibleWaterLabels(…, 90)`, Fraunces kurziv.
    - Sarajevo tačka i labela iz `BIH_PINS["Sarajevo"]` i isprekidana linija (`4 6`, žad 70 %) samo uz `shouldDrawSarajevoLine`. Fraza udaljenosti je HTML labela na sredini linije.
    - Oblačići (visina, stanovnici) stoje uz leću na `calloutSide`, ograničeni unutar stagea. Na compact ekranu stoje u redu ispod ploče.
    - Natpis na kraju: ime (Fraunces kurziv 28 px) i `formatLocation`, `aria-hidden` jer `h1` već postoji.
  - **Fotografija.** `DestinationPhoto` sa `preload`, `fetchPriority="high"` i `sizes="100vw"`. `onUnavailable` mijenja režim: `lens` u `map`, `photo` u `plain`. Fotografija se prikazuje samo uz potpunu `imageAttribution`.
  - **Režimi bez skrol sekvence.**
    - `map`: ploča je hero, sa jade pinom koji tiho pulsira.
    - `photo`: statična fotografija od 88svh.
    - `plain`: ploča bez pina.
    - U sva tri sekcija nema 220svh ni sticky stage; tekst ostaje vidljiv, a oblačići se otkrivaju nakon montiranja.
  - **Smanjeno kretanje.** Uz `prefers-reduced-motion: reduce` CSS gasi sticky i `clip-path`. Fotografija je statičan blok od 72svh, a ispod nje je statična ploča sa lećom u kojoj je mala `DestinationPhoto` (`sizes="120px"`, inače sakrivena). JS tada ne veže MotionValues, a `revealed = true`.
- [ ] **Step 6:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 6: Prognoza: pill i panel

**Files:**
- Modify: `D/weather-presentation.ts`, `D/destination-weather.tsx`
- Create: `D/weather-pill.tsx`, `D/weather-panel.tsx`, `D/weather-icon.tsx`, `D/weather.module.css`
- Modify: `i18n.ts` (`destinationPage.weather.*`; postojeće `weatherDetails.*` se preuzimaju gdje znače isto)
- Test: `web/app/lib/weather-presentation.test.mjs`

**Interfaces:**

```ts
export type RangeBar = { left: number; width: number };              // percent of the shared scale
export function temperatureRangeScale(days: readonly { minTemperatureC: number; maxTemperatureC: number }[]): { min: number; max: number; bars: RangeBar[] };
// destination-weather.tsx (server, default export)
export default async function DestinationWeather(p: { latitude: number; longitude: number; destinationName: string; language: Language }): Promise<JSX.Element>;
export function WeatherPillFallback(): JSX.Element;
// weather-pill.tsx (client)
export function WeatherPill(p: { data: WeatherResponse | null; destinationName: string; language: Language }): JSX.Element;
```

- [ ] **Step 1: Testovi koji padaju**
  - `[{10,20},{15,25}]` daje `min 10`, `max 25` i trake `[0; 66,67]` i `[33,33; 66,67]` (zaokruženo na 2 decimale).
  - `[{5,5}]` daje `[{left:0, width:100}]`.
  - `[]` daje `{min:0, max:0, bars:[]}`.
  - Dan `{5,5}` unutar skale `[0,10]` daje `{left:49, width:2}` (traka nikad uža od 2 %).
- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3:** Implementirati `temperatureRangeScale`. Prije traka pročitati skill `dataviz`.
- [ ] **Step 4: UI.**
  - **Server komponenta.** Zadržava postojeći fetch (`/api/weather`, `sarajevoDate()`, `no-store`) i renderuje `WeatherPill` (null ako fetch padne).
  - **Pill.** Ikona, `{max}°` i tekst stanja; `aria-haspopup="dialog"` i `aria-expanded`.
    - Samo klima: termometar i "Prosjek {t}°".
    - Bez podataka: tihi neinteraktivni tekst "Prognoza trenutno nije dostupna".
    - Fallback: shimmer iste veličine.
  - **Panel.** Nativni `<dialog>` sa `showModal()`.
    - Na desktopu (≥ 720 px) je desni sheet širine `min(440px, 100vw − 32px)`, radius 28 px, ulaz `x 40→0` uz opacity. Na mobilnom je bottom sheet (`y 100%→0`, max 86svh).
    - Escape ide kroz `cancel`, uz animaciju izlaza; klik na backdrop zatvara. Fokus se vraća na pill, a skrol stranice je zaključan dok je panel otvoren.
  - **Sadržaj panela.**
    - Zaglavlje: "Narednih 7 dana" i ime destinacije.
    - Odabrani dan: dan i datum (`formatWeatherDate`), max temperatura Fraunces 80 px, min temperatura, `WeatherIcon` 48 px, tekst stanja. Ispod je `<dl>`: Padavine %, Količina mm, Vjetar km/h.
    - 7 redova kao dugmad sa `aria-pressed` i žad kapsulom (`layoutId` iz `useId`). Red: dan, ikona, min, traka, max. Traka je žad 70 % na hairline podlozi.
    - Klimatski prosjek (mjesec kroz `Intl.DateTimeFormat`), napomena o zastarjelosti i atribucija Open-Meteo.
  - **Ikone.** SVG za svako stanje iz `weatherCondition` (sunce, oblak, magla, kiša, snijeg, pljusak, oluja, termometar). Velika ikona u panelu se tiho animira (CSS keyframes), a ikona u pillu samo na hover. Uz smanjeno kretanje sve je statično.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 7: O mjestu

**Files:**
- Create: `D/story-text.ts`, `D/destination-story.tsx`, `D/story.module.css`
- Modify: `i18n.ts` (`destinationPage.story.*`)
- Test: `web/app/lib/story-text.test.mjs`

**Interfaces:**

```ts
export const STORY_COLLAPSE_CHARS = 900;
export function splitLede(text: string): { lede: string; body: string[] };
export function seasonStates(best: readonly string[] | null | undefined): { season: "spring" | "summer" | "autumn" | "winter"; active: boolean }[];
// destination-story.tsx (client)
export function DestinationStory(p: { destination: Destination; language: Language; currentMonth: number }): JSX.Element;
```

Algoritam `splitLede`:
1. Pasusi se dobijaju dijeljenjem po praznim redovima ili `\n`, uz `trim` i bez praznih.
2. Ako prvi pasus ima ≤ 320 znakova, on je lede, a ostali su body.
3. Inače se traži prva granica rečenice regexom `/(?<=[.!?])\s+(?=[A-ZČĆŽŠĐ„"])/gu` na indeksu 40–320. Granica se preskače ako je riječ prije tačke skraćenica (`npr, tzv, sv, dr, st, br, god, tj, itd, e.g, i.e, St, Mt`, bez obzira na velika slova) ili jedno slovo (inicijal).
4. Bez granice nema ledea; cijeli tekst je body.

- [ ] **Step 1: Testovi koji padaju**
  - Kratki pasus postaje lede.
  - Dva pasusa: prvi je lede, drugi body.
  - Dugi pasus se dijeli na prvoj pravoj rečenici. `"… poznat, npr. Stari most je simbol. Drugi …"` ne dijeli kod "npr.", a `"J. Smith"` ne dijeli kod inicijala.
  - Tekst bez interpunkcije duži od 320 znakova daje `lede ""`.
  - Prazan tekst daje `{lede:"", body:[]}`.
  - `seasonStates(["winter","summer"])` vraća 4 stavke u redu spring, summer, autumn, winter; aktivne su summer i winter. `null` daje sve neaktivne.
- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3: Implementacija i UI.**
  - **Raspored.** Grid od 12 kolona (≥ 1024 px):
    - lijevo 7 kolona: naslov "O mjestu" (Fraunces 44 px), lede (Fraunces kurziv 30/1,25), body (Inter 17/1,75, max 64ch);
    - desno 4 kolone, `<dl>`:
      - "Kada doći": godišnji brojčanik od 88 px (12 crtica mjeseci, 4 luka sezona, aktivni lukovi žad 2,5 px, tačka trenutnog mjeseca), sezone riječima kroz `Intl.ListFormat` i `bestTimeToVisit` samo kad je `bestTimeToVisitLanguage === language`;
      - "Koliko ostati": `formatStayRange`;
      - oznake kao hairline chipovi (`formatTag`).
  - **Sažimanje.** Ako body ima više od `STORY_COLLAPSE_CHARS` znakova, prikazuje se prvih ~600 znakova (cijeli pasusi) sa maskom fade i dugmetom "Pročitaj cijeli opis" (`aria-expanded`, `aria-controls`). Ostatak se otkriva kroz opacity, bez animacije visine.
  - **Atribucija i jezik.** Napomena o jeziku opisa kad se `descriptionLanguage` razlikuje od jezika UI-ja. Atribucija Wikipedije iz `descriptionAttribution` (licenca i link).
  - **Prazan opis.** Prikazuje se tekst praznog stanja.
  - **Tekući mjesec.** `currentMonth` dolazi sa servera (`sarajevoDate()`), da nema razlike u hidrataciji.
- [ ] **Step 4:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 8: Kompas mjesta

**Files:**
- Create: `D/places-compass-geometry.ts`, `D/place-format.ts`, `D/places-compass.tsx`, `D/places-compass.module.css`
- Modify: `i18n.ts` (`destinationPage.compass.*`)
- Test: `web/app/lib/places-compass-geometry.test.mjs`, `web/app/lib/place-format.test.mjs`

**Interfaces:**

```ts
export type LatLng = { latitude: number; longitude: number };
export const RING_STEPS_KM = [0.25, 0.5, 1, 2, 3, 5, 10] as const;
export function haversineKm(a: LatLng, b: LatLng): number;
export function bearingDegrees(from: LatLng, to: LatLng): number;                  // 0 = north, clockwise, [0, 360)
export function compassRings(maxKm: number): number[];                             // ascending, last = outer ring
export function compassPoint(bearing: number, distanceKm: number, outerKm: number, radius: number): { x: number; y: number };
export function formatRingLabel(km: number): string;                               // "250 m", "1 km"
// place-format.ts
export function formatDistance(km: number | null | undefined, language: Language): string;
// places-compass.tsx (client); places come from useDestinationPlaces()
export type ExplorerRequest = { placeId: string | null; origin: { x: number; y: number } };
export function PlacesCompass(p: { destinationName: string; center: LatLng | null; photoUrl: string | null;
  language: Language; onOpenExplorer(request: ExplorerRequest): void }): JSX.Element;
```

Algoritam `compassRings`:
- `outer` je prvi korak ≥ `maxKm`. Iznad 10 km je 10; za `maxKm ≤ 0` ili NaN je 0,25.
- `nearest(x)` je korak sa minimalnim `|ln(korak/x)|`; kod izjednačenja ide manji.
- Prstenovi su `unique([nearest(outer/4), nearest(outer/2), outer])`, filtrirani na ≤ `outer`, rastuće.

`compassPoint`: `r = radius · √(clamp(d, 0, outer)/outer)`, `x = r·sin θ`, `y = −r·cos θ`.

- [ ] **Step 1: Testovi koji padaju**
  - `compassRings`:
    - 8,3 daje `[3,5,10]`;
    - 0,9 daje `[0.25,0.5,1]`;
    - 2,4 daje `[1,2,3]`;
    - 4,2 daje `[1,3,5]`;
    - 0 daje `[0.25]`;
    - 42 daje `[3,5,10]`.
  - `compassPoint`:
    - `(90°, outer)` daje `(radius, 0)`;
    - `(0°, outer/4)` daje `(0, −radius/2)`;
    - `(180°, 2·outer)` daje `(0, radius)`;
    - negativna udaljenost daje `(0, 0)`. Tolerancija je 1e-9.
  - `bearingDegrees`: sa (43.3, 17.8) prema (43.4, 17.8) ≈ 0, (43.3, 17.9) ≈ 90, (43.2, 17.8) ≈ 180, (43.3, 17.7) ≈ 270 (±0,2°).
  - `haversineKm((0,0),(0,1))` ≈ 111,19 (±0,05).
  - `formatRingLabel`: 0,25 daje "250 m", 1 daje "1 km", 10 daje "10 km".
  - `formatDistance`:
    - 0,348 daje "350 m"; 0,004 daje "10 m";
    - 1,234 daje "1,2 km" (bs) i "1.2 km" (en);
    - 42,4 daje "42 km";
    - `null` daje "".
- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3:** Implementirati čiste funkcije. Udaljenost mjesta je `place.distanceKm ?? haversineKm(center, place)`.
- [ ] **Step 4: UI.** Ponovo koristiti `countPlaceGroups`, `selectBalancedPlaces(places, 4)` i `getPlaceGroup` iz `place-explorer-data.ts` te `MAP_ICON_PATHS` iz `map-presentation.ts`.
  - **Raspored.** Desktop: kompas lijevo (6 kolona, kvadrat do 560 px), desno 5 kolona. Mobilni: naslov, kompas (max 420 px), zatim ostatak.
  - **SVG** `viewBox="-120 -120 240 240"`, poluprečnik 100, `aria-hidden`.
    - Prstenovi su hairline 14 %, unutrašnji isprekidani `2 4`. Labele prstenova (`formatRingLabel`) stoje na 45°.
    - Crtice su na svakih 30°. Strane svijeta S/I/J/Z (EN N/E/S/W) su Fraunces kurziv na r=112.
    - Tačke r=2,4, krečnjak 38 %. Aktivna grupa je žad 100 %, a ostale tada 14 %.
    - Centar je leća r=14: SVG `<image>` sa `commonsThumbnail(photo, 250)`, clip krug i žad prsten. Bez slike je žad tačka.
  - **Interakcija.**
    - Hover na tačku: tooltip (HTML) sa imenom, kategorijom i `formatDistance`.
    - Klik na tačku: `onOpenExplorer({ placeId, origin: centar tačke na ekranu })`. Tačke nisu fokusabilne; pristupačan put su legenda i izdvojena mjesta.
  - **Otkrivanje (jednom, `useInView` amount 0,4).** Prstenovi idu scale 0,6→1 uz opacity, stagger 120 ms. Tačke se pojavljuju po udaljenosti, ukupno ≤ 900 ms. Uz smanjeno kretanje sve je statično.
  - **Desna kolona.**
    - Naslov "Mjesta u krugu od {formatRingLabel(outer)}" i rečenica objašnjenja.
    - Legenda: "Sva mjesta {n}" pa grupe s brojem > 0. Dugmad imaju `aria-pressed`; hover i fokus daju pregled, klik je toggle.
    - 4 izdvojena mjesta kao redovi-dugmad (ikona, ime, kategorija, udaljenost), koji otvaraju explorer na tom mjestu.
    - `MagneticButton` primary "Otvori mapu mjesta".
    - OSM atribucija.
  - **Stanja** (iz `useDestinationPlaces().status`):
    - loading: zatamnjeni prstenovi, `aria-busy`;
    - error: poruka i "Pokušaj ponovo", što zove `reload`;
    - prazno: poruka, bez dugmeta;
    - bez `center`: samo desna kolona.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 9: Noćna mapa, satelit i oporavak bez bannera

**Files:**
- Modify: `D/map-recovery.ts`, `D/map-presentation.ts`, `D/destination-map.tsx`, `D/destination-map.module.css`
- Modify: `i18n.ts` (`destinationPage.map.*`; brisanje `map.satelliteFallback`, `map.retrySatellite`, `map.streets` kad više nisu korišteni)
- Test: `web/app/lib/map-recovery.test.mjs` (prepisati), `web/app/lib/map-presentation.test.mjs` (dopuniti)

**Interfaces:**

```ts
export type MapMode = "night" | "satellite";
export const MAP_STYLES: Record<MapMode, string>;  // night: "mapbox://styles/mapbox/standard", satellite: "mapbox://styles/mapbox/standard-satellite"
export const MAP_BASEMAP: Record<MapMode, Record<string, string | boolean>>;  // Standard `basemap` import config
export const COOLDOWN_MS = 60_000;
export type MapRecoveryState = { mode: MapMode; satelliteRetryAt: number | null; blockedUntil: number | null };
export function createMapRecovery(now?: () => number): {
  state(): MapRecoveryState; select(mode: MapMode): MapMode; rateLimited(mode: MapMode): void;
  retry(): boolean; satelliteWaitMs(): number; blockedWaitMs(): number };
export function getMapRecovery(token: string): ReturnType<typeof createMapRecovery>;
export function mapHttpStatus(error: unknown): number | null;   // unchanged
export const MAP_COLORS: { night: string; raised: string; limestone: string; stone: string; jade: string };  // map-presentation.ts
export type DestinationMapProps = { token: string | null; center: LatLng | null; destinationName: string;
  lensPhotoUrl: string | null; places: readonly Place[]; selectedPlaceId: string | null; hoveredPlaceId: string | null;
  onSelectPlace(id: string | null): void; onHoverPlace(id: string | null): void;
  panelInset: number; active: boolean; language: Language };
```

**Početni `MAP_BASEMAP.night`:**
- `lightPreset: "night"`, `theme: "faded"`
- `show3dObjects: false`, `showPointOfInterestLabels: false`, `showTransitLabels: false`, `showPedestrianRoads: false`
- `colorWater: "#16403a"`

**Satelit:** `showPointOfInterestLabels: false`, `showTransitLabels: false`.

Svaki ključ provjeriti kroz Context7 (Mapbox Standard config) i izbaciti nepodržane. Boje su polazne i korisnik ih podešava vizuelno.

- [ ] **Step 1: Testovi koji padaju (zamjenjuju postojećih 5 za satelit/ulice)**
  - `starts on the night map with nothing blocked`
  - `selecting satellite switches when it is not cooling down`
  - `a satellite 429 returns to night and cools satellite down for 60 s`: `satelliteWaitMs() === 60000`; za vrijeme cooldowna `select("satellite") === "night"`, a nakon +60 s je `"satellite"`.
  - `a night 429 blocks the map until the cooldown ends`: `retry()` je false prije 60 s, a true poslije (i `blockedUntil` je null).
  - `a late 429 from a mode no longer shown is ignored`: drugi `rateLimited("satellite")` nakon +10 s ostavlja `satelliteWaitMs() === 50000`, `mode` je night, a `blockedUntil` null.
  - `the recovery is shared per token`.
  - `mapHttpStatus` testovi se zadržavaju.
  - `markerSvg`: obična varijanta sadrži `#152924` i `#ece6da`, odabrana `#5dc1ac` i `#10211d`. Postojeći testovi ostaju.
- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3:** Implementirati recovery i boje markera.
- [ ] **Step 4: Prepisati `destination-map.tsx` kao kontrolisanu mapu explorera.**
  - **Inicijalizacija.** Dinamički `import("mapbox-gl")`, `style: MAP_STYLES[mode]`, `config: { basemap: MAP_BASEMAP[mode] }`. `projection: "mercator"`, rotacija i pitch isključeni. `ScaleControl` i kompaktna atribucija.
  - **Promjena režima.** `setStyle(…, { config })`, pa se na `style.load` ponovo dodaju izvor i slojevi (postojeći `createClusteredPlaceSource` i obrazac `savedView`). Promjena ide samo kroz `recovery.select`.
  - **Slojevi.**
    - Klasteri: ispuna `#152924`, žad obrub 1,5, broj u boji krečnjaka.
    - Markeri: sprite iz noćnog `markerSvg`.
    - Hover i odabir kroz `hoveredPlaceId` i `selectedPlaceId`; labela samo za odabrano (Inter, krečnjak, noćni halo).
    - Bez Mapbox popupa.
  - **Kamera.** `selectedPlaceId` daje `easeTo` sa `padding.left = panelInset + 32` i `mapAnimationDuration(reducedMotion)`. Klik na marker zove `onSelectPlace`; klik na klaster zadržava postojeće širenje. Kad je `active` false, nema rada kamere.
  - **Marker destinacije.** HTML leća od 40 px sa `lensPhotoUrl` (Commons 120 px) i žad prstenom.
  - **Kontrole (Tok, 44 px).** Uvećaj, Umanji, Prikaži sva mjesta (`fitBounds` + `mapFitPadding`), Vrati na centar.
  - **Prekidač "Mapa | Satelit".** `role="radiogroup"` i žad kapsula (`layoutId`). Tokom cooldowna Satelit je `aria-disabled`, a ispod je napomena "Satelit ponovo za 0:42" (`aria-live="polite"`, ažurira se svake sekunde samo dok je vidljiva).
  - **Greške.**
    - Satelitski 429: `recovery.rateLimited("satellite")`, tihi povratak na noćnu mapu.
    - Noćni 429: overlay sa odbrojavanjem i "Pokušaj ponovo" kad istekne.
    - 401/403 ili nema tokena: overlay "Mapa trenutno nije dostupna…"; lista i dalje radi.
    - Timeout od 40 s: overlay i ponovni pokušaj.
  - **Stilovi.** `destination-map.module.css` se prepisuje u noćni stil.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 10: Explorer mjesta

**Files:**
- Create: `D/places-section.tsx`, `D/places-explorer.tsx`, `D/place-list.tsx`, `D/place-detail.tsx`, `D/place-links.ts`, `D/use-saved-places.ts`, `D/places-explorer.module.css`
- Modify: `D/place-explorer-data.ts`, `i18n.ts` (`destinationPage.explorer.*`)
- Delete: `D/destination-places-explorer.tsx`, `D/destination-places-refresh.tsx` (nakon prenosa logike)
- Test: `web/app/lib/place-links.test.mjs` (novi), `web/app/lib/place-explorer-data.test.mjs` (dopuniti)

**Interfaces:**

```ts
// place-links.ts
export function safeExternalUrl(value: string | null | undefined): string | null; // http(s) only; "www.x.ba" → "https://www.x.ba/"
export function websiteLabel(url: string): string;                                 // hostname without "www."
export function telHref(value: string | null | undefined): string | null;         // first number, "+" and digits, ≥ 6 digits
export function directionsUrl(latitude: number, longitude: number): string;       // Google Maps directions, 6 decimals, no trailing zeros
export function priceDots(level: string | null | undefined): 0 | 1 | 2 | 3;       // budget 1, standard 2, premium 3
// place-explorer-data.ts
export type PlaceSort = "distance" | "name";
export function sortPlaces(places: readonly Place[], language?: "bs" | "en", order?: PlaceSort): Place[]; // order default "distance"
// use-saved-places.ts (logic moved unchanged from destination-places-explorer.tsx)
export function useSavedPlaces(slug: string): { savedIds: ReadonlyMap<string, string>; pendingId: string | null; toggle(placeId: string): Promise<void> };
// places-explorer.tsx (client)
export function PlacesExplorer(p: { open: boolean; request: ExplorerRequest | null; onClose(): void; slug: string;
  destinationName: string; center: LatLng | null; photoUrl: string | null; mapboxToken: string | null;
  places: readonly Place[]; language: Language }): JSX.Element | null;
// places-section.tsx (client): composes PlacesCompass + PlacesExplorer, owns open/request state
export function PlacesSection(p: { slug: string; destinationName: string; center: LatLng | null; photoUrl: string | null;
  mapboxToken: string | null; language: Language }): JSX.Element;
```

- [ ] **Step 1: Testovi koji padaju**

```js
assert.equal(safeExternalUrl("javascript:alert(1)"), null);
assert.equal(safeExternalUrl("data:text/html,x"), null);
assert.equal(safeExternalUrl("   "), null);
assert.equal(safeExternalUrl("www.example.ba"), "https://www.example.ba/");
assert.equal(safeExternalUrl("http://example.ba/menu"), "http://example.ba/menu");
assert.equal(websiteLabel("https://www.example.ba/menu"), "example.ba");
assert.equal(telHref("+387 33 123-456; +387 61 000 000"), "tel:+38733123456");
assert.equal(telHref("abc"), null);
assert.equal(directionsUrl(43.337312345, 17.815), "https://www.google.com/maps/dir/?api=1&destination=43.337312,17.815");
assert.deepEqual(["budget", "standard", "premium", "x", null].map(priceDots), [1, 2, 3, 0, 0]);
// place-explorer-data
assert.deepEqual(sortPlaces([p("Žuta"), p("Ćevap"), p("Abc"), p("Cvijet")], "bs", "name").map((x) => x.name), ["Abc", "Cvijet", "Ćevap", "Žuta"]);
```

- [ ] **Step 2:** `npm test`. Očekivano: FAIL.
- [ ] **Step 3:** Implementirati `place-links.ts` i proširiti `sortPlaces` (`localeCompare(language)` za "name"). Prenijeti logiku čuvanja u `useSavedPlaces` bez promjene ponašanja:
  - gost se preusmjerava na `/login?returnTo=/destinations/{slug}`;
  - 401/403 vode na `signOut()` i login;
  - GET mapa `placeId → savedId`, pa POST ili DELETE.
- [ ] **Step 4: Explorer.**
  - **Montiranje.** `PlacesSection` montira `PlacesExplorer` tek pri prvom otvaranju i drži ga montiranim (`DestinationMap` sa `active={open}`). Tako postoji najviše jedno učitavanje mape po posjeti.
  - **Otvaranje.**
    - `dialog.showModal()` i iris `clip-path: circle(0 at x y) → circle(R at x y)` za 650 ms `easeOutExpo` (R = najdalji ugao). Zatvaranje je obrnuto za 380 ms. Uz smanjeno kretanje ide samo opacity, 180 ms.
    - Skrol stranice je zaključan.
    - Inicijalni fokus je na pretrazi, ili na naslovu detalja (`tabIndex=-1`) kad se otvara na mjestu.
  - **Istorija.**
    - Na otvaranje: `history.pushState(…, "", "#mjesta")`.
    - Ako `popstate` stigne dok je otvoren, explorer se zatvara bez daljeg rada s istorijom.
    - Zatvaranje kroz UI zove `history.back()` ako je naš unos na vrhu.
    - Escape ide kroz `cancel`, sa animacijom.
    - Prije koda pročitati Next 16 vodič za native History API.
  - **Desktop (≥ 960 px).** Mapa preko cijelog ekrana i plutajući panel `clamp(360px, 32vw, 440px)`: inset 16 px, radius 28 px, `rgb(16 33 29 / 86%)`, statični `backdrop-filter: blur(18px)`, hairline okvir.
    - Zaglavlje: "Mjesta", ime destinacije i Zatvori (44 px).
    - Pretraga: pill kao na "Istraži", sa dugmetom za brisanje; koristi `filterPlaces`.
    - Chipovi: `PLACE_GROUPS` sa brojevima iz `countPlaceGroups`, žad kapsula `layoutId` iz `useId`.
    - Ispod chipova: broj mjesta i segmentirani sort Najbliže | A–Ž.
    - Lista: redovi-dugmad (krug sa ikonom, ime, kategorija, `formatDistance` desno). Hover i fokus zovu `onHoverPlace`, klik otvara detalje.
    - Prazna pretraga: poruka i "Očisti pretragu".
  - **Detalji (`PlaceDetail`).** Prelaz lista↔detalji ide kroz `AnimatePresence` (x ±24 + opacity).
    - "Sva mjesta" (ikona strelice ulijevo).
    - Kategorija, ime (Fraunces 32 px) i "{d} od centra".
    - Opis (`placeDescription`, uz napomenu o jeziku).
    - `<dl>`:
      - Adresa, sa dugmetom Kopiraj (`navigator.clipboard`, `aria-live` potvrda);
      - Kuhinja;
      - Cijene: 3 tačke iz `priceDots`, uz tekst za čitače ekrana;
      - Telefon: `telHref`;
      - Web: `safeExternalUrl` + `websiteLabel`, `target=_blank rel="noopener noreferrer"`.
      - Email se ne prikazuje. Red sa nesigurnom ili praznom vrijednošću se ne renderuje.
    - Akcije: pill Sačuvaj/Sačuvano (`useSavedPlaces`) i link Upute (`directionsUrl`, nova kartica).
    - Izvor: OpenStreetMap ili Urednički unos, uz "provjereno {datum}" iz `lastVerifiedAt`.
  - **Mobilni (< 960 px).**
    - Lista je preko cijelog ekrana, sa plutajućim pillom "Prikaži mapu" / "Prikaži listu".
    - Klik na marker otvara karticu na dnu (ime, kategorija, udaljenost, Detalji). Detalji su sheet preko cijelog ekrana.
  - **Uklanjanje starog.** Obrisati stari explorer i `destination-places-refresh.tsx`. `page.tsx` privremeno koristi `PlacesSection` umjesto njih.
- [ ] **Step 5:** `npm test`, `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 11: Sljedeća stanica (destinacije u blizini)

**Files:**
- Create: `D/nearby-destinations.tsx`, `D/nearby.module.css`
- Modify: `web/app/lib/api.ts` (tip), `i18n.ts` (`destinationPage.nearby.*`)

**Interfaces:**
- Consumes: `GET /api/destinations/{slug}/nearby?limit=4` (Task 3), `DestinationPhoto` i `commonsThumbnail` (Task 4), `formatDistance` (Task 8), `formatLocation` (Task 1), `CardPlaceholder` iz `web/app/explore/card-placeholder.tsx`.
- Produces:

```ts
export type NearbyDestination = { id: string; slug: string; name: string; type: string; region: string;
  latitude: number; longitude: number; distanceKm: number; imageUrl: string | null;
  imageAttribution: { author: string; license: string; sourceUrl: string } | null };
export function NearbyDestinations(p: { slug: string; language: Language }): JSX.Element | null;
```

- [ ] **Step 1: Komponenta.**
  - **Učitavanje.** `useInView(ref, { once: true, margin: "400px 0px" })` pokreće `apiFetch` sa `AbortController`. `encodeURIComponent(slug)`.
  - **Stanja.** Loading je skeleton od 4 leće; greška (uključujući 429) je poruka i "Pokušaj ponovo"; prazno vraća `null`.
  - **Sadržaj.**
    - Naslov "Sljedeća stanica" (Fraunces 44 px) i rečenica objašnjenja.
    - Isprekidana linija rute iza 4 stanice; crta se jednom pri ulasku u pogled (scaleX 0→1, origin lijevo, 900 ms; statično uz smanjeno kretanje).
    - Stanica je `Link` na `/destinations/{slug}`:
      - leća 152 px (112 px na mobilnom, grid 2×2), `DestinationPhoto` sa `sizes="152px"`;
      - udaljenost u žad boji (tabularne cifre);
      - ime (Fraunces 26 px);
      - tip i `formatLocation` u dva reda, bez srednje tačke.
    - Kredit fotografije stoji ispod stanice, izvan `Link`-a (bez ugniježđenih anchora).
    - Bez slike ili atribucije leća prikazuje `CardPlaceholder`, klipovan u krug.
  - **Hover i fokus.** Prsten leće postaje žad, a fotografija `scale 1.04`.
- [ ] **Step 2:** `npm run typecheck`, `npm run lint`. Očekivano: PASS.

## Task 12: Sklapanje stranice, kraj, stanja, noćna ruta i dokumentacija

**Files:**
- Modify: `D/page.tsx`, `D/destination-favorite-button.tsx`, `D/loading.tsx`, `D/error.tsx`, `D/not-found.tsx`
- Create: `D/destination-closing.tsx`
- Replace: `D/destination.module.css`
- Modify: `web/app/lib/navigation.ts` i test `web/app/lib/navigation.test.mjs`
- Modify: `i18n.ts` (`destinationPage.closing.*`, `destinationPage.notFound.*`; brisanje neiskorištenih `destinationExtras` ključeva, provjereno grepom)
- Modify: `AGENTS.md`

**Interfaces:**
- Consumes: sve iz Taskova 1–11.
- Produces:
  - `isNightRoute(pathname)` vraća true za `/^\/destinations\/[^/]+$/`.
  - `FavoriteDestinationProvider({ destinationId, slug, children })`: postojeća logika iz `destination-favorite-button.tsx` (gost na login, 401/403 na `signOut`) ide u kontekst.
  - `DestinationFavoriteButton()`: Tok pill (srce i Sačuvaj/Sačuvano, žad kad je sačuvano). Čita iz konteksta, pa su dugme u dolasku i dugme na kraju uvijek usklađeni.

- [ ] **Step 1: Test koji pada (`navigation.test.mjs`).** Postojeća tvrdnja za `/destinations/mostar` se mijenja.
  - `isNightRoute("/destinations/mostar") === true` i `isNightRoute("/destinations/banja-luka") === true`.
  - `isNightRoute("/destinationsx") === false` i `isNightRoute("/destinations/") === false`.
- [ ] **Step 2:** `npm test`. Očekivano: FAIL. Zatim implementirati u `navigation.ts`. Očekivano: PASS.
- [ ] **Step 3: `page.tsx`.**
  - `<FavoriteDestinationProvider>` obuhvata `<DestinationPlacesProvider slug initialPlaces>`, a u njemu redom:
    1. `DestinationArrival`: `facts={arrivalFacts(destination, language)}`; `weather` je `<Suspense fallback={<WeatherPillFallback />}><DestinationWeather … /></Suspense>` samo uz koordinate; `favorite` je `<DestinationFavoriteButton />`.
    2. `DestinationStory`: `currentMonth` iz `sarajevoDate()`.
    3. `PlacesSection`
    4. `NearbyDestinations`
    5. `DestinationClosing`
  - Zatim `<SiteFooter />`.
  - Ukloniti numeraciju 01–06 i inline sekciju mape.
- [ ] **Step 4: Kraj stranice (`destination-closing.tsx`, po uzoru na `explore/explore-closing.tsx`).**
  - Lijevo je mala statična ploča BiH sa lećom, kao ogledalo dolaska.
  - Desno:
    - naslov "Sačuvaj ovu destinaciju za svoj put." i rečenica o planeru;
    - `DestinationFavoriteButton`;
    - "Dodaj u plan" sa `aria-disabled` i oznakom "uskoro";
    - ghost link "Nazad na Istraži";
    - tihi red o smještaju.
- [ ] **Step 5: Stanja.**
  - `loading.tsx`: noćni stage, blijedi `BIH_OUTLINE_PATH` i shimmer traka za ime (bez shimmera uz smanjeno kretanje).
  - `error.tsx`: client, po uzoru na `explore/error.tsx` (obris, poruka, reset, link na Istraži).
  - `not-found.tsx`: tekst iz tabele i link "Pogledaj sve destinacije".
- [ ] **Step 6: Čišćenje.** Obrisati `formatDestinationStatistics` i njegove stare testove (ostaju testovi za `arrivalFacts`). Grep da nijedan stari ključ i nijedan obrisani fajl nema referenci.
- [ ] **Step 7: Dopuniti `AGENTS.md`** (kratko, na bosanskom).
  - **"Strategija podataka", pravilo o regiji:** lokacija se u UI-ju piše kao "Bosna i Hercegovina, {entitet}" kroz `formatLocation()`; filteri regije ostaju samo entitet.
  - **"Frontend i dizajn", novi bulleti:**
    - stranica destinacije (leća iz `arrival-geometry.ts` umjesto luka, kompas i explorer, Mapbox tek u exploreru);
    - noćni Mapbox Standard sa satelitom na zahtjev (`map-recovery.ts`), bez bannera;
    - Commons slike samo u standardnim širinama (`web/app/lib/commons-image.ts`).
- [ ] **Step 8:** Cijela verifikacija (ispod).

---

## Verifikacija

1. **Backend:** `dotnet test api.tests/TravelPlanner.Api.Tests.csproj`. Navesti broj prošlih i preskočenih testova. Za PostGIS: `docker compose up -d`, zasebna baza s migracijama i `TEST_POSTGIS_CONNECTION`, ako je dostupno; inače reći da su preskočeni.
2. **Frontend:** iz `web/` u PowerShellu:

```powershell
fnm env --shell power-shell | Out-String | Invoke-Expression; fnm use default
npm run lint; npm run typecheck; npm test; npm run build
```

   Navesti broj testova i da je build prošao.
3. **API smoke** (API pokrenut lokalno):
   - `GET http://localhost:5138/api/destinations/mostar/nearby?limit=4` daje 200 i do 4 stavke, sortirane po `distanceKm`;
   - `?limit=9` daje 400;
   - `/api/destinations/mostar?language=en` sadrži `type`, `bestSeasons` i `bestTimeToVisitLanguage`.
4. **Vizuelna provjera.** Browser provjera nije moguća (AGENTS.md); korisnik ovo pregleda na `localhost:3000`:
   - Mostar (FBiH), Banja Luka (RS), Jahorina (planina) i jedna uvezena destinacija bez slike;
   - sekvenca leće na desktopu i mobilnom, i sa uključenim "Reduce motion" u Windowsu;
   - panel prognoze;
   - kompas, legenda i tooltip;
   - explorer: pretraga, filteri, detalji, Sačuvaj, Upute, Escape i Back na mobilnom (zatvara explorer, ne napušta stranicu);
   - prekidač Mapa | Satelit;
   - Sljedeća stanica;
   - red lokacije "Bosna i Hercegovina, …" na stranici, na karticama "Istraži" i u preporukama;
   - podešavanje `MAP_BASEMAP` boja po ukusu.

## Pretpostavke (eksplicitno)

- **Gdje važi "Bosna i Hercegovina, entitet":** svuda gdje se entitet prikazuje kao lokacija destinacije. Filteri regije nisu lokacija, pa ostaju samo entitet.
- **Destinacije u blizini:** računaju se samo one sa `IsRecommendationEligible` (kontrola kvaliteta iz AGENTS.md). Nema gornje granice udaljenosti, jer je udaljenost uvijek prikazana.
- **Fotografije:** fotografija bez potpune atribucije se ne prikazuje (strože od sadašnjeg stanja na stranici, u skladu s pravilom o atribuciji).
- **Kompas:** koristi `distanceKm` iz `map-places`, a haversine samo kao rezervu. "Centar" su koordinate destinacije, i za planine.
- **Upute:** link "Upute" vodi na Google Maps; to je link, ne API integracija.
- **Polazne vrijednosti:** `MAP_BASEMAP` boje i omjeri u `plateLayout` su polazne vrijednosti za vizuelno podešavanje.

## Izvršenje

Preporuka je **Native**: ja izvršavam taskove u ovoj sesiji, a na kraju jedan svjež reviewer pregleda cijelu granu. UI taskovi (kompas, explorer, mapa, leća) dijele mnogo dizajnerskih odluka i najbolje ih je držati u jednoj glavi; plan nosi sve interfejse.

Ako želiš **Subagent-driven** (svaki task radi novi agent, uz review po tasku), napiši to pri odobravanju.
