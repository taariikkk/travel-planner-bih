# Travel Planner BiH — AGENTS.md

> **Bez provjera u browseru.** Chrome ekstenzija i Playwright MCP nisu dostupni.
> Ispravnost se dokazuje testovima, lintom, typecheckom i buildom (vidi
> "Komande i provjera"); ako vizuelna provjera nije urađena, to se kaže eksplicitno.

Ovaj fajl je zajednički izvor istine za sve AI coding agente: Claude Code ga
učitava preko `CLAUDE.md` (koji dodaje samo pravila specifična za Claude), a
Codex i ostali ga čitaju direktno. Sadrži trajni kontekst projekta: arhitekturu,
konvencije i pravila. Ne mijenjati bez razloga; istorija odluka ide u README.

Kad se ovaj fajl razilazi sa originalnom specifikacijom (`Travel_Planner_BiH.docx`,
van repoa) ili sa `frontend.md`, **ovaj fajl ima prednost**: specifikacija je
polazna tačka, a odluke donesene kasnije (API-first podaci, jedan navbar bez
sidebara, tamni "Tok" dizajn umjesto krem palete) su zapisane ovdje.

## Šta je ovo

Travel Planner za Bosnu i Hercegovinu — MVP fokusiran na jedno tržište.
Otkrivanje destinacija (preporuke kroz izbor krajolika + stranica "Istraži" sa pretragom
i pregledom destinacija), planiranje itinerera dan-po-dan,
interaktivna mapa, budžetiranje u KM/EUR, i AI asistent koji koristi
tool-calling nad stvarnim podacima o BiH iz naše baze (ne izmišlja informacije).

Solo junior developer, cilj: portfolio-ready proizvod za 4-8 sedmica, $0-5
mjesečno hosting trošak (AI pozivi su pay-as-you-go i jedini varijabilni trošak).

## Stack

- **Web**: Next.js 16 (App Router) + TypeScript + React 19. Stilovi su **CSS
  Modules** (`*.module.css`) uz tokene na `:root` u `globals.css`; Tailwind je
  importovan, ali se ne koristi za nove ekrane. Next 16 ima promjene koje nisu u
  starijem znanju modela: prije pisanja Next koda pročitati `web/AGENTS.md` i
  relevantni vodič u `web/node_modules/next/dist/docs/`.
- **API**: ASP.NET Core / C#, target `net10.0`, paketi na 10.x (EF Core, Npgsql,
  JwtBearer, Swashbuckle 10 nad Microsoft.OpenApi 2). `dotnet-ef` je lokalni alat
  u `dotnet-tools.json` (`dotnet tool restore` jednom, poslije `dotnet ef ...`).
- **DB**: PostgreSQL + PostGIS (geospatial upiti — udaljenosti, obližnja mjesta)
  uz ekstenzije `unaccent` i `pg_trgm` za pretragu tolerantnu na dijakritike
- **Cache/Realtime**: Redis / SignalR — NAMJERNO ODLOŽENO za V2, ne dodavati u MVP
- **Background poslovi**: Hangfire — isto, V2 (uvoz podataka radi na zahtjev, vidi dolje)
- **Deployment**: Vercel (web) + Render ili Railway (API) + Supabase ili Neon (Postgres)
- **CI**: GitHub Actions, `.github/workflows/ci.yml` (build + `dotnet test` +
  lint/typecheck/test/build frontenda). API job ima PostGIS servis, primijeni
  migracije i pokreće PostGIS integracijske testove (`TEST_POSTGIS_CONNECTION`),
  pa se u CI-ju nijedan test ne preskače.

## Arhitektura

Modularni monolit, ne mikroservisi. Next.js frontend komunicira sa ASP.NET
Core API-jem preko HTTPS/JSON.

```
Next.js Web (React + TS)
        │ HTTPS / JSON
ASP.NET Core API (C#)
        │
PostgreSQL + PostGIS
├── Users / Trips / Itineraries / SavedPlaces
├── BiH Destinations / Places (import iz API-ja + ručni sloj)
└── AI conversation log
```

**Backend slojevi** (solution `api/TravelPlanner.sln`):

- `TravelPlanner.Domain` — entiteti; bez EF Core-a, JWT-a i HTTP-a.
- `TravelPlanner.Application` — DTO-ovi, interfejsi, servisi, izuzeci; zavisi samo od Domain.
- `TravelPlanner.Infrastructure` — EF Core, migracije, repozitoriji, sigurnost,
  implementacije provajdera; implementira Application interfejse.
- `TravelPlanner.WebAPI` — `Program.cs`, `Endpoints` (minimal API), konfiguracija, Swagger, CORS.

Zavisnosti idu samo prema unutra (WebAPI → Infrastructure → Application → Domain).

**Svi eksterni provajderi su iza interfejsa** (provider abstraction pattern —
npr. `IPlacesProvider`, `IWeatherProvider`, `IDestinationDataProvider`,
`IImageProvider`, `IRoutingProvider`, `IHotelProvider`, `IAiProvider`). Ovo je
namjerna arhitektonska odluka da bi se besplatni provajder mogao zamijeniti
plaćenim kasnije bez diranja poslovne logike.

## Strategija podataka (API-first + ručni sloj)

Cilj je najbolji mogući kvalitet uz što manje hardcodiranja. Sadržaj o
destinacijama se **ne piše u kod**. Ide u bazu na jedan od dva načina:

1. **Uvoz iz API-ja** — činjenice i širina pokrivenosti.
2. **Ručni sloj** (`Source = manual`) — urednička dopuna i ispravke.

| Podatak | Izvor | Napomena |
|---|---|---|
| Pronalaženje mjesta (grad, planina, selo), koordinate, tip, nadmorska visina, stanovnici | Wikidata | Besplatno, CC0 |
| Opisi | Wikipedia REST API (prvo `bs`, fallback `en`) | Besplatno, CC BY-SA — čuvati izvor i URL za atribuciju |
| Slike | Wikimedia Commons ili Unsplash API | Čuvati autora, licencu i URL; slike se linkuju, ne kopiraju |
| Restorani, atrakcije, vrhovi, POI | OpenStreetMap / Overpass | Keširati u bazi |
| Vrijeme, mjesečni klimatski prosjeci | Open-Meteo | Keširati u `WeatherSnapshot` |
| Smještaj | Ručno kuriran dataset | Nema besplatnog API-ja, iza `IHotelProvider` |
| Ispravke opisa, tagovi/budžet/trajanje kuriranih destinacija, dopuna mjesta | Ručno | Mali urednički sloj |

**Pravila:**

- Svaki uvezeni zapis čuva `Source`, `ExternalId` (npr. Wikidata Q-id), `ImportedAt`
  i podatke za atribuciju.
- **Ručna vrijednost uvijek ima prednost nad uvezenom.** Ponovni uvoz nikad ne
  briše ni ne prepisuje ručno unesena polja (odvojena override polja ili flag po polju).
- **Uvoz radi na zahtjev sa TTL kešom** (bez Hangfirea): prvi put kad se mjesto
  otvori ili pronađe, povuče se i spremi; poslije se osvježava kad TTL istekne.
  Pred-uvoz liste destinacija: `dotnet run --project TravelPlanner.WebAPI -- preimport`
  (iz `api/`) uvozi Q-id-eve iz `SeedData/preimport-destinations.json` istim tokom
  (TTL, ručni sloj, kontrola kvaliteta), jedan po jedan, i izlazi bez HTTP servera.
  Q-id u listi se provjerava na wikidata.org, kao i u konfiguraciji; kurirane
  destinacije ne idu u listu (imaju `seed-wikidata-ids.json`).
- **Kontrola kvaliteta**: zapis bez opisa ili sa preslabim opisom ne ulazi u
  preporuke; UI mora imati smislen prazan prikaz umjesto lošeg sadržaja.
