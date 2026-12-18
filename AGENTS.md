# Travel Planner BiH — AGENTS.md

* Ne koristi provjere u Chrome-u ili slično, nije instaliran plugin *

Ovaj fajl čita Codex (i drugi AI coding agenti) na početku svake sesije.
Sadrži trajni kontekst projekta. Ne mijenjati bez razloga — ovo je izvor istine
za arhitekturu i konvencije, ne mjesto za istoriju odluka (to ide u README).

## Šta je ovo

Travel Planner za Bosnu i Hercegovinu — MVP fokusiran na jedno tržište.
Otkrivanje destinacija (preporuke kroz wizard + stranica "Istraži" sa pretragom
i pregledom destinacija), planiranje itinerera dan-po-dan,
interaktivna mapa, budžetiranje u KM/EUR, i AI asistent koji koristi
tool-calling nad stvarnim podacima o BiH iz naše baze (ne izmišlja informacije).

Solo junior developer, cilj: portfolio-ready proizvod za 4-8 sedmica, $0-5
mjesečno hosting trošak (AI pozivi su pay-as-you-go i jedini varijabilni trošak).

## Stack

- **Web**: Next.js + TypeScript + React + Tailwind CSS
- **API**: ASP.NET Core / C#
- **DB**: PostgreSQL + PostGIS (geospatial upiti — udaljenosti, obližnja mjesta)
  uz ekstenzije `unaccent` i `pg_trgm` za pretragu tolerantnu na dijakritike
- **Cache/Realtime**: Redis / SignalR — NAMJERNO ODLOŽENO za V2, ne dodavati u MVP
- **Background poslovi**: Hangfire — isto, V2 (uvoz podataka radi na zahtjev, vidi dolje)
- **Deployment**: Vercel (web) + Render ili Railway (API) + Supabase ili Neon (Postgres)
- **CI**: GitHub Actions (build + `dotnet test` + lint/typecheck frontenda)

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
  Opciono: komanda/skripta za pred-uvoz liste destinacija.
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
  zapisom preko `ExternalId` nadjačava uvezeni, bez duplikata.
- **Uvezene destinacije i preporuke**: tagovi se izvode iz tipa mjesta, a budžet,
  tipično trajanje i sezona dobijaju podrazumijevane vrijednosti (konfiguracija)
  uz ručnu korekciju. Destinacija bez dovoljno podataka ne učestvuje u preporukama.

## Eksterni provajderi (besplatni za MVP osim AI-ja — ne dodavati plaćene bez pitanja)

| Namjena | Provajder | Napomena |
|---|---|---|
| Mape/rute | Mapbox | Besplatni tier; aktuelne limite provjeriti na mapbox.com/pricing prije oslanjanja |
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

**Rute (planirane):** početna, wizard/preporuke (postojeća ruta), `/explore`
(stranica "Istraži"), `/destinations/[slug]`, `/settings`, `/dashboard`, `/trips` i
`/trips/[id]` (dashboard i trips u sedmici 5-6).

**Navigacija:** jedan gornji navbar ("ostrvo", `app/components/site-header/`) za
sve, bez lijevog sidebara. Gost vidi Kako funkcioniše, Istraži, Prijava, BS/EN i
Kreiraj račun. Prijavljeni korisnik vidi Pregled, Istraži, Preporuke, Putovanja,
Budžet, BS/EN i avatar sa menijem računa (ime, email, Postavke, Odjava); Postavke
idu kroz `getAccountItems()`, ne u glavnu traku. Na mobilnom isti sadržaj ide u
hamburger meni. Moduli koji još ne postoje imaju smisleno prazno stanje.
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
  boja: Neretva žad `#5dc1ac`. Nema bijelih/krem sekcija na novim ekranima;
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
- Tema po ruti ide kroz `isNightRoute()` u `app/lib/navigation.ts`: rutu dodati tamo kad pređe na novi stil (navbar i pozadina `html`-a je prate).
- Navbar "ostrvo" je fiksan; ljepljivi elementi koriste `top: var(--chrome-top)`, koji prati stanje navbara.
- Pregledna mapa na "Istraži" je SVG iz `BIH_PROJECTION` (`app/lib/bih-projection.ts`), bez Mapboxa; Mapbox ostaje za mape destinacija i rute.
- Hero "Istraži": Lukomir (Mujo Hasanovic, Unsplash), obrađen `grade-photo.mjs` (opcije su u skripti); kredit ostaje vidljiv.
- Hero "Preporuke": Vrelo Bune, Blagaj (Mujo Hasanovic, Unsplash). 8 lukova interesovanja su fotografije sa Unsplasha i Wikimedia Commonsa (izvor, autor i licenca u `app/recommendations/interest-photos.ts`). Sve su obrađene `grade-photo.mjs` (opcije su u skripti), a kredit stoji ispod svake.
- Prijava i registracija (`app/components/auth-form.tsx`): Stari most (Yu Siang Teo, Unsplash) u luku pored forme, obrađen `grade-photo.mjs`; polja su pill kao pretraga na "Istraži", a kredit ostaje vidljiv ispod luka.

Ostali ekrani će se prebacivati na novi stil postepeno; dok se to ne desi, ne
miješati stari krem/zeleni stil sa novim unutar istog ekrana.

**Lokalizacija:** aplikacija je dvojezična (BS/EN). Svi korisnički tekstovi idu
kroz i18n rječnik, ne hardkodirani u komponentama. Uvezeni opisi se prikazuju na
jeziku korisnika kad postoje, uz fallback.

## Konvencije koda

- **C# backend**: standardne .NET konvencije — PascalCase za klase/metode,
  camelCase za lokalne varijable, `I` prefiks za interfejse.
- **Repository pattern** za pristup bazi — nikad direktan `DbContext` u
  endpointima ni servisima izvan Infrastructure sloja.
- Svaki novi API endpoint dobija odgovarajući unit test (xUnit) prije nego
  se smatra gotovim. Isto važi za scoring, uvoz podataka i budžet kalkulacije.
- **Next.js/React**: funkcionalne komponente + hooks, TypeScript strict mode
  uključen, nikakav `any` bez eksplicitnog razloga u komentaru.
- Nazivi tabela i entiteta u bazi: `User`, `Trip`, `TripDay`, `ItineraryItem`,
  `Expense`, `Destination`, `Place`, `Accommodation`, `WeatherSnapshot`,
  `SavedPlace`, `ShareLink`, `AiConversation`, `AiMessage`.
- Nove kolone i tabele isključivo kroz **nove** migracije.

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

## Pravila za agenta (Codex)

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