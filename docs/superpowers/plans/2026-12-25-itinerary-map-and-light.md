# Mapa itinerara i svjetlo dana: plan izvođenja

> **Za izvršavanje:** `superpowers:executing-plans`, zadatak po zadatak. Koraci su `- [ ]`. Naslovi zadataka su
> `Task N` jer ih tako čitaju skripte tog skilla.

**Cilj:** dovršiti "Itinerar dan-po-dan" iz `ROADMAP.md`: mapa koja prati dan, zaglavlje uz listu, traka svjetla sa
prognozom, "Dodaj u dan" sa stranice destinacije i dva istovremena dodavanja destinacije bez greške 500.

**Arhitektura:** lista i mapa crtaju isti izračunati dan (`daySchedule` + dionice iz `createDayRoutes`). Mapa je jedan
element pored liste, izvan `.days`; raspored ekrana je premješta CSS-om. Pravila (grupisanje pribadača, okvir kamere,
sunce, koji se dan pita za vrijeme) su čiste funkcije u `web/app/lib/`.

**Stack:** Next 16, React 19, CSS Modules, `motion`, `mapbox-gl` 3.31, ASP.NET Core, EF Core, PostGIS. Bez novih paketa.

**Spec:** `docs/superpowers/specs/2026-12-23-itinerary-design.md` (sekcije 1, 2, 4 i 5). Dio A razrađuje zadatke 7-10
odobrenog plana `docs/superpowers/plans/2026-12-25-itinerary-route.md`; dio B je PR 4 iz istog plana.

## Global Constraints

- Mapbox Product Terms §2.10.1: rute se ne čuvaju (baza, serverski keš, `localStorage`) i ne izvoze. Uz rutu uvijek
  stoje upozorenje i "© Mapbox © OpenStreetMap"; Mapbox logo i izvori ostaju vidljivi na mapi.
- API prima samo putovanje i dan, nikad koordinate rute. Nema novih plaćenih servisa ni paketa.
- Mapa se učitava tek kad putovanje ima bar jedno mjesto, a na telefonu tek kad se otvori.
- Čisti fajlovi u `web/app/lib/` nemaju runtime importe (testovi ih učitavaju direktno).
- Tekstovi idu kroz `i18n.ts` na BS i EN; `i18n-plural.test.mjs` provjerava iste ključeve.
- Dodir 44 px, `:hover` samo uz `(hover: hover)`, `prefers-reduced-motion`, bez stacking contexta na sekciji dana.
- Test prvo. Commit i push samo na zahtjev korisnika, pa zadaci nemaju korak "Commit".
- Tajne se ne čitaju. Browser provjere nisu moguće: izgled i dodir potvrđuje korisnik.

## Review Focus

1. **Isto mjesto dvaput** u danu: zumiranje ih nikad ne razdvoji, a obje stavke moraju biti dostupne sa mape. → Task 1, 5
2. **Mapbox pun ili nedostupan** (429, bez tokena, bez WebGL-a, zastoj): miran tekst u okviru, lista radi, vremena se
   ne izmišljaju. → Task 4
3. **"Nazad" na telefonu** zatvara mapu, a ne putovanje; dvaput dodirnuto "zatvori" ne napušta stranicu. → Task 2, 5
4. **Okretanje uređaja usred rada:** ista mapa, isti dan, ista izabrana stavka, bez novog učitavanja. → Task 3, 5
5. **Dan bez datuma, prošli dan i dan iza 16 dana:** nikad tuđa ili izmišljena prognoza. → Task 7, 8

## Odluke koje odstupaju od ranijeg plana

| Odluka | Zašto | Ako je pogrešno |
|---|---|---|
| `mapLayout` prima `matches(query)`, a ne širinu i visinu | `innerWidth` se na iOS-u mijenja dok se štipa, a CSS i JS moraju koristiti iste upite | jedna funkcija |
| Pribadače su žad kao brojevi u listi, a izabrana je krečnjak; u prototipu je bilo obrnuto | ista stavka izgleda isto u listi i na mapi, a krečnjak i na dionici znači "ovo gledaš" | dvije boje u CSS-u |
| Prognoza stoji uz podatke dana, a ne između vremena izlaska i zalaska | zimi su ta dva vremena preblizu, pa bi se tekst preklapao | jedan red u CSS-u |
| Mapa uz listu ima stalnu visinu, a sklanjanje navbara je samo pomjeri | inače se WebGL platno mijenja usred skrola | jedno pravilo u CSS-u |
| Kartica mape stoji 36 px od dna | ispod nje ostaju logo i izvori koje Mapbox traži | jedna vrijednost |
| `Mapbox:DailyRequestLimit` 3.000 → 300 | nalog bez kartice ima 10.000 ruta mjesečno, a preko toga Mapbox gasi i mape | jedna vrijednost u konfiguraciji |

