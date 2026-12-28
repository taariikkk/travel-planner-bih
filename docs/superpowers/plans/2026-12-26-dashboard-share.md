# Pregled (dashboard) i dijeljenje: plan izvođenja

> **Za izvršavanje:** `superpowers:executing-plans`, zadatak po zadatak, u jednoj sesiji. Koraci su `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-26-dashboard-share-design.md` (odluke, most, izgled, stanja, API). Izgled i kretanje
pokazuje prototip iz speca; njegov kod se ne prenosi.

**Cilj:** jedna stranica na kojoj korisnik započne putovanje, vidi šta fali i riješi to na licu mjesta, i link kojim ga podijeli.

**Arhitektura:** `GET /api/dashboard` slaže postojeće servise (budžeti, putovanja) i sačuvana mjesta u jedan odgovor. Web ima
čistu geometriju mosta i pravila pregleda u `app/lib`, a komponenta mosta služi i pregledu i podijeljenoj stranici. Dijeljenje je
novi entitet sa svojim repozitorijem i anonimnim čitanjem po tokenu.

**Stack:** ASP.NET Core, EF Core 10, PostGIS; Next 16, React 19, CSS Modules, `motion`. Bez novih paketa.

**Grane:** `feature/dashboard-api` (Task 1-3), `feature/dashboard-bridge` (4-8), `feature/dashboard-search` (9-11),
`feature/dashboard-saved` (12-13), `feature/share-link` (14-17). Svaka kreće kad je prethodna spojena.

**Izgled je potvrđen (26.12.2026, drugi krug prototipa).** Nazivi fajlova ispod su prijedlog, a spec ima prednost.

## Global Constraints

- Test prvo. Commit i push samo na zahtjev korisnika. Browser provjere nisu moguće: izgled potvrđuje korisnik.
- `DbContext` samo u Infrastructure. Vlasništvo je u upitu, tuđi resurs je 404. Postojeće migracije se ne mijenjaju.
- Anonimni endpoint ima rate limit i ograničen ulaz. Token se ne loguje, a odgovori sa ličnim podacima su `no-store`.
- Novac je `decimal` u KM i sabira ga server.
- Bez Mapboxa, novih paketa i novih fontova. Svaka fotografija ima vidljiv kredit.
- Tekstovi idu kroz `i18n.ts` na BS i EN, bez rodnih oblika. "Tok" stil, dodir 44 px, `prefers-reduced-motion`.

## Review Focus

1. **Putovanje obrisano ili skraćeno u drugom tabu** dok je pregled otvoren: sljedeće putovanje ili manje lukova, uz poruku, bez
   greške. → Task 2, 7
2. **Ponoć i vremenska zona:** dan polaska, zadnji dan i korisnik van BiH računaju se po Sarajevu. → Task 2, 5
3. **Izgubljen odgovor pri upisu troška ili mjesta:** jedan trošak, jedna stavka. → Task 8, 13
4. **Putovanje od 1 i od 30 dana, i ekran od 360 px:** ništa se ne preklapa, izabrani dan je na ekranu. → Task 4, 6
5. **Brzo prelaženje preko dana i putovanja:** kasna fotografija, vrijeme ili putovanje ne zamijene novije. → Task 7
6. **Podijeljeno putovanje poslije isključivanja linka i sa napomenama:** odmah 404, a napomena nije u odgovoru. → Task 15

## PR 1: API pregleda (`feature/dashboard-api`)

### Task 1: Sačuvano mjesto zna svoju destinaciju

**Files:** Modify `SavedPlaceResponse.cs`, `ISavedPlaceRepository.cs`, `SavedPlaceRepository.cs`, `SavedPlaceEndpoints.cs`;
Create `api.tests/Fakes/InMemorySavedPlaceRepository.cs` (izdvojen iz `SavedPlaceEndpointsTests.cs`);
Test `SavedPlaceRepositoryTests.cs` (`[PostgisFact]`), `SavedPlaceEndpointsTests.cs`.

**Interfaces:**
- `SavedPlaceResponse(Guid Id, Guid? DestinationId, Guid? PlaceId, DateTimeOffset CreatedAt, TripPlaceResponse? Place = null, TripDestinationResponse? Destination = null)`
- `ISavedPlaceRepository.ListForUserAsync(Guid userId, CancellationToken) : Task<IReadOnlyList<SavedPlaceResponse>>`, najnovija prva

