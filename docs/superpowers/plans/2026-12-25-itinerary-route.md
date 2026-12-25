# Itinerar poslije PR 2: ruta, raspored, mapa i program do kraja MVP-a

> **Za izvršavanje:** `superpowers:executing-plans`, zadatak po zadatak. Koraci su `- [ ]`.

## Context

PR 2 (uređivanje dana) je spojen u `main` kao PR #14, CI je prošao. Korisnik sada slaže dan od stvarnih
mjesta, ali ne vidi **kad gdje stiže, koliko putuje i staje li plan u dan**. To je bio razlog za cijeli
itinerar, a donosi ga PR 3 iz odobrenog dizajna.

**Cilj:** dan pokazuje vremena, dionice, kašnjenje i rutu na mapi, na svim širinama ekrana.

**Arhitektura:** API računa rutu dana preko `IRoutingProvider` i ništa ne čuva. Raspored je čista funkcija u
browseru (stavke + dionice → vremena). Lista i mapa čitaju isti rezultat.

**Spec:** `docs/superpowers/specs/2026-12-23-itinerary-design.md` (sekcije 1, 2, 4 i 5).

**Odluka: PR 3 se dijeli na dva**, da se svaki može pregledati i isprobati:

| PR | Grana | Donosi |
|---|---|---|
| **3a** | `feature/itinerary-route` | API rute, živi raspored i dionice u listi, najkraći redoslijed |
| **3b** | `feature/itinerary-map` | Mapa na svim širinama, zaglavlje uz listu, kartica i pribadače |

### Pretpostavke (ispravi ako se ne slažeš)

- **Zaglavlje na desktopu ide u lijevu kolonu, a mapa stoji desno od vrha**, kao u odobrenom prototipu. Luk je
  zato manji nego danas (150-200 px). Mijenja se tek u 3b.
- **Dnevni plafon Mapboxa (3.000) se broji u memoriji API-ja.** Restart ga vraća na nulu, i važi za jednu
  instancu. Prije deploya se može prebaciti u bazu (obrazac: `OverpassRequestGate`).
- **Mapa se učitava tek kad putovanje ima bar jedno mjesto**, a na mobitelu tek kad se otvori. Svako
  učitavanje troši besplatnu kvotu (50.000 mjesečno).

### Prije početka: pregled PR 2 (radiš ti)

Izgled i dodir iz PR 2 nemaju automatsku provjeru. Na mobitelu i tabletu probaj: prevlačenje unutar dana i u
drugi dan, meni stavke, birač, "Poništi". Greške idu u `fix/itinerary-editor` prije 3a, jer 3a mijenja iste fajlove.

## Global Constraints

- Mapbox Product Terms §2.10.1: rute se **ne čuvaju** u bazi, serverskom kešu ni `localStorage`-u i ne izvoze se.
- Uz rutu stoji upozorenje da API ne zamjenjuje znakove na putu (Mapbox ToS) i "© Mapbox © OpenStreetMap".
- API prima samo putovanje i dan, nikad koordinate. Nema novih plaćenih servisa, paketa ni migracija.
- Čisti fajlovi u `web/app/lib/` nemaju runtime importe (testovi ih učitavaju direktno).
- Tekstovi idu kroz `i18n.ts` na BS i EN; `i18n-plural.test.mjs` provjerava iste ključeve.
- Dodir 44 px, `:hover` samo uz `(hover: hover)`, `prefers-reduced-motion`, bez stacking contexta na sekciji dana.
- Test prvo. **Commit i push samo na tvoj zahtjev**; poslije svakog zadatka prolaze provjere za izmijenjeni dio.

## Review Focus