---

# Dio A: mapa (PR 3b)

### Task 1: Pravila mape

**Files:** Create `web/app/lib/trip-map.ts`; Modify `web/app/lib/day-schedule.ts` (`summaryOf` dobija dužinu puta);
Test `web/app/lib/trip-map.test.mjs`, `web/app/lib/day-schedule.test.mjs`.

**Interfaces — Produces:**
```ts
type MapLayout = "side" | "dock" | "low" | "full";
MAP_LAYOUT_QUERIES: readonly string[];  mapLayout(matches: (query: string) => boolean): MapLayout
type MapStop = { id; number; name; latitude; longitude };
type PinGroup = { ids: string[]; label: string; x: number; y: number; samePlace: boolean };
groupPins(points: (MapStop & { x; y })[], gap = 34): PinGroup[];  nextInGroup(group, focusId: string | null): string
focusPoints(stops, focusId, kmBetween): Point[]                    // the stop and its neighbours within 2.5 km
stepsFrom(stops, focusId): { back: string | null | undefined; next: string | undefined }  // null: the whole day
routeState(stops: StopTimes[]): "empty" | "single" | "known" | "pending" | "partly" | "straight"
routeFeatures(stops: MapStop[], times: StopTimes[], routeOf: (key) => RouteLeg | undefined): FeatureCollection
boundsOf(points, minKm = 0.5): [[west, south], [east, north]];  mapPadding(layout, width, height): { top; right; bottom; left }
summaryOf(stops): { end; travelMinutes; travelMetres }
```
Upiti: `side` `(min-width: 960px)`; `low` `(max-height: 500px) and (orientation: landscape)`; `dock`
`(min-width: 600px) and (min-height: 700px)`; inače `full`. Margine (gore/dole/sa strane): side 76/190/60, dock 66/38/48,
full 150/212/56, low 84/34/48; na malom platnu se srazmjerno smanje, tako da ostane bar 80 px.

- [x] Testovi koji padaju:
  - 960×430 i 1280×800 `side`; 768×1024 `dock`; 844×390 `low`; 390×844 i 800×600 `full`;
  - "1, 3, 4" kad su blizu, odvojeno kad nisu; pet blizu → "1, 2, 3 +2"; grupa stoji na svojoj prvoj stavci;
  - isto mjesto dvaput → `samePlace`; `nextInGroup` ide kroz sve i vraća se na prvu; bez fokusa u grupi daje prvu;
  - fokus uzima samo susjede do 2,5 km; nepoznat fokus daje cijeli dan;
  - `stepsFrom`: cijeli dan → prva stavka; prva → nazad na cijeli dan; zadnja nema dalje;
  - `routeState` za svih šest stanja; isto mjesto zaredom ne broji se kao dionica bez puta;
  - poznata dionica je `walk`/`drive` sa geometrijom servera; nepoznata je `straight` od mjesta do mjesta; razmak od puta
    do mjesta je dodatna `straight` linija sa istim id-em; isto mjesto zaredom nema liniju;
  - jedna tačka daje okvir od 0,5 km; margine na platnu 300×300 ostavljaju 80 px.
- [x] Implementacija, pa `npm test`.

### Task 2: "Nazad" i ostatak stranice

**Files:** Create `web/app/lib/back-entry.ts`, `web/app/lib/inert-outside.ts`; Test `back-entry.test.mjs`,
`inert-outside.test.mjs`.

**Interfaces — Produces:**
```ts
createBackEntry(history: Pick<History, "state" | "pushState" | "back">, events: Pick<Window, "addEventListener" | "removeEventListener">,
  onClose: () => void): { open(): void; close(): void; dispose(): void }
inertOutside(element): () => void    // everything beside it and beside its ancestors, up to <body>; returns the way back
```

