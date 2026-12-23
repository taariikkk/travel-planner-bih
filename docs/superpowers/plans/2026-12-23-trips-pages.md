# Stranice putovanja (PR 2 od 3): plan implementacije

> **Za agente koji izvršavaju:** OBAVEZAN pod-skill: `superpowers:executing-plans` (Native) ili
> `superpowers:subagent-driven-development`. Koraci su checkboxovi (`- [ ]`).

## Context

PR 1 (#10, merge 137948f) je dao `/api/trips`. Stranica `/trips` je i dalje `EmptyStatePage`
("dolazi u narednoj fazi"), a `/trips/[id]` ne postoji. Ovaj PR daje prijavljenom korisniku
listu putovanja, kreiranje, izmjenu (uz potvrdu kad skraćivanje briše planirane dane) i
brisanje, u Tok dizajnu. Forma za putovanje nastaje ovdje i ponovo se koristi u PR 3
("Dodaj u plan") i kasnije na dashboardu.

**Goal:** `/trips` i `/trips/[id]` rade nad stvarnim API-jem: lista po statusu, kreiranje,
izmjena, brisanje i pregled dana.

**Architecture:**
- **Čiste funkcije** (`app/lib/trips.ts`, formateri u `i18n.ts`) nose
  sva pravila: status, grupisanje, datumi, validacija, mapiranje grešaka. Imaju node testove.
- **API klijent** `app/trips/trip-api.ts` vraća `TripResult<T>` (podatak ili `TripProblem`),
  pa komponente ne čitaju HTTP statuse.
- **Komponente** u `app/components/trips/` (dijalog, forma, birač destinacija, luk sa
  fotografijom) dijele obje stranice i PR 3.
- Stranice su klijentske (token je u `sessionStorage`), a `[id]/page.tsx` je server omotač
  koji čeka `params` (kao `destinations/[slug]/page.tsx`).

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, CSS Modules, `motion/react`,
`node --test` uz `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-23-trip-crud-design.md`, sekcije "Odluke" (UI dijelovi)
i "2. Stranice putovanja".

## Global Constraints

- **Git:** grana `feature/trips-pages` sa ažurnog `main`. Commit i push samo na izričit zahtjev
  (`CLAUDE.md`); koraci "Checkpoint" pokazuju `git diff --stat` i prijedlog poruke.
- **Jezik:** kod, komentari, nazivi testova i commit poruke na engleskom. Sav korisnički tekst
  ide kroz `text.bs` / `text.en` u `web/app/lib/i18n.ts`; nijedan string u komponenti.
- **Node testovi:** `npm test` pokreće samo `app/lib/*.test.mjs`. Fajl koji test učitava smije
  imati samo `import type` iz drugih modula (kao `destination-statistics.ts`): node ne
  razrješava `./trips` bez ekstenzije. Zato su sva pravila putovanja i forme u jednom fajlu
  `app/lib/trips.ts`, a formateri koji trebaju nazive mjeseci u `i18n.ts` (nema importa, test
  ga uvozi direktno kao `./i18n.ts`).
- **Limiti** (ogledalo `Trip`/`TripService`), u `TRIP_LIMITS` iz `app/lib/trips.ts`:

  | Polje | Granica |
  |---|---|
  | Naslov | 1-100 znakova nakon trim |
  | Dani | 1-30 |
  | Putnici | 1-20 |
  | Destinacije | ≤ 10, bez duplikata |
  | `startDate` | `2000-01-01` do danas + 5 godina (29. feb → 28. feb, kao .NET `AddYears`) |

- **Datumi:** API šalje i prima `"YYYY-MM-DD"`. Sva aritmetika je nad tim stringovima u UTC
  (`Date.UTC`), a "danas" je lokalni datum korisnika (`localToday`), nikad `toISOString()`.
- **Greške sa servera** su na engleskom; UI ih ne prikazuje, nego mapira `status` + `code` u
  `TripProblem`, a ovaj u i18n poruku.
- **Dizajn:** Tok (`AGENTS.md`, "Frontend i dizajn"): pozadina noći, Fraunces naslovi (kurziv
  za cijeli red), pill dugmad iz `components/tok/magnetic-link.tsx`, luk za slike, animiraju
  se samo `transform`/`opacity`, `useReducedMotion` se poštuje. Ne miješati stari krem stil.
- **Prije koda:** `frontend-design` skill, `web/.agents/skills/motion/SKILL.md` i
  `web/node_modules/next/dist/docs/app/api-reference/file-conventions/dynamic-routes.md`.
- **Provjere** (iz `web/`, u PowerShellu prvo
  `fnm env --shell power-shell | Out-String | Invoke-Expression; fnm use default`):
  `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Browser provjera nije
  moguća; to se kaže eksplicitno.

## Odstupanja od spec-a (pretpostavke)

- `draftFromDestination` se seli u PR 3: jedini potrošač je "Dodaj u plan".
- `formatTripDates` je u `i18n.ts`, ne u `trips.ts`: treba `monthNames`, a `trips.ts` ne smije
  value-importovati (Global Constraints, "Node testovi").
- Poruke grešaka su lokalizovane po `code`/statusu umjesto poruke sa servera (vidi Global
  Constraints). 404 na `PUT` ne razlikuje "putovanje" od "destinacija", pa forma u izmjeni
  prikazuje zajedničku poruku `tripGone`.

## Review Focus

1. **Ponoć po lokalnom vremenu.** Putovanje koje završava danas je "U toku" do lokalne ponoći.
   `localToday` čita lokalne dijelove datuma. Pokriva Task 1 (`localToday uses the local date,
   not UTC`, uz `process.env.TZ = "Pacific/Kiritimati"`).
2. **Zastarjeli rezultati pretrage.** Brzo kucanje "Mos" → "Mostar": stariji odgovor ne smije
   prepisati noviji. Svaki upit ima svoj `AbortController`, a filtriranje je čista funkcija.
   Pokriva Task 2 (`searchQueryReady…`, `searchChoices…`); prekid se gleda u reviewu.
3. **Nevaljan ili tuđi id u URL-u** (`/trips/abc`, tuđi Guid). Očekivano: isto stanje "ne
   postoji", bez dugmeta "Pokušaj ponovo". Pokriva Task 1 (`tripProblem maps 404 to not-found`)
   i Task 4 (prikaz).
4. **Sesija istekne usred izmjene** (401/403 na `PUT`/`DELETE`). Očekivano: odjava i login sa
   `returnTo=/trips/{id}`, ne generička greška. Pokriva Task 1 (`tripProblem maps 401 and 403
   to session`) i Task 4 (`useSessionExpiry`).
5. **Dvostruko slanje** (dvaput Enter ili klik). Očekivano: jedno putovanje. Forma ignoriše
   submit dok je `pending`, a `MagneticButton` ima `pending`. U repou nema React test runnera,
   pa ovo provjerava reviewer (Task 2).

---

### Task 1: Tipovi, čiste funkcije, tekstovi i noćna ruta

**Files:**
- Modify: `web/app/lib/api.ts`, `web/app/lib/i18n.ts`, `web/app/lib/navigation.ts`,
  `web/app/lib/navigation.test.mjs`, `web/app/components/empty-state-page.tsx`
- Create: `web/app/lib/trips.ts`, `web/app/lib/trips.test.mjs`

**Interfaces:**
- Produces (`api.ts`, oblik JSON-a iz `TripResponses.cs`, camelCase):
  ```ts
  export type ImageCredit = { author: string; license: string; url: string; licenseUrl?: string | null };
  export type TripDestination = { id: string; slug: string; name: string; type: string; region: string;
    latitude: number | null; longitude: number | null; imageUrl: string | null; imageAttribution: ImageCredit | null };
  export type TripSummary = { id: string; title: string; startDate: string | null; endDate: string | null;
    dayCount: number; travelers: number; destinations: TripDestination[]; updatedAt: string };
  export type TripPlace = { id: string; name: string; category: string; latitude: number; longitude: number };
  export type ItineraryItem = { id: string; order: number; notes: string | null; place: TripPlace };
  export type TripDay = { id: string; dayNumber: number; date: string | null; items: ItineraryItem[] };
  export type TripDetails = TripSummary & { days: TripDay[]; createdAt: string };
  export type TripRequest = { title: string; startDate: string | null; dayCount: number; travelers: number;
    destinationIds: string[]; removePlannedDays: boolean };
  ```
- Produces (`trips.ts`):
  ```ts
  export const TRIP_LIMITS: { titleLength: 100; days: 30; travelers: 20; destinations: 10; minStartDate: "2000-01-01"; startYearsAhead: 5 };
  export type TripStatus = "current" | "upcoming" | "undated" | "past";
  export type TripProblem = { kind: "planned-days"; itemCount: number }
    | { kind: "trip-limit" | "destination-limit" | "not-found" | "invalid" | "session" | "unknown" };
  export function localToday(now: Date): string;
  export function addDays(date: string, days: number): string;
  export function endDateFor(startDate: string, dayCount: number): string;   // addDays(start, dayCount - 1)
  export function dayCountBetween(startDate: string, endDate: string): number; // inclusive
  export function maxStartDate(today: string): string;
  export function tripStatus(trip: Pick<TripSummary, "startDate" | "endDate">, today: string): TripStatus;
  export function groupTrips(trips: readonly TripSummary[], today: string): { status: TripStatus; trips: TripSummary[] }[];
  export function plannedItemsBeyond(trip: Pick<TripDetails, "days">, dayCount: number): number;
  export function tripProblem(status: number, body: unknown): TripProblem;
  ```
- Produces (`i18n.ts`): `formatTripDates(startDate: string | null, endDate: string | null, dayCount: number, language: Language): string`,
  `formatTripDay(dayNumber: number, date: string | null, language: Language): string`, i sekcija
  `text.{bs,en}.trips` (ključevi u Step 3).
- Pravila koja signature ne određuje:
  - `groupTrips` vraća samo neprazne grupe redom current → upcoming → undated → past. U grupi:
    current i upcoming po `startDate` rastuće, undated po `updatedAt` opadajuće, past po
    `endDate` opadajuće.
  - `tripProblem`: 401/403 → `session`; 404 → `not-found`; 400 → `invalid`; 409 sa `code`
    `trip-limit` / `destination-limit` → isti `kind`; 409 `planned-days` sa cijelim
    `itemCount > 0` → `planned-days`; sve ostalo (500, nepoznat `code`, loš `itemCount`,
    `body` koji nije objekat) → `unknown`.

- [ ] **Step 1: Napiši testove koji padaju** (`trips.test.mjs`, uvozi `./trips.ts` i `./i18n.ts`):
  - `localToday uses the local date, not UTC`: uz `process.env.TZ = "Pacific/Kiritimati"`
    (vrati staru vrijednost u `finally`), `localToday(new Date(2027, 4, 13, 8, 0))` je `"2027-05-13"`.
  - `date arithmetic works across months and leap years`: `addDays("2028-02-28", 1)` je
    `"2028-02-29"`; `endDateFor("2027-05-30", 4)` je `"2027-06-02"`;
    `dayCountBetween("2027-12-30", "2028-01-02")` je `4`; `dayCountBetween("2027-05-12", "2027-05-12")` je `1`.
  - `maxStartDate adds five years and clamps a leap day`: `"2027-05-13"` → `"2032-05-13"`;
    `"2028-02-29"` → `"2033-02-28"`.
  - `tripStatus uses inclusive bounds` (danas `"2027-05-13"`): 12.–14. maj → `current`;
    13.–13. → `current`; 11.–13. → `current`; 14.–16. → `upcoming`; 10.–12. → `past`;
    `null`/`null` → `undated`.
  - `groupTrips orders groups and trips`: ulaz pomiješan (dva upcoming 20. i 15. maj, dva
    undated sa `updatedAt` 1. i 3. maj, jedno past, bez current); izlaz su statusi
    `["upcoming", "undated", "past"]`, upcoming 15. pa 20., undated 3. pa 1.
  - `plannedItemsBeyond counts items on removed days`: dani 1-5, stavke na danu 2 (1) i danu
    5 (2); `dayCount` 4 → `2`, 5 → `0`, 1 → `3`.
  - `tripProblem maps 404 to not-found`, `tripProblem maps 401 and 403 to session`,
    `tripProblem reads 409 codes` (`{ code: "planned-days", itemCount: 3 }` →
    `{ kind: "planned-days", itemCount: 3 }`; `trip-limit`, `destination-limit`),
    `tripProblem falls back to unknown` (500; 409 `{ code: "other" }`; 409 planned-days sa
    `itemCount: "3"` i `0`; `body` `null`), `tripProblem maps 400 to invalid`.
  - `formatTripDates covers ranges and undated trips`:

    | Ulaz | `bs` | `en` |
    |---|---|---|
    | 2027-05-12 … 2027-05-14, 3 | `12.–14. maj 2027` | `May 12–14, 2027` |
    | 2027-05-30 … 2027-06-02, 4 | `30. maj – 2. jun 2027` | `May 30 – June 2, 2027` |
    | 2027-12-30 … 2028-01-02, 4 | `30. decembar 2027 – 2. januar 2028` | `December 30, 2027 – January 2, 2028` |
    | 2027-05-12 … 2027-05-12, 1 | `12. maj 2027` | `May 12, 2027` |
    | `null`, `null`, 3 | `3 dana · bez datuma` | `3 days · no dates` |
    | `null`, `null`, 1 / 21 | `1 dan · bez datuma` / `21 dan · bez datuma` | `1 day · no dates` |

  - `formatTripDay names the weekday`: `(1, "2027-05-14", "bs")` → `Dan 1 · pet, 14. maj`;
    `"en"` → `Day 1 · Fri, May 14`; `(2, null, "bs")` → `Dan 2`.
  - `trips copy counts travellers and planned days`: `text.bs.trips.travelers(2)` je
    `2 putnika`, `(1)` je `1 putnik`; `text.en.trips.travelers(1)` je `1 traveller`;
    `text.bs.trips.form.plannedDays.warning(4, 5, 3)` je
    `Dani 4–5 imaju 3 stavke koje će biti obrisane.`, `(5, 5, 1)` je
    `Dan 5 ima 1 stavku koja će biti obrisana.`; `text.en…warning(4, 5, 3)` je
    `Days 4–5 have 3 items that will be deleted.`
  - U `navigation.test.mjs`: `/trips` i `/trips/abc` su noćne rute; `/trips/abc/extra`,
    `/tripsx`, `/dashboard`, `/budget` nisu (stari red koji tvrdi da `/trips` nije noćna se mijenja).
- [ ] **Step 2: Pokreni** `node --experimental-strip-types --test app/lib/trips.test.mjs app/lib/navigation.test.mjs`
  (iz `web/`). Expected: FAIL (`Cannot find module …/trips.ts`, pa `/trips` nije noćna ruta).
- [ ] **Step 3: Implementiraj.**
  - Tipovi u `api.ts`; `trips.ts` po Interfaces; `formatTripDates` i `formatTripDay` u
    `i18n.ts` uz postojeći `monthNames` i nove skraćene dane (`ned pon uto sri čet pet sub` /
    `Sun Mon Tue Wed Thu Fri Sat`), datumi preko `Date.UTC`.
  - `navigation.ts`: `/trips` u `nightRoutes` i regex `^\/trips\/[^/]+$` kao za destinacije.
  - `pages.trips` se briše iz oba jezika, a `trips` iz `actionHref` u `empty-state-page.tsx`.
  - Sekcija `text.{bs,en}.trips` (EN je britanski, kao "travelling" u postojećem tekstu):

    | Ključ | bs | en |
    |---|---|---|
    | `title` | `["Putovanja", "koja čekaju put."]` | `["Trips", "waiting for the road."]` |
    | `description` | Svako putovanje drži destinacije, dane i putnike na jednom mjestu. | Each trip keeps its destinations, days and travellers in one place. |
    | `newTrip` | Novo putovanje | New trip |
    | `groups.{current,upcoming,undated,past}` | U toku / Nadolazeća / Bez datuma / Prošla | Under way / Upcoming / No dates yet / Past |
    | `travelers(n)` | `pluralBs(n, "putnik", "putnika", "putnika")` | traveller / travellers |
    | `noDestinations` | Još bez destinacija | No destinations yet |
    | `emptyTitle` | `["Prvo putovanje", "počinje jednom destinacijom."]` | `["Your first trip", "starts with one destination."]` |
    | `emptyText` | Kreiraj putovanje i dodaj destinacije koje želiš vidjeti. | Create a trip and add the destinations you want to see. |
    | `explore` | Istraži destinacije | Explore destinations |
    | `loading` / `loadError` / `retry` | Učitavamo putovanja… / Putovanja trenutno ne možemo učitati. / Pokušaj ponovo | Loading your trips… / We cannot load your trips right now. / Try again |
    | `photo` | Fotografija | Photo |
    | `form.createTitle` / `form.editTitle` | Novo putovanje / Uredi putovanje | New trip / Edit trip |
    | `form.name` / `form.namePlaceholder` | Naziv / Npr. Hercegovina u maju | Name / E.g. Herzegovina in May |
    | `form.when` / `form.knowDates` / `form.noDates` | Kada? / Znam datume / Još ne znam | When? / I know the dates / Not sure yet |
    | `form.from` / `form.to` / `form.days` / `form.travelers` | Od / Do / Broj dana / Putnici | From / To / Days / Travellers |
    | `form.fewer(label)` / `form.more(label)` | Smanji: … / Povećaj: … | Decrease: … / Increase: … |
    | `form.destinations` / `form.destinationsHint(max)` | Destinacije / Do {max}, redom kojim ih obilaziš. | Destinations / Up to {max}, in the order you visit them. |
    | `form.addDestination` / `form.searchPlaceholder` | Dodaj destinaciju / Npr. Mostar, Blagaj… | Add a destination / E.g. Mostar, Blagaj… |
    | `form.searching` / `form.noResults` / `form.searchError` | Tražimo… / Nema destinacije pod tim nazivom. / Pretraga trenutno nije dostupna. | Searching… / No destination by that name. / Search is unavailable right now. |
    | `form.moveUp(name)` / `form.moveDown(name)` / `form.remove(name)` | Pomjeri gore: … / Pomjeri dolje: … / Ukloni: … | Move up: … / Move down: … / Remove: … |
    | `form.destinationLimit(max)` | Putovanje može imati najviše {max} destinacija. | A trip can have at most {max} destinations. |
    | `form.create` / `form.save` / `form.saving` / `form.cancel` / `form.close` | Kreiraj putovanje / Sačuvaj promjene / Spremamo… / Odustani / Zatvori | Create trip / Save changes / Saving… / Cancel / Close |
    | `form.errors.titleRequired` / `titleTooLong(max)` | Upiši naziv putovanja. / Naziv može imati najviše {max} znakova. | Enter a trip name. / The name can have at most {max} characters. |
    | `form.errors.datesMissing` / `datesOrder` / `datesRange` / `datesTooLong(max)` | Odaberi datum početka i kraja. / Kraj ne može biti prije početka. / Početak može biti od 2000. godine do pet godina od danas. / Putovanje može trajati najviše {max} dana. | Choose a start and an end date. / The end cannot be before the start. / The start can be from the year 2000 to five years from today. / A trip can last at most {max} days. |
    | `form.errors.invalid` / `tripLimit` / `destinationGone` / `tripGone` / `unknown` | Provjeri unesene podatke i pokušaj ponovo. / Sačuvano je 50 putovanja, koliko najviše može. Obriši neko staro pa pokušaj ponovo. / Jedna od destinacija više ne postoji. Ukloni je i pokušaj ponovo. / Putovanje ili neka od destinacija više ne postoji. Osvježi stranicu i pokušaj ponovo. / Putovanje nije sačuvano. Pokušaj ponovo. | Check the details and try again. / You have 50 trips, the most you can keep. Delete an old one and try again. / One of the destinations no longer exists. Remove it and try again. / The trip or one of its destinations no longer exists. Refresh the page and try again. / The trip was not saved. Try again. |
    | `form.plannedDays.title` / `confirm` / `back` | Ovo briše planirane dane / Obriši dane i sačuvaj / Nazad | This removes planned days / Remove days and save / Back |
    | `form.plannedDays.warning(first, last, n)` | Dan {d} ima / Dani {a}–{b} imaju + `pluralBs(n, "stavku koja će biti obrisana", "stavke koje će biti obrisane", "stavki koje će biti obrisane")` | Day {d} has / Days {a}–{b} have + item(s) that will be deleted |
    | `details.back` / `edit` / `delete` / `days` | Sva putovanja / Uredi / Obriši / Dani | All trips / Edit / Delete / Days |
    | `details.emptyDay` / `saved` | Plan za ovaj dan stiže uz itinerer. / Promjene su sačuvane. | Plans for this day arrive with the itinerary. / Your changes have been saved. |
    | `details.loading` / `loadError` / `notFound` | Učitavamo putovanje… / Putovanje trenutno ne možemo učitati. / Ovo putovanje ne postoji ili je obrisano. | Loading the trip… / We cannot load this trip right now. / This trip does not exist or was deleted. |
    | `details.deleteTitle(title)` / `deleteText` | Obrisati „{title}“? / Brišu se i svi dani, stavke itinerera i troškovi ovog putovanja. Ovo se ne može vratiti. | Delete “{title}”? / All days, itinerary items and expenses of this trip are deleted too. This cannot be undone. |
    | `details.deleteConfirm` / `deleting` / `keep` / `deleteError` | Obriši putovanje / Brišemo… / Zadrži putovanje / Putovanje nije obrisano. Pokušaj ponovo. | Delete trip / Deleting… / Keep trip / The trip was not deleted. Try again. |

- [ ] **Step 4: Pokreni** isti test, pa `npm test` i `npm run typecheck`. Expected: PASS, a
  typecheck nema grešaka (uklonjen `pages.trips` ne ostavlja referencu).
- [ ] **Step 5: Checkpoint**, prijedlog poruke: `Add trip types, date helpers and trips copy`.

### Task 2: Forma putovanja (logika, dijalog, birač destinacija)

**Files:**
- Modify: `web/app/lib/trips.ts` (funkcije forme ispod postojećih)
- Create: `web/app/lib/trip-form.test.mjs` (uvozi `./trips.ts`), `web/app/trips/trip-api.ts`, `web/app/components/trips/trip-dialog.tsx`,
  `web/app/components/trips/trip-dialog.module.css`, `web/app/components/trips/trip-form.tsx`,
  `web/app/components/trips/destination-picker.tsx`, `web/app/components/trips/trip-form.module.css`

**Interfaces:**
- Consumes: Task 1 (`TripDetails`, `TripRequest`, `TripProblem`, `TRIP_LIMITS`, `endDateFor`,
  `dayCountBetween`, `maxStartDate`, `plannedItemsBeyond`, `tripProblem`, `text.*.trips.form`).
- Produces (`trips.ts`, dodatak):
  ```ts
  export type TripDestinationChoice = { id: string; slug: string; name: string };
  export type TripFormState = { title: string; knowsDates: boolean; startDate: string; endDate: string;
    dayCount: number; travelers: number; destinations: TripDestinationChoice[] };
  export type TripFormErrors = { title?: "required" | "tooLong"; dates?: "missing" | "order" | "range" | "tooLong" };
  export function emptyTripForm(): TripFormState;            // "", false, "", "", 3, 2, []
  export function formFromTrip(trip: TripDetails): TripFormState;
  export function setKnowsDates(state: TripFormState, knowsDates: boolean): TripFormState;
  export function validateTripForm(state: TripFormState, today: string): TripFormErrors;
  export function tripRequestFromForm(state: TripFormState, removePlannedDays: boolean): TripRequest;
  export function addDestinationChoice(list: readonly TripDestinationChoice[], choice: TripDestinationChoice): TripDestinationChoice[];
  export function moveDestinationChoice(list: readonly TripDestinationChoice[], index: number, offset: -1 | 1): TripDestinationChoice[];
  export function searchQueryReady(query: string): boolean;  // trim().length >= 2
  export function searchChoices(items: readonly DestinationSearchItem[], chosen: readonly TripDestinationChoice[]): TripDestinationChoice[];
  export function plannedDaysRange(currentDayCount: number, nextDayCount: number): { first: number; last: number } | null;
  ```
- Produces (`trip-api.ts`, klijentski modul):
  ```ts
  export type TripResult<T> = { ok: true; data: T } | { ok: false; problem: TripProblem };
  export function listTrips(token: string, signal?: AbortSignal): Promise<TripResult<TripSummary[]>>;
  export function getTrip(token: string, id: string, signal?: AbortSignal): Promise<TripResult<TripDetails>>;
  export function createTrip(token: string, request: TripRequest): Promise<TripResult<TripDetails>>;
  export function updateTrip(token: string, id: string, request: TripRequest): Promise<TripResult<TripDetails>>;
  export function deleteTrip(token: string, id: string): Promise<TripResult<null>>;
  export function useSessionExpiry(returnTo: string): () => void; // signOut + router.replace(getAuthModeHref("/login", returnTo))
  ```
- Produces (komponente):
  ```tsx
  TripDialog({ open, onClose, labelledBy, children }: { open: boolean; onClose(): void; labelledBy: string; children: ReactNode })
  TripForm({ trip, titleId, submit, onCancel }: { trip?: TripDetails; titleId: string;
    submit(request: TripRequest): Promise<TripProblem | null>; onCancel(): void })   // trip ⇒ mode izmjene
  DestinationPicker({ value, onChange }: { value: TripDestinationChoice[]; onChange(next: TripDestinationChoice[]): void })
  ```
- Pravila koja signature ne određuje:
  - `setKnowsDates(false)` uzima `dayCountBetween` kad su oba datuma ispravna, inače ostavlja
    `dayCount`. `setKnowsDates(true)` sa postojećim `startDate` postavlja
    `endDate = endDateFor(start, dayCount)`, a bez početka ostavlja prazno.
  - `validateTripForm`: naslov se trimuje; datumi se provjeravaju samo uz `knowsDates`,
    redom `missing` → `order` → `range` (`startDate` van `[TRIP_LIMITS.minStartDate,
    maxStartDate(today)]`) → `tooLong` (> 30 dana).
  - `addDestinationChoice` vraća istu listu (novi niz, isti sadržaj) za duplikat ili kad ih je već 10.
  - `searchChoices` izbacuje izabrane po `id` i vraća najviše 5.
  - `plannedDaysRange(5, 3)` je `{ first: 4, last: 5 }`, a za `next >= current` je `null`.
  - `trip-api.ts`: `fetch` koji baci `AbortError` se prosljeđuje dalje (pozivalac ga ignoriše),
    a svaka druga greška mreže je `{ kind: "unknown" }`. `id` ide kroz `encodeURIComponent`.
  - `TripForm`:
    - submit se ignoriše dok je `pending`;
    - u izmjeni, ako `plannedItemsBeyond(trip, next) > 0`, umjesto slanja prikazuje panel
      `plannedDays` (poruka iz `plannedDaysRange`); "Obriši dane i sačuvaj" šalje
      `removePlannedDays: true`;
    - `planned-days` problem sa servera otvara isti panel sa serverovim `itemCount`;
    - ostali problemi idu u `role="alert"` poruku (`invalid`, `trip-limit`, `destination-limit`,
      `not-found` → `destinationGone` pri kreiranju i `tripGone` pri izmjeni, `unknown`);
      `session` rješava pozivalac.
  - `DestinationPicker`: combobox (`role="combobox"`, `aria-expanded`, `aria-controls`, strelice
    gore/dolje, Enter dodaje, Esc zatvara), debounce 300 ms, `GET /api/search?q=…&language=…`
    sa novim `AbortController` po upitu; 429 i druge greške → `searchError`. Chipovi imaju
    dugmad ↑ ↓ × sa `aria-label` iz `moveUp`/`moveDown`/`remove`; na limitu se polje
    onemogućava i prikazuje `destinationLimit`.
  - `TripDialog`: nativni `<dialog>` + `showModal()`, `lockPageScroll` dok je otvoren, Esc
    (`cancel` uz `preventDefault`) i klik na pozadinu zovu `onClose`; po zatvaranju fokus se
    vraća elementu koji je bio fokusiran pri otvaranju (obrazac iz `weather-pill.tsx`).
    Ulaz je `opacity` + `translateY`, bez pokreta uz reduced motion.
  - Izgled: polja su pill kao na prijavi i u postavkama (`settings.module.css`); prekidač
    "Znam datume / Još ne znam" je segmentirani pill sa `aria-pressed`; stepperi imaju `−`/`+`
    sa `aria-label` iz `fewer`/`more` i onemogućeni su na granicama; date inputi dobijaju `min`/`max`.

- [ ] **Step 1: Napiši testove koji padaju** (`trip-form.test.mjs`; "danas" je `"2027-05-13"`):
  - `emptyTripForm starts undated for two travellers`: `knowsDates` `false`, `dayCount` 3,
    `travelers` 2, bez destinacija.
  - `formFromTrip keeps dates and destination order`: putovanje 12.–14. maj sa destinacijama
    `[mostar, blagaj]` → `knowsDates` `true`, `endDate` `"2027-05-14"`, iste destinacije istim
    redom; putovanje bez datuma → `knowsDates` `false`, `dayCount` iz putovanja.
  - `setKnowsDates converts between dates and a day count`: 12.–14. → `false` daje `dayCount` 3;
    `{ dayCount: 4, startDate: "2027-05-12" }` → `true` daje `endDate` `"2027-05-15"`; bez
    `startDate` `endDate` ostaje `""`.
  - `validateTripForm checks the title`: `"   "` → `required`; 101 znak → `tooLong`; 100 znakova
    uz razmake okolo → bez greške.
  - `validateTripForm checks dates in order`: prazan kraj → `missing`; kraj 11. uz početak 12.
    → `order`; početak `"1999-12-31"` → `range`; `"2032-05-14"` → `range`; `"2032-05-13"` uz
    kraj isti dan → bez greške; 12. maj – 11. jun (31 dan) → `tooLong`; 12. maj – 10. jun → bez
    greške; uz `knowsDates: false` prazni datumi nisu greška.
  - `tripRequestFromForm sends a start date and derived day count`: 12.–14. → `startDate`
    `"2027-05-12"`, `dayCount` 3; bez datuma → `startDate` `null`, `dayCount` iz stanja; naslov
    trimovan; `destinationIds` istim redom; `removePlannedDays` kako je proslijeđeno.
  - `addDestinationChoice ignores duplicates and the limit`, `moveDestinationChoice swaps
    neighbours` (`[a,b,c]`, 2, −1 → `[a,c,b]`; 0, −1 i 2, +1 → nepromijenjeno).
  - `searchQueryReady needs two characters` (`" M "` → `false`, `"Mo"` → `true`),
    `searchChoices drops chosen destinations and keeps five` (7 stavki, jedna izabrana → 5,
    bez izabrane), `plannedDaysRange returns the removed days`.
- [ ] **Step 2: Pokreni** `node --experimental-strip-types --test app/lib/trip-form.test.mjs`.
  Expected: FAIL (`emptyTripForm` i ostale funkcije nisu exportovane iz `trips.ts`).
- [ ] **Step 3: Implementiraj** funkcije forme u `trips.ts` po Interfaces i pravilima.
- [ ] **Step 4: Pokreni** isti test. Expected: PASS.
- [ ] **Step 5: Implementiraj** `trip-api.ts` (po uzoru na `use-saved-places.ts`: `apiFetch`, pa
  `tripProblem(response.status, await response.json().catch(() => null))`) i komponente
  `TripDialog`, `DestinationPicker`, `TripForm` sa CSS modulima.
- [ ] **Step 6: Pokreni** `npm test`, `npm run lint`, `npm run typecheck`. Expected: sve prolazi.
- [ ] **Step 7: Checkpoint**, prijedlog poruke: `Add the trip form with a destination picker`.

### Task 3: Lista `/trips`

**Files:**
- Modify: `web/app/trips/page.tsx`
- Create: `web/app/trips/trips-view.tsx`, `web/app/trips/trip-row.tsx`, `web/app/trips/trips.module.css`,
  `web/app/components/trips/trip-arch.tsx`, `web/app/components/trips/trip-arch.module.css`

**Interfaces:**
- Consumes: Task 1 (`groupTrips`, `localToday`, `formatTripDates`, `text.*.trips`), Task 2
  (`listTrips`, `createTrip`, `useSessionExpiry`, `TripDialog`, `TripForm`).
- Produces: `TripArch({ destination, sizes, className }: { destination: TripDestination | undefined; sizes: string; className?: string })`
  (Task 4 ga koristi u zaglavlju).
- Pravila:
  - `page.tsx` vraća `<TripsView />`. `TripsView` čita `token` iz `useAuth()`, učitava
    `listTrips` sa `AbortController`, a "Pokušaj ponovo" učitava ponovo. `session` problem →
    `useSessionExpiry("/trips")`. `today = localToday(new Date())` se računa jednom po učitavanju.
  - Zaglavlje: `trips.title` u dva reda (drugi u Fraunces kurzivu), redovi rastu pri učitavanju
    kao u `settings/page.tsx` (`tok.lineMask` / `tok.line`), `description` i primarni
    `MagneticButton` "Novo putovanje" koji otvara `TripDialog` sa `TripForm`. Uspjeh kreiranja →
    `router.push(`/trips/${id}`)`.
  - Grupe: `<section aria-labelledby>` sa naslovom grupe; red je `<article>` sa
    `TripArch` (fotografija prve destinacije), naslovom kao linkom koji se proteže preko reda
    (obrazac `.link` iz `explore/destination-card.module.css`), `formatTripDates`, destinacijama
    spojenim sa ` · ` (ili `noDestinations`) i `travelers(n)`. Dug naslov se prelama
    (`overflow-wrap: anywhere`).
  - `TripArch`: plitki široki luk (motiv iz `AGENTS.md`) sa `DestinationPhoto`
    (`destinations/[slug]/destination-photo.tsx`, `alt=""` jer naziv stoji u tekstu) ili
    `CardPlaceholder` (`explore/card-placeholder.tsx`, `showType={false}`) kad nema slike ili se
    ne učita (`onUnavailable`). Ispod luka `PhotoCredit` (`components/tok/photo-credit.tsx`,
    label `trips.photo`) kad slika postoji; kredit je izvan rastegnutog linka (`position:
    relative; z-index` iznad njega). Luk se otkriva odozdo (`clipPath` kao u kartici
    "Istraži"), bez toga uz reduced motion.
  - Stanja: `loading` (`role="status"`), greška (`role="alert"` + retry), prazno stanje
    (`emptyTitle`, `emptyText`, ghost `MagneticLink` na `/explore` i primarno "Novo putovanje").

- [ ] **Step 1: Implementiraj** `TripArch`, `TripRow`, `TripsView`, `page.tsx` i stilove.
- [ ] **Step 2: Pokreni** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
  Expected: sve prolazi; build prijavljuje rutu `/trips`.
- [ ] **Step 3: Checkpoint**, prijedlog poruke: `Show trips grouped by status with a create dialog`.

### Task 4: Detalji `/trips/[id]` (izmjena, brisanje, dani)

**Files:**
- Create: `web/app/trips/[id]/page.tsx`, `web/app/trips/[id]/trip-view.tsx`,
  `web/app/trips/[id]/delete-trip-dialog.tsx`, `web/app/trips/[id]/trip.module.css`

**Interfaces:**
- Consumes: Task 1 (`formatTripDates`, `formatTripDay`, `text.*.trips.details`), Task 2
  (`getTrip`, `updateTrip`, `deleteTrip`, `useSessionExpiry`, `TripDialog`, `TripForm`),
  Task 3 (`TripArch`).
- Produces: `TripView({ id }: { id: string })`, `DeleteTripDialog({ trip, open, onClose, onDeleted }: { trip: TripDetails; open: boolean; onClose(): void; onDeleted(): void })`.
- Pravila:
  - `page.tsx`: `export default async function TripPage({ params }: { params: Promise<{ id: string }> })`
    čeka `params` i vraća `<TripView id={id} />`.
  - `TripView`: `getTrip` sa `AbortController`. `not-found` (i nevaljan Guid, jer ruta API-ja
    ima `{id:guid}`) prikazuje `details.notFound` + link `details.back`, bez retry. `session` →
    `useSessionExpiry(`/trips/${id}`)`. Ostale greške → `loadError` + retry.
  - Zaglavlje: link `details.back` na `/trips`, naslov (Fraunces), `formatTripDates`,
    `travelers(n)`, chipovi destinacija kao linkovi na `/destinations/{slug}`, `TripArch` prve
    destinacije, ghost pill "Uredi" i mali ghost pill "Obriši".
  - "Uredi" otvara `TripDialog` sa `TripForm trip={trip}`; `submit` zove `updateTrip`, na
    uspjeh zamjenjuje `trip` odgovorom, zatvara dijalog i najavljuje `details.saved`
    (`aria-live="polite"`).
  - `DeleteTripDialog`: `deleteTitle(trip.title)`, `deleteText`, dugmad `keep` i
    `deleteConfirm` (`pending` dok traje). 204 i 404 → `onDeleted()` →
    `router.push("/trips")`; `session` → `useSessionExpiry`; ostalo → `deleteError`.
  - Dani: `<ol>` sa `formatTripDay(day.dayNumber, day.date, language)`. Dan bez stavki
    prikazuje `details.emptyDay`; dan sa stavkama prikazuje nazive mjesta po `order` (itinerar
    ih kasnije puni).

- [ ] **Step 1: Implementiraj** `page.tsx`, `TripView`, `DeleteTripDialog` i stilove.
- [ ] **Step 2: Pokreni** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
  Expected: sve prolazi; build prijavljuje dinamičku rutu `/trips/[id]`.
- [ ] **Step 3: Checkpoint**, prijedlog poruke: `Add the trip page with edit and delete`.

### Task 5: Dokumentacija i završna provjera

**Files:**
- Modify: `ROADMAP.md`, `AGENTS.md`
- Add: `docs/superpowers/plans/2026-12-23-trips-pages.md` (ovaj plan)

- [ ] **Step 1: `ROADMAP.md`**: čekira se "Stranice `/trips` i `/trips/[id]` (PR 2)".
- [ ] **Step 2: `AGENTS.md`**, u "Frontend i dizajn" jedan red: Putovanja (`app/trips/`) su
  bez hero fotografije; red i zaglavlje nose luk sa fotografijom prve destinacije (obris BiH
  bez nje) i vidljiv kredit; forma je `components/trips/trip-form.tsx` u nativnom `<dialog>`,
  ista za kreiranje, izmjenu, "Dodaj u plan" i dashboard; pravila datuma i grupisanja su u
  `app/lib/trips.ts`.
- [ ] **Step 3: Završna provjera** iz `web/`: `npm run lint`, `npm run typecheck`, `npm test`
  (navesti broj testova), `npm run build`. Backend se ne mijenja, pa `dotnet test` nije potreban.
- [ ] **Step 4: Checkpoint**, prijedlog poruke: `Document the trips pages`. Pitaj korisnika da
  li da commitam, pushnem i otvorim PR prema `main`.

## Verifikacija (za korisnika, browser provjera nije moguća)

Pokrenuti `docker compose up -d`, API (`dotnet run --project api/TravelPlanner.WebAPI`) i
`npm run dev` u `web/`, pa pogledati:
1. `/trips` bez putovanja → prazno stanje → "Novo putovanje" bez datuma → otvara se `/trips/{id}`
   sa 3 dana bez datuma.
2. "Uredi" → "Znam datume" → 12.–14. maj → dani dobijaju datume; dodaj Mostar i Blagaj, promijeni redoslijed.
3. `/trips` → putovanje je u grupi "Nadolazeća" sa fotografijom i kreditom.
4. Skrati na 1 dan (bez stavki nema upozorenja) → obriši putovanje → povratak na `/trips`.
5. `/trips/abc` i odjava pa `/trips` → stanje "ne postoji" i login.
6. BS/EN prekidač na obje stranice; reduced motion u sistemu.
