# Plan: Trip CRUD (Sedmica 5-6)

## Context

Sedmica 5-6 počinje sekcijom "Trip CRUD" iz `ROADMAP.md`. Entiteti `Trip`, `TripDay`,
`ItineraryItem` i `Expense` postoje od prve migracije, ali nijedan kod ih ne koristi: nema
endpointa, a stranica `/trips` je prazno stanje. "Dodaj u plan" na stranici destinacije je
onemogućeno dugme sa oznakom "uskoro".

Cilj: korisnik sa stranice destinacije u dva klika dođe do svog putovanja i dalje ga puni
(itinerer, budžet i AI dolaze poslije). Ovo je temelj za ostatak sedmica 5-8, pa pravila
moraju biti na jednom mjestu.

Propusti koje je pregled roadmapa i modela pokazao (riješeni u ovom planu):
1. `Trip` nema vezu sa destinacijom → nova tabela `TripDestination` (više destinacija, poredano).
2. Nema `GET /api/trips` (lista) → dodaje se.
3. Dani se po roadmapu dodaju ručno (`POST /days`), iako putovanje ima datume (dva izvora
   istine) → dani nastaju i usklađuju se sami.
4. Datumi su obavezni → postaju opcioni ("Još ne znam, 3 dana").
5. `Trip → User` je `Restrict` (blokira brisanje korisnika); nema `CreatedAt/UpdatedAt` ni
   ograničenja ulaza → u istoj migraciji.
6. Pretraga s datumima na dashboardu ovisi o dashboard stranici koja još ne postoji → seli se u
   sekciju "Dashboard i dijeljenje"; ovdje nastaje forma koju će dashboard ugraditi.

## Odluke

Korisnik je izabrao:
- Više destinacija po putovanju, poredano.
- Opcioni datumi.
- "Dodaj u plan" samo na stranici destinacije (Istraži i Preporuke ne dobijaju dugme).
- Pristup A: pravila žive u entitetu `Trip`, a `TripService` radi validaciju, vlasništvo i limite.

Moje odluke (pretpostavke, korisnik ih može ispraviti):
- **API dijelovi:**
  - API prima `startDate` (opciono) + `dayCount`, a kraj (`endDate`) računa server. Tako nema
    kombinacija koje si protivrječe.
  - Ne postoji ručni endpoint za dane. Produženje putovanja = veći `dayCount`.
  - Pomjeranje početka pomjera dane zajedno sa stavkama: stavke prate `DayNumber`, a datumi
    se računaju ponovo.
  - Skraćivanje koje bi obrisalo dane sa stavkama vraća `409` sa brojem stavki. Upis prolazi
    tek sa `removePlannedDays: true` (UI traži potvrdu).
  - Limiti:

    | Polje | Granica |
    |---|---|
    | Naslov | 1-100 znakova (trim) |
    | Broj dana | 1-30 |
    | Putnici | 1-20 |
    | Destinacije po putovanju | najviše 10, bez duplikata |
    | Putovanja po korisniku | najviše 50, meki limit: utrka dva istovremena zahtjeva je prihvaćena |
    | `startDate` | od 2000-01-01 do danas + 5 godina |

  - Brisanje je trajno, uz dijalog potvrde. Kaskadno se brišu dani, stavke, troškovi i veze sa
    destinacijama.
  - Vrijedi "zadnji upis pobjeđuje" (nema optimistic concurrency). Za jednog korisnika to je
    prihvatljivo; preispitati uz ShareLink sa dozvolom "edit".
- **UI dijelovi:**
  - Status putovanja (u toku, nadolazeće, bez datuma, prošlo) računa klijent iz svog lokalnog
    datuma, pa server ne mora znati vremensku zonu.
  - Forma je u nativnom `<dialog>` (fokus, Esc), bez nove biblioteke. Datumi su nativni
    `<input type="date">`.
  - Podrazumijevano: naslov = naziv destinacije, broj dana = preporučeni boravak destinacije,
    putnika 2.
- **Isporuka:** tri PR-a, svaki sa svojom granom sa `main`:
  `feature/trip-api` → `feature/trips-pages` → `feature/add-to-plan`.

