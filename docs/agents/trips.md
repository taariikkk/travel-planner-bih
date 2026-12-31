# Putovanja i itinerer

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Putovanja

- **Pravila žive u entitetu `Trip`** (`Plan`, `Reschedule`, `SetDestinations`,
  `AddDestination`, `AddItem`, `UpdateItem`, `RemoveItem`, `MoveItem`, `ReorderDay`, `SetNights`), a `TripService` radi validaciju sa porukama, vlasništvo i limite.
  AI alati (`get_trip`, `update_itinerary`) idu kroz `ITripService`, ne direktno kroz
  repozitorij, da ne zaobiđu ista pravila.
- **Datumi su opcioni.** API prima `startDate` (ili `null`) i `dayCount`, a `endDate`
  računa server. Dani (`TripDay`) nastaju i usklađuju se iz `dayCount`; nema endpointa
  za ručno dodavanje dana.
- **Stavke prate `DayNumber`**: pomjeranje ili uklanjanje datuma mijenja samo `Date`
  dana, stavke ostaju na istom danu.
- **Skraćivanje** koje bi obrisalo dane sa stavkama vraća 409
  `{ message, code: "planned-days", itemCount }`, a upis prolazi tek uz
  `removePlannedDays: true`. Dane u upozorenju forma uvijek čita sa servera, i ponovo
  neposredno prije potvrđenog brisanja (`saveTripEdit` u `app/lib/trips.ts`), jer je
  putovanje moglo biti promijenjeno u drugom tabu.
- **Stavka dana** (`ItineraryItem`) je mjesto iz baze (`PlaceId`) ili slobodna stavka sa nazivom
  (`Title`, npr. "Ručak"), nikad oboje. Čuvaju se samo fiksno vrijeme, trajanje, način puta
  (`walk`/`drive`, samo uz mjesto) i napomena, a `null` znači "izračunaj". Dolasci i rute se računaju
  i ne čuvaju. Isto mjesto smije biti u planu više puta.
- **Redoslijed stavki** je 0..n-1 i održava ga samo domen. Indeks `(TripDayId, Order)` namjerno nije
  jedinstven (zamjena dvije stavke bi pala usred snimanja), pa čitanje sortira po `Order`, zatim po `Id`.
- **Zastarjelo stanje**: zahtjev koji opisuje dan kakav više ne postoji (nepotpun redoslijed, pozicija iza
  kraja, red obrisan u drugom tabu ili red koji je drugi zahtjev već dodao) vraća 409 `stale-itinerary`, a klijent
  ponovo učita putovanje.
  Nepoznat dan, stavka i mjesto su 404 sa `day-not-found`, `item-not-found`, `place-not-found`.
- **Noć pripada danu prije nje** (`TripDay.AccommodationId`): dan počinje u smještaju prethodne noći, a završava u svom, i to se ne čuva
  dvaput. `PUT /api/trips/{id}/nights` prima 1-30 noći, mijenja samo navedene (`null` = nigdje) i vraća cijelo putovanje; isti zahtjev služi
  za "Poništi". Zato prima i skriven objekat (`IsActive = false`), koji liste ne nude. Nepoznat smještaj je 404 `accommodation-not-found`.
  Smještaj ne mora biti u destinaciji putovanja, kao ni mjesto. Skraćivanje putovanja briše i njegove noći, bez pitanja.
- **Limiti stavki**: 15 po danu (meki, 409 `item-limit`), naziv 1-120 znakova, napomena do 500, trajanje
  5-720 min, vrijeme u cijelim minutama. Baza čuva sve osim broja stavki i cijelih minuta
  (`CK_ItineraryItem_*`, dužine kolona).
- **Ekran itinerera** (`web/app/trips/[id]/`) je opisan u
  `docs/superpowers/specs/2026-12-23-itinerary-design.md`: raspored po širinama, dodir, tastatura i API.
  Uređivanje dana, ruta, živi raspored, mapa, svjetlo dana, "Dodaj u dan" i smještaj po noći su gotovi.
- **Svaka izmjena plana u browseru ide kroz `createItinerarySync`** (`web/app/lib/itinerary-sync.ts`), ne
  direktno na API: odmah se vidi, a na server ide jedna po jedna. Ekran je zadnji odgovor servera plus izmjene
  koje čekaju, pa se neuspjela izmjena sama vrati. `stale-itinerary`, `day-not-found` i `item-not-found` prazne
  red i ponovo učitaju putovanje. Noći idu istim redom (`setNights`). Stavka na ekranu zadržava svoj id i kad joj server dodijeli drugi. `PUT`
  stavke mijenja sva polja, pa se šalje `detailsOf(item)` uz izmjenu (inače nestane npr. `travelMode`). Forma
  putovanja prije snimanja čeka `settled()`, a poslije zove `replace()`.