- **Atribucija je obavezna** u UI-ju gdje god se prikazuje Wikipedia tekst ili slika.
- **Wikimedia API pozivi moraju slati opisan `User-Agent`** i poštovati rate limit.
- **Pretraga** ide prvo nad lokalnom bazom (`unaccent` + `pg_trgm`, mora naći
  "Bjelasnica" za "Bjelašnica"), a tek ako nema dovoljno rezultata pada na Wikidata pretragu.
  Ne koristiti Nominatim za autocomplete (zabranjeno politikom korištenja).
- **Mapbox rezultate geocodinga ne pohranjivati** u bazu (ograničenja uslova
  korištenja) — Mapbox služi za prikaz mape i Directions, ne kao izvor podataka.
- **Udaljenosti** između mjesta u bazi računati PostGIS-om; Mapbox Directions
  samo za stvarne rute (itinerer).
- **Ručni podaci** (mjesta, smještaj) žive u JSON fajlovima u repou koje učitava
  idempotentan seeder (`Source = manual`), ne u C# kodu. Ručni zapis povezan sa OSM
  zapisom preko `ExternalId` nadjačava uvezeni, bez duplikata. Ručna mjesta su u
  `SeedData/manual-places/{slug}.json`, jedan fajl po destinaciji; `key` i
  `externalId` su jedinstveni preko svih fajlova. Kategoriju birati najužu
  (`museum`, `viewpoint`, `historic`...), ne `attraction` za sve, jer po njoj
  rade filteri na stranici destinacije.
- **Kurirane destinacije** (Sarajevo, Mostar...) su u
  `SeedData/curated-destinations/{slug}.json`, jedan fajl po destinaciji, ne u
  C# kodu. `CuratedDestinationsSeeder` ih na startu upisuje po slugu (prvi u nizu
  seedera), a svako polje koje fajl postavi ide u `ManualOverrideFields`, pa ga
  uvoz ne prepisuje. Fotografija je izuzetak: bez bloka `image` daje je uvoz.
  `bestMonths` (iz kojih se izvode sezone: sezona važi kad su dva od njena tri
  mjeseca najbolja) ili `bestSeasons` uz tekst `bestTimeToVisitBs/En`, nikad
  oboje. Dnevni budžet je u KM po osobi (`budget.perPersonPerDayKm`), okvirno;
  `excludes` su ključevi `accommodation`, `transport`, `activities`. Seeder
  nikad ne briše destinaciju čiji je fajl uklonjen.
- **Smještaj** je u `SeedData/accommodations/{slug}.json`, jedan fajl po destinaciji (polja i primjer za
  novi grad su u `README.md` u tom folderu). `CuratedAccommodationsSeeder` ga upisuje po polju `key`, zadnji u
  nizu seedera. Objekat uklonjen iz fajla dobija `IsActive = false` i ne briše se, jer može biti u nečijem
  putovanju; svaki upit koji nudi smještaj zato filtrira `IsActive`. Cijena je raspon u KM za sobu za dvoje, po
  noći, uvijek sa danom provjere i izvorom. Slika je samo sa Commonsa ili uz izričitu dozvolu objekta; slike sa
  Bookinga i stranica hotela nisu slobodne. Zajednička pravila čitanja JSON-a su u `SeedJson.cs`.
- **Šta nije destinacija**: tip dolazi iz `Wikidata:ClassTypeMappings` (P31), a
  `Wikidata:ExcludedClasses` (stadion, aerodrom, stanica, općina, kanton, grad i regija
  kao administrativne jedinice, zanat, nematerijalna baština) označava zapis kao
  `IsDestination = false`, osim kad entitet ima i mapiranu klasu (Banja Luka je i
  "city" i općina). Takav zapis ostaje u bazi (slug), ali ga nema u Wikidata
  pretrazi, lokalnoj pretrazi, filterima "Istraži" ni preporukama. Osvježavanje
  prati klase u oba smjera; kurirana destinacija je uvijek destinacija. Klasa koju
  nijedna lista ne pokriva (događaj, fakultet, biskupija) ide kroz ručni sloj.
  Ručne ispravke uvezenih destinacija (tip, tagovi, `isRecommendationEligible`,
  `isDestination`) idu u `SeedData/manual-destinations.json` po Q-id;
  `isDestination: false` povlači i izlazak iz preporuka. Seeder ih primjenjuje na
  start, a uvoz na prvi uvoz. `Source` ostaje `wikidata` (atribucija), a polja idu u
  `ManualOverrideFields`.
- **Uvezene destinacije i preporuke**: tagovi se izvode iz tipa mjesta, a budžet,
  tipično trajanje i sezona dobijaju podrazumijevane vrijednosti (konfiguracija)
  uz ručnu korekciju. Destinacija bez dovoljno podataka ne učestvuje u preporukama.
- **Wikidata Q-id u konfiguraciji** (`appsettings.json`, `Wikidata`) se provjerava
  na wikidata.org prije commita. `Wikidata:Regions` mapira entitete BiH na naziv
  regije: `Q11198` → "Federacija BiH", `Q11196` → "Republika Srpska",
  `Q194483` → "Brčko distrikt"; `Q225` je BiH. (Ranije je tu greškom stajao
  `Q230`, Gruzija.)
- **Regija destinacije je entitet** (jedan od tri naziva iz `Wikidata:Regions`),
  i za uvezene i za kurirane destinacije; kanton ili kraj ("Hercegovina") se ne
  upisuje u `Region`. Baza i URL čuvaju bosanski naziv, a frontend ga prevodi
  kroz `formatRegion()` u `web/app/lib/i18n.ts`.
- **Lokacija u UI-ju se piše "Bosna i Hercegovina, {entitet}"** kroz
  `formatLocation()` (država se ne ponavlja i ne ispada). Filteri regije
  (`region-picker.tsx`, chip u `explore-results.tsx`) ostaju samo entitet.

## Eksterni provajderi (besplatni za MVP osim AI-ja — ne dodavati plaćene bez pitanja)

| Namjena | Provajder | Napomena |
|---|---|---|
| Mape/rute | Mapbox | Besplatni tier. Nalog bez kartice ima mjesečno 5.000 učitavanja mape i 10.000 ruta, a kad se limit potroši, staju svi Mapbox servisi. Limite provjeriti na mapbox.com/pricing prije oslanjanja |
| Podaci o mjestima | Wikidata + Wikipedia | Besplatno, bez ključa, uz atribuciju |
| Slike | Wikimedia Commons / Unsplash | Besplatno, uz atribuciju |
| Mjesta/restorani | OpenStreetMap / Overpass API | Potpuno besplatno, bez ključa |
| Vrijeme | Open-Meteo | Potpuno besplatno, bez ključa, 10k poziva/dan |
| Smještaj | Ručno kuriran dataset (20-40 objekata) | Nema API-ja u MVP fazi |
| AI | Anthropic ili OpenAI API | Pay-as-you-go — jedini plaćeni provajder |

## Geografski obim MVP-a

**Cijela BiH** je pretraživa kroz uvoz iz API-ja. **Ručno kuriran sadržaj**
(ručne dopune mjesta, smještaj) samo za: Sarajevo, Mostar, Trebinje i
Hercegovina, Neum, Jahorina i Bjelašnica, Banja Luka, Travnik/Počitelj/Višegrad/Jajce.

## Frontend i dizajn

**Rute (planirane):** početna, `/recommendations` (preporuke), `/explore`
(stranica "Istraži"), `/destinations/[slug]`, `/settings`, `/dashboard`, `/trips`, `/trips/[id]`,
`/trips/[id]/budget`, `/budget` i `/share/[token]` (javna). Poslije prijave i registracije se otvara `/dashboard`, osim kad je korisnik krenuo sa druge
stranice (`lib/auth-return-to.ts`).

