# Budžet, "Broj": plan izvođenja

> **Za izvršavanje:** `superpowers:executing-plans`. **Jedna sesija je jedan Task.** Sljedeću pokreće korisnik; ne prelaziti u nju sam.
> Koraci su `- [ ]` i označe se čim su gotovi, jer nova sesija zna samo ono što piše ovdje i u specu.

**Spec:** `docs/superpowers/specs/2026-12-31-budget-number-design.md` (mjere, boje, kretanje, riječi, stanja, API). Čita se prvi.

**Cilj:** `/budget` i `/trips/[id]/budget` pokazuju ostatak novca kao veliki broj sa vodom, a trošak se upiše na traci svoje kategorije.

**Arhitektura:** API dobija dan troška i bogatiji pregled. Na webu su pravila čiste funkcije u `app/lib`, izmjene vodi jedno skladište bez
Reacta, a crtež je zaseban modul koji vode opruge mimo React stanja. Obje rute dijele scenu u grupi `(budget)`, kao prijava i registracija.

**Stack:** ASP.NET Core, EF Core, Next 16, React 19, CSS Modules, `motion`. Bez novih paketa.

**Grana:** `redesign/budget`, sve tri sesije. Aplikacija radi poslije svake.

## Global Constraints

- Test prvo. Commit samo kad ga korisnik u toj sesiji dozvoli, push nikad bez zahtjeva. `web/next.config.ts` ima korisnikovu ličnu izmjenu: ne dirati i ne
  commitovati.
- Korisnik je za ovaj zadatak dozvolio pregledač i lokalni testni nalog (sve tri sesije). Playwright MCP nema Chrome: koristi se vlastita skripta sa
  `playwright-core` i `channel: "msedge"`, kao u `budzet-prototip/work/look.mjs`. Pravi telefon provjerava korisnik.
- Odgovori korisniku su na bosanskom. Tekstovi idu kroz `i18n.ts` na BS i EN, bez rodnih oblika. Boja uvijek stoji uz naziv, fotografija uvijek ima kredit.
- Od 900 px je računar. Isti upit stoji u `lib/budget-scene.ts` (Task 2) i u CSS-u, i test ih poredi.
- Moduli u `app/lib` nemaju runtime uvoze (Node testovi ih učitavaju takve kakvi jesu), pa podatke primaju kao argument.
- Novac se ne prikazuje kao upisan dok server ne potvrdi. Izmjene idu jedna po jedna.
- Dodir 44 px, vidljiv fokus, `prefers-reduced-motion`. Kad ništa ne miče, nema ni kadrova.
- Next 16: prije koda pročitati `web/AGENTS.md` i vodič u `web/node_modules/next/dist/docs/app/`. Za `motion` i `web/.agents/skills/motion/SKILL.md`.

## Review Focus

1. **Dvoklik, spor server i izgubljen odgovor:** jedan trošak, i kad se "Poništi" klikne dvaput. → Task 1 (`createExpenseAdder` sa danom), Task 2 (`budget-store`)
2. **Putovanje skraćeno u drugom tabu dok je forma otvorena:** novac se upiše bez dana ili forma to kaže, nikad 500. → Task 1 (API trke), Task 2 (`budget-store`)
3. **0,01 KM uz 100.000 KM i 1.000.000,00 na 360 px:** svaki iznos ima vidljivu traku, a broj stane. → Task 1 (`budget-bands`, `budget-number`)
4. **Bez fotografije, bez destinacije, naziv od 100 znakova, 50 putovanja:** ništa ne izlazi iz svog mjesta. → Task 2 i 3 (testovi stila, pregledač)
5. **Ponoć i kraj puta dok je stranica otvorena:** "danas", dnevni iznos i početni dan forme se promijene sami. → Task 1 (`budget.ts`), Task 2 (`useSarajevoToday`)

## Task 1: Temelj (sesija 1)

### 1a: Dan troška u API-ju

