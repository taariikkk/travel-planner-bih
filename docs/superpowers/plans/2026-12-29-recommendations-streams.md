# Preporuke, "Nova A": plan izvođenja

> **Za izvršavanje:** `superpowers:executing-plans`, zadatak po zadatak, u jednoj sesiji. Koraci su `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-29-recommendations-streams-design.md` (odluke, izgled, stanja, kretanje). Izgled i kretanje
pokazuje prototip iz speca; njegov kod se ne prenosi.

**Cilj:** izbor i odgovor na jednom ekranu: klik na krajolik odmah pokaže mjesta koja mu odgovaraju.

**Arhitektura:** API prima interesovanja u zahtjevu i drugačije reda odgovore. Na webu su izbor, geometrija traka i redoslijed
zahtjeva čista pravila u `app/lib`, a crtanje je zaseban modul koji vodi `motion` vrijednosti mimo React stanja.

**Stack:** ASP.NET Core, Next 16, React 19, CSS Modules, `motion`. Bez novih paketa i migracija.

**Grana:** `redesign/recommendations-streams`, sva tri zadatka. Poslije svakog korisnik pogleda stranicu na `localhost:3000`.

## Global Constraints

- Test prvo. Commit i push samo na zahtjev korisnika. Browser je za ovaj zadatak dozvoljen (Playwright i lokalni testni račun).
- Tekstovi kroz `i18n.ts` na BS i EN, bez rodnih oblika. Boja uvijek stoji uz naziv, a svaka fotografija ima kredit.
- Sadržaj destinacija ide u `SeedData`, ne u kod. Q-id se provjerava na wikidata.org.
- Od 900 px je računar. Isti upit stoji u `lib/landscape-strips.ts` i u CSS-u, i test ih poredi.
- Po kadru se mijenjaju samo `transform`, `opacity`, `clip-path` i mjere unutar traka. Ostatak stranice se ne raspoređuje ponovo.
- Dodir 44 px, vidljiv fokus, `prefers-reduced-motion`.

## Review Focus

1. **Brzi klikovi i brojanje dana:** na ekranu je odgovor na zadnji izbor, a ne onaj koji je zadnji stigao. → Task 1, `live-results`
2. **"Nazad" sa destinacije, osvježavanje, istekla sesija:** isti izbor. → Task 1, `recommendation-choice`, `AppShell`
3. **Pokvarena adresa** (`?days=99&interests=foo&season=x`): početne vrijednosti, bez greške. → Task 1, `recommendation-choice`
4. **More van ljeta:** Neum je prvi u sve četiri sezone. → Task 1, API test nad stvarnim `SeedData`
5. **Svih devet izbora na 900 i na 360 px:** nijedan naziv ne izlazi iz trake, a rečenica ne prelazi preko krajolika. → Task 1,
   `landscape-strips`, browser
6. **Uvezena mjesta** bez fotografije, sa Commons fotografijom i dvaput upisanim sezonama. → Task 2, `place-sentences`

## Task 1: Izbor (sve širine)

### 1a: API

**Files:** Modify `RecommendationRequest.cs`, `RecommendationService.cs`, `SeedData/manual-destinations.json`, `appsettings.json`,
sedam fajlova u `SeedData/curated-destinations/`; Test `RecommendationServiceTests.cs`, `DestinationEndpointsTests.cs`,
`CuratedDestinationsTests.cs`, `ManualDestinationsTests.cs`.

**Interfaces:** `RecommendationRequest(string BudgetTier, int TravelDays, string Season, string Language, IReadOnlyList<string>? Interests = null)`

- [x] Testovi koji padaju: `interests` ima prednost nad profilom; `null` čita profil; `[]` ne računa nijedno; razmaci, velika slova
  i duplikati; 21 stavka, prazna i duža od 50 znakova su 400.
- [x] Testovi koji padaju: mjesto sa pogotkom ispred mjesta sa više bodova bez pogotka; uz iste bodove više pogodaka ide prvo;
  Neum je prvi za `["more"]` u sve četiri sezone nad stvarnim `SeedData`; Kanton 10 (`Q18277`) nije destinacija; svaka kurirana
  destinacija osim Banje Luke, Jajca i Sarajeva ima svoju fotografiju.
- [x] Implementacija i fotografije u `SeedData`.

### 1b: Fotografije krajolika

**Files:** Create `web/scripts/build-landscapes.mjs`, devet `web/public/landscape-*.jpg`; Modify `interest-photos.ts`.

- [x] Skripta čita originale iz fascikle i pravi 1200 × 1600 u prirodnoj boji; izrezi i izvori su u njoj.
- [x] `interestPhotos: Record<Interest, InterestPhoto>`, `InterestPhoto = { src; author; source; license; licenseUrl; url; focusY; line; tint }`

### 1c: Čista pravila (`web/app/lib/`)

**Interfaces:**
- `recommendation-choice.ts`: `INTERESTS`, `Interest`, `Choice = { interests; days; season; budget }`, `START_CHOICE`,
  `clampDays(n)`, `toggleInterest(picked, id)`, `savedInterests(preferences)`, `readChoice(params)`, `choiceQuery(choice)`,
  `recommendationRequest(choice, language)`
- `word-list.ts`: `listWords(items, copy): { item; before; after }[]`, `joinWords(words, copy): string`
- `landscape-strips.ts`: `WIDE_QUERY`, `SPILL`, `PHOTO`, `stripEdges`, `stripLook`, `bankStiffness`, `crest`, `bankLine`, `stripOutline`,
  `softPath`, `photoFrame`, `nameScale`, `underline`, `sideBySide`, `bandHeights`, `sentenceSize`
