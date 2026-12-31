# Budžet

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Budžet

- **Dizajn** je u `docs/superpowers/specs/2026-12-26-budget-design.md`. API (`BudgetEndpoints`) i ekrani su gotovi.
- **Redizajn "Broj" je u toku** (grana `redesign/budget`): izgled i ponašanje su u `docs/superpowers/specs/2026-12-31-budget-number-design.md`, a tri sesije i
  dokle se stiglo u `docs/superpowers/plans/2026-12-31-budget-number.md`. Pravila crteža su gotova (`lib/budget-number.ts`, `lib/budget-bands.ts`), a ekrani ih
  još ne koriste.
- **Novac je `decimal` u KM.** Iznos je cijeli broj feninga: treća decimala se odbija (`KmAmount.IsValid`), ne zaokružuje se.
  EUR se samo prikazuje i računa iz KM zbira, a ne upisuje.
- **Pravila žive u entitetima** (`Expense.Create`/`Update`, `Trip.SetPlannedBudget`). `BudgetService` radi validaciju sa
  porukama, vlasništvo i limite. AI alat `add_expense` ide kroz `IBudgetService`.
- **Troškovi imaju svoj repozitorij** (`IExpenseRepository`): dodavanje troška ne učitava itinerar i ne mijenja `Trip.UpdatedAt`.
  `Trip.Expenses` je samo za čitanje.
- **Dan troška** (`Expense.TripDayId`, u API-ju `dayNumber`) nije obavezan; `null` je trošak cijelog puta. Veza je na `TripDay`, pa trošak prati broj dana, a ne
  datum. Kad se putovanje skrati, trošak sa obrisanog dana ostaje, samo bez dana (`ON DELETE SET NULL`), i ne traži potvrdu, jer novac ostaje. `PUT` mijenja
  sva polja, pa klijent uvijek šalje i dan.
- **`GET /api/budgets`** i `trips` u `GET /api/dashboard` uz svako putovanje nose svih pet kategorija, broj putnika i prvu destinaciju (sa fotografijom i
  kreditom), uvijek istim brojem upita.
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
- **404**: nepoznat trošak nosi `expense-not-found`, nepoznat dan `day-not-found`, a tuđe ili obrisano putovanje je bez koda. Izmjena koja izgubi trku sa
  brisanjem ili skraćivanjem u drugom tabu dobija isti odgovor, ne 500.