## Alati u izvedbi (CLAUDE.md, "Korištenje Serena MCP-a")
- Serena se aktivira jednom po sesiji (`initial_instructions`, pa aktivacija projekta) i koristi
  samo tamo gdje semantika pomaže:
  - prelazak `Trip`/`TripDay` na privatne settere, uz provjeru svih referenci;
  - premještanje `TryGetUserId` u `ClaimsPrincipalExtensions` (reference u dva endpoint fajla);
  - navigacija kroz `ApplicationDbContext` i postojeće repozitorije.
- Ugrađeni alati ostaju za CSS module, JSON, i18n rječnik, migracije, build i testove.
- Context7 služi za EF Core 10 / Npgsql: nullable kolone, check constrainti,
  `ExecuteDeleteAsync`. Next 16 se čita iz `web/node_modules/next/dist/docs/`.

## 1. Backend (PR `feature/trip-api`)

### Model i migracija `AddTripPlanning` (nova migracija, postojeće se ne diraju)
- `Trip`:
  - `StartDate` i `EndDate` postaju `NULL`; dodaje se `DayCount int NOT NULL`. Migracija
    popunjava postojeće redove sa `EndDate - StartDate + 1`.
  - Dodaju se `CreatedAt` i `UpdatedAt` (`timestamptz`, podrazumijevano `CURRENT_TIMESTAMP`).
  - `Title` dobija `HasMaxLength(100)`.
  - FK prema `User` prelazi na `Cascade`.
  - Check constrainti, deklarisani u modelu kao kod `WeatherSnapshot`:
    - `CK_Trip_DayCount` (1-30);
    - `CK_Trip_Travelers` (1-20);
    - `CK_Trip_Dates`: oba datuma `NULL` ili `EndDate = StartDate + (DayCount - 1)`.
- `TripDay.Date` postaje `NULL`. Unique `(TripId, DayNumber)` ostaje.
- Nova tabela `TripDestination`:
  - kolone `TripId`, `DestinationId`, `Position`; PK je `(TripId, DestinationId)`, uz indeks na
    `DestinationId`;
  - oba FK su `Cascade`, pa brisanje destinacije ne blokira održavanje podataka;
  - `Position` nije unique: domen ga normalizuje na 0..n-1, pa promjena redoslijeda ne
    udara u constraint.
- Konfiguracija u [ApplicationDbContext.cs](api/TravelPlanner.Infrastructure/Persistence/ApplicationDbContext.cs).
  Test `Model_has_no_changes_missing_from_migrations` čuva usklađenost.

### Domen: [Trip.cs](api/TravelPlanner.Domain/Entities/Trip.cs), `TripDay.cs`, novi `TripDestination.cs`
Privatni setteri, po uzoru na [SavedPlace.cs](api/TravelPlanner.Domain/Entities/SavedPlace.cs).
Konstante `MaxTitleLength`, `MaxTravelers`, `MaxDays`, `MaxDestinations` koristi i servis.
- `Trip.Plan(userId, title, startDate?, dayCount, travelers, destinationIds, now)` pravi dane
  1..N sa datumima (ili `null`) i destinacije po redu.
- `UpdateDetails(title, travelers, now)`.
- `PlannedItemsBeyond(dayCount)` vraća broj stavki na danima koje bi kraće putovanje izbacilo.
- `Reschedule(startDate?, dayCount, removePlannedDays, now)`:
  - dodaje ili uklanja dane na kraju i ponovo računa `Date` i `EndDate`;
  - baca `InvalidOperationException` ako bi uklonio dane sa stavkama bez dozvole. Tako ni AI
    alat kasnije ne može zaobići pravilo.
- `SetDestinations(orderedIds)` (zamjena liste) i `AddDestination(id)` (idempotentno,
  vraća `false` ako već postoji).
- Zaštite (`ArgumentException`) su zadnja linija odbrane. Poruke korisniku daje servis.

### Application
- DTO-ovi (`Application/DTOs/`):
  - `CreateTripRequest(Title, StartDate?, DayCount, Travelers, DestinationIds?)`.
  - `UpdateTripRequest(... , DestinationIds (obavezno, može biti prazno), RemovePlannedDays)`.
  - `AddTripDestinationRequest(DestinationId)`.
  - `TripSummaryResponse`: id, naslov, datumi, `dayCount`, putnici, destinacije, `updatedAt`.
  - `TripDestinationResponse`: id, slug, naziv, regija, tip, slika + atribucija, koordinate.
  - `TripDetailsResponse`: sažetak + `createdAt` + `Days[]` (id, `dayNumber`, datum, `Items[]`).
    Stavka nosi id, `order`, `notes` i mjesto (id, naziv, kategorija, lat, lng). Itinerar
    tako ne mijenja oblik odgovora.
