# Smještaj: plan izvođenja

> **Za izvršavanje:** `superpowers:executing-plans`, zadatak po zadatak, u jednoj sesiji. Koraci su `- [ ]`.

**Spec:** `docs/superpowers/specs/2026-12-26-accommodation-design.md` (odluke, izgled, API).

**Cilj:** korisnik na stranici destinacije uporedi cijene smještaja, nađe objekat na mapi, upiše trošak u budžet i postavi
smještaj kao početak i kraj dana.

**Arhitektura:** podaci su u JSON fajlovima, jedan po destinaciji, a seeder ih na startu upisuje u bazu. API ih čita kroz
`IHotelProvider`, da se kasnije može dodati plaćeni provajder bez izmjene servisa i stranice.

**Stack:** ASP.NET Core, EF Core 10, PostGIS; Next 16, React 19, CSS Modules, `motion`, `mapbox-gl`. Bez novih paketa.

**Grane:** `feature/accommodation-api` (Task 1-5), `feature/accommodation-page` (6-9), `feature/accommodation-budget` (10),
`feature/accommodation-itinerary` (11-14). Svaka kreće kad je prethodna spojena.

## Global Constraints

- Sadržaj ide u JSON, ne u kod. Postojeće migracije se ne mijenjaju.
- Slika bez autora, licence i izvora se ne prikazuje. Slike se linkuju, ne kopiraju; Commons samo u standardnim širinama.
- Novac je `decimal` u KM. EUR se samo prikazuje.
- `DbContext` samo u Infrastructure. Anonimni endpoint ima rate limit i ograničen ulaz.
- Tekstovi idu kroz `i18n.ts` na BS i EN. "Tok" stil, dodir 44 px, `prefers-reduced-motion`. Bez nove mape na stranici.
- Test prvo. Commit i push samo na zahtjev korisnika. Browser provjere nisu moguće: izgled potvrđuje korisnik.

## Review Focus

1. **Greška u fajlu novog grada** (zarez, zamijenjene koordinate, slovna greška u nazivu polja): poruka kaže fajl, objekat i
   polje. → Task 2
2. **Objekat uklonjen iz fajla, a u nečijem je putovanju:** putovanje radi, a objekat se više ne nudi. → Task 3, 11
3. **Jedan objekat, ista najniža i najviša cijena, cijena van skale:** traka je vidljiva i unutar okvira. → Task 6, 7
4. **Destinacija bez smještaja i bez koordinata:** nema prazne sekcije ni greške. → Task 4, 8
5. **Izgubljen odgovor pri upisu troška:** jedan trošak. → Task 10
6. **Promjena hotela usred putovanja i prazan dan:** ruta i vremena ostaju tačni. → Task 12, 13

## PR 1: podaci i API (`feature/accommodation-api`)

### Task 1: Model i migracija

**Files:** Modify `Accommodation.cs`, `ApplicationDbContext.cs`; Create `AccommodationType.cs`, migracija `ExpandAccommodation`;
Test `AccommodationTests.cs`, `ApplicationDbContextModelTests.cs`.

- [x] Testovi koji padaju: `AccommodationTypes` zna samo tačne nazive; `ManualKey` jedinstven, `Id` se ne generiše, lokacija
  je `geometry (point,4326)`, cijene `numeric(8,2)`, tri check ograničenja.
- [x] Implementacija i migracija; provjera `Up` i `Down` na `travelplanner_test`.

### Task 2: Čitanje i validacija fajlova

**Files:** Create `SeedJson.cs` (izdvojeno iz `CuratedDestinations.cs`), `CuratedAccommodations.cs`; Test `CuratedAccommodationsTests.cs`.

- [x] Testovi koji padaju: puni zapis, neobavezna polja, svako pravilo iz speca, jedinstven `key` i `externalId` preko fajlova,
  poruka imenuje fajl, objekat i polje.
- [x] Implementacija. `CuratedDestinationsTests` prolaze bez izmjene.

### Task 3: Seeder i podaci

**Files:** Create `CuratedAccommodationsSeeder.cs`, `SeedData/accommodations/sarajevo.json`, `README.md`; Modify `Program.cs`,
`TravelPlanner.WebAPI.csproj`, `Infrastructure/DependencyInjection.cs`; Test `CuratedAccommodationsSeederTests.cs` (`[PostgisFact]`).

