# Travel Planner BiH — AGENTS.md

> **Bez provjera u browseru.** Chrome ekstenzija i Playwright MCP nisu dostupni.
> Ispravnost se dokazuje testovima, lintom, typecheckom i buildom (vidi
> "Komande i provjera"); ako vizuelna provjera nije urađena, to se kaže eksplicitno.

Ovaj fajl je zajednički izvor istine za sve AI coding agente: Claude Code ga
učitava preko `CLAUDE.md` (koji dodaje samo pravila specifična za Claude), a
Codex i ostali ga čitaju direktno. Sadrži trajni kontekst projekta: arhitekturu,
konvencije i pravila. Ne mijenjati bez razloga; istorija odluka ide u README.

Kad se ovaj fajl razilazi sa originalnom specifikacijom (`Travel_Planner_BiH.docx`,
van repoa) ili sa starim briefom za dizajn (`frontend.md`, takođe van repoa; nije
`docs/agents/frontend.md`), **ovaj fajl ima prednost**: specifikacija je
polazna tačka, a odluke donesene kasnije (API-first podaci, jedan navbar bez
sidebara, tamni "Tok" dizajn umjesto krem palete) su zapisane ovdje.

## Detaljna pravila po oblasti

Ovaj fajl nosi ono što treba skoro svakom zadatku. Detalji su u `docs/agents/` i imaju **istu težinu**. Prije rada na nekoj
oblasti obavezno pročitati njen fajl (za ekran i `frontend.md` i fajl te oblasti), a nova pravila oblasti upisivati tamo.

| Radiš na | Pročitaj prvo |
|---|---|
| Uvoz, seed fajlovi, destinacije, mjesta, smještaj, pretraga | `docs/agents/data.md` |
| Bilo koji ekran, stil, animacija, fotografija, prevod | `docs/agents/frontend.md` |
| Putovanja, itinerer, noći, rute, mapa itinerera | `docs/agents/trips.md` |
| Troškovi, plan budžeta, prikaz iznosa | `docs/agents/budget.md` |
| `/dashboard`, sačuvana mjesta, `/share/[token]` | `docs/agents/dashboard-sharing.md` |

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

Detalji (izvori po podatku, seed fajlovi, uvoz, klase, regije): `docs/agents/data.md`. Uvijek važi:

- Sadržaj o destinacijama se **ne piše u kod**: ide u bazu kroz uvoz iz API-ja ili kroz seed (`Source = manual`).
- **Ručna vrijednost uvijek ima prednost nad uvezenom.** Ponovni uvoz nikad ne briše ni ne prepisuje ručno unesena polja.
- Svaki uvezeni zapis čuva `Source`, `ExternalId`, `ImportedAt` i podatke za atribuciju. **Atribucija je obavezna** u UI-ju
  gdje god se prikazuje Wikipedia tekst ili slika.
- **Wikimedia API pozivi moraju slati opisan `User-Agent`** i poštovati rate limit.
- **Mapbox rezultate ne pohranjivati** (ni geocoding ni rute). Nominatim se ne koristi za autocomplete.
- Slike smještaja su samo sa Commonsa ili uz izričitu dozvolu objekta, nikad sa Bookinga ili stranica hotela.
- Wikidata Q-id se provjerava na wikidata.org prije commita.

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

Rute, navigacija, dizajn sistem "Tok" i opis svakog ekrana: `docs/agents/frontend.md`. Uvijek važi:

- Novi ekrani prate "Tok" (referenca je početna stranica) i koriste tokene sa `:root` u `globals.css`. Stari krem/zeleni stil
  se ne miješa sa novim unutar istog ekrana.
- Obavezno poštovati `prefers-reduced-motion`. Fotografski krediti moraju ostati vidljivi. Ne generisati izmišljena mjesta
  niti ih predstavljati kao BiH.
- Aplikacija je dvojezična (BS/EN): svi korisnički tekstovi idu kroz i18n rječnik, ne u komponente.
- Chrome i Edge nemaju bosanska pravila za `Intl`, a Node ih ima, pa testovi to ne pokažu: koristiti `joinNames()`,
  `numberFormat()` i nazive mjeseci iz rječnika.

## Konvencije koda

- **Repository pattern** za pristup bazi — nikad direktan `DbContext` u
  endpointima ni servisima izvan Infrastructure sloja.
- Svaki novi API endpoint dobija odgovarajući unit test (xUnit) prije nego
  se smatra gotovim. Isto važi za scoring, uvoz podataka i budžet kalkulacije.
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

Pravila putovanja, itinerera, noći, ruta i mape: `docs/agents/trips.md`. Uvijek važi:

- Pravila žive u entitetu `Trip`. AI alati idu kroz `ITripService`, ne direktno kroz repozitorij.
- Svaka izmjena plana u browseru ide kroz `createItinerarySync`, ne direktno na API.
- Rute se **ne čuvaju** (baza, serverski keš, `localStorage`) i ne izvoze se.

## Budžet

Pravila budžeta i dizajna "Broj": `docs/agents/budget.md`. Uvijek važi:

- Novac je `decimal` u KM, bez treće decimale. EUR se samo prikazuje i nikad se ne upisuje.
- Pravila žive u entitetima. AI alat `add_expense` ide kroz `IBudgetService`. Klijent ne sabira novac, osim jednog dana i svih putovanja zajedno (`sumKm`).

## Pregled (dashboard) i dijeljenje

Pravila Pregleda i stranice `/share/[token]`: `docs/agents/dashboard-sharing.md`. Uvijek važi:

- **Token za dijeljenje je cijela dozvola**: ne loguje se, a nivo logovanja za `Microsoft.AspNetCore` ostaje `Warning`, jer
  `Information` ispisuje putanje, pa i token.
- `SharedTripResponse` je zaseban DTO. Novo polje se dodaje tek ako ga smije vidjeti bilo ko.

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
- `web/app/lib/budget-digits.ts` — obrisi cifara, generiše `web/scripts/build-budget-digits.mjs` (font i naredba su u skripti).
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
