# Budžet

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Budžet

- **Dizajn "Broj"** (izgled, kretanje, mjere, stanja) je u `docs/superpowers/specs/2026-12-31-budget-number-design.md`. API i pravila troškova su u
  `docs/superpowers/specs/2026-12-26-budget-design.md`; njegov izgled više ne važi.
- **Jedna scena za obje stranice** (`app/(budget)/`): `/budget` i `/trips/[id]/budget` su prazne stranice, a crta ih `budget-scene.tsx` iz layouta, pa
  fotografija, broj i trake ostaju isti elementi i samo pređu na novo mjesto. `budget-page.tsx` drži formu, poruku, fokus i skrol za oba pogleda.
  Linkovi između njih imaju `scroll={false}`. Bez `loading.tsx` Next ne učitava stranicu unaprijed, pa klik čeka server. Obje stranice i `loading.tsx` vraćaju `PageTop`:
  stranicu bez ijednog elementa Next ne odvede na vrh.
- **Podaci**: `createBudgetBook` (`lib/budget-store.ts`) drži listu i po jedno spremište za svako putovanje, a spremište šalje izmjene i "Poništi" jednu po
  jednu. Odgovor zamijeni i red u listi. Na `/budget` su troškovi nepoznati (`expenses: null`) dok se ne otvori traka. Novi trošak se u broju i traci
  pokaže tek kad ga server potvrdi i mlaz udari u traku.
- **Izmjena može završiti kad je na ekranu već drugo putovanje.** Zato spremište zna da li ga neko gleda (`watch()`): kad je forma napuštena dok se šalje,
  neuspjeh postane poruka `not-saved`, a novac se ne prelije. Poruku sa bilo kog putovanja pokazuje stranica koja je otvorena (`told`), uz njegov naziv, i
  uvijek je samo jedna. Kasni odgovor ne smije dirati formu drugog putovanja, pa svaka forma ima svoj broj.
- **Putovanje koje više ne postoji** javlja knjiga (`problem`), a `budget-scene.tsx` tada skloni cijelu stranicu. Crteži su vezani za njene elemente, pa
  `BudgetPage` ne smije sam zamijeniti svoj sadržaj nečim drugim.
- **Brisanje troška ne pita, nego se poništava**, i u prozoru na Pregledu (`addAgain`). Ko god koristi `ExpenseForm` mora ponuditi "Poništi".
- **Crtanje ide mimo Reacta**, po dijelovima označenim sa `data-part`: `budget-drawing.ts` broj, vodu, trake i mlaz, a `photos-drawing.ts` fotografije i
  riječi na redovima. Prije promjene stranice `BeforeChange` im javi da zapamte gdje šta stoji (`leave()`), a poslije nje kreću odatle (`show()`). Kad ništa
  ne miče, nema kadrova (`waterLife`), i tako treba ostati.
- **Redovi na `/budget`** (`lib/budget-rows.ts`): redoslijed je iz `groupTrips`, a prvi red se smanji koliko izabrani naraste, pa se lista ne pomjera. Red preko
  kojeg miš samo prelazi na putu do budžeta se ne bira (`headsForSide`). Na telefonu je uvijek izabrano prvo putovanje.
- **Fotografija putovanja je druga, veća slika preko one u redu.** Pregledač isprazni sliku kojoj se promijeni `sizes`, pa bi ona u redu nestala.
- **Mjere** koje znaju i crtež i CSS (prelom, ivica fotografije, veličina naziva na redu, mjesto dugmeta) stoje u `lib/budget-scene.ts`, `lib/budget-rows.ts` i
  `budget.module.css`, a poredi ih `budget-style.test.mjs`. Rep zareza visi ispod broja, pa `numberRoom` za njega ostavlja mjesto iznad rečenice.
- **Red "Budžet" na stranici putovanja** (`trip-budget-line.tsx`): ostatak, tanka traka po kategorijama (`thinBand`) i link. Traka je `aria-hidden`.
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
  nego odgovorom zamijeni budžet na ekranu. Izuzeci su dva zbira koje server ne šalje, dan u "Dan po dan" i sva putovanja na `/budget`: računa ih `sumKm`,
  u feninzima. Dijalog se ne zatvara dok se čuva, a dok jedna izmjena traje druga se ne šalje
  (`components/budget/use-sending.ts`, forme su u istom folderu). `expense-not-found` zatvori formu, ponovo učita budžet i to kaže.
  Trošak se dodaje samo kroz `expenseAdder` (`trip-api.ts`, pravila u `createExpenseAdder`), po jedan za svako otvaranje forme: kad se
  odgovor izgubi, prvo se čita budžet, pa tek onda šalje ponovo, da se trošak ne upiše dvaput.
- **"Upiši u budžet"** iz detalja smještaja (`destinations/[slug]/add-stay-cost.tsx`, račun u `lib/stay-cost.ts`): noći × sobe (soba je za
  dvoje) daju raspon, a predložena je njegova sredina. Iznos prati brojače dok ga korisnik ne upiše, poslije ga ništa ne prepisuje. Noći su
  dani manje jedan kad putovanje ide samo u tu destinaciju, inače jedna, jer se ne zna kako su podijeljene. Upis ne mijenja destinacije, a
  plan po danima samo kad korisnik označi "Upiši noći i u plan putovanja" (`stay-nights.tsx`, isključeno na početku). Tada prvo idu noći, pa
  trošak: noći se smiju poslati ponovo, a trošak ne. Ishod stoji uz objekat, kao kod "Dodaj u dan".
- **Pravila na klijentu** su u `web/app/lib/budget.ts` i računaju u feninzima. `parseKm` čita iznos kako ga ljudi pišu; tačno tri
  cifre iza separatora su hiljade ("12,505" je 12505), pa ispod polja uvijek piše kako je iznos shvaćen.
- **Prikaz iznosa** ide kroz `formatKm`, `formatEur(toEur(km))`, `formatRowSum` i `formatBudgetLine` (`i18n.ts`); na EN valuta je "BAM". Izbor
  "Uz EUR" pamti pregledač (`useShowEur`) i važi na svim ekranima budžeta.
- **Kategorije** su `accommodation`, `food`, `transport`, `activities`, `other` (`ExpenseCategories`, tim redom), i u bazi i u API-ju.
- **Limiti**: trošak 0,01-100.000 KM, plan 0,01-1.000.000 KM ili `null`, opis do 120 znakova, 500 troškova po putovanju (meki,
  409 `expense-limit`). Plan smije biti manji od potrošenog. Baza čuva sve osim broja troškova i treće decimale
  (`CK_Expense_*`, `CK_Trip_PlannedBudget`, dužine kolona); treću decimalu bi `numeric(…,2)` tiho zaokružio.
- **404**: nepoznat trošak nosi `expense-not-found`, nepoznat dan `day-not-found`, a tuđe ili obrisano putovanje je bez koda. Izmjena koja izgubi trku sa
  brisanjem ili skraćivanjem u drugom tabu dobija isti odgovor, ne 500.