- [x] Testovi koji padaju: `open` dodaje jedan unos i to sa istim `history.state` (Next ga prepoznaje po tome); "nazad"
  zatvara bez drugog `back()`; zatvaranje dugmetom zove `back()` jednom i kad je dugme pritisnuto dvaput; kad pregledač
  zanemari `back()`, mapa se zatvori poslije 400 ms; `dispose` ne ostavlja slušaoca; `inertOutside` ne dira pretke, a
  element koji je već bio `inert` takav i ostane.
- [x] Implementacija, pa `npm test`.

### Task 3: Raspored ekrana

**Files:** Create `web/app/trips/[id]/use-map-layout.ts`, `use-day-being-read.ts` (izdvojeno iz `day-strip.tsx`);
Modify `page.tsx`, `trip-view.tsx`, `itinerary.tsx`, `day-strip.tsx`, `itinerary.module.css`, `trip.module.css`;
Test `web/app/lib/itinerary-style.test.mjs`.

**Interfaces — Produces:** `Itinerary` prima `intro: ReactNode` i `mapToken: string | null`; `useMapLayout(): MapLayout`;
`useDayBeingRead(dayCount, { watching, settling }): { active, settled, choose }` (`settled` je dan mape: prati `active`
poslije 220 ms, a izabrani dan odmah); `DayStrip` prima `{ days, active, onChoose, inMap? }`.

- [x] Od 960 px mreža `minmax(0, 1fr) minmax(0, 1.02fr)`: link nazad, zaglavlje, vodoravna traka dana i lista lijevo, mjesto
  za mapu desno. Uspravna traka od 220 px i vidljivi naslov "Dani" nestaju (`h2` ostaje čitačima ekrana).
- [x] Zaglavlje na desktopu: naslov uz luk `clamp(150px, 15vw, 200px)`, podaci ispod, preko cijele kolone.
- [x] Javni token stiže sa servera kao u `destinations/[slug]/page.tsx`, samo ako počinje sa `pk.`.
- [x] Zadnji od više dana dobija prostor ispod sebe kad je mapa uz listu ili usidrena, da i on može stići do vrha.
- [x] `npm run lint; npm run typecheck; npm test`.

### Task 4: Mapbox komponenta

**Files:** Create `web/app/trips/[id]/trip-map.tsx`, `trip-map.module.css`, `web/app/lib/use-countdown.ts` (izdvojeno iz
`destination-map.tsx`); Modify `destination-map.tsx`; Test `itinerary-style.test.mjs` (umirene animacije).

**Interfaces — Consumes:** Task 1; iz `web/app/destinations/[slug]/`: `MAP_STYLES`, `MAP_BASEMAP`, `getMapRecovery`,
`mapHttpStatus`, `formatCountdown`, `MAP_COLORS`, `observeMapSize`.
**Produces:** `TripMap({ token, view, dayNumber, stops, lines, frame, focusId, hover, still, controls, onPick, onMoved })`, gdje je
`frame = { key, points, close }` i kamera se pomjera samo kad se `key` promijeni; `controls.current = { zoom(step), fit() }`.

- [x] Noćni stil, bez rotacije i nagiba, slojevi u `middle` sa `line-emissive-strength: 1`: tamni rub 9, autom žad 4, pješke
  tačke, nepoznato isprekidani kamen 2; dionica do izabrane ili pokazane stavke je krečnjak (`feature-state`).
- [x] Pribadače su dugmad u `getCanvasContainer()`, pa prevlačenje preko njih pomjera mapu. Položaj se upisuje direktno na
  `move`, a React crta ponovo samo kad se grupe promijene.
- [x] Točak skrola stranicu, a zumira uz Ctrl/⌘ ili štipanje; preko cijelog ekrana zumira i sam točak.
- [x] Bez tokena, bez WebGL-a, 401/403, 429 i zastoj od 40 s: tekst i "Pokušaj ponovo" u okviru. 429 dok je sesija u
  satelitskom režimu takođe završi porukom, a ne praznom mapom.

### Task 5: Okvir, kartica i veza sa listom

**Files:** Create `web/app/trips/[id]/map-panel.tsx`, `map-panel.module.css`, `use-trip-map.ts`; Modify `itinerary.tsx`,
`itinerary-item.tsx`, `item-menu.tsx`, `itinerary-icon.tsx`, `itinerary-notice.tsx`, `itinerary.module.css`, `i18n.ts`.