**Files:** Modify `Expense.cs`, `BudgetRequests.cs`, `BudgetResponses.cs`, `BudgetService.cs`, `IExpenseRepository.cs`, `ExpenseRepository.cs`, `ApplicationDbContext.cs`,
`BudgetEndpoints.cs`; Create migracija `AddExpenseDay`; Test `ExpenseTests.cs`, `BudgetServiceTests.cs`, `BudgetEndpointsTests.cs`, `ExpenseRepositoryTests.cs`,
`ApplicationDbContextModelTests.cs`, `InMemoryExpenseRepository.cs`.

**Interfaces:**
- `Expense.Create(Guid tripId, ExpenseCategory category, decimal amountKm, string? description, DateTimeOffset now, Guid? tripDayId = null)`,
  `Update(ExpenseCategory category, decimal amountKm, string? description, Guid? tripDayId)`, `TripDayId`, `TripDay`
- `ExpenseRequest(string? Category, decimal? AmountKm, string? Description, int? DayNumber = null)`
- `ExpenseResponse(Guid Id, string Category, decimal AmountKm, string? Description, int? DayNumber, DateTimeOffset CreatedAt)`
- `IExpenseRepository.FindDayIdAsync(Guid tripId, int dayNumber, Guid userId, CancellationToken)` → `Guid?`; `SaveChangesAsync` baca `UnknownTripDayException` kad je dan nestao

- [x] Testovi koji padaju: dan se upiše, promijeni i ukloni; izostavljen dan je `null`; nepoznat dan (0, -1, 4 od 3, tuđe putovanje) je 404 `day-not-found` i ništa se ne
  upiše; na izmjeni nepoznat trošak ide prije nepoznatog dana; pun limit ide prije dana.
- [x] PostGIS testovi koji padaju: skraćivanje putovanja ostavi trošak bez dana i zbir isti; produženje ga ne vraća; dan obrisan između čitanja i upisa je `day-not-found`, i kod
  dodavanja i kod izmjene; putovanje obrisano u istom trenutku je 404 bez koda.
- [x] Model test: `TripDayId` je opcioni strani ključ sa `SetNull`.
- [x] Implementacija, pa `dotnet ef migrations add AddExpenseDay`. Migracija samo dodaje kolonu, indeks i strani ključ.

### 1b: Pregled sa kategorijama, putnicima i fotografijom

**Files:** Modify `BudgetResponses.cs`, `BudgetService.cs`, `IExpenseRepository.cs`, `ExpenseRepository.cs`, `TripPresentation.cs`, fake repozitorij; Test `BudgetServiceTests.cs`,
`DashboardServiceTests.cs`, `BudgetEndpointsTests.cs`, `ExpenseRepositoryTests.cs`.

**Interfaces:**
- `TripBudgetSummaryResponse(Guid TripId, string Title, DateOnly? StartDate, DateOnly? EndDate, int DayCount, int Travelers, TripDestinationResponse? Destination, decimal? PlannedKm,
  decimal TotalKm, IReadOnlyList<CategoryTotalResponse> ByCategory, DateTimeOffset UpdatedAt)`; `TripBudgetResponse` dobija `Destination` poslije `Travelers`
- `IExpenseRepository.SumByCategoryAsync(Guid userId, CancellationToken)` → `IReadOnlyList<CategorySum>`, `CategorySum(Guid TripId, ExpenseCategory Category, decimal AmountKm)`
- `TripPresentation.FirstDestination(Trip)` → `TripDestinationResponse?`

- [x] Testovi koji padaju: svih pet kategorija istim redom i sa nulom; zbir jednak zbiru kategorija; prva destinacija je ista kao `destinations[0]` u putovanju; fotografija bez
  kredita je `null`; putovanje bez destinacije je `null`; tuđi troškovi se ne broje.
- [x] PostGIS test: broj upita za `ListAsync` je isti za jedno i za tri putovanja sa troškovima.
- [x] Implementacija: `ListAsync` = `ITripRepository.ListForUserAsync` + `SumByCategoryAsync`.

### 1c: Klijent zna za dan