**Navigacija:** jedan gornji navbar ("ostrvo", `app/components/site-header/`) za
sve, bez lijevog sidebara. Gost vidi Kako funkcioniše, Istraži, Prijava, BS/EN i
Kreiraj račun. Prijavljeni korisnik vidi Pregled, Istraži, Preporuke, Putovanja,
Budžet, BS/EN i avatar sa menijem računa (ime, email, Postavke, Odjava); Postavke
idu kroz `getAccountItems()`, ne u glavnu traku. Na mobilnom isti sadržaj ide u
hamburger meni. Moduli koji još ne postoje imaju smisleno prazno stanje.
Prijava i registracija su bez navbara (`hasSiteHeader()`): nose samo znak, koji vodi na početnu, i BS/EN.
Prelazi ostrva idu samo kroz `transform`/`opacity` (motion `layout`, FLIP); ne
animirati širinu, visinu, padding ni `backdrop-filter`.

**Dizajn sistem — redizajn u toku (početna stranica je referenca):**

Vizuelni identitet se mijenja ekran po ekran. Nova početna stranica
(`app/page.tsx`, `app/components/home/`, `app/home.module.css`) je referenca za
sve naredne ekrane. Pravac: "Tok" — stranica prati vodu od planinske magle do
kamenih mostova, kinematski i fotografski vođeno.

- Paleta: duboka šumska noć `#10211d` (pozadina) sa tonskim nijansama za dubinu
  sekcija (`#0b1815` dublja, `#152924` i `#1c332d` izdignute površine), krečnjak
  `#ece6da` (tekst), kamen `#a89f8c` (sekundarni tekst), i **jedna** akcentna
  boja: Neretva žad `#5dc1ac` (jedini izuzetak su Preporuke, vidi ispod). Nema bijelih/krem sekcija na novim ekranima;
  razlika između sekcija se gradi tonom noći i blagim žad sjajem.
- Tipografija: Fraunces za naslove (krupno, usko, kurziv za cijele redove, ne za
  pojedinačne riječi), Inter za tekst. Bez novih fontova. Nazivi voda na kartama
  (rijeke, more) su u Fraunces kurzivu, kao na štampanim kartama.
- Motiv oblika BiH: početak i kraj stranice se zrcale (hero fotografija se na
  skrol zatvara u obris BiH, završna se otvara iz njega), a znak u navigaciji je
  isti obris sa rutom. Geometrija dolazi iz `app/lib/bih-geo.ts` (generisano iz
  Natural Earth skriptom `web/scripts/build-bih-geo.mjs`), ne crta se ručno.
- Motiv luka (raspon kamenog mosta): slike poglavlja stoje u plitkom, širokom
  luku (ne polukrug) sa blago zaobljenim donjim uglovima i tankom unutrašnjom
  linijom, a otkrivaju se lukom koji izranja odozdo.
- Animacije su dozvoljene i poželjne kad imaju smisla: učitavanje hero teksta,
  scroll-povezane tranzicije, magnetna dugmad, otkrivanje slika. Fotografije se
  ne pomjeru same pri učitavanju, samo uz skrol. Jedini izuzetak je završna
  scena: tihi cinemagraph (kamera mirna, pomjeraju se samo voda i svjetla) koji
  krene tek kad se oblik BiH otvori, a uz reduced motion ostaje fotografija.
  Koristi `motion` (`motion/react`). Obavezno poštovati `prefers-reduced-motion`.
- Zaobljena "pill" dugmad sa ikonom strelice u krugu; primarno dugme je žad.
- Fotografije: po mogućnosti iz BiH, najmanje 2560 px po dužoj strani za
  full-bleed, obrađene istom skriptom (`web/scripts/grade-photo.mjs`) da imaju
  isti ton. Svi fotografski krediti (Unsplash, uz lokaciju) moraju ostati
  vidljivi uz fotografiju.
- Početna stranica prati jedan dan: zora (hero) → jutro → podne → zalazak →
  sumrak (Počitelj) → noć (Mostar). AI (Higgsfield) se koristi samo da se
  stvarna fotografija ponovo osvijetli u to doba dana; mjesto, arhitektura i
  kompozicija ostaju stvarni, a kredit dobija "AI obrada svjetla" / "AI-relit".
  Ne generisati izmišljena mjesta niti ih predstavljati kao BiH.
- Zajednički sloj je `web/app/components/tok/` (pill dugmad, presets, maske), a tokeni boja su na `:root` u `globals.css`.
- Naslov koji izranja iz maske koristi `tok.lineMask` i kreće sa `LINE_HIDDEN` (`motion-presets.ts`); maska ostavlja mjesta za kvačice i donje dijelove slova (`title-mask.test.mjs`).
- Tema po ruti ide kroz `isNightRoute()` u `app/lib/navigation.ts`: rutu dodati tamo kad pređe na novi stil (navbar i pozadina `html`-a je prate).
- Navbar "ostrvo" je fiksan; ljepljivi elementi koriste `top: var(--chrome-top)`, koji prati stanje navbara.
- Pregledna mapa na "Istraži" je SVG iz `BIH_PROJECTION` (`app/lib/bih-projection.ts`), bez Mapboxa; Mapbox ostaje za mape destinacija i rute.
- Hero "Istraži": Lukomir (Mujo Hasanovic, Unsplash), obrađen `grade-photo.mjs` (opcije su u skripti); kredit ostaje vidljiv.
- Preporuke (`app/recommendations/`, opis u `docs/superpowers/specs/2026-12-29-recommendations-streams-design.md`): bez hera i bez koraka. Naslov
  je rečenica koju korisnik piše izborom ("Vuku me rijeka i vino."), a ispod je devet krajolika od planine do mora, na početku svi skupljeni.
  Svaka promjena odmah traži mjesta (`lib/live-results.ts`), a stara ostaju dok nova ne stignu. Izbor i otvoreno mjesto stoje u adresi
  (`lib/recommendation-choice.ts`), a profil se ne mijenja. Ovo je **jedini ekran sa više boja**: svako interesovanje ima svoju, uvijek uz svoj
  naziv (`interest-photos.ts`). Nema ni motiva luka ni zajedničkog tona fotografija: krajolike u prirodnoj boji siječe `build-landscapes.mjs`, a
  CSS im gasi filter. Kredit stoji na krajoliku, a linkovi na izvor i licencu u listi na dnu, jer link ne smije biti u dugmetu.
- Mjesta na Preporukama (`places.tsx`): od svakog izabranog krajolika teče tok njegove boje do fotografije otvorenog mjesta. Od 900 px je lista
  lijevo, a velika fotografija sa obalom desno; ispod toga je fotografija u samom redu, a tokovi leže uz njen gornji rub. Uvijek je otvoreno tačno
  jedno mjesto. Tokovi idu redom krajolika, pa se nikad ne ukrste i ne prelaze preko teksta (`ribbon-paths.test.mjs` prolazi svih 511 izbora).
- Preporuke se crtaju mimo React stanja, najviše jednom po kadru i samo dok se nešto kreće: krajolici u `landscape-drawing.ts`, mjesta u
  `places-drawing.ts` i `phone-places.ts`. React samo postavi dijelove (`data-part`) i nikad ne dira stil koji crtež postavi. Krajolici javljaju gdje
  stoje kroz `ground.ts`, a na telefonu mjestima posuđuju svoje linije, da se tok vuče prstom zajedno sa njima. Mjere i pravila su čiste funkcije u
  `lib/landscape-strips.ts`, `lib/places-layout.ts` i `lib/ribbon-paths.ts`; prelom i mjere koje stoje i u CSS-u poredi `recommendations-style.test.mjs`.