- [x] Kartica: prvo cijeli dan ("12 km, 1 h 5 min puta"), pa `‹ ›` kroz mjesta sa vremenom; legenda i upozorenje kad ima
  dionica. Alati: "Cijeli dan" (kad je mapa pomjerena ili je stavka izabrana), približi, udalji, a na usidrenoj i preko
  cijelog ekrana i sakrij.
- [x] Broj stavke je dugme i pokazuje mjesto na mapi (ponovni pritisak vraća cijeli dan); naziv i dalje samo otvara
  uređivanje. Meni dobija "Pokaži na mapi" (`ROOM` 380 → 424). Hover mišem se dijeli.
- [x] Izbor na mapi dovodi stavku u vidno polje liste, a stavka koja se već vidi ne pomjera listu.
- [x] Usidrena mapa: 32% visine (280-380 px), skloni se dok se stavka prevlači, može se sakriti. Poruke, dugme "Mapa" i
  `scroll-margin` ostaju iznad nje.
- [x] Na telefonu "Mapa" otvara istu mapu preko cijelog ekrana: skrol zaključan, ostatak `inert`, Esc i "nazad" zatvaraju, a
  poslije zatvaranja lista stoji na danu i stavci sa mape i fokus se vraća.
- [x] Bez ijednog mjesta: obris BiH sa destinacijama putovanja i "Ruta se pojavi kad dodaš mjesta u dan 1.", bez Mapboxa.
- [x] Ruta se traži i za dan na mapi kad on nije na ekranu. Dok je stavka u ruci, mapa i kamera miruju.
- [x] jsdom provjera cijelog ekrana (van repoa) za sve četiri širine, sa lažnim Mapboxom.

### Task 6: Plafon Mapboxa i dokumenti mape

**Files:** Modify `api/TravelPlanner.WebAPI/appsettings.json`, `MapboxOptions.cs`, `AGENTS.md`, `ROADMAP.md`, spec.

- [x] `DailyRequestLimit` 300 na oba mjesta; `dotnet test ... --filter Mapbox`.
- [x] `AGENTS.md` ("Frontend i dizajn", "Putovanja") i `ROADMAP.md` (PR 3b). `npm run build`.

---

# Dio B: svjetlo dana (PR 4)

### Task 7: Sunce i plan prognoze

**Files:** Create `web/app/lib/day-light.ts`; Test `day-light.test.mjs`.

**Interfaces — Produces:**
```ts
sunTimes(date: string, latitude, longitude, offsetMinutes): { rise: number; set: number }     // NOAA, minutes after midnight
sarajevoOffset(date: string): number;  sarajevoNow(now: Date): { date: string; minutes: number }
axisShare(minutes): number                                                                    // 04:00-24:00 → 0-1
weatherPoint(day place, destinations, kmBetween): { latitude; longitude } | null
weatherRequests(days: { date; point }[], today): { key; date; point; dates: string[] }[]
weatherOf(date, today, answer): { kind: "forecast"; … } | { kind: "average"; month; temperature } | null
```

- [x] Testovi koji padaju:
  - 14. 5. 2027. u Mostaru: izlazak ≈ 327, zalazak ≈ 1206 (±6 min); 21. 12. i dan poslije pomjeranja sata imaju tačan pomak;
  - `sarajevoNow` oko ponoći po UTC-u daje sarajevski datum;
  - sedam dana istog mjesta je jedan zahtjev, deset dana dva, dva mjeseca iza horizonta dva; prošli dani nijedan;
  - dan iza 16 dana dobija mjesečni prosjek, a dan u horizontu bez prognoze u odgovoru takođe prosjek, nikad susjedni dan;
  - mjesto do 15 km od destinacije putovanja koristi njene koordinate (isti keš kao stranica destinacije), inače svoje
    zaokružene na 0,1°.
- [x] Implementacija, pa `npm test`.

### Task 8: Traka svjetla i prognoza

**Files:** Create `web/app/trips/[id]/day-light.tsx`, `day-light.module.css`, `web/app/lib/day-weather.ts` i test,
`web/app/trips/trip-weather.ts`; Modify `itinerary.tsx`, `i18n.ts`.

- [x] Traka od 04:00 do 24:00 ispod naslova dana koji ima datum: nebo po stvarnom izlasku i zalasku, stavke sa poznatim
  vremenom kao blokovi (hover se dijeli), vremena izlaska i zalaska ispod svog mjesta, "sada" samo današnjeg dana.