**Files:** Modify `api.ts`, `budget.ts`, `i18n.ts`, `trips/[id]/budget/expense-form.tsx`, `destinations/[slug]/add-stay-cost.tsx`; Test `budget.test.mjs`.

- [x] Testovi koji padaju: isti trošak na drugom danu nije isti trošak (`findAdded`, `createExpenseAdder`); bosanski brojevi se traže po njemačkim pravilima, jer Edge i Chrome
  ne znaju bosanska (`numberFormat("bs").resolvedOptions().locale`).
- [x] Tipovi, `saysTheSame` sa danom. Stara forma vraća dan koji je trošak imao, a nov trošak nema dan.

### 1d: Pravila za novac i dane

**Files:** Modify `lib/budget.ts`; Test `budget.test.mjs`.

**Interfaces:**
- `budgetFigure(plannedKm, totalKm): BudgetFigure`, `BudgetFigure = PlanState & { level: number }`; bez plana je `amountKm` ono što je potrošeno
- `sumKm(amounts: readonly number[]): number`
- `daysToSpend(timing: TripTiming, dayCount: number): number`, `perDay(leftKm: number, days: number): number | null` (`null` za jedan dan i za prošlo)
- `expenseDays(expenses: readonly Expense[], timing: TripTiming): ExpenseDay[]`, `ExpenseDay = { dayNumber: number | null; today: boolean; totalKm: number; expenses: Expense[] }`
- `todayIn(timing: TripTiming): number | null`: današnji dan puta, i dan na kojem forma počinje

- [x] Testovi koji padaju: figura bez plana, sa ostatkom, tačno potrošena i preko; nivo najmanje 0,05 dok ima ičega; 0,1 + 0,2; dnevni iznos nadolje; zadnji dan; prošlo; "Bez dana"
  prvi; današnji dan i kad je prazan; u danu najstariji prvi.

### 1e: Broj i voda

**Files:** Create `scripts/build-budget-digits.mjs`, `lib/budget-digits.ts` (generisan), `lib/budget-number.ts`; Test `budget-number.test.mjs`.

**Interfaces:**
- `BUDGET_DIGITS: DigitFont`, `DigitFont = { units; glyphs: Record<string, { advance; d }>; kerning }`: cifre, tačka i zarez. "KM" i ostalo su običan tekst
- `DIGIT_HEIGHT` (0,7 veličine slova), `layDigits(text, font): { digits: { char; x }[]; width }` (u veličinama slova), `numberSize(text, font, { width, height }): number`
- `NumberBox = { x; y; size; width }` (`y` je linija na kojoj cifre stoje), `Water = { level; tilt; time }`, `surfaceAt(x, box, water): number`,
  `waterPaths(box, water, rings): { front; back; line } | null` (`null` kad su cifre suhe), `tiltFor(amountKm): number`, `waterLife(seconds): number` (brzina kojom teče `time`)
- `Ring = { x; strength; band: number | null; age }`, `ringHeight(x, band, rings): number`, `RING_SECONDS`

- [x] Testovi koji padaju: veličina se ne mijenja kad se promijene samo cifre; 1.000.000,00 stane u 320 px; površina na nivou 0 je na dnu cifara, a na 1 iznad njih; nagib ne mijenja
  količinu; talas se smiri do 5 s; prsten slabi sa vremenom i razdaljinom i ne prelazi između broja i traka.

### 1f: Trake i mlaz

**Files:** Create `lib/budget-bands.ts`; Test `budget-bands.test.mjs`.

**Interfaces:**
- `CATEGORY_COLORS: Record<ExpenseCategory, { fill; light; ink }>`, `EMPTY_BAND`, `GHOST_OPACITY`
- `bandShares(byCategory): BandShare[]`, `BandShare = { grown; share }` (ovo ide na opruge), `bandRoom(text: BandText, wide): BandRoom`, `BandText = { start; end; name; amount }` (izmjereno na
  stranici, od lijeve ivice traka), `bandLength(share, room): number`, `ghostLength(byCategory, category, amountKm, room): number`, `amountInset(wide): number`