- Prijava i registracija (`app/(auth)/`, opis u `docs/superpowers/specs/2026-12-26-auth-river-design.md`): video je rijeka između dvije obale, prijava na jednoj, registracija na drugoj. Obje rute dijele layout, a formu crta `auth-scene.tsx`, pa se video ne prekida kad rijeka pređe ekran. Obala je `clip-path` iz `lib/river-bank.ts`; `BANK_REACH` i `--reach`, kao i `WIDE` i CSS upit, moraju ostati isti (`auth-style.test.mjs`). Voda se pomjera samo kao odgovor na radnju. Video (Helifilm, uz dozvolu) pravi `web/scripts/build-auth-video.mjs`; kredit ostaje vidljiv, a original nije u repou.
- Postavke (`app/settings/`): bez fotografije (nema kurirane slike za taj ekran). Naslov stoji lijevo (sticky), forma desno; polja su pill kao na prijavi, email je samo za čitanje (isprekidan pill), a odabrano interesovanje se puni žadom slijeva kao Tok dugmad.
- Putovanja (`app/trips/`): bez hero fotografije. Red u listi i zaglavlje putovanja nose plitki luk sa fotografijom prve destinacije (obris BiH kad je nema) i vidljiv kredit (`components/trips/trip-arch.tsx`). Forma je `components/trips/trip-form.tsx` u nativnom `<dialog>` (`trip-dialog.tsx`), ista za kreiranje, izmjenu, "Dodaj u plan", "Dodaj u dan" (`components/trips/add-to-plan.tsx`, `add-to-day.tsx`), "Upiši u budžet" (`destinations/[slug]/add-stay-cost.tsx`) i novo putovanje sa Pregleda; izbor putovanja im je zajednički (`components/trips/trip-chooser.tsx`). Izmjena postojećeg putovanja je `trip-edit-dialog.tsx`, a poruka sa "Poništi" pri dnu ekrana `notices.tsx`, i u itinereru i na Pregledu. Pravila datuma, grupisanja i forme su u `app/lib/trips.ts`. Greške sa API-ja se prikazuju po statusu i `code` (`tripProblem`), ne porukom servera.
- Stranica destinacije (`app/destinations/[slug]/`): fotografija nije u luku, nego se na skrol zatvara u leću na stvarnoj lokaciji na obrisu BiH (geometrija u `arrival-geometry.ts`). Mjesta su na mapi u samoj stranici (`places-map-preview.tsx`, kooperativni gestovi da skrol stranice ne zumira mapu), a kompas (`places-compass-dial.tsx`) je ruža vjetrova u uglu mape: sjever gore, svako mjesto po stvarnom smjeru i udaljenosti, i ono van prikaza mape. Hover se dijeli između kompasa, mape i izdvojenih mjesta; klik otvara explorer preko cijele stranice. Mapa na stranici učitava Mapbox tek kad se približi ekranu. Explorer učitava svoju mapu najviše jednom po posjeti. Raspored sekcije mjesta ide po linijama grida, bez `grid-area`.
- "Gdje odsjesti" (`destinations/[slug]/stays-section.tsx`): svaki objekat je red sa trakom od najniže do najviše cijene, a sve trake dijele jednu
  logaritamsku skalu (pravila u `lib/accommodations.ts`). Granica cijene je ručica na samoj skali, a njena linija ide kroz sve redove; zato `.axis` i
  `.row` moraju imati iste kolone (`stays-style.test.mjs`). Ista tabla (`stay-board.tsx`) stoji i u panelu mape, pa joj raspored prati vlastitu širinu
  (container query), a filteri su zajednički (`stays-context.tsx`). Mapa smještaja je prekidač "Mjesta / Smještaj" u exploreru, ne nova mapa. Broj
  objekata i najniža cijena dolaze uz destinaciju, a lista se učitava kad se sekcija približi ekranu.
- Mapa destinacije je noćni Mapbox Standard u Tok paleti, a satelit je na zahtjev. Oporavak od 429 i grešaka tokena je u `map-recovery.ts`: satelit tiho pada na noćnu mapu, a prekidač odbrojava. Nema bannera.
- Itinerer (`app/trips/[id]/`): od 960 px zaglavlje i dani stoje lijevo, a mapa dana desno; na uspravnom tabletu mapa je usidrena pri dnu, a na telefonu se otvara dugmetom "Mapa" preko cijelog ekrana. Pribadače nose iste brojeve i boju kao lista (žad), a ono što se gleda je krečnjak i u listi i na mapi. Upozorenje uz rutu, Mapbox logo i izvori ostaju vidljivi. Dan sa datumom ispod naslova ima traku neba od 04:00 do 24:00 (`day-light.tsx`): stavke stoje u njoj, vremena izlaska i zalaska ispod nje, a "sada" samo danas. Dnevne boje neba stoje samo u toj traci i ispod mosta na Pregledu (`/dashboard`).
- Budžet (`app/trips/[id]/budget/`, pregled u `app/budget/`): glavni prikaz je vodostaj pod mostom (`components/budget/bridge-gauge.tsx`, geometrija u `lib/bridge-gauge.ts`). Tjeme luka je plan, voda je potrošeno; bez plana je luk isprekidan i suh, a preko plana voda pređe kamen. Voda miruje i pri učitavanju, a pomjeri se samo kad se iznos promijeni. Tik ispod i tik iznad plana crtež se drži malo dalje od tjemena, da se vidi na kojoj je strani, a tačan broj nosi tekst. Crtež je `aria-hidden`. Trake kategorija su jedne boje (žad), uz naziv, postotak i iznos.
- Pregled (`app/dashboard/`): putovanje je most (`components/trips/day-bridge.tsx`, geometrija u `lib/day-bridge.ts`). Luk je dan, prozor u stubu je noć, voda je novac, a žad svjetlo je putnik. Crtež je `aria-hidden`, a tačan broj i radnja uvijek stoje i kao tekst. Ispod mosta su nebo izabranog dana (`day-scene.tsx`, boje u `lib/day-sky.ts`), tri luka sa onim što fali i sačuvana mjesta. Fotografija se završava iznad mosta: voda je nikad ne dodirne. Gdje za kredit nema mjesta, umjesto male fotografije stoji obris BiH sa tačkom (`components/bih-locator.tsx`). Karte su SVG (`places-map.tsx`, natpisi u `lib/map-labels.ts`), bez Mapboxa.
- Commons slike se traže samo u standardnim širinama (120, 250, 330, 500, 960, 1280, 1920, 3840) kroz `web/app/lib/commons-image.ts`. Nestandardne širine Wikimedia ograničava (429). Unsplash slike destinacija (`images.unsplash.com`) idu kroz isti `photoThumbnail`/`photoLoader` sa parametrom `w` u istim koracima.
- Kad se od fotografije vidi samo traka, `#xywh=percent:0,50,100,30` na kraju `image.url` kurirane destinacije kaže koji dio mora ostati vidljiv (most, minaret). Čita ga `photoFocus()`, a fragment ne odlazi na server. Bez njega je to horizont, malo iznad sredine.
- Kurirana fotografija destinacije ima alt tekst na oba jezika i link licence (`licenseUrl`); kredit tada ima dva linka (autor → izvor, licenca → tekst licence) kroz `components/tok/photo-credit.tsx`. Mostar: Kenneth Sonntag, Unsplash (`XVv47YyUBXM`).

Ostali ekrani će se prebacivati na novi stil postepeno; dok se to ne desi, ne
miješati stari krem/zeleni stil sa novim unutar istog ekrana.

**Lokalizacija:** aplikacija je dvojezična (BS/EN). Svi korisnički tekstovi idu
kroz i18n rječnik, ne hardkodirani u komponentama. Uvezeni opisi se prikazuju na
jeziku korisnika kad postoje, uz fallback. Chrome i Edge nemaju bosanska pravila za `Intl`, a Node ih ima, pa se to u testovima
ne vidi: nabrajanje ide kroz `joinNames()`, a nazivi mjeseci iz rječnika (`Intl.ListFormat("bs")` izgubi "i", a `Intl.DateTimeFormat("bs")` piše "M12").

## Konvencije koda

- **C# backend**: standardne .NET konvencije — PascalCase za klase/metode,
  camelCase za lokalne varijable, `I` prefiks za interfejse.
- **Repository pattern** za pristup bazi — nikad direktan `DbContext` u
  endpointima ni servisima izvan Infrastructure sloja.
- Svaki novi API endpoint dobija odgovarajući unit test (xUnit) prije nego
  se smatra gotovim. Isto važi za scoring, uvoz podataka i budžet kalkulacije.