- Izuzeci (`Application/Exceptions/`): `TripLimitReachedException`,
  `TripDestinationLimitException`, `PlannedDaysWouldBeRemovedException(ItemCount)`,
  `UnknownDestinationException`.
- `ITripRepository`:
  - `ListSummariesAsync(userId)`: projekcija, sortirano po `UpdatedAt` opadajuće.
  - `GetDetailsAsync(tripId, userId)`: projekcija, `AsNoTracking`.
  - `FindForUpdateAsync(tripId, userId)`: praćeno, sa `Days.ItineraryItems` i `Destinations`.
  - `CountForUserAsync(userId)`.
  - `FindPlannableDestinationIdsAsync(ids)`: postoji i `IsDestination = true`.
  - `AddAsync`, `DeleteAsync(tripId, userId)` (`ExecuteDeleteAsync`, kaskadu radi baza),
    `SaveChangesAsync`.
  - Vlasništvo je uvijek u upitu (`WHERE UserId = ...`).
- `ITripService` / `TripService`:
  - `ListAsync`, `GetAsync`, `CreateAsync`, `UpdateAsync`, `DeleteAsync`, `AddDestinationAsync`;
  - validacija kroz `ValidationException` (kao [AuthService.cs](api/TravelPlanner.Application/Services/AuthService.cs));
  - `TimeProvider` (već registrovan kao singleton) daje `now` i gornju granicu datuma;
  - `null` znači da putovanje ne postoji ili nije korisnikovo.
- Registracija u `Application/DependencyInjection.cs` i `Infrastructure/DependencyInjection.cs`.

### WebAPI: novi `Endpoints/TripEndpoints.cs` (grupa `/api/trips`, `RequireAuthorization`)

| Metoda i ruta | Odgovori |
|---|---|
| `GET /` | 200 lista |
| `POST /` | 201 + `Location: /api/trips/{id}` + detalji; 400; 404 (nepoznata destinacija); 409 (limit) |
| `GET /{id}` | 200 / 404 |
| `PUT /{id}` | 200 / 400 / 404 / 409 `{ message, code: "planned-days", itemCount }` |
| `DELETE /{id}` | 204 / 404 |
| `POST /{id}/destinations` | 200 detalji (idempotentno) / 404 / 409 (10 destinacija) |

- Tuđe putovanje vraća 404, isto kao nepostojeće.
- Tijelo greške ostaje `{ message }`, kao u postojećim endpointima.
- Nema rate limita: endpointi traže prijavu i ne zovu eksterne API-je, a ulaz je ograničen.
- Helper `TryGetUserId`, sada dupliran u [AuthEndpoints.cs](api/TravelPlanner.WebAPI/Endpoints/AuthEndpoints.cs)
  i [SavedPlaceEndpoints.cs](api/TravelPlanner.WebAPI/Endpoints/SavedPlaceEndpoints.cs), seli
  se u zajednički `ClaimsPrincipalExtensions`.
- `app.MapTripEndpoints()` ide u `Program.cs`.

### Testovi (TDD: test koji pada, pa kod)
- `api.tests/Domain/TripTests.cs`:
  - `Plan` pravi dane sa datumima i bez njih;
  - pomjeranje početka čuva stavke na istom `DayNumber`;
  - produženje dodaje dane; skraćivanje sa stavkama baca izuzetak, osim uz dozvolu;
  - prelazi bez datuma ↔ sa datumima;
  - `SetDestinations` (redoslijed, duplikati, max 10); `AddDestination` (idempotentno, limit).
- `api.tests/Application/TripServiceTests.cs`:
  - granice svih polja i poruke;
  - limit putovanja; nepoznata destinacija i destinacija sa `IsDestination = false`;
  - tuđe putovanje vraća `null`; 409 sa tačnim brojem stavki;
  - lažni repozitorij i `Clock : TimeProvider`, po uzoru na [WeatherServiceTests.cs](api.tests/Application/WeatherServiceTests.cs).