- [x] Testovi koji padaju: mjesto povezano sa dvije destinacije dobija bližu; `IsDestination = false` samo kad druge nema; mjesto
  bez destinacije ima `null`; sačuvana destinacija opisuje sebe; fotografija bez punog kredita je `null` zajedno sa kreditom;
  redoslijed od najnovijeg; `GET /api/saved-places` vraća `destination`.
- [x] Implementacija: jedan SQL sa `ST_Distance` nad `geography`.

### Task 2: Servis i endpoint

**Files:** Create `DashboardResponse.cs`, `IDashboardService.cs`, `DashboardService.cs`, `LocalDates.cs`, `DashboardEndpoints.cs`;
Modify `WeatherService.cs`, `Application/DependencyInjection.cs`, `Program.cs`;
Test `DashboardServiceTests.cs`, `DashboardEndpointsTests.cs`.

**Interfaces:**
- `DashboardResponse(DateOnly Today, TripDetailsResponse? Trip, int? DaysUntilStart, int? CurrentDay, DashboardTotalsResponse Totals, IReadOnlyList<TripBudgetSummaryResponse> Trips, IReadOnlyList<SavedPlaceResponse> Saved)`
- `DashboardTotalsResponse(decimal SpentKm, decimal PlannedKm)`
- `IDashboardService.GetAsync(Guid userId, CancellationToken) : Task<DashboardResponse>`
- `LocalDates.DateIn(this DateTimeOffset moment, string timeZoneId) : DateOnly`, i `LocalDates.Sarajevo`

- [x] Testovi servisa koji padaju: u toku ima prednost nad nadolazećim; najbliže nadolazeće; zadnje mijenjano bez datuma; samo
  prošla i bez putovanja daju `null`; dan polaska je `currentDay` 1, zadnji dan je `dayCount`, dan poslije je prošlo; 23:30 UTC
  je u Sarajevu sutra, zimi i ljeti; putovanje obrisano između dva upita zamijeni sljedeće; zbir plana i potrošenog.
- [x] Testovi endpointa koji padaju: 401, `no-store`, ništa tuđe, oblik JSON-a, prazan nalog.
- [x] Implementacija. `WeatherServiceTests` prolaze bez izmjene.

### Task 3: Provjera i dokumentacija

- [x] `dotnet test` uz `TEST_POSTGIS_CONNECTION`, bez preskočenih; API pokrenut nad testnom bazom i pozvan stvarnim zahtjevom.
- [x] `ROADMAP.md`, `AGENTS.md`. `README.md` se mijenja tek uz ekran.

## PR 2: most i pregled (`feature/dashboard-bridge`)

### Task 4: Geometrija mosta

**Files:** Create `web/app/lib/day-bridge.ts`, `day-bridge.test.mjs`.

**Interfaces:** `bridgeLayout({ width, days, compact }) : BridgeLayout`, `archLine`, `ringLine`, `wallPath`, `deckLine`, `keystone`,
`ringStones` (sve `(layout, column)`), `waterLevel(layout, share)`, `travellerX(layout, traveller)`, `dayAt(layout, x)`.

- [x] Testovi koji padaju: 1, 4, 14 i 30 dana na 1240, 720 i 328 px (zbir raspona, granice iz speca, na računaru bez skrola);
  stubova sa prozorom je za jedan manje nego dana; plan na 52 % otvora; voda na 115 % ispod tjemena; neparan broj klinova; svjetlo
  prije puta uvijek lijevo od mosta i bliže što je manje dana, a na putu nad današnjim lukom; širina 0 ne daje `NaN`.
- [x] Implementacija.

### Task 5: Pravila pregleda

**Files:** Create `web/app/lib/dashboard.ts`, `dashboard.test.mjs`; Modify `lib/api.ts` (`Dashboard`, `SavedPlace.destination`),
`trips/trip-api.ts` (`getDashboard(token, signal?)`), `lib/i18n.ts` (`text.*.dashboard`).

**Interfaces:** `greetingAt(hour)`, `firstName(displayName)`, `tripTiming(trip, today)`, `bridgeDays(trip, today)`,
`readings(trip, money, today)`, `nextStop(day, minutes)`, `photoOfDay(trip, dayNumber)`, `tripTabs(trips, today)`.