- **Next.js/React**: funkcionalne komponente + hooks, TypeScript strict mode
  uključen, nikakav `any` bez eksplicitnog razloga u komentaru.
- Nazivi tabela i entiteta u bazi: `User`, `Trip`, `TripDay`, `TripDestination`,
  `ItineraryItem`, `Expense`, `Destination`, `Place`, `Accommodation`, `WeatherSnapshot`,
  `SavedPlace`, `ShareLink`, `AiConversation`, `AiMessage`.
- Nove kolone i tabele isključivo kroz **nove** migracije.
- Entitet kojem domen postavlja `Guid` i koji se dodaje na već učitan agregat traži
  `ValueGeneratedNever()`. Bez toga EF šalje `UPDATE` nepostojećeg reda, pa korisnik dobije 500.

## Valuta i lokalizacija

Primarna valuta je KM (BAM). EUR je opcioni prikaz, fiksni kurs
1,95583 KM = 1 EUR (ne pozivati live exchange rate API za ovo — kurs je fiksan).

## AI asistent — alati (tools)

AI je kontrolisani agent koji poziva alate nad podacima iz naše baze i
provjerenih provajdera, ne generiše informacije o BiH iz svog znanja:

- `search_bih_destinations` — preporuka gradova/regija prema preferencijama
  (uvezeni + kurirani podaci)
- `search_places` — restorani/atrakcije po gradu (OSM + kurirana dopuna)
- `get_weather` — Open-Meteo za odabranu lokaciju
- `get_route` — Mapbox Directions između gradova
- `search_accommodation` — kurirani accommodation dataset
- `get_trip` / `update_itinerary` — čitanje/izmjena korisničkog itinerera
- `add_expense` — dodavanje troška u KM

Izmjene itinerera AI samo **predlaže**; upis tek nakon odobrenja korisnika.

## Sigurnost

Svi javni endpointi su izloženi internetu nakon deploya i troše zajedničke
besplatne kvote (Wikimedia, Overpass, Open-Meteo). Zato:

- **Svaki novi anonimni endpoint dobija rate limit** (`RequireRateLimiting`,
  limit u `RateLimiting` konfiguraciji) i ograničen ulaz (dužine stringova,
  raspon brojeva, broj stavki). Endpoint koji poziva eksterni API mora imati i
  geografsko ili drugo ograničenje (npr. `/api/weather` prima samo koordinate
  u BiH, uz marginu). Namjeran izuzetak: `GET /api/destinations/{slug}` i
  `/map-places` samo čitaju bazu, a stranicu destinacije učitava Next server
  (SSR), pa bi limit po IP-u dijelili svi korisnici. Preispitati kad
  `ForwardedHeaders` bude postavljen na deployu.
- **Smještaj**: `GET /api/accommodations?destinationId=` je anoniman, čita samo bazu i ima limit
  `accommodations` (60/min po IP-u). Destinacija bez smještaja je `200 []`, a nepoznata 404. Čitanje ide kroz
  `IHotelProvider`, pa ga kasnije može zamijeniti plaćeni provajder. Sažetak uz `GET /api/destinations/{slug}` je
  jedan upit (`DestinationDistanceTests` broji upite te stranice).
- **Auth**: `/api/auth/*` ima rate limit `auth` (Argon2id troši 64 MiB po
  pozivu). Lozinka 8-128 znakova, ime do 100, email do 254, najviše 20
  preferencija do 50 znakova. Prijava s nepoznatim emailom i dalje računa hash,
  da vrijeme odgovora ne otkriva registrovane emailove. `Jwt:Key` mora imati
  najmanje 32 bajta, inače API ne starta.
- **Autorizacija po resursu**: korisnik čita i mijenja samo svoje zapise (trips,
  expenses, saved places, AI razgovori). Provjera vlasništva ide u upit
  (`WHERE UserId = ...`), ne naknadno; tuđi resurs vraća 404, ne 403. Nepostojeći
  cilj (npr. `destinationId` u `POST /api/saved-places`) takođe vraća 404, ne 500.
- **Neočekivane greške**: van Development okruženja `UseExceptionHandler` +
  ProblemDetails vraćaju 500 bez poruke izuzetka i stack tracea.
- **Ne logovati** lozinke, tokene, `Authorization` header ni cijela tijela zahtjeva.
- **Deploy iza proxyja** (Render/Railway): rate limiter particioniše po IP-u, pa
  prije deploya treba `ForwardedHeaders` sa poznatim proxyjem; bez toga svi
  korisnici dijele jedan limit, a bez ograničenja proxyja IP se može lažirati.
- **AI asistent**: alati rade samo nad podacima prijavljenog korisnika, tekst iz
  baze i eksternih izvora se tretira kao podatak (ne kao instrukcija modelu), a
  izmjene itinerera se upisuju tek nakon odobrenja korisnika.

## Putovanja

- **Pravila žive u entitetu `Trip`** (`Plan`, `Reschedule`, `SetDestinations`,
  `AddDestination`, `AddItem`, `UpdateItem`, `RemoveItem`, `MoveItem`, `ReorderDay`, `SetNights`), a `TripService` radi validaciju sa porukama, vlasništvo i limite.
  AI alati (`get_trip`, `update_itinerary`) idu kroz `ITripService`, ne direktno kroz
  repozitorij, da ne zaobiđu ista pravila.
- **Datumi su opcioni.** API prima `startDate` (ili `null`) i `dayCount`, a `endDate`
  računa server. Dani (`TripDay`) nastaju i usklađuju se iz `dayCount`; nema endpointa
  za ručno dodavanje dana.
- **Stavke prate `DayNumber`**: pomjeranje ili uklanjanje datuma mijenja samo `Date`
  dana, stavke ostaju na istom danu.
- **Skraćivanje** koje bi obrisalo dane sa stavkama vraća 409
  `{ message, code: "planned-days", itemCount }`, a upis prolazi tek uz
  `removePlannedDays: true`. Dane u upozorenju forma uvijek čita sa servera, i ponovo
  neposredno prije potvrđenog brisanja (`saveTripEdit` u `app/lib/trips.ts`), jer je
  putovanje moglo biti promijenjeno u drugom tabu.
- **Stavka dana** (`ItineraryItem`) je mjesto iz baze (`PlaceId`) ili slobodna stavka sa nazivom
  (`Title`, npr. "Ručak"), nikad oboje. Čuvaju se samo fiksno vrijeme, trajanje, način puta
  (`walk`/`drive`, samo uz mjesto) i napomena, a `null` znači "izračunaj". Dolasci i rute se računaju
  i ne čuvaju. Isto mjesto smije biti u planu više puta.
- **Redoslijed stavki** je 0..n-1 i održava ga samo domen. Indeks `(TripDayId, Order)` namjerno nije
  jedinstven (zamjena dvije stavke bi pala usred snimanja), pa čitanje sortira po `Order`, zatim po `Id`.
- **Zastarjelo stanje**: zahtjev koji opisuje dan kakav više ne postoji (nepotpun redoslijed, pozicija iza
  kraja, red obrisan u drugom tabu ili red koji je drugi zahtjev već dodao) vraća 409 `stale-itinerary`, a klijent
  ponovo učita putovanje.
  Nepoznat dan, stavka i mjesto su 404 sa `day-not-found`, `item-not-found`, `place-not-found`.
- **Noć pripada danu prije nje** (`TripDay.AccommodationId`): dan počinje u smještaju prethodne noći, a završava u svom, i to se ne čuva
  dvaput. `PUT /api/trips/{id}/nights` prima 1-30 noći, mijenja samo navedene (`null` = nigdje) i vraća cijelo putovanje; isti zahtjev služi
  za "Poništi". Zato prima i skriven objekat (`IsActive = false`), koji liste ne nude. Nepoznat smještaj je 404 `accommodation-not-found`.
  Smještaj ne mora biti u destinaciji putovanja, kao ni mjesto. Skraćivanje putovanja briše i njegove noći, bez pitanja.