1. **Isto mjesto dvaput** (zaredom, ili ujutro i navečer): dionica od 0 min bez Mapbox poziva; obje pribadače dostupne. → zad. 2, 8
2. **Pun limit ili nedostupan Mapbox:** zračna linija, bez izmišljenih vremena, "Pokušaj ponovo", lista radi. → zad. 2, 3, 5
3. **Dan promijenjen u drugom tabu:** odgovor bez očekivane dionice ne smije pokrenuti beskonačno ponavljanje. → zad. 5
4. **Dan prelazi ponoć:** "00:30 narednog dana", a "Pomjeri na" se ne nudi iza 24:00. → zad. 4
5. **"Nazad" na telefonu** zatvara mapu preko cijelog ekrana, a ne putovanje. → zad. 10

---

# PR 3a: ruta i živi raspored

### Zadatak 1: Provajder vraća dionice

**Fajlovi:** `api/TravelPlanner.Application/DTOs/RouteData.cs`, `Services/GeoDistance.cs` (nov),
`api/TravelPlanner.Infrastructure/Providers/MapboxDirectionsProvider.cs`, `MapboxRequestBudget.cs` (nov),
`Infrastructure/DependencyInjection.cs`, `appsettings.json`; test `MapboxDirectionsProviderTests.cs`,
`MapboxRequestBudgetTests.cs`.

**Daje:** (`IRoutingProvider` zadržava potpis; osim testova ga još niko ne koristi)
```csharp
record RouteLeg(double DistanceMeters, double DurationSeconds, IReadOnlyList<RouteCoordinate> Geometry);
record RouteData(IReadOnlyList<RouteLeg> Legs, IReadOnlyList<double> SnapDistancesMeters); // one per waypoint
enum RouteFailureReason { NotRoutable, Unavailable }
record RouteResult(bool IsSuccess, RouteData? Route, RouteFailureReason? Reason, string? Error);
static double GeoDistance.Meters(RouteCoordinate from, RouteCoordinate to);
sealed class MapboxRequestBudget(TimeProvider clock, IOptions<MapboxOptions> options) { bool TrySpend(); } // singleton
```

- [x] Testovi koji padaju:
  - tri tačke, dvije dionice: svaka ima svoju dužinu, trajanje i geometriju spojenu od koraka, bez ponovljenih tačaka;
  - upit sadrži `steps=true`, `overview=false`, `continue_straight=false` (inače auto ne smije okrenuti na stanici);
  - `waypoints[].distance` se prenosi, a kad ga nema računa se od `location`;
  - `NoRoute`, `NoSegment`, 404 i 422 → `NotRoutable`; timeout, 5xx, 429, neispravan JSON, bez tokena → `Unavailable`;
  - potrošen budžet → `Unavailable` bez HTTP poziva; novi UTC dan ga vraća; 100 paralelnih poziva uz limit 10 daje tačno 10.
- [x] Implementacija. `Mapbox:DailyRequestLimit` = 3000. Budžet troši svaki HTTP poziv, pa kasnije pokriva i AI alat `get_route`.
- [x] `dotnet test api.tests/TravelPlanner.Api.Tests.csproj --filter Mapbox`; u logu provjeriti da nema `access_token`.

### Zadatak 2: Ruta dana (`TripRouteService`)

**Fajlovi:** `Application/Interfaces/ITripRouteService.cs`, `Services/TripRouteService.cs`,
`DTOs/DayRouteResponses.cs`, `Application/DependencyInjection.cs`; test `api.tests/Application/TripRouteServiceTests.cs`,
`api.tests/Fakes/FakeRoutingProvider.cs`.

**Koristi:** `ITripRepository.GetDetailsAsync` (vlasništvo je u upitu), `TripPresentation.Walk/Drive`, `UnknownTripDayException`.

**Daje:**
```csharp
Task<DayRouteResponse?> GetDayRouteAsync(Guid userId, Guid tripId, int dayNumber, CancellationToken ct); // null: trip not found
record DayRouteResponse(int DayNumber, IReadOnlyList<RouteLegResponse> Legs);
record RouteLegResponse(Guid FromPlaceId, Guid ToPlaceId, string? RequestedMode, string TravelMode, bool Available,
    double? DistanceMeters, double? DurationSeconds, double? GapMeters, IReadOnlyList<double[]>? Geometry); // [lng, lat], 5 decimals
```