- [x] Prognoza uz podatke dana: "24°, pretežno vedro" ili "U maju obično oko 23°". Traži se za dane na ekranu, jedan zahtjev
  po mjestu i prozoru; neuspjeh ne prikazuje ništa i ne ponavlja se sam. Izvor (Open-Meteo, CC BY 4.0) stoji jednom.
- [x] Testovi koji padaju za `createDayWeather`: jedan zahtjev po ključu; dan koji samo prođe ne traži ništa; greška ostaje
  tiha; napuštanje stranice prekida zahtjev.

### Task 9: "Dodaj u dan" sa stranice destinacije

**Files:** Modify `add-to-plan.tsx`, `add-to-plan.module.css`, `place-detail.tsx`, `places-explorer.tsx`, `trips.ts`, `i18n.ts`;
Test `add-to-plan.test.mjs`.

**Interfaces — Produces:** `dayChoices(trip: TripDetails, placeId): { day; count; state: "available" | "added" | "full" }[]`.

- [x] Testovi koji padaju za `dayChoices`; dan u kojem mjesto već stoji se i dalje može izabrati (isto mjesto smije dvaput).
- [x] Uz mjesto stoji "Dodaj u dan": putovanje (preskoči se kad je samo jedno), pa dan. Upis ide jednim `POST` na kraj dana, a
  poruka nudi "Otvori putovanje" na taj dan. Gost ide na prijavu i vraća se na stranicu.

### Task 10: Dva istovremena dodavanja destinacije

**Files:** Modify `TripRepository.cs`, `ITripRepository.cs`, `TripService.cs`, `InMemoryTripRepository.cs`; Test
`TripRepositoryTests.cs` (PostGIS), `TripServiceTests.cs`.

- [x] Test koji pada: isto putovanje učitano dvaput, ista destinacija dodana u oba → drugi zahtjev vraća putovanje sa jednom
  vezom, a ne grešku. Dvije različite destinacije odjednom ostaju obje, sa različitim pozicijama.
- [x] Implementacija bez nove migracije.

### Task 11: Dokumenti i završne provjere

- [x] `ROADMAP.md` (PR 4), `AGENTS.md`, spec. Sve provjere iz `AGENTS.md`, i PostGIS testovi, pa pregled cijele grane.

## Odluke tokom izvođenja

Ovdje su samo one koje se vide na ekranu ili u API-ju, a razlikuju se od teksta zadatka.

| Odluka | Zašto | Ako je pogrešno |
|---|---|---|
| Iza 16 dana piše "Prosjek za maj: 18°", a ne "U maju obično oko 23°" | mjesečni broj je prosjek dana i noći, a prognoza je najviša dnevna temperatura | jedan red u `i18n.ts` |
| Stavka koja se gleda je i u nebu krečnjak, a ne žad kao u prototipu | isto znači u listi, na mapi i u traci | jedno pravilo u CSS-u |
| Ishod "Dodaj u dan" stoji uz mjesto | explorer je modalni dijalog, pa poruka stranice ostaje iza njega | jedna komponenta |
| Sljedeće mjesto kreće od putovanja u koje je otišlo zadnje | pet mjesta zaredom bi inače tražilo deset dodira više | jedno stanje u `add-to-plan.tsx` |
| Dvije različite destinacije dodane odjednom dijele poziciju do naredne izmjene | isto pravilo kao za stavke dana, bez zaključavanja i migracije | prebrojavanje pri dodavanju |
| Dan ili destinacija koju je drugi zahtjev već dodao je `stale-itinerary` za svako snimanje putovanja | i dva snimanja forme koja dodaju isti dan su vraćala 500 | jedan uslov u `TripRepository` |

## Šta potvrđuje korisnik

| Gdje | Šta |
|---|---|
| Desktop | Mapa stoji dok lista skrola; točak skrola stranicu, a Ctrl + točak zumira; hover na stavci i pribadači |
| Tablet uspravno | Usidrena mapa, sklanjanje pri prevlačenju, sakrij i vrati, okretanje usred rada |
| Telefon | "Mapa", štipanje, `‹ ›`, "nazad" zatvara mapu, položen telefon |
| Putovanje ovih dana | Traka svjetla, "sada", prognoza |