- [x] Testovi koji padaju: drugi seed ne mijenja ništa; izmjena cijene zadržava `Id`; uklonjen objekat je neaktivan, vraćen je
  aktivan; predaleka lokacija i nepoznata destinacija ne upisuju ništa; fajlovi iz repoa su ispravni.
- [x] Implementacija; slike sa Commonsa (svaka pogledana, autor i licenca sa stranice fajla).
- [x] `web/public/pictures/` premjestiti u `../Materijali za travel-planner-bih/smjestaj-slike/`.

### Task 4: Provajder, servis i endpoint

**Files:** Create `IHotelProvider.cs`, `IAccommodationService.cs`, `AccommodationService.cs`, `HotelData.cs`,
`AccommodationResponse.cs`, `CuratedHotelProvider.cs`, `AccommodationEndpoints.cs`; Modify `Program.cs`, `appsettings.json`,
`DestinationDetailsResponse.cs`, `DestinationDetailsRepository.cs`; Test uz svaki sloj.

- [x] Testovi koji padaju: statusi iz speca, rate limit, udaljenost, redoslijed, slika bez atribucije se izostavlja, neaktivan se
  ne vraća, sažetak (broj, najniža cijena, najbliža do 50 km, bez koordinata).
- [x] Implementacija.

### Task 5: Provjera i dokumentacija

- [x] API pokrenut dvaput nad testnom bazom: 30 objekata za Sarajevo, `[]` za Mostar, 404 i 400.
- [x] `dotnet test` bez preskočenih; `ROADMAP.md`, `AGENTS.md`, `README.md`.

## PR 2: stranica (`feature/accommodation-page`)

### Task 6: Pravila na klijentu

**Files:** Create `web/app/lib/accommodations.ts`, `accommodations.test.mjs`; Modify `api.ts`, `i18n.ts`.

- [x] Skala i oznake, granica, filter po tipu, sortiranje, starost cijene, natpisi.

### Task 7: Sekcija "Gdje odsjesti"

**Files:** Create `stays-context.tsx`, `stays-section.tsx`, `stay-board.tsx`, `stay-detail.tsx`, `stays.module.css`; Modify `page.tsx`,
`places-section.tsx`.

- [x] Učitavanje pri približavanju, greška i ponovni pokušaj, granica, filteri, otvaranje reda, EUR; test stila.

### Task 8: Najbliži smještaj

**Files:** Modify `destination-closing.tsx`, `types.ts`.

- [x] Tri stanja: ima smještaj (bez rečenice), ima najbliži (link), nema ništa.

### Task 9: Mapa

**Files:** Modify `places-explorer.tsx`, `destination-map.tsx`, `destination-map-data.ts`, `map-presentation.ts`,
`places-section.tsx`. Panel mape koristi istu tablu (`stay-board.tsx`) kao stranica, pa posebna lista nije potrebna.

- [x] Prekidač, ikona kreveta, natpis cijene, "Prikaži na mapi"; mapa se i dalje učitava jednom po posjeti.

## PR 3: budžet (`feature/accommodation-budget`)

### Task 10: "Upiši u budžet"

**Files:** Create `web/app/lib/stay-cost.ts`, `stay-cost.test.mjs`, `add-stay-cost.tsx`, `components/trips/stepper.tsx` (izdvojen iz forme putovanja);
Modify `stay-detail.tsx`, `add-to-plan.tsx`, `add-to-day.tsx`, `trip-chooser.tsx` (zajednički korak "prvo putovanje"), `budget.ts` i
`trip-api.ts` (izdvojen siguran upis), `budget-view.tsx`.

- [x] Račun (noći, sobe, sredina raspona), izgubljen odgovor, `expense-limit`, obrisano putovanje, istekla prijava.

## PR 4: itinerer (na grani `feature/accommodation-budget`, uz PR 3)

### Task 11: Domen, migracija `AddTripNights` i endpoint

- [x] `Trip.SetNights`, `PUT /api/trips/{id}/nights`, vlasništvo, `day-not-found`, `accommodation-not-found`.

### Task 12: Ruta

- [x] Dionice od i do smještaja; `fromId`/`toId` umjesto `fromPlaceId`/`toPlaceId`, na serveru i klijentu.

### Task 13: Raspored, mapa i red izmjena

- [x] Polazak i povratak u `day-schedule.ts`, pribadača kreveta u `trip-map.ts`, izmjena `nights` sa "Poništi" u `itinerary-sync.ts`.

### Task 14: Ekran

- [x] Red "Noć", birač smještaja, izbor noći u dijalogu sa stranice destinacije.