- [x] Testovi koji padaju:
  - slobodna stavka se preskače, a redoslijed prati `Order`; manje od dva mjesta → prazna lista bez poziva;
  - 1.500 m ide `walk`, preko toga `drive`; izbor korisnika ima prednost i vraća se u `RequestedMode`;
  - `walk, walk, drive, walk` → tri poziva;
  - isto mjesto zaredom → dionica od 0 m i 0 s, bez poziva;
  - jedna grupa padne, ostale su `Available`; `NotRoutable` za grupu od više dionica → pokušaj po dionici;
  - `GapMeters` samo kad je odredište dalje od 300 m od puta;
  - tuđe putovanje → `null`; nepoznat dan → `UnknownTripDayException`.
- [x] Implementacija. Grupe idu paralelno (`Task.WhenAll`), jer je timeout 10 s po pozivu.

### Zadatak 3: Endpoint i limiti

**Fajlovi:** `WebAPI/Endpoints/TripEndpoints.cs` (i komentar "No rate limit"), `Program.cs`, `appsettings.json`,
`.env.example`; test `api.tests/WebAPI/TripEndpointsTests.cs`.

**Daje:** `GET /api/trips/{id}/days/{dayNumber}/route`, policy `trip-route` (`RateLimiting:TripRoutePermitLimit` 30,
`TripRouteWindowSeconds` 60), particija po korisniku.

- [x] Testovi koji padaju: bez prijave 401; tuđe 404 bez koda; nepoznat dan 404 `day-not-found`; odgovor ima
  `Cache-Control: no-store`; uz limit 2 treći zahtjev istog korisnika je 429, a drugi korisnik sa iste adrese dobije 200;
  postojeći test `auth` limita po IP-u i dalje prolazi.
- [x] Implementacija. Redoslijed: `UseAuthentication(); UseRateLimiter(); UseAuthorization();`.
- [x] Svi API testovi, i PostGIS uz `TEST_POSTGIS_CONNECTION`.

### Zadatak 4: Živi raspored (`web/app/lib/day-schedule.ts`)

**Koristi:** novi tipovi `RouteLeg` i `DayRoute` u `api.ts`. Fajl nema runtime importe, pa mu ekran prosljeđuje
`minutesOf` (`item.durationMinutes ?? defaultDuration(item)`) i `kmBetween` (`distanceBetween`) iz `web/app/lib/itinerary.ts`.

**Daje:**
```ts
legKey(fromId, toId, mode: "walk" | "drive" | null): string            // null = automatic
daySchedule(items, legOf: (key: string) => LegAnswer, tools: { minutesOf; kmBetween }): StopTimes[]
type LegAnswer = RouteLeg | "idle" | "pending" | "down";
type StopTimes = { id; number: number | null; minutes; estimated: boolean; arrive: number | null; end: number | null;
  wait: number; late: number; leg: DayLeg | null };
type DayLeg = { key; mode; automatic: "walk" | "drive"; state: "ok" | "idle" | "pending" | "down"; minutes; metres; straightKm; gapMetres };
storedMode(chosen, automatic): "walk" | "drive" | null                  // same as automatic → null
clockOf(minutes): { time: string; nextDay: boolean }
moveTo(arrive): string | null                                           // up to the next 5 min; null from 24:00
```

- [x] Testovi koji padaju (`day-schedule.test.mjs`): početak u 09:00 ili na fiksnom vremenu prve stavke; slobodno i
  kašnjenje; nepoznata dionica skriva vremena do sljedeće fiksne stavke; slobodna stavka između dva mjesta ne prekida
  dionicu; sekunde se zaokružuju na minut naviše, a 0 ostaje 0; `travelMode` sa servera pobjeđuje procjenu klijenta
  (granica 1,5 km); 1470 → `00:30`, `nextDay`; `moveTo(1437)` je `null`.