- **Limiti stavki**: 15 po danu (meki, 409 `item-limit`), naziv 1-120 znakova, napomena do 500, trajanje
  5-720 min, vrijeme u cijelim minutama. Baza čuva sve osim broja stavki i cijelih minuta
  (`CK_ItineraryItem_*`, dužine kolona).
- **Ekran itinerera** (`web/app/trips/[id]/`) je opisan u
  `docs/superpowers/specs/2026-12-23-itinerary-design.md`: raspored po širinama, dodir, tastatura i API.
  Uređivanje dana, ruta, živi raspored, mapa, svjetlo dana, "Dodaj u dan" i smještaj po noći su gotovi.
- **Svaka izmjena plana u browseru ide kroz `createItinerarySync`** (`web/app/lib/itinerary-sync.ts`), ne
  direktno na API: odmah se vidi, a na server ide jedna po jedna. Ekran je zadnji odgovor servera plus izmjene
  koje čekaju, pa se neuspjela izmjena sama vrati. `stale-itinerary`, `day-not-found` i `item-not-found` prazne
  red i ponovo učitaju putovanje. Noći idu istim redom (`setNights`). Stavka na ekranu zadržava svoj id i kad joj server dodijeli drugi. `PUT`
  stavke mijenja sva polja, pa se šalje `detailsOf(item)` uz izmjenu (inače nestane npr. `travelMode`). Forma
  putovanja prije snimanja čeka `settled()`, a poslije zove `replace()`.
- **Pravila itinerera na klijentu** (trajanje po kategoriji, raspored dok se stavka drži, mjesto umetanja) su u
  `web/app/lib/itinerary.ts`. Prevlačenje je `Reorder.Board` iz `motion`; sekcija dana ne smije praviti svoj
  stacking context (transform, `z-index`), inače prevučena stavka ode ispod sljedećeg dana.
- **Ruta dana** (`GET /api/trips/{id}/days/{dayNumber}/route`, `TripRouteService`) prima samo putovanje i dan,
  nikad koordinate. Do 1,5 km zračne linije ide pješke, preko toga autom, osim ako stavka ima `travelMode`.
  Uzastopne dionice istog načina idu u jedan Mapbox zahtjev. Dionica bez rute je `available: false`, a ostale
  ostaju. Rute se **ne čuvaju** (baza, serverski keš, `localStorage`) i ne izvoze se; u browseru žive samo u
  memoriji otvorene stranice (`day-routes.ts`). Uz rutu uvijek stoje upozorenje i "© Mapbox © OpenStreetMap".
  Ruta kreće iz smještaja prethodne noći i završava u večerašnjem, pa dionica nosi `fromId`/`toId` (mjesto ili smještaj). Dionica do prvog
  mjesta koristi način puta tog mjesta, a dionica nazad je uvijek automatska. Dan bez mjesta vodi iz jednog smještaja u drugi, a kad je
  smještaj isti, dionice nema.
- **Limiti rute**: `trip-route` 30/min po korisniku (ne po IP-u, zato je `UseRateLimiter` iza
  `UseAuthentication`) i `Mapbox:DailyRequestLimit` (300 zahtjeva po UTC danu, da mjesec ostane ispod 10.000, koliko
  ima nalog bez kartice). Plafon troši svaki HTTP poziv
  provajdera i broji se u memoriji jedne instance: restart ga vraća na nulu. Dijele ga svi korisnici, a jedan nalog ga
  sa svojih 30 ruta u minuti može potrošiti, pa prije javnog deploya treba i dnevni limit po korisniku.
- **Živi raspored** (`day-schedule.ts`) računa sva vremena iz stavki i dionica; u bazi su samo fiksno vrijeme i
  trajanje. Dionica se prepoznaje po paru mjesta i traženom načinu (`legKey`), nikad po id-u stavke, jer se id na
  ekranu i na serveru razlikuju. Poslije dionice bez rute nema vremena do sljedećeg fiksnog, osim ako je ono sigurno
  propušteno (`late` bez `arrive` je najmanje kašnjenje). Fiksno vrijeme više od 12 h prije dolaska je naredna noć.
  Izbor jednak automatskom čuva se kao `null` (`storedMode`). `leave` je polazak iz smještaja, a `back` put nazad: prva stavka sa fiksnim
  vremenom pomjera polazak ranije, a kraj dana je dolazak u smještaj. Ko sabira dionice dana koristi `legsOf`, ne samo stavke.
- **Noći na klijentu** (`lib/trip-nights.ts`, `night-row.tsx`, `stay-picker.tsx`): svaki dan, i zadnji, završava redom "Noć". Birač predloži
  koliko noći važi izbor i kaže čije bi noći zamijenio. Isti hotel na manje noći vraća ostatak tog boravka, a "Ukloni" dira samo noći tog
  hotela. Dan čiji je birač otvoren traži se u `trip.days`: ako nestane u drugom tabu, birač se zatvara i rute se opet traže.
- **Kad se ruta traži**: samo za dane na ekranu (`use-days-on-screen.ts`), poslije 600 ms, i nikad dok je
  stavka u ruci, birač otvoren ili izmjena na putu. Neuspjeh čeka "Pokušaj ponovo". Dok je stavka u ruci ništa u
  listi ne smije mijenjati visinu (`Held.before`), jer bi se lista pomjerila pod prstom.
- **Mapa itinerera** (`map-panel.tsx`, `trip-map.tsx`; pravila u `lib/trip-map.ts`) je jedan element za sve širine:
  uz listu (`side`), usidrena (`dock`) ili preko ekrana (`full`, `low`). Premješta je samo CSS, pa okretanje tableta ne
  učitava Mapbox ponovo; upiti u `MAP_LAYOUT_QUERIES` i u CSS-u moraju ostati isti. Mapbox se učitava tek kad putovanje
  ima mjesto, a na telefonu tek kad se mapa otvori. Smještaj je pribadača sa krevetom, bez broja. Njen id nosi i dan (`stayStopId`), da izbor
  ne pređe na isti hotel narednog dana.
- **Lista i mapa vode jedna drugu** kroz `useTripMap`: mapa prati dan koji se čita, a izabran dan ili mjesto važi dok
  korisnik sam ne skrola. Kamera se pomjera samo kad se promijeni `frame.key`, nikad zbog novih podataka, i miruje dok
  je stavka u ruci. Hover je van React stanja (`hover.ts`), da prelazak miša ne crta cijelu listu.
- **Mapa preko ekrana** ima svoj zapis u historiji (`lib/back-entry.ts`), pa "nazad" zatvara nju, a ne putovanje;
  ostatak stranice je `inert` (`lib/inert-outside.ts`). `.itinerary`, `.plan` i `.mapSlot` ne smiju dobiti svoj stacking
  context, inače mapa ode ispod navbara (`itinerary-style.test.mjs`).
- **Svjetlo dana** (`lib/day-light.ts`): izlazak i zalazak se računaju u browseru (kratka NOAA formula, do 3,4 min
  greške, bez planina), a "danas" i "sada" idu po satu u Sarajevu, ne po satu uređaja (`use-sarajevo-now.ts`). Dan je
  tamo gdje je njegovo prvo mjesto, a prazan dan gdje se putnik budi: smještaj ili zadnje mjesto prije njega, pa večerašnji smještaj, inače
  prva destinacija (`placeOfDay`).
- **Vrijeme uz dan** (`lib/day-weather.ts`): traži se samo za dane na ekranu, poslije 600 ms, jednom po mjestu i sedmici
  računatoj od danas. Mjesto do 15 km od destinacije koristi njenu prognozu (`weatherPoint`). Bez odgovora dan vrijeme ne
  spominje i ne pita sam ponovo. Zastarjela prognoza se ne prikazuje, prošli dan se ne traži, a iza 16 dana piše
  "Prosjek za {mjesec}", jer je mjesečni broj prosjek dana i noći, a prognoza najviša dnevna temperatura. Izvor
  (Open-Meteo, CC BY 4.0) stoji jednom, na dnu zadnjeg dana.