- `Band = { index; left; right; top; height; open }`, `trackPath(band): string`, `bandPaths(band, end, time, ripple): { fill; line }`; `end` je `band.left + bandLength(…)`, a `ripple` `ringHeight(end, index, rings)`
- `POUR = { hit: 0.27, over: 0.82 }`, `pourWay(number, surface, band, end): PourWay`, `pourPath({ ...way, amountKm, wide }, seconds, back): string | null`, `splashDrops(seconds): { x; y; r }[]`, `SPLASH_SECONDS`

- [x] Testovi koji padaju: 0,01 KM uz 100.000 KM ima vidljivu traku; najveća staje prije iznosa i "+"; nula nema traku; najveća je duža od manje; mlaz ne postoji prije početka i poslije kraja,
  krene od broja i završi u traci, a unazad obrnuto.
- [x] Vizuelna provjera van repoa: ove putanje nacrtane pored prototipa, 1440, 900, 390, 360 i 320 px, BS i EN. Slike su u `budzet-prototip/slike/pravila-*.png`.

### 1g: Provjera i dokumentacija

- [x] `AGENTS.md`: dan troška, pregled, `day-not-found`, brojevi u pregledaču, generisane cifre. Ostalo u Task 3.
- [x] Migracija na `travelplanner_test` i na razvojnu bazu. `dotnet test` sa PostGIS testovima, lint, typecheck, `npm test`, build; brojevi u izvještaj.
- [x] Skripta za testni nalog sa danima u `budzet-prototip/work/` (bez naloga i lozinke).

## Task 2: Budžet jednog putovanja (sesija 2)

**Prije koda:** spec, ovaj plan, prototip (`broj-putovanje-*`, `broj-upis-*`), `app/(auth)/` kao uzor za zajedničku scenu, `app/recommendations/` kao uzor za crtanje
(`springs.ts`, `parts.ts`, `places-drawing.ts`), stari `trips/[id]/budget/budget-view.tsx` za stanja i greške.

### 2a: Izmjene bez Reacta

**Files:** Create `lib/budget-store.ts`; Test `budget-store.test.mjs`. Uzor: `lib/overview-store.ts`.

**Interfaces:** `createBudgetStore(budget: TripBudget, api: BudgetApi)` → `{ subscribe, getSnapshot, save(request, expense?), remove(expense), setPlan(plannedKm), undo(), dismiss(), replace(budget) }`.
Izmjene vraćaju `Promise<ChangeProblem | "busy" | null>`. Snapshot je `{ budget; sending; message; movement }`:
`message = { id; kind: "added" | "changed" | "removed" | "plan" | "expense-gone" | "not-undone"; expense?; plannedKm?; canUndo } | null`,
`movement = { id; direction: "in" | "back"; category; amountKm } | null`. `BudgetApi` ima `read`, `adder()`, `update`, `remove`, `setPlan`.

- [x] Testovi koji padaju: jedna po jedna (druga je `"busy"`); `movement` tek poslije potvrde; "Poništi" za upis, izmjenu, brisanje i plan; dva klika na "Poništi" su jedno; ponovni upis poslije brisanja
  ide kroz `adder`; izgubljen odgovor ne upiše dvaput; `expense-not-found` pročita budžet i javi `expense-gone`; `day-not-found` pročita budžet i ostavi formu; neuspjelo "Poništi" može ponovo.

### 2b: Forme

**Files:** Move iz `trips/[id]/budget/` u `components/budget/`: `expense-form`, `plan-form`, `km-field`, `form-problem`, `amount`, `use-sending`; Modify `dashboard/trip-dialogs.tsx`, `share-dialog.tsx`,
`add-stay-cost.tsx`, `i18n.ts`; Create `components/budget/budget-form.module.css`; Test `budget-form-style.test.mjs`.