- [x] Implementacija, pa `npm test`.

### Zadatak 5: Dionice i vremena u listi

> **Poslije pregleda grane:** ruta se traži za sve dane na ekranu, ne samo za dan koji se čita, jer dan na dnu ekrana
> inače ne bi dobio vremena. `watch` zato prima niz dana, a umjesto `use-day-being-read.ts` postoji
> `use-days-on-screen.ts`.

**Fajlovi:** `web/app/lib/day-routes.ts` (nov, sa testom), `web/app/trips/[id]/use-day-being-read.ts` (izdvojeno iz
`day-strip.tsx`), `leg-row.tsx` (nov), `itinerary.tsx`, `itinerary-item.tsx`, `itinerary-icon.tsx`,
`itinerary.module.css`, `trip-view.tsx`, `web/app/trips/trip-api.ts` (`getDayRoute`), `web/app/lib/api.ts`, `i18n.ts`.

**Daje:**
```ts
createDayRoutes(load: (dayNumber, signal) => Promise<TripResult<DayRoute>>): {
  subscribe; getSnapshot; watch(day: { dayNumber; signature } | null): void; retry(dayNumber): void; stop(): void }
legOf(snapshot, dayNumber, key): LegAnswer
ROUTE_DELAY_MS = 600
```
Potpis dana su spojeni ključevi dionica. Dionice se porede po paru mjesta i načinu, **ne po id-u stavke**, jer se id na
ekranu i na serveru razlikuju poslije dodavanja.

- [x] Testovi koji padaju (`day-routes.test.mjs`, lažni `load` i tajmer):
  - dan se traži tek poslije 600 ms; brz prolaz kroz pet dana daje jedan zahtjev;
  - isti potpis se ne traži ponovo; promjena trajanja ili napomene ne traži rutu;
  - stare dionice ostaju dok nova ruta ne stigne; zakasnio odgovor za stari potpis se odbacuje;
  - greška → `down` i čeka `retry`; odgovor bez očekivane dionice → `down`, bez novog zahtjeva;
  - `watch(null)` (stavka u ruci ili `snapshot.saving`) ne šalje ništa i ne briše prikazano.
- [x] Implementacija. Rezultat živi samo u memoriji otvorene stranice. `session` ide na `onSessionExpired`.
- [x] Ekran:
  - kolona sa vremenom dolaska lijevo od linije; u uskoj listi (do 480 px) 52 px;
  - `LegRow` iznad stavke: "7 min pješke, 450 m", "Računam put…" ili "1,2 km zračnom linijom", "Još 400 m od puta do
    mjesta"; visina rijeke `min(108, 46 + min × 1.3)`;
  - dvije uvijek vidljive ikone, pješke i autom (`aria-pressed`): `sync.edit(id, { ...detailsOf(item), travelMode })`, pa `sync.release()`;
  - "Slobodno 40 min" od 5 min naviše; "Stižeš 15 min kasnije" sa ikonom i dugmetom "Pomjeri na 12:45";
  - naslov dana: "Gotovo oko 17:12", ukupno vrijeme puta, ili "Kraj dana još nije poznat";
  - ispod dana sa rutom: "Vremena puta su procjena. Prati znakove i uslove na putu." i "© Mapbox © OpenStreetMap" sa linkovima;
  - dok je stavka u ruci, vremena prate novi redoslijed, a dionica te stavke je nevidljiva i zadržava visinu.
- [x] `npm run lint; npm run typecheck; npm test; npm run build`.

### Zadatak 6: Najkraći redoslijed

**Fajlovi:** `web/app/lib/shortest-order.ts` i test, `itinerary-sync.ts` i test, `order-offer.tsx` (nov),
`itinerary.tsx`, `itinerary-notice.tsx`, `i18n.ts`, `itinerary.module.css`.