- [x] Testovi koji padaju: pozdrav u 3:59, 4, 11 i 18 h; "sutra", "za 13 dana", "za 3 mjeseca"; prvi i zadnji dan; prošli dani;
  očitanja sa i bez onoga što fali, u toku samo od danas; jedan dan nema noći; sljedeća stavka sa fiksnim vremenom i mjestom;
  fotografija najbliže destinacije sa kreditom; jezičci bez prošlih, redom iz `groupTrips`; množina na BS i EN.
- [x] Implementacija.

### Task 6: Komponenta mosta

**Files:** Create `web/app/components/trips/day-bridge.tsx`, `day-bridge.module.css`, `lib/day-bridge-style.test.mjs`.

**Interfaces:** `<DayBridge days selected onSelect? money? traveller? layer? panelId label />`; bez `onSelect` je samo slika.

- [x] Test stila koji pada: crtež je `aria-hidden`; natpis i luk imaju istu kolonu; postoje pravila za `prefers-reduced-motion`; ništa
  ne animira širinu i visinu.
- [x] Crtež (tijelo dvaput, voda, prozori, svjetlo), `tablist` sa strelicama, Home i End, vuča i skrol na telefonu.
- [x] Izranjanje, svjetlo izabranog dana, zidanje luka, voda, promjena putovanja, svjetiljka; sve odmah uz smanjeno kretanje.

### Task 7: Stranica

**Files:** Create `web/app/dashboard/{dashboard-view,trip-scene,day-scene,trip-readings,saved-feature}.tsx`, `web/app/lib/day-sky.ts`, `day-sky.test.mjs`, `dashboard.module.css`; Modify
`dashboard/page.tsx`, `lib/navigation.ts`, `lib/auth-return-to.ts`; Delete `components/empty-state-page.tsx`,
`section-page.module.css`, `text.*.pages`.

- [x] Testovi koji padaju: `/dashboard` je noćna ruta; `DEFAULT_RETURN_TO` je `/dashboard`, a gost sa Preporuka se vraća na njih.
- [x] Učitavanje, greška, istekla prijava, sva stanja iz speca; tiho osvježavanje po povratku u tab i promjeni datuma.
- [x] Promjena putovanja (`getTrip`), kasni odgovori se odbacuju; vrijeme samo za dan na kojem se stane (`useDayLight`).
- [x] Nebo dana, testovi koji padaju: šest slojeva u svaki sat i bez skoka između njih; sati stavki rastu i kad vremena fale ili nisu redom;
  dan bez datuma; prazan dan; 1 i 15 stavki; sunce ispod horizonta noću. Izlazak i zalazak daje postojeći `sunTimes`.
- [x] Nebo dana (`day-scene.tsx`), tri luka (`trip-readings.tsx`) i fotografija kroz luk (`saved-feature.tsx`), i bez kretanja.
- [x] Privremeni jsdom test van repoa: tokovi iz prototipa nad stvarnom stranicom.

### Task 8: Radnje na licu mjesta

**Files:** Create `web/app/components/trips/trip-edit-dialog.tsx` (izdvojen iz `trip-view.tsx`); Modify `trips/[id]/trip-view.tsx`,
`dashboard/trip-scene.tsx`, `trip-readings.tsx`, `day-scene.tsx`.

- [x] Trošak (`ExpenseForm`, `expenseAdder`), plan (`PlanForm`), smještaj (`StayPicker`), datumi (`TripEditDialog`). Neuspjeh ostavi
  dijalog otvoren, a trošak se ne upiše dvaput. Poslije izmjene se pregled tiho ponovo učita.

## PR 3: pretraga i novi korisnik (`feature/dashboard-search`)

### Task 9: Kalendar

**Files:** Create `web/app/lib/calendar.ts`, `calendar.test.mjs`, `components/trips/range-calendar.tsx`, `range-calendar.module.css`.

**Interfaces:** `monthGrid(year, month)`, `pickDay(range, date)`, `moveDay(date, key)`, `busyDates(trips)`; `<RangeCalendar value busy
today onChange onDone />`, gdje je `value` `{ start, end } | { dayCount } | null`.

- [x] Testovi koji padaju: sedmica od ponedjeljka; prestupna godina i prelaz godine; najviše 30 dana; klik prije početka kreće
  ispočetka; prošli dani i više od 5 godina unaprijed se ne biraju; strelice, PageUp i PageDown.
- [x] Implementacija, sa malim mostom i "Još ne znam datume".

### Task 10: Pretraga