- `api.tests/WebAPI/TripEndpointsTests.cs`, po uzoru na [SavedPlaceEndpointsTests.cs](api.tests/WebAPI/SavedPlaceEndpointsTests.cs):
  - svaka ruta traži prijavu; 201 + `Location`;
  - lista vraća samo svoja putovanja; tuđe putovanje 404 za GET/PUT/DELETE/POST destinacije;
  - mapiranje 400/404/409.
  - Zamjenjuje se repozitorij, a ne servis, pa servis radi stvarno.
- `api.tests/Infrastructure/Persistence/TripRepositoryTests.cs` (`[PostgisFact]`):
  - upis dana; projekcija detalja (destinacije i dani po redu);
  - brisanje samo vlasnikovog putovanja, uz kaskadu (dani, stavke, troškovi, veze);
  - brisanje korisnika kaskadno briše putovanja;
  - check constrainti odbijaju loše redove.

## 2. Stranice putovanja (PR `feature/trips-pages`)

Prije koda: `frontend-design` skill, `web/.agents/skills/motion/SKILL.md` i Next 16 vodič u
`web/node_modules/next/dist/docs/` (dinamičke rute i `useParams`).

- `web/app/lib/api.ts`: tipovi `TripSummary`, `TripDetails`, `TripDay`, `TripDestination`, `TripInput`.
- `web/app/lib/trips.ts`: čiste funkcije koje imaju unit testove u `web/app/lib/trips.test.mjs`
  (`npm test` pokreće `app/lib/*.test.mjs`):
  - `tripStatus(trip, today)`;
  - `groupTrips(trips, today)`, sa redoslijedom: u toku → nadolazeća (najbliža prva) → bez
    datuma (zadnje mijenjana) → prošla;
  - `dayCountBetween(start, end)` i `endDateFor(start, dayCount)`;
  - `formatTripDates(trip, language)`: "12.–14. maj 2027" ili "3 dana · bez datuma";
  - `draftFromDestination(destination)`;
  - `plannedItemsBeyond(trip, dayCount)`: upozorenje prije slanja, a 409 sa servera ostaje
    zadnja provjera.
- `web/app/trips/trip-api.ts`: pozivi preko `apiFetch`. Na 401/403 slijede `signOut` i login
  sa `returnTo`, kao u [use-saved-places.ts](web/app/destinations/[slug]/use-saved-places.ts).
- `web/app/components/trips/`:
  - `trip-dialog.tsx`: `<dialog>` + `showModal`, vraćanje fokusa.
  - `trip-form.tsx` + `.module.css`:
    - Naziv;
    - "Kada?" sa prekidačem "Znam datume" / "Još ne znam": dva date inputa (Od/Do) ili
      stepper broja dana;
    - stepper putnika;
    - destinacije kao poredani chipovi (↑ ↓ ×) + polje "Dodaj destinaciju". Polje koristi
      postojeći `GET /api/search?q=` (debounce 300 ms, min. 2 znaka, prvih 5 rezultata).
    - Ista forma služi za kreiranje i izmjenu, a kasnije za dashboard.
- `web/app/trips/page.tsx` (lista, Tok stil):
  - naslov "Putovanja" i primarni pill "Novo putovanje" (otvara dijalog, a zatim vodi na novo putovanje);
  - grupe U toku / Nadolazeća / Bez datuma / Prošla;
  - red putovanja: luk sa fotografijom prve destinacije (bez fotografije: placeholder kao
    [card-placeholder.tsx](web/app/explore/card-placeholder.tsx)), naslov, datumi,
    "Mostar · Blagaj", putnici;
  - foto kredit ostaje vidljiv (`components/tok/photo-credit.tsx`);
  - prazno stanje ("Istraži destinacije" + "Novo putovanje"), loading i error sa ponovnim pokušajem.
- `web/app/trips/[id]/page.tsx`:
  - zaglavlje: naslov, datumi, putnici i chipovi destinacija (link na `/destinations/[slug]`);
  - "Uredi" otvara formu u modu izmjene. Na 409 dolazi potvrda "Dani 4–5 imaju 3 stavke
    koje će biti obrisane", pa ponovno slanje sa `removePlannedDays`;
  - "Obriši" pita za potvrdu sa nazivom putovanja i navodi šta se briše, pa vodi na `/trips`;
  - lista dana "Dan 1 · pet, 12. maj" sa praznim stanjem dok itinerar ne stigne;
  - 404 prikazuje isto stanje za "ne postoji" i "nije tvoje".