**Daje:**
```ts
shortestOrder(items, kmBetween): { itemIds: string[]; before: Travel; after: Travel } | null   // Travel = { walkKm; driveKm; effort }
// itinerary-sync.ts
ItineraryChange |= { kind: "order"; dayNumber; itemIds }            // PUT /days/{n}/order, body { itemIds }
ItineraryUndo   |= { id; kind: "order"; fromDay; dayNumber }
sync.reorder(dayNumber, itemIds): void;  sync.undo(id): ItineraryUndo | null   // it returned the item before
```

- [x] Testovi koji padaju:
  - isto rješenje kao gruba sila za 200 nasumičnih dana do 7 mjesta (generator sa fiksnim sjemenom);
  - prva, fiksne i slobodne stavke ostaju na mjestu; trud je 15,6 po km hoda i 1,3 po km vožnje + 2; manje od dvije
    pomične stavke ili dobitak ispod 1 → `null`; 15 stavki ispod 200 ms;
  - sync: `order` se odmah vidi, šalje serverske id-eve i kad je stavka tek dodana, izostavlja stavku koja nije uspjela
    da se doda, a "Poništi" vraća stari redoslijed; `stale-itinerary` učitava putovanje ponovo.
- [x] Implementacija: dinamičko programiranje nad podskupovima sa `Float64Array` (verzija sa cijelim putanjama je bila 30 puta sporija).
- [x] Ekran: dugme "Najkraći redoslijed" samo kad postoji bolji; pregled "Pješke 3,1 km → 1,8 km" i novi poredak; "Mjereno
  zračnom linijom. Prvo mjesto i fiksna vremena ostaju gdje jesu."; Primijeni / Odustani; svaka izmjena dana zatvara ponudu.
- [x] Dokumenti: ovaj plan u `docs/superpowers/plans/2026-12-25-itinerary-route.md`, `ROADMAP.md` (podjela 3a/3b),
  `AGENTS.md` ("Putovanja": rute, limiti, ključ dionice). Sve provjere, pa pregled korisnika.

---

# PR 3b: mapa

### Zadatak 7: Raspored ekrana

**Fajlovi:** `web/app/lib/trip-map.ts` i test, `trip-view.tsx`, `itinerary.tsx`, `day-strip.tsx`, `itinerary.module.css`,
`trip.module.css`, `page.tsx` (javni token kao u `destinations/[slug]/page.tsx`, samo ako počinje sa `pk.`).

**Daje:** `mapLayout(width, height): "side" | "dock" | "low" | "full"`; `Itinerary` prima `intro: ReactNode` i `mapToken: string | null`.

- [ ] Test koji pada: 960×430 i 1280×800 `side`; 768×1024 `dock`; 844×390 `low`; 390×844 i 800×600 `full`.
- [ ] Od 960 px mreža `minmax(0, 1fr) minmax(0, 1.02fr)`: zaglavlje, vodoravna traka dana i lista lijevo, ljepljiva mapa
  desno. Uspravna traka dana od 220 px nestaje.
- [ ] Mapa je jedan element **izvan `.days`** (`container` bi mu promijenio `position: fixed`), a okretanje je premješta CSS-om.
- [ ] Usidrena mapa: 32% visine (280-380 px), sklanja se (`transform`) dok se stavka prevlači, može se sakriti. Poruke i
  `scroll-margin` ostaju iznad nje i iznad dugmeta "Mapa".

### Zadatak 8: Pravila mape (`web/app/lib/trip-map.ts`)

**Daje:**
```ts
groupPins(points: { id; number; x; y; latitude; longitude }[], gap = 34): PinGroup[]   // PinGroup = { ids; label; x; y; samePlace }
nextInGroup(group, focusId): string
focusPoints(stops, focusId): MapStop[]     // the stop and its neighbours within 2.5 km
routeFeatures(legs): FeatureCollection     // kind: walk | drive | straight
MAP_INSETS: Record<MapLayout, { top; right; bottom; left }>
```
Margine iz prototipa (gore/dole/sa strane): side 76/168/60, dock 66/30/48, full 150/190/56, low 84/26/48.