- **Pravila itinerera na klijentu** (trajanje po kategoriji, raspored dok se stavka drži, mjesto umetanja) su u
  `web/app/lib/itinerary.ts`. Prevlačenje je `Reorder.Board` iz `motion`; sekcija dana ne smije praviti svoj
  stacking context (transform, `z-index`), inače prevučena stavka ode ispod sljedećeg dana.
- **Ruta dana** (`GET /api/trips/{id}/days/{dayNumber}/route`, `TripRouteService`) prima samo putovanje i dan,
  nikad koordinate. Do 1,5 km zračne linije ide pješke, preko toga autom, osim ako stavka ima `travelMode`.
  Uzastopne dionice istog načina idu u jedan Mapbox zahtjev. Dionica bez rute je `available: false`, a ostale
  ostaju. Rute se **ne čuvaju** (baza, serverski keš, `localStorage`) i ne izvoze se; u browseru žive samo u
  memoriji otvorene stranice (`day-routes.ts`). Uz rutu uvijek stoje upozorenje i "© Mapbox © OpenStreetMap".
  Ruta kreće iz smještaja prethodne noći i završava u večerašnjem, pa dionica nosi `fromId`/`toId` (mjesto ili smještaj). Dionica do prvog
  mjesta koristi način puta tog mjesta, a dionica nazad je uvijek automatska. Dan bez mjesta vodi iz jednog smještaja u drugi, a kad je
  smještaj isti, dionice nema.
- **Limiti rute**: `trip-route` 30/min po korisniku (ne po IP-u, zato je `UseRateLimiter` iza
  `UseAuthentication`) i `Mapbox:DailyRequestLimit` (300 zahtjeva po UTC danu, da mjesec ostane ispod 10.000, koliko
  ima nalog bez kartice). Plafon troši svaki HTTP poziv
  provajdera i broji se u memoriji jedne instance: restart ga vraća na nulu. Dijele ga svi korisnici, a jedan nalog ga
  sa svojih 30 ruta u minuti može potrošiti, pa prije javnog deploya treba i dnevni limit po korisniku.
- **Živi raspored** (`day-schedule.ts`) računa sva vremena iz stavki i dionica; u bazi su samo fiksno vrijeme i
  trajanje. Dionica se prepoznaje po paru mjesta i traženom načinu (`legKey`), nikad po id-u stavke, jer se id na
  ekranu i na serveru razlikuju. Poslije dionice bez rute nema vremena do sljedećeg fiksnog, osim ako je ono sigurno
  propušteno (`late` bez `arrive` je najmanje kašnjenje). Fiksno vrijeme više od 12 h prije dolaska je naredna noć.
  Izbor jednak automatskom čuva se kao `null` (`storedMode`). `leave` je polazak iz smještaja, a `back` put nazad: prva stavka sa fiksnim
  vremenom pomjera polazak ranije, a kraj dana je dolazak u smještaj. Ko sabira dionice dana koristi `legsOf`, ne samo stavke.
- **Noći na klijentu** (`lib/trip-nights.ts`, `night-row.tsx`, `stay-picker.tsx`): svaki dan, i zadnji, završava redom "Noć". Birač predloži
  koliko noći važi izbor i kaže čije bi noći zamijenio. Isti hotel na manje noći vraća ostatak tog boravka, a "Ukloni" dira samo noći tog
  hotela. Dan čiji je birač otvoren traži se u `trip.days`: ako nestane u drugom tabu, birač se zatvara i rute se opet traže.
- **Kad se ruta traži**: samo za dane na ekranu (`use-days-on-screen.ts`), poslije 600 ms, i nikad dok je
  stavka u ruci, birač otvoren ili izmjena na putu. Neuspjeh čeka "Pokušaj ponovo". Dok je stavka u ruci ništa u
  listi ne smije mijenjati visinu (`Held.before`), jer bi se lista pomjerila pod prstom.
- **Mapa itinerera** (`map-panel.tsx`, `trip-map.tsx`; pravila u `lib/trip-map.ts`) je jedan element za sve širine:
  uz listu (`side`), usidrena (`dock`) ili preko ekrana (`full`, `low`). Premješta je samo CSS, pa okretanje tableta ne
  učitava Mapbox ponovo; upiti u `MAP_LAYOUT_QUERIES` i u CSS-u moraju ostati isti. Mapbox se učitava tek kad putovanje
  ima mjesto, a na telefonu tek kad se mapa otvori. Smještaj je pribadača sa krevetom, bez broja. Njen id nosi i dan (`stayStopId`), da izbor
  ne pređe na isti hotel narednog dana.
- **Lista i mapa vode jedna drugu** kroz `useTripMap`: mapa prati dan koji se čita, a izabran dan ili mjesto važi dok
  korisnik sam ne skrola. Kamera se pomjera samo kad se promijeni `frame.key`, nikad zbog novih podataka, i miruje dok
  je stavka u ruci. Hover je van React stanja (`hover.ts`), da prelazak miša ne crta cijelu listu.