**Interfaces:** `ExpenseForm({ trip, expense?, category, onCategory, chooseCategory, onDraft?, save, remove, onCancel })`, gdje `trip` daje dane i "danas", `chooseCategory` crta pet dugmadi (Pregled), a bez njega
kategoriju određuje traka; `PlanForm({ budget, onDraft?, save, onCancel })`.

- [x] Iznos, dan (`<select>`, `appearance: base-select` gdje postoji), opis, "Upiši", "Odustani", "Obriši trošak" bez potvrde. Plan sa ±50 i rečenicom.
- [x] Forma na Pregledu radi kao i prije, sa danom.
- [x] Ostalo što druge stranice uvoze iz `trips/[id]/budget/` radi i poslije selidbe: `FormProblem` (`share-dialog`, `add-stay-cost`), `KmField`, `kmErrorText` i `useSending`
  (`add-stay-cost`).
- [x] Kategorija "Smještaj" je na EN "Stays", i u trakama i u formama i na Pregledu.

### 2c: Stranica bez kretanja

**Files:** Create `app/(budget)/layout.tsx`, `budget-scene.tsx`, `trip-budget.tsx`, `budget-words.tsx`, `category-bands.tsx`, `expense-days.tsx`, `budget-message.tsx`, `trip-photo.tsx`, `rolling-amount.tsx`,
`budget.module.css`, `trips/[id]/budget/page.tsx`; Create `lib/budget-scene.ts` (ivica fotografije, mjere po širini) sa testom; Delete stara ruta `app/trips/[id]/budget/`; Modify `i18n.ts`;
Test `budget-style.test.mjs` (nova putanja), `budget-scene.test.mjs`.

- [x] Test stila koji pada: isti prelom u CSS-u i `WIDE_QUERY`; isti razmak iznosa od ivice u CSS-u i `amountInset`; svako kretanje staje uz `prefers-reduced-motion`; 44 px; dug naziv se prelomi, iznos nikad.
- [x] Sva stanja iz speca: učitavanje, greška, nema putovanja, istekla sesija, bez plana, bez troškova, preko plana, tačno potrošen, bez fotografije. BS i EN, "Uz EUR".
- [x] Pet traka stane u 765 px visine na 1440 px širine, i u 640 px. Ispod 380 px širine iznosi u trakama nemaju "KM".

### 2d: Crtež i kretanje

**Files:** Move `recommendations/springs.ts` i `parts.ts` u `components/tok/` (Preporuke uvoze odatle); Create `app/(budget)/budget-drawing.ts`.

**Interfaces:** `createBudgetDrawing(root, { still })` → `{ show(figure, options), draft(draft | null), pour(movement, onHit), stir(x), resize(), destroy() }`; `show` prima i `k` (0 `/budget`, 1 putovanje).

- [x] Ulazak, odbrojavanje, voda, trake, forma u traci, mlaz, kapi, prstenovi, smirivanje; opruge i trajanja iz speca. Kako se pravila iz `budget-number.ts` i
  `budget-bands.ts` slažu u jednu sliku pokazuje `budzet-prototip/work/pravila.mjs`.
- [x] Širine naziva i iznosa se mjere kad se promijene raspored, jezik ili iznosi, nikad u kadru. Prikazani iznos ne ide ispod nule (`layDigits` ne zna minus).
- [x] Bez kadrova kad ništa ne miče (provjera brojačem kadrova). Rad po kadru do 4 ms.
- [ ] Do 8 ms uz četiri puta sporiji procesor. Izmjereno u produkcijskoj verziji: medijana 7,8 do 8,7 ms, a najsporijih 5 % kadrova preko 16 ms.

### 2e: Pregledač

- [x] 1440 × 900, 1440 × 765, 1366 × 640, 1920 × 1080, 1024, 900, 768, 430, 390 i 360 px; BS i EN; miš, tastatura, dodir; `prefers-reduced-motion`; zumiran tekst 200 %; poređenje sa slikama u `budzet-prototip/slike/`.
- [x] Upis, izmjena, brisanje, plan i svako "Poništi" sa sporim i prekinutim serverom.
- [x] Sve provjere iz `AGENTS.md`. Korisniku: šta da pogleda, šta nije provjereno i rečenica za sesiju 3. Ispravke koje da idu odmah.