- [ ] Testovi koji padaju: "1, 3, 4" kad su blizu, odvojeno kad nisu; više od tri broja → "1, 2, 3 +2"; isto mjesto
  dvaput → `samePlace`, a `nextInGroup` ide kroz oba; fokus uzima samo bliske susjede; nepoznata dionica je `straight` od mjesta do mjesta.

### Zadatak 9: Mapbox komponenta

**Fajlovi:** `web/app/trips/[id]/trip-map.tsx`, `trip-map.module.css`.

**Koristi (bez izmjena) iz `web/app/destinations/[slug]/`:** `MAP_STYLES`, `MAP_BASEMAP`, `getMapRecovery`, `mapHttpStatus`,
`formatCountdown` (`map-recovery.ts`); `MAP_COLORS`, `observeMapSize`, `mapAnimationDuration` (`map-presentation.ts`);
obrazac učitavanja i zastoja iz `destination-map.tsx`.

- [ ] Lijeni `import("mapbox-gl")`, noćni stil, bez rotacije i nagiba; `line-emissive-strength: 1`, da linija svijetli noću.
- [ ] Autom puna žad linija, pješke tačkasta, nepoznato isprekidana siva. Pribadače su HTML dugmad istog oblika kao broj u listi.
- [ ] Točak skrola stranicu, a zumira uz Ctrl/⌘ ili štipanje: `map.on("wheel")` + `event.preventDefault()` bez tih tipki.
  Jedan prst pomjera, dva zumiraju; `cooperativeGestures` se ne koristi (provjereno u izvoru verzije 3.31.0).
- [ ] Kamera se pomjera samo na promjenu dana (poslije 220 ms), fokusa, rasporeda ili mjesta, nikad na osvježen podatak.
- [ ] Bez tokena, bez WebGL-a, 429 i zastoj: miran tekst i "Pokušaj ponovo" u okviru mape. Bez mjesta: obris BiH i
  "Ruta se pojavi kad dodaš mjesta u dan 1."

### Zadatak 10: Kartica, veza sa listom i mobitel

**Fajlovi:** `map-panel.tsx` (nov: alati, kartica, okvir), `web/app/lib/back-entry.ts` i test, `itinerary-item.tsx`,
`item-menu.tsx`, `itinerary.tsx`, `i18n.ts`.

**Daje:** `createBackEntry(history, events, onClose): { open(): void; close(): void; dispose(): void }`

- [ ] Test koji pada: `open` dodaje jedan unos u istoriju; "nazad" zatvara bez drugog `back()`; zatvaranje dugmetom zove
  `back()` jednom; napuštanje stranice ne ostavlja slušaoca.
- [ ] Kartica: prvo cijeli dan ("12 km, 1 h 5 min puta"), pa `‹ ›` kroz mjesta sa vremenom; legenda, upozorenje, "Cijeli dan", zum.
- [ ] Broj stavke postaje dugme i pokazuje mjesto na mapi; naziv i dalje samo otvara uređivanje. Meni dobija "Pokaži na mapi"
  (`ROOM` 380 → 424). Izbor na mapi dovodi stavku u vidno polje liste. Hover se dijeli.
- [ ] Ispod 600 px i na položenom telefonu: dugme "Mapa" otvara mapu preko cijelog ekrana (`lockPageScroll`, `inert` na
  listi, Esc, "nazad"), a zatvaranje vraća fokus i stavku.
- [ ] Dokumenti: `AGENTS.md` ("Frontend i dizajn", "Putovanja"), `ROADMAP.md`. Sve provjere, pa pregled korisnika.

---

# Program poslije mape