- [navigation.ts](web/app/lib/navigation.ts): `/trips` i `/trips/[id]` idu u `isNightRoute()`.
  [navigation.test.mjs](web/app/lib/navigation.test.mjs) se mijenja: sada tvrdi da `/trips`
  nije noćna ruta.
- i18n ([i18n.ts](web/app/lib/i18n.ts)): nova sekcija `trips` (BS/EN). `pages.trips` i
  `trips` iz `actionHref` u [empty-state-page.tsx](web/app/components/empty-state-page.tsx)
  se uklanjaju; budžet i dalje vodi na `/trips`.

## 3. "Dodaj u plan" na stranici destinacije (PR `feature/add-to-plan`)

- Novi `web/app/destinations/[slug]/add-to-plan.tsx`:
  - `AddToPlanProvider` drži jedan dijalog i listu putovanja; `AddToPlanButton` se pojavljuje
    na dva mjesta. Obrazac je isti kao [destination-favorite-button.tsx](web/app/destinations/[slug]/destination-favorite-button.tsx).
  - Gost ide na login sa `returnTo`.
  - Dijalog nudi listu putovanja, a prošla su sakrivena. Putovanje koje već sadrži destinaciju
    je označeno kao "Već dodano".
  - Opcija "Novo putovanje" otvara `TripForm`, popunjen sa `draftFromDestination`. Korisnik
    bez putovanja ide odmah na formu.
  - Uspjeh prikazuje aria-live poruku "Dodano u „Hercegovina“ · Otvori putovanje →", a
    korisnik ostaje na stranici.
- [page.tsx](web/app/destinations/[slug]/page.tsx): dugme ide u hero pored srca (novi slot uz
  `favorite`). U [destination-closing.tsx](web/app/destinations/[slug]/destination-closing.tsx)
  zamjenjuje onemogućeno dugme "uskoro".
- i18n: uklanja se `closing.soon`, a `closing.planner` dobija novi tekst.

## Dokumentacija (uz PR 1, dopune uz PR 2 i 3)
- `ROADMAP.md`:
  - Trip CRUD dobija `GET /api/trips`, `TripDestination`, opcione datume, automatske dane i
    `POST /{id}/destinations`.
  - "Dodaj u plan" je samo na stranici destinacije (odluka 2026-12-23).
  - Pretraga s datumima seli se u "Dashboard i dijeljenje" i koristi `TripForm`.
  - Itinerar: `POST /days` se zamjenjuje napomenom da dani nastaju iz putovanja.
  - Dodaje se otvoreno pitanje za itinerar: slobodne stavke bez `PlaceId` i vrijeme stavke.
- `AGENTS.md`:
  - `TripDestination` ide u listu entiteta;
  - kratka sekcija "Putovanja" (opcioni datumi, dani iz `dayCount`, 409 za planirane dane, limiti);
  - `/trips` ide u Tok rute i dizajn napomene.

## Verifikacija
- `docker compose up -d`, `dotnet tool restore`, pa
  `dotnet ef migrations add AddTripPlanning --project TravelPlanner.Infrastructure --startup-project TravelPlanner.WebAPI`
  i `dotnet ef database update ...` (iz `api/`).
- `dotnet test api.tests/TravelPlanner.Api.Tests.csproj` sa `TEST_POSTGIS_CONNECTION` na
  zasebnu bazu sa migracijama. Navodi se broj prošlih testova, a preskočenih treba biti 0.
- Iz `web/` (prvo `fnm env ... | Invoke-Expression; fnm use default`): `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`.
- Browser provjera nije moguća. Korisniku ostaju tokovi da ih pogleda:
  1. Prijava → Mostar → "Dodaj u plan" → novo putovanje bez datuma.
  2. Počitelj → "Dodaj u plan" u isto putovanje.
  3. `/trips` → otvori putovanje → postavi datume.
  4. Skrati putovanje → obriši putovanje.
  5. Gost → "Dodaj u plan" vodi na login i nazad.