- **"Dodaj u dan"** (`components/trips/add-to-day.tsx`, sa stranice destinacije i sa Pregleda): jedan `POST` na kraj dana, izvan
  `createItinerarySync`, jer te stranice nemaju red izmjena. Mjesto se dodaje samo kroz `placeAdder` (`trip-api.ts`, pravila u
  `lib/place-adder.ts`): kad se odgovor izgubi, prvo se čita putovanje, pa tek onda šalje ponovo, da jedan klik ne upiše dvije stavke. Sljedeće mjesto kreće od putovanja u koje je otišlo zadnje. Ishod stoji uz mjesto, jer je
  poruka stranice iza explorera. Adresa `/trips/{id}#day-N` otvara putovanje na tom danu.
- **Slojevi preko stranice** (dijalog, explorer, mapa) zaključavaju skrol kroz `lib/scroll-lock.ts`, koji ih broji, jer se
  mogu otvoriti jedan preko drugog i zatvoriti bilo kojim redom.
- **Najkraći redoslijed** (`shortest-order.ts`) se računa u browseru nad zračnom linijom. Prvo mjesto, fiksne i
  slobodne stavke ostaju gdje jesu; upis ide jednim `PUT /days/{n}/order` kroz `sync.reorder`. Put nazad u večerašnji smještaj ulazi u
  poređenje, da ponuda ne bude kraća samo do zadnjeg mjesta.
- **Birač mjesta** (`place-picker.tsx`) čita `/map-places` destinacija putovanja, sačuvana mjesta i bilo koju
  drugu destinaciju iz pretrage. `GET /api/saved-places` zato uz `placeId` vraća i `place`. Udaljenost u biraču
  je zračna linija računata u browseru, samo za redoslijed i prikaz; sve što se čuva računa PostGIS.
- **Limiti putovanja**: naslov 1-100 znakova (trim), 1-30 dana, 1-20 putnika, najviše 10
  destinacija po putovanju (bez duplikata, poredane), najviše 50 putovanja po korisniku
  (meki limit), `startDate` od 2000-01-01 do danas + 5 godina. 409 nosi `code`
  (`trip-limit`, `destination-limit`, `planned-days`). Baza dodatno čuva broj dana,
  putnike i usklađenost datuma (`CK_Trip_*`), naslov (`varchar(100)`) i jednu vezu po
  destinaciji (PK `TripDestination`); limiti od 10 destinacija i 50 putovanja su samo u
  aplikaciji.
- **Nova destinacija** u putovanju mora postojati i imati `IsDestination = true`, inače
  404 sa `code: "destination-not-found"` (nepostojeće putovanje je 404 bez koda); destinacija koja je već na putovanju ostaje i kad je kasnije reklasifikovana.
  Kad dva zahtjeva odjednom dodaju istu destinaciju, oba dobiju putovanje sa jednom vezom. Dvije različite dodane
  odjednom imaju isti `Position` do naredne izmjene, pa se čitaju po `Position`, zatim po `DestinationId`.
  Brisanje putovanja ili korisnika kaskadno briše dane, stavke, troškove i veze.

## Budžet

- **Dizajn** je u `docs/superpowers/specs/2026-12-26-budget-design.md`. API (`BudgetEndpoints`) i ekrani su gotovi.
- **Novac je `decimal` u KM.** Iznos je cijeli broj feninga: treća decimala se odbija (`KmAmount.IsValid`), ne zaokružuje se.
  EUR se samo prikazuje i računa iz KM zbira, a ne upisuje.
- **Pravila žive u entitetima** (`Expense.Create`/`Update`, `Trip.SetPlannedBudget`). `BudgetService` radi validaciju sa
  porukama, vlasništvo i limite. AI alat `add_expense` ide kroz `IBudgetService`.
- **Troškovi imaju svoj repozitorij** (`IExpenseRepository`): dodavanje troška ne učitava itinerar i ne mijenja `Trip.UpdatedAt`.
  `Trip.Expenses` je samo za čitanje.
- **Svaka izmjena vraća cijeli budžet** (plan, zbir, svih pet kategorija i sa nulom, troškovi od najnovijeg). Klijent ne sabira,
  nego odgovorom zamijeni budžet na ekranu. Dijalog se ne zatvara dok se čuva, a dok jedna izmjena traje druga se ne šalje
  (`use-sending.ts`). `expense-not-found` zatvori formu, ponovo učita budžet i to kaže.
  Trošak se dodaje samo kroz `expenseAdder` (`trip-api.ts`, pravila u `createExpenseAdder`), po jedan za svako otvaranje forme: kad se
  odgovor izgubi, prvo se čita budžet, pa tek onda šalje ponovo, da se trošak ne upiše dvaput.
- **"Upiši u budžet"** iz detalja smještaja (`destinations/[slug]/add-stay-cost.tsx`, račun u `lib/stay-cost.ts`): noći × sobe (soba je za
  dvoje) daju raspon, a predložena je njegova sredina. Iznos prati brojače dok ga korisnik ne upiše, poslije ga ništa ne prepisuje. Noći su
  dani manje jedan kad putovanje ide samo u tu destinaciju, inače jedna, jer se ne zna kako su podijeljene. Upis ne mijenja destinacije, a
  plan po danima samo kad korisnik označi "Upiši noći i u plan putovanja" (`stay-nights.tsx`, isključeno na početku). Tada prvo idu noći, pa
  trošak: noći se smiju poslati ponovo, a trošak ne. Ishod stoji uz objekat, kao kod "Dodaj u dan".
- **Pravila na klijentu** su u `web/app/lib/budget.ts` i računaju u feninzima. `parseKm` čita iznos kako ga ljudi pišu; tačno tri
  cifre iza separatora su hiljade ("12,505" je 12505), pa ispod polja uvijek piše kako je iznos shvaćen.
- **Prikaz iznosa** ide kroz `formatKm`, `formatEur(toEur(km))` i `formatPlanUse` (`i18n.ts`); na EN valuta je "BAM". Izbor
  "Uz EUR" pamti pregledač (`useShowEur`) i važi na svim ekranima budžeta.
- **Kategorije** su `accommodation`, `food`, `transport`, `activities`, `other` (`ExpenseCategories`, tim redom), i u bazi i u API-ju.
- **Limiti**: trošak 0,01-100.000 KM, plan 0,01-1.000.000 KM ili `null`, opis do 120 znakova, 500 troškova po putovanju (meki,
  409 `expense-limit`). Plan smije biti manji od potrošenog. Baza čuva sve osim broja troškova i treće decimale
  (`CK_Expense_*`, `CK_Trip_PlannedBudget`, dužine kolona); treću decimalu bi `numeric(…,2)` tiho zaokružio.
- **404**: nepoznat trošak nosi `expense-not-found`, a tuđe ili obrisano putovanje je bez koda. Izmjena koja izgubi trku sa
  brisanjem u drugom tabu dobija isti odgovor, ne 500.

## Pregled (dashboard)

- **Dizajn** je u `docs/superpowers/specs/2026-12-26-dashboard-share-design.md`. API i ekran su gotovi, kao i
  dijeljenje (sekcija "Dijeljenje").
- **`GET /api/dashboard`** (`DashboardService`) samo slaže ono što već odgovaraju budžeti, putovanja i sačuvana mjesta, pa nema svoj
  repozitorij ni pravila o novcu. Pokazuje putovanje u toku, pa najbliže nadolazeće, pa zadnje mijenjano bez datuma. To pravilo i
  `groupTrips` u `web/app/lib/trips.ts` moraju ostati isti. Putovanje obrisano dok se odgovor slaže zamijeni sljedeće.
- **"Danas" je datum u Sarajevu** (`LocalDates`), bez obzira na zonu korisnika.
- **Sačuvano mjesto** nosi i `destination`: najbližu destinaciju kojoj pripada (PostGIS), a zapis sa `IsDestination = false` samo kad druge
  nema. Sačuvana destinacija opisuje samu sebe. Sve čita jedan upit (`SavedPlaceRepository.ListForUserAsync`).