## Task 3: Svi budžeti i ostalo (sesija 3)

### 3a: `/budget`

**Files:** Create `app/(budget)/all-budgets.tsx`, `trip-rows.tsx`, `lib/budget-rows.ts` (visine redova, redoslijed, riječi stanja) sa testom, `budget/page.tsx`; Delete `app/budget/`; Modify `budget-scene.tsx`, `lib/budget-store.ts`,
`i18n.ts`.

- [x] Testovi koji padaju: prvi red se smanji koliko drugi naraste, pa je visina liste ista; redoslijed iz `groupTrips`; "danas", "sutra", "za 53 dana"; odgovor izmjene zamijeni red i zadrži `updatedAt`.
- [x] Fotografije kao linkovi, miš i fokus pokazuju putovanje desno, ljepljiva desna strana za dugu listu, telefon, prazno stanje, 1, 6 i 50 putovanja.

### 3b: Prelaz

- [x] Izabrana fotografija se otvori u stranicu putovanja i nazad, ostali redovi odu, broj i trake pređu na novo mjesto (mjere se staro i novo mjesto, kreće se kroz `transform`). Prvo pročitati vodič za Next navigaciju.
- [x] Nazad i naprijed u pregledaču, brzi klikovi, otvaranje u novom tabu, direktna adresa, `prefers-reduced-motion`.

### 3c: Pregled i stranica putovanja

**Files:** Modify `dashboard/trip-dialogs.tsx`, `dashboard/open-trip.tsx`, `trips/[id]/trip-budget-line.tsx`, `components/trips/day-bridge.tsx`; Delete `components/budget/bridge-gauge.tsx` sa stilom, a iz `lib/bridge-gauge.ts` sve osim
onoga što treba mostu na Pregledu.

- [x] Red "Budžet" na stranici putovanja: ostatak, tanka traka po kategorijama i link. Most na Pregledu ostaje isti.
- [x] Bez neiskorištenih tekstova, stilova i komponenti. `useShowEur` ostaje (koriste ga i `stay-board` i `stay-detail`), kao i `waterShare` za most na Pregledu.

### 3d: Završetak

- [x] `AGENTS.md` (budžet, dizajn, izuzetak za sabiranje na klijentu), `README.md`, `ROADMAP.md`; stari spec dobija napomenu da ga je izgled iz ovog zamijenio.
- [x] Pregled cijelog koda grane (`/code-review`), ispravke, sve provjere iz `AGENTS.md`, pregledač kao u 2e na obje stranice i na Pregledu.
- [x] Testni nalozi iz razvojne baze (`budzet.*@example.com`): pitati korisnika da li da se obrišu.

## Rad u pregledaču

1. `docker compose up -d`; API iz `api/`: `dotnet run --project TravelPlanner.WebAPI` (port 5138); web iz `web/`: `npm run dev` (port 3000), Node preko `fnm` (vidi `CLAUDE.md`).
   Pokrenuti ih u pozadini i na kraju ugasiti samo njih, po id-u zadatka.
2. Testni nalog pravi `node seed.mjs <fajl za nalog> --more` iz `../Materijali za travel-planner-bih/budzet-prototip/work/`: svaki put nov, sa izmišljenim putovanjima, od kojih je prvo uvijek
   četvrti dan u toku. `--more` dodaje rijetka stanja. Fajl za nalog ide u privremeni folder sesije, nikad u repo ni u odgovor. Kad token istekne, ista naredba ga obnovi.
3. Slike prijavljenih stranica pravi `node app.mjs <fajl za nalog> <folder> "naziv|1440|900|/trips/{0}/budget"` iz istog foldera i ispiše greške iz konzole. Za vlastite skripte: token iz fajla
   ide u `sessionStorage` pod `travelPlanner.accessToken` prije učitavanja stranice, a jezik u kolačić `travelPlanner.language`.