**Files:** Create `web/app/components/trips/use-destination-search.ts` (izdvojen iz `destination-picker.tsx`), `components/bih-locator.tsx`,
`dashboard/trip-search.tsx`; Modify `destination-picker.tsx`, `lib/trips.ts` (`draftFromSearch(destination, value) : TripFormState`).

- [x] Testovi koji padaju: `draftFromSearch` sa datumima i bez njih; naziv duži od 100 znakova.
- [x] Polje, prijedlozi (sačuvane destinacije, pa pretraga), kalendar kao oblačić ili list odozdo, `TripForm`, pa `/trips/{id}`.

### Task 11: Prikaz za novog korisnika

**Files:** Create `web/app/dashboard/first-trip.tsx`.

- [x] Karta: `GET /api/search` bez upita, destinacije sa `source === "manual"`; pribadače su dugmad. Isprekidan most prati datume.
- [x] Neuspjela pretraga ostavlja kartu praznom, a polje radi.

## PR 4: sačuvana mjesta (`feature/dashboard-saved`)

### Task 12: Zajednički "Dodaj u dan" i "Dodaj u plan"

**Files:** Create `web/app/components/trips/{trip-chooser,add-to-day,add-to-plan}.tsx`; Modify istoimeni fajlovi u
`destinations/[slug]/` i `add-stay-cost.tsx`.

**Interfaces:** opšti dio prima `returnTo: string` i `initial: TripFormState` umjesto `PlannedDestination`.

- [x] `add-to-plan.test.mjs` prolazi bez izmjene; stranica destinacije radi isto.

### Task 13: Sekcija i prijedlozi

**Files:** Create `web/app/dashboard/saved-section.tsx`; Modify `day-scene.tsx`, `lib/dashboard.ts`
(`suggestionsFor(trip, dayNumber, saved) : Suggestion[]`).

- [x] Testovi koji padaju: najviše tri, do 60 km, najbliže prvo, bez onih koja su već u planu, dan bez poznatog mjesta.
- [x] Lista, karta, uklanjanje uz "Poništi", dodavanje u prazan dan sa ključnim kamenom. Jedan klik je jedna stavka i kad se odgovor
  izgubi: prvo se učita putovanje, pa tek onda šalje ponovo.

## PR 5: dijeljenje (`feature/share-link`)

### Task 14: Entitet i migracija `AddShareLink`

**Files:** Create `Domain/Entities/ShareLink.cs`; Modify `ApplicationDbContext.cs`; Test `ShareLinkTests.cs`,
`ApplicationDbContextModelTests.cs`.

- [x] Testovi koji padaju: token 22 znaka base64url i različit svaki put; dozvole `read` i `edit`; oba jedinstvena indeksa, kaskada, check.
- [x] Implementacija; `Up` i `Down` na `travelplanner_test`.

### Task 15: API

**Files:** Create `IShareService.cs`, `ShareService.cs`, `IShareLinkRepository.cs`, `ShareLinkRepository.cs`, `ShareResponses.cs`,
`ShareEndpoints.cs`; Modify `Program.cs`, `appsettings.json` (`SharedTripPermitLimit` 60, `SharedTripWindowSeconds` 60).

- [x] Testovi koji padaju: vlasništvo; ponovljen i istovremen `PUT` daju isti link; `DELETE` pa stari token je 404; neispravan token ne
  ide u bazu; 429; odgovor nema napomena, budžeta, imena ni id-eva; token nije u logovima; brisanje putovanja.
- [x] Implementacija.

### Task 16: Dijalog "Podijeli"

**Files:** Create `web/app/components/trips/share-dialog.tsx`; Modify `dashboard/trip-scene.tsx`, `trips/[id]/trip-view.tsx`, `trip-api.ts`.

- [x] Link se pravi tek kad korisnik otvori dijalog i potvrdi; kopiranje sa potvrdom; isključivanje uz potvrdu.

### Task 17: Stranica `/share/[token]`

**Files:** Create `web/app/share/[token]/page.tsx`, `shared-trip.tsx`, `share.module.css`; Modify `lib/navigation.ts`.

- [x] Testovi koji padaju: noćna ruta; `noindex` i `no-referrer`.
- [x] Most bez vode, dani, "Navigacija", izvori, "Napravi svoj plan"; 404 kaže da link više ne radi.

Svaki PR na kraju pokreće provjere iz `AGENTS.md`, označi stavke ovdje i u `ROADMAP.md`, i dopuni `AGENTS.md` i `README.md`.