- **Mapa preko ekrana** ima svoj zapis u historiji (`lib/back-entry.ts`), pa "nazad" zatvara nju, a ne putovanje;
  ostatak stranice je `inert` (`lib/inert-outside.ts`). `.itinerary`, `.plan` i `.mapSlot` ne smiju dobiti svoj stacking
  context, inače mapa ode ispod navbara (`itinerary-style.test.mjs`).
- **Svjetlo dana** (`lib/day-light.ts`): izlazak i zalazak se računaju u browseru (kratka NOAA formula, do 3,4 min
  greške, bez planina), a "danas" i "sada" idu po satu u Sarajevu, ne po satu uređaja (`use-sarajevo-now.ts`). Dan je
  tamo gdje je njegovo prvo mjesto, a prazan dan gdje se putnik budi: smještaj ili zadnje mjesto prije njega, pa večerašnji smještaj, inače
  prva destinacija (`placeOfDay`).
- **Vrijeme uz dan** (`lib/day-weather.ts`): traži se samo za dane na ekranu, poslije 600 ms, jednom po mjestu i sedmici
  računatoj od danas. Mjesto do 15 km od destinacije koristi njenu prognozu (`weatherPoint`). Bez odgovora dan vrijeme ne
  spominje i ne pita sam ponovo. Zastarjela prognoza se ne prikazuje, prošli dan se ne traži, a iza 16 dana piše
  "Prosjek za {mjesec}", jer je mjesečni broj prosjek dana i noći, a prognoza najviša dnevna temperatura. Izvor
  (Open-Meteo, CC BY 4.0) stoji jednom, na dnu zadnjeg dana.
- **"Dodaj u dan"** (`components/trips/add-to-day.tsx`, sa stranice destinacije i sa Pregleda): jedan `POST` na kraj dana, izvan
  `createItinerarySync`, jer te stranice nemaju red izmjena. Mjesto se dodaje samo kroz `placeAdder` (`trip-api.ts`, pravila u
  `lib/place-adder.ts`): kad se odgovor izgubi, prvo se čita putovanje, pa tek onda šalje ponovo, da jedan klik ne upiše dvije stavke. Sljedeće mjesto kreće od putovanja u koje je otišlo zadnje. Ishod stoji uz mjesto, jer je
  poruka stranice iza explorera. Adresa `/trips/{id}#day-N` otvara putovanje na tom danu.
- **Slojevi preko stranice** (dijalog, explorer, mapa) zaključavaju skrol kroz `lib/scroll-lock.ts`, koji ih broji, jer se
  mogu otvoriti jedan preko drugog i zatvoriti bilo kojim redom.
- **Najkraći redoslijed** (`shortest-order.ts`) se računa u browseru nad zračnom linijom. Prvo mjesto, fiksne i
  slobodne stavke ostaju gdje jesu; upis ide jednim `PUT /days/{n}/order` kroz `sync.reorder`. Put nazad u večerašnji smještaj ulazi u
  poređenje, da ponuda ne bude kraća samo do zadnjeg mjesta.
- **Birač mjesta** (`place-picker.tsx`) čita `/map-places` destinacija putovanja, sačuvana mjesta i bilo koju
  drugu destinaciju iz pretrage. `GET /api/saved-places` zato uz `placeId` vraća i `place`. Udaljenost u biraču
  je zračna linija računata u browseru, samo za redoslijed i prikaz; sve što se čuva računa PostGIS.
- **Limiti putovanja**: naslov 1-100 znakova (trim), 1-30 dana, 1-20 putnika, najviše 10
  destinacija po putovanju (bez duplikata, poredane), najviše 50 putovanja po korisniku
  (meki limit), `startDate` od 2000-01-01 do danas + 5 godina. 409 nosi `code`
  (`trip-limit`, `destination-limit`, `planned-days`). Baza dodatno čuva broj dana,
  putnike i usklađenost datuma (`CK_Trip_*`), naslov (`varchar(100)`) i jednu vezu po
  destinaciji (PK `TripDestination`); limiti od 10 destinacija i 50 putovanja su samo u
  aplikaciji.
- **Nova destinacija** u putovanju mora postojati i imati `IsDestination = true`, inače
  404 sa `code: "destination-not-found"` (nepostojeće putovanje je 404 bez koda); destinacija koja je već na putovanju ostaje i kad je kasnije reklasifikovana.
  Kad dva zahtjeva odjednom dodaju istu destinaciju, oba dobiju putovanje sa jednom vezom. Dvije različite dodane
  odjednom imaju isti `Position` do naredne izmjene, pa se čitaju po `Position`, zatim po `DestinationId`.
  Brisanje putovanja ili korisnika kaskadno briše dane, stavke, troškove i veze.