- **Stanje stranice** drži `createOverview` (`web/app/lib/overview-store.ts`): odgovor servera, otvoreno putovanje i izabran dan. Kasni
  odgovori se odbacuju, a poslije svake izmjene se prikaže odgovor servera i pregled tiho pročita ponovo. Isto se desi po povratku u tab i
  kad se u Sarajevu promijeni datum. Klijent ne sabira novac. Izabrano putovanje se ne pamti između posjeta.
- **Pravila** (pozdrav, rok, šta još fali, sljedeća stavka, izdvojena sačuvana destinacija) su u `lib/dashboard.ts`. Na putu se broje samo
  preostali dani i noći. Zadnja noć se ne računa.
- **Nijedan sat se ne izmišlja.** Stavka bez fiksnog vremena dobija procijenjen sat samo za položaj sunca, a on se nigdje ne ispisuje. Zato
  je i "Sljedeće u…" prva stavka sa fiksnim vremenom, pa i kad nema mjesto (tada nema dugmeta "Navigacija").
- **Scene uz skrol** (nebo dana, fotografija kroz luk) idu kroz `use-scene.ts` i crtaju mimo React stanja. Ekran drže samo uz
  `HELD_QUERY` (kretanje dozvoljeno i visina od 560 px), a isti upit mora stajati i u CSS-u. Njihovi roditelji smiju imati samo
  `overflow: clip`, jer `hidden` ugasi `position: sticky` (`dashboard-style.test.mjs`).
- **Pretraga sa kalendarom** (`trip-search.tsx`, `components/trips/range-calendar.tsx`, pravila u `lib/calendar.ts`): upit na server ide
  kroz `useDestinationSearch`, isto kao u formi putovanja. "Novo putovanje" samo otvara popunjen `TripForm` (`draftFromSearch`), pa vodi na
  `/trips/{id}`. Dok je bilo koje putovanje u toku, polje stoji ispod plana dana, a ne pomjera se dok ga korisnik koristi.
- **Sačuvana mjesta**: prijedlozi za prazan dan su do tri mjesta do 60 km zračne linije kojih nema u planu (`suggestionsFor` u
  `lib/itinerary.ts`). Prva stavka praznog dana prvo dovede most na ekran, pa kamen poleti na luk (`keystone-flight.ts`), i tek onda se
  luk sazida. Uklanjanje čeka server, a "Poništi" ponovo sačuva mjesto, pa se ono vrati kao najnovije.

## Dijeljenje

- **Token je cijela dozvola** (`ShareLink`, 22 znaka base64url, 128 bita). Ne loguje se, odgovori su `no-store`, a stranica je `noindex` i
  `no-referrer`. Neispravan, nepoznat i isključen token dobijaju isti 404. Nivo logovanja za `Microsoft.AspNetCore` zato ostaje `Warning`:
  `Information` ispisuje putanje, pa i token (`ShareEndpointsTests`).
- **Jedan link po putovanju i dozvoli.** `PUT /api/trips/{id}/share` vraća postojeći ili pravi novi, i kad stignu dva zahtjeva odjednom.
  `DELETE` ga gasi zauvijek, a novi ima drugi token. Baza poznaje i dozvolu `edit`, ali se izdaje samo `read`.
- **`SharedTripResponse` je zaseban DTO**, složen polje po polje u `TripPresentation.ToShared`: bez id-eva, napomena, načina puta, budžeta i
  vlasnika. Novo polje putovanja se tu ne pojavi samo; dodaje se tek ako ga smije vidjeti bilo ko, i tada se dopuni i spisak u dijalogu.
- **Dijalog** (`components/trips/share-dialog.tsx`) ne pravi link pri otvaranju, nego tek na "Napravi link". Kad gašenje ostane bez
  odgovora, ne tvrdi da je link ugašen, a na "Zadrži link" ga ponovo pročita.
- **`/share/[token]`** (`shared-trip.tsx`, pravila u `lib/shared-trip.ts`): podatke traži pregledač, da limit `shared-trip` (60/min po IP-u)
  važi po posjetiocu. `sharedTripView` od odgovora napravi putovanje istog oblika kao vlastito, pa važe ista pravila za most, dane i
  fotografiju. Most je bez vode i bez putnika, i nijedan dan nije "prošao" (`bridgeDays(trip, null)`).
- **Scena putovanja** (fotografija, naziv, most) je zajednička sa Pregledom: `components/trips/trip-stage.tsx`. `DayBridge` sa `panelId` ima
  dane kao tabove, a bez njega su to dugmad koja vode do dana na stranici.

## Komande i provjera

Iz korijena repoa (Windows, PowerShell; Git Bash radi isto):

| Provjera | Komanda |
|---|---|
| Baza (PostGIS) | `docker compose up -d` |
| Migracije | `dotnet tool restore`, pa `cd api; dotnet ef database update --project TravelPlanner.Infrastructure --startup-project TravelPlanner.WebAPI -- --environment Development` |
| Backend testovi | `dotnet test api.tests/TravelPlanner.Api.Tests.csproj` |
| PostGIS testovi | isto, uz `TEST_POSTGIS_CONNECTION` na zasebnu bazu s migracijama |
| Frontend | iz `web/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` |

Nova migracija: `dotnet ef migrations add <Ime> --project TravelPlanner.Infrastructure --startup-project TravelPlanner.WebAPI`
(iz `api/`). Postojeće migracije se ne diraju.

Prije nego se posao proglasi gotovim, pokreću se provjere za dio koda koji je
mijenjan, a rezultat (broj prošlih/preskočenih testova) se navodi.

## Generisani i zaštićeni fajlovi

- `web/app/lib/bih-geo.ts` — generiše `web/scripts/build-bih-geo.mjs`, ne uređivati ručno.
- `api/TravelPlanner.Infrastructure/Persistence/Migrations/` — samo nove migracije.
- `web/AGENTS.md` — blok između `BEGIN/END:nextjs-agent-rules` ponovo piše `next dev`.
- Tajne se ne čitaju i ne ispisuju: `.env`, `.env.local`, `appsettings.Development.json`,
  i fajlovi sa tokenima u folderu materijala van repoa.

## Pravila za AI agente

- **Ne dodavati plaćene API integracije** bez eksplicitnog pitanja korisniku
  (AI provajder je jedini dozvoljeni plaćeni servis).
- **Ne hardkodirati sadržaj destinacija/mjesta u kod.** Sadržaj ide u bazu kroz
  uvoz ili kroz seed sa `Source = manual`.
- **Ne mijenjati postojeće EF Core migracije** — samo dodavati nove.
- **Ne uvoditi Redis/SignalR/Hangfire** dok se eksplicitno ne zatraži (V2 stvar).
- **Vizuelni identitet** prati novi dizajn sistem iz sekcije "Frontend i dizajn".
- Kad nešto nije jasno definisano u specifikaciji, predloži rješenje i
  eksplicitno označi pretpostavku u komentaru/commit poruci — ne nagađaj
  tiho.
- Testovi (xUnit za unit/integration, Playwright za E2E) idu uz svaku
  funkcionalnu cjelinu, ne kao "poliranje na kraju".
- Tajni podaci (API ključevi, connection stringovi) isključivo u environment
  varijablama, nikad hardkodirani ili u Git-u.

## Definicija završenosti (MVP)

Vidi `ROADMAP.md` za detaljnu podjelu po sprintovima. Projekat se smatra
MVP-gotovim kad: registracija/login radi, sistem preporučuje BiH destinacije,
stranica "Istraži" omogućava pretragu i pregled destinacija, stranica
destinacije ima mapu, mjesta i vremensku prognozu, itinerer dan-po-dan se može
kreirati i uređivati, mapa prikazuje rute, budžet se prati u KM, AI asistent
može predložiti/izmijeniti itinerer, aplikacija je dvojezična (BS/EN),
deployovana i dostupna online, a README i demo materijal jasno pokazuju BiH fokus.