- `live-results.ts`: `createLiveResults({ ask, keyOf, delayMs })` → `{ subscribe, getSnapshot, show(question | null), retry, dispose }`,
  snapshot `{ status: "idle" | "searching" | "done" | "error"; results; stale; expired }`

- [x] Testovi koji padaju za svaki modul (`*.test.mjs`), pa implementacija:
  izbor ostaje u redoslijedu krajolika; adresa i nazad daju isto; pokvarena adresa daje početno; "rijeka, kultura i vino" i
  "rivers, culture, and wine"; ivice idu od 0 do širine i ne ukrštaju se; na telefonu otvorena 164, zatvorena 46; fotografija uvijek
  pokriva traku; naziv stane u traku; prvi zahtjev odmah, sljedeći poslije pauze, kasni odgovor se odbacuje, stara mjesta ostaju,
  greška i ponovni pokušaj.

### 1d: Prvi ekran

**Files:** Create `use-choice.ts`, `use-recommendations.ts`, `choice-stage.tsx`, `want-sentence.tsx`, `trip-sentence.tsx`, `choice-popover.tsx`,
`landscapes.tsx`, `landscape-drawing.ts`, `landscape-credits.tsx`, `results.module.css` (stari stilovi rezultata, do Task 2);
Modify `page.tsx`, `recommendations-view.tsx`, `results-stage.tsx`, `recommendations.module.css`, `i18n.ts`, `app-shell.tsx`,
`settings/page.tsx` (kroz `i18n`); Delete stari wizard, hero i njegove fotografije; Test `recommendations-style.test.mjs`.

- [x] Test stila koji pada: isti prelom u skripti i CSS-u; `filter: none` na krajolicima; kretanje staje uz `prefers-reduced-motion`.
- [x] Rečenica, trake, prozorčići, adresa, "Kreni od sačuvanih", krediti, rezultati uživo.
- [x] `More` u Postavkama, i tekst koji više ne kaže da se preporuke rangiraju po profilu.
- [x] Browser: 1440, 1024, 768 i 390 px, BS i EN, miš, tastatura, dodir, reduced motion; poređenje sa slikama prototipa.

### 1e: Provjera i dokumentacija

- [x] `AGENTS.md` (preporuke, boje, luk, hero), `ROADMAP.md`, `README.md`.
- [x] Lint, typecheck, `npm test`, build, `dotnet test` sa PostGIS testovima; brojevi u izvještaj.

## Task 2: Tokovi i mjesta (računar)

**Files:** Create `lib/ribbon-paths.ts`, `lib/places-layout.ts`, `lib/shown-places.ts`, `lib/place-sentences.ts`, `places.tsx`,
`place-photo.tsx`, `places-drawing.ts`, `place-parts.ts`, `ground.ts`, `springs.ts`, `parts.ts`, `places.module.css`; Modify `DestinationRecommendationResponse.cs`, `RecommendationService.cs`, `landscape-drawing.ts`, `i18n.ts`;
Delete `results-stage.tsx`, `recommendation-card.tsx`, `recommendation-map.tsx`, `results.module.css`, `lib/recommendation-flow.ts`,
`lib/recommendation-reason.ts` sa testovima.

**Interfaces:** `DestinationRecommendationResponse(…, SuggestedStayResponse Stay, IReadOnlyList<string> BestSeasons, string? ImageAlt)`

- [x] API testovi koji padaju: raspon boravka, sezone bez ponavljanja, alt tekst na traženom jeziku i `null` za uvezenu fotografiju.
- [x] `place-sentences`: jedan, dva i više pogodaka, bez pogotka; u sezoni i van nje; 1, 3 i 7 dana; Neum zimi kaže "od juna do
  septembra"; mjesto bez najboljih mjeseci koristi sezone.
- [x] `ribbon-paths`: tokovi se ne ukrštaju ni za jedan od 511 izbora, razmak nije manji od 5 px, krivina nije oštrija od 40 px. (Prvobitnih
  60 px ne stane na 900-1240 px sa mnogo izbora, jer tok tada ide samo 42 px od početka svoje linije.)
- [x] Uvezene Commons fotografije: adrese u bazi završavaju sa `?utm_source=…`, pa ih `commonsThumbnail()` ne prepozna i učita se original u
  punoj veličini. Prvo test u `commons-image.test.mjs`.
- [x] Odgovor ne smije zaustaviti otvaranje krajolika: na četiri puta sporijem procesoru stare kartice naprave zastoj od oko 180 ms.
- [x] Harmonika, velika fotografija sa obalom, obris BiH sa mjestima, krediti; izbor mjesta mišem i tastaturom; prazan prikaz.
- [x] Browser: 1440, 1920, 1024 i 900 px, sa jednim, tri i devet izbora. Provjere kao u Task 1.

## Task 3: Telefon, tablet i završna obrada

**Files:** Create `phone-places.ts`; Modify `places.tsx`, `places-drawing.ts`, `places.module.css`, `lib/ribbon-paths.ts`, `lib/places-layout.ts`,
`i18n.ts` (nabrajanje bez `Intl.ListFormat`), `AGENTS.md`, `README.md`, `ROADMAP.md`.

- [x] Izabrano mjesto preko cijele širine, tokovi kao uporedne trake uz gornji rub, ostala mjesta kao uredne trake.
- [x] 360, 390, 430, 768 i 1024 px, uspravno i položeno; dodir, zumiran tekst 200 %, EN, čitač ekrana, reduced motion.
- [x] Brzina: jedan crtež po kadru, bez rada dok ništa ne miče; veličina slika na telefonu.
- [x] Neiskorišteni tekstovi, stilovi i slike. Atmosfera po sezoni samo ako je korisnik traži (nije dio ovoga).