Svaka stavka dobija svoj kratki plan kad dođe na red. **Jedina promjena u odnosu na `ROADMAP.md`:** probni deploy ide prije
AI-ja, a ne na kraj, jer se tek tada vide proxy, CORS, HTTPS i pravi telefon.

| # | Cjelina | Donosi | Na šta paziti |
|---|---|---|---|
| 1 | **PR 4** `feature/itinerary-day-light` | Traka sunca, prognoza, oznaka "sada", "Dodaj u dan" sa stranice destinacije | `/api/weather` ima 10/min po IP-u: jedan poziv po destinaciji; iza 16 dana je mjesečni prosjek i tako se zove. Dva istovremena `POST /destinations` danas daju 500 (PK `TripDestination`) |
| 2 | **Budžet** | `Expense` CRUD, zbir po kategorijama, KM uz EUR po 1,95583 | `Expense.Id` traži `ValueGeneratedNever()`; `decimal`; vlasništvo u upitu; limit broja troškova |
| 3 | **Probni deploy** | Vercel, Render ili Railway, Supabase ili Neon | `ForwardedHeaders` prije rate limita, CORS, CSP (Mapbox, Wikimedia, Unsplash), javni token vezan za domen, **poseban serverski token** (ograničen po URL-u vraća 403), brojač Mapboxa |
| 4 | **Smještaj** | Nova migracija, `IHotelProvider`, JSON seeder, prikaz na destinaciji i mapi | Cijena je okvirna i ima datum provjere; smještaj kao početak dana u rasporedu |
| 5 | **Dashboard i dijeljenje** | `/dashboard`, pretraga s datumima (`TripForm`), link samo za čitanje | Token od najmanje 128 bita, u bazi samo hash; anonimni endpoint dobija limit, ne vraća email i ne zove Mapbox |
| 6 | **AI asistent** | `IAiProvider`, alati, razgovor, prijedlog pa odobrenje | Alati idu kroz `ITripService`; limit po korisniku i dnevni plafon troška; tekst iz baze je podatak, ne instrukcija |
| 7 | **Završetak** | E2E, prolaz kroz sve ekrane, README, screenshotovi, video | Playwright ovdje ne radi lokalno, pa E2E ide u CI |

**Tvoj dio, može paralelno:** 20-40 smještaja sa cijenom i datumom provjere (treba prije tačke 4), ručna mjesta za kurirane
destinacije, nalozi za hosting (prije tačke 3), izbor AI provajdera i mjesečna granica troška (prije tačke 6).

---

# Provjera

**Automatski, prije svakog "gotovo":** `dotnet test api.tests/TravelPlanner.Api.Tests.csproj` (i sa
`TEST_POSTGIS_CONNECTION`, da se ništa ne preskoči); iz `web/`: `npm run lint`, `npm run typecheck`, `npm test`,
`npm run build`. Polazno stanje iz PR 2: 495 API i 270 web testova. Ruta se jednom provjeri pravim Mapbox pozivom na dan sa hodanjem i vožnjom.

**Izgled i dodir potvrđuješ ti** (browser provjere ovdje nisu moguće):

| Gdje | Šta |
|---|---|
| Desktop | Vremena se mijenjaju kad promijeniš trajanje; pješke/autom; točak skrola stranicu, a Ctrl + točak zumira mapu |
| Tablet uspravno | Mapa dole, skloni se pri prevlačenju, sakrij i vrati, okreni uređaj usred rada |
| Mobitel | "Mapa", štipanje, `‹ ›`, "nazad" zatvara mapu, položen telefon |
| Spor internet | "Računam put…", brza promjena redoslijeda, isključen internet pa "Pokušaj ponovo" |

# Nije u planu

Izvoz u kalendar, čuvanje ruta, radno vrijeme mjesta, rute preko granice, animirano crtanje rute i satelit na mapi putovanja.
`.serena/` ostaje van commita.
