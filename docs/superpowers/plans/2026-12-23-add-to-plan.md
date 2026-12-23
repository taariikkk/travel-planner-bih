# "Dodaj u plan" na stranici destinacije (PR 3 od 3)

**Spec:** `docs/superpowers/specs/2026-12-23-trip-crud-design.md`, sekcija 3. Radi se na grani
`feature/trips-pages` zajedno sa PR 2 (odluka korisnika 2026-12-23), pa ide u isti pull request.

**Cilj:** sa stranice destinacije korisnik u dva klika doda destinaciju u postojeće putovanje ili
kreira novo, a ostaje na stranici.

## Koraci

- [x] **1. Logika (test prvo), `app/lib/trips.ts`:**
  - `draftFromDestination`: naslov = naziv (do 100 znakova), dani = preporučeni boravak (inače
    najkraći predloženi, 1-30), 2 putnika, ta destinacija.
  - `tripChoices(trips, destinationId, today)`: bez prošlih, redom kao na `/trips`; svako putovanje
    je `available`, `added` ili `full` (10 destinacija).
- [x] **2. API i forma:** `addTripDestination` u `trip-api.ts`; `TripForm` prima `initial`.
- [x] **3. `add-to-plan.tsx`:** `AddToPlanProvider` (jedan dijalog, jedna poruka) i `AddToPlanButton`
  u hero sekciji i na kraju stranice. Gost ide na login sa `returnTo`. Lista se učitava pri
  otvaranju dijaloga. Bez putovanja se odmah otvara forma.
- [x] **4. Tekstovi:** `trips.add` (BS/EN); uklanjaju se `closing.soon` i `closing.addToPlan`.
- [x] **5. Dokumentacija i provjere:** `ROADMAP.md`, `AGENTS.md`; lint, typecheck, testovi, build.

## Pretpostavke

- Poruka o uspjehu je jedna, pri dnu ekrana, sa linkom na putovanje i dugmetom za zatvaranje: ne
  nestaje sama, a dva dugmeta na stranici je ne najavljuju dvaput.
- Putovanje koje već sadrži destinaciju je link na to putovanje, uz oznaku "Već dodano".
- Dok zahtjev traje, drugi klik se ignoriše: dva istovremena dodavanja bi na serveru dala 500.
