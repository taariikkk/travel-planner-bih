# Plan: Itinerar dan-po-dan (Sedmica 5-6)

## Context

Putovanje ima dane, ali se u njih ništa ne može dodati: `/trips/[id]` za svaki dan prikazuje prazno
stanje. Prvobitni ROADMAP je predviđao samo `POST` stavke i liniju rute, pa korisnik ne bi mogao
ispraviti, obrisati ni premjestiti stavku, niti bi znao staje li plan u dan.

Cilj: korisnik slaže dan od stvarnih mjesta iz naše baze, vidi rutu na mapi i odmah zna kad gdje
stiže i gdje kasni.

Plan i klikabilni prototip su odobreni 23. 12. 2026. Prototip je privatni artifact:
https://claude.ai/artifact/UJimVKuGaMEz7oUguo5bST. Njegov kod se ne prenosi u aplikaciju. Ovaj dokument
bilježi odluke, izgled po širinama ekrana i nalaze koje kod prototipa ne objašnjava.

## Odluke

Korisnik je izabrao:
- "Rijeka dana uz mapu": lista i mapa crtaju istu liniju.
- "Živi raspored": u bazi su samo fiksno vrijeme i trajanje, sve ostalo se računa.
- Prvo prototip, pa kod. Dodatke bira Claude.

Moje odluke (pretpostavke, korisnik ih može ispraviti):
- Slobodna stavka ("Ručak") ima naziv, a nema lokaciju. Ulazi u raspored, a ruta je preskače.
- Isto mjesto smije biti u planu više puta (povratak na Stari most navečer). Birač samo pokazuje da
  je već u planu.
- Mjesto ne mora pripadati destinaciji putovanja.
- Zadnji upis pobjeđuje, kao kod putovanja. Zahtjev koji se oslanja na stanje koje više ne postoji
  dobija `stale-itinerary`.
- Prelomi su 600 i 960 px, isti kao u ostatku aplikacije. Prvobitni plan je imao 1080 px.

## 1. Ekran

### Raspored po širinama

| Ekran | Uslov | Lista | Mapa |
|---|---|---|---|
| Desktop i položeni tablet | od 960 px | lijeva kolona | desna kolona, ostaje na mjestu dok se lista skrola |
| Uspravni tablet | 600-959 px i visina od 700 px | jedna kolona, do 760 px | usidrena uz donju ivicu, visine 32% ekrana (280-380 px) |
| Mobitel, uspravno | ispod 600 px | jedna kolona | preko cijelog ekrana, na dugme "Mapa" |
| Mobitel, položeno | ispod 960 px i niže od 500 px | jedna kolona, navbar se ne lijepi | preko cijelog ekrana, kartica sa podacima stoji pored mape |

```
Položeni tablet i desktop         Uspravni tablet            Mobitel
┌───────────────┬────────────┐    ┌──────────────────┐       ┌────────────┐
│ naslov   (luk)│            │    │ naslov      (luk)│       │ naslov (luk)│
│ (1) (2) (3)   │   mapa     │    │ (1) (2) (3)      │       │ (1) (2) (3)│
│ 09:00 ① …     │            │    │ 09:00 ① …        │       │ 09:00 ① …  │
│   ┊ 7 min [⇄] │            │    │   ┊ 7 min   [⇄]  │       │  ┊ 7 min   │
│ 09:46 ② …     │ ┌────────┐ │    │ 09:46 ② …        │       │ 09:46 ② …  │
│               │ │‹ Dan 1 ›│ │    ├────────────┬─────┤       │            │
│               │ └────────┘ │    │ mapa       │‹ › …│       │  ( Mapa )  │
└───────────────┴────────────┘    └────────────┴─────┘       └────────────┘
```

- Lista se zbija prema **svojoj** širini (`@container`, do 480 px), ne prema širini ekrana. Tako ista
  pravila važe na mobitelu i u uskoj koloni.
- Zaglavlje putovanja na svakoj širini nosi luk sa fotografijom i vidljiv kredit. Na mobitelu je luk
  desno od naslova (116 px), a kredit ide u svoj red ispod.
- Mapa ima jedno mjesto u stablu komponenti. Okretanje tableta je premješta CSS-om, pa se Mapbox ne
  učitava ponovo.
- Dok se stavka prevlači, usidrena mapa se skloni ispod ekrana (`transform`), da lista ima punu
  visinu. Korisnik je može i sakriti, a vraća je dugme "Mapa".
- Traka dana se skrola vodoravno, a dan koji se čita ostaje u vidu (do 30 dana).
- Mjere koriste `dvh` i `env(safe-area-inset-*)`.

### Stavka i dionica

| Dio | Radnja |
|---|---|
| Broj (kružić) | Pokazuje mjesto na mapi. Isti oblik je i na mapi. Na mobitelu otvara mapu na tom mjestu |
| Naziv i podaci ispod njega | Otvaraju uređivanje: trajanje, fiksno vrijeme, napomena. Mapa se ne pomjera |
| Ručka `⠿` | Prevlačenje mišem i prstom |
| Meni `⋯` | Uredi, Pokaži na mapi, Dodaj poslije ovog, Gore, Dolje, Premjesti u drugi dan, Navigacija, Ukloni |
| Pješke / autom | Dvije ikone uz svaku dionicu, uvijek vidljive, u istoj koloni kao ručka i meni |

- Čitanje mape i uređivanje su odvojeni: nijedna radnja ne otvara oboje.
- Izbor načina puta koji se poklapa sa automatskim upisuje se kao `null`. Dionica tako nastavlja
  sama birati kad se stavke pomjere.
- Naslov dana nosi "Gotovo oko 17:12" i ukupno vrijeme puta, jer mobitel ne prikazuje karticu mape.
- Kartica na mapi je ista na svim širinama: prvo cijeli dan, zatim `‹ ›` kroz stavke redom. Izbor
  na mapi dovodi stavku u vidno polje liste, a izbor u listi pomjera mapu.

### Svjetlo dana

- Dan sa datumom ispod naslova ima traku neba od 04:00 do 24:00. Noć, zora, podne i sumrak padaju u stvarno vrijeme tog
  datuma i mjesta, a tačna minuta izlaska i zalaska stoji crticom i vremenom ispod trake.
- Stavke sa poznatim vremenom stoje u nebu kao blokovi. Hover i izbor su isti kao u listi i na mapi.
- "Sada" stoji samo na današnjem danu, po satu u Sarajevu.
- Prognoza ima svoj red iznad trake, rezervisan i prije odgovora, da se lista ne pomjeri. Zimi su izlazak i zalazak
  preblizu da bi tekst stao između njih, kako je bilo u prototipu.
- Dan bez datuma nema traku.

### "Dodaj u dan" sa stranice destinacije

- Dugme stoji uz svako mjesto, pored "Sačuvaj". Prvo se bira putovanje, pa dan. Jedino putovanje se preskoči, a sljedeće
  mjesto kreće od putovanja u koje je otišlo zadnje, uz "Drugo putovanje".
- Mjesto ide na kraj dana. Dan u kojem je već se i dalje može izabrati, a pun dan ne može.
- Poruka ostaje uz mjesto i vodi na putovanje, na taj dan (`/trips/{id}#day-N`). Poruka cijele stranice bi bila iza
  explorera.

### Birač mjesta

- Otvara se za kraj dana ili "poslije stavke X". Više dodavanja zaredom ostaje u redu kojim su
  dodana.
- Tek dodano mjesto nudi "Poništi" u istom redu, jer je pogrešan dodir na listi dugmadi `+` čest.
- Na mobitelu je panel preko cijele visine. Kad je ekran nizak, cijeli panel se skrola.
- Redovi čipova blijede na desnoj ivici kad se nastavljaju.

### Dodir

- Ciljevi su 44 px, polja za unos imaju slova od 16 px (iOS inače zumira stranicu).
- `:hover` stilovi važe samo uz `(hover: hover)`. Bez toga dugme poslije dodira ostane obojeno.
- Meni stavke je na mobitelu donji panel sa nazivom stavke, a na većem ekranu stoji uz dugme.
- Na mapi jedan prst pomjera, dva prsta zumiraju oko sebe. Točak miša skrola stranicu, a zumira samo
  uz Ctrl ili štipanje na trackpadu. U Mapboxu to radi događaj `wheel` sa `preventDefault()`, koji stranici
  ostavlja njen skrol. `cooperativeGestures` se ne koristi, jer traži dva prsta i za pomjeranje, a mapa
  ovdje nije u toku stranice.

### Tastatura i čitači ekrana

- Stavka prima fokus. Razmaknica je uzima, strelice pomjeraju (i u susjedni dan), razmaknica spušta,
  Esc vraća. Uzeta stavka ima žad okvir i ispisane tipke, a `aria-live` najavljuje svaku promjenu.
- Meni nudi isto bez prevlačenja (WCAG 2.2, 2.5.7).
- `scroll-margin` drži fokus van ljepljive trake dana i usidrene mape (WCAG 2.2, 2.4.11).
- Esc zatvara uređivanje i vraća fokus na naziv.

## 2. Pravila

**Raspored** (čista funkcija na klijentu):
- Dan počinje fiksnim vremenom prve stavke, inače u 09:00.
- Dolazak je kraj prethodne stavke plus vrijeme puta. Fiksno vrijeme daje "Slobodno …" ili "Stižeš …
  kasnije", tekstom i ikonom.
- Trajanje koje korisnik nije unio dolazi po kategoriji i piše se "oko": restoran 60, muzej 60,
  historija 45, znamenitost 30, vidikovac 30, priroda 90, slobodna stavka 60 min.
- Kad ruta nije poznata, vremena poslije nje se ne prikazuju do sljedeće fiksne stavke. Dionica je
  isprekidana "zračna linija".

**Ruta:**
- Do 1,5 km zračne linije ide pješke, preko toga autom, osim ako korisnik izabere drugačije.
- Uzastopne dionice istog načina idu u jedan Mapbox zahtjev.
- Kad je najbliži put više od 300 m od mjesta, piše "još 400 m od puta do mjesta".
- Rute se ne čuvaju u bazi, serverskom kešu ni `localStorage`-u i ne izvoze se (Mapbox Product Terms
  §2.10.1, moje čitanje uslova).
- Ruta se traži samo za dan na kojem se korisnik zadrži, ne i za dane kroz koje samo proskrola.

**Svjetlo i vrijeme:**
- Izlazak i zalazak računa browser po kratkoj NOAA formuli, do 3,4 minute od njenog punog postupka. Planine se ne računaju.
- Dan je tamo gdje je njegovo prvo mjesto, prazan dan gdje je zadnje mjesto prije njega, inače prva destinacija.
- Prognoza dolazi iz `GET /api/weather`: najviša dnevna temperatura i opis, za danas i narednih 15 dana. Kasnije piše
  "Prosjek za maj: 18°", jer API zna samo prosjek dana i noći za mjesec. Prošli dan nema prognozu.
- Traži se samo za dane na kojima se korisnik zadrži, jednom po mjestu i sedmici. Neuspjeh ne prikazuje ništa.

**Najkraći redoslijed:** računa se kod nas nad zračnom linijom. Prva, fiksne i slobodne stavke ostaju
na mjestu. Prvo pregled, pa potvrda, pa mogućnost poništavanja.

**Limiti:**

| Polje | Granica |
|---|---|
| Stavke po danu | najviše 15 |
| Naziv slobodne stavke | 1-120 znakova (trim) |
| Napomena | do 500 znakova (trim, prazna je `null`) |
| Trajanje | 5-720 min, `null` = po kategoriji |
| Fiksno vrijeme | cijele minute, `null` = računa se |
| Način puta | `walk`, `drive` ili `null` = automatski, samo za stavku sa mjestom |

## 3. API (PR 1, `feature/itinerary-api`)

### Model i migracija `AddItineraryPlanning`

- `ItineraryItem`: `PlaceId` postaje `NULL`; dodaju se `Title varchar(120)`, `StartTime time`,
  `DurationMinutes int`, `TravelMode varchar(8)`; `Notes` postaje `varchar(500)`.
- Check ograničenja:
  - `CK_ItineraryItem_PlaceOrTitle`: tačno jedno od `PlaceId` i `Title`;
  - `CK_ItineraryItem_Duration`: 5-720;
  - `CK_ItineraryItem_TravelMode`: `walk` ili `drive`, i samo uz `PlaceId`.
- Indeks `(TripDayId, Order)` više nije jedinstven. Zamjena dva reda pod jedinstvenim indeksom pada
  usred snimanja. Red 0..n-1 održava domen, kao `TripDestination.Position`.
- `ItineraryItem.Id` dobija `ValueGeneratedNever()`. Bez toga dodavanje na praćeni dan šalje `UPDATE`
  koji ne nađe red, pa korisnik dobije 500.
- Strani ključ prema `Place` ostaje `Restrict`: uvoz briše veze destinacija-mjesto, a mjesta ne.
- Povratak migracije (`Down`) briše slobodne stavke i ponovo numeriše ostale, jer stara šema nema mjesta
  za stavku bez `PlaceId`.

### Domen

`Trip` drži pravila, da ih ni AI alati ne mogu zaobići:

- `AddItem(dayNumber, placeId?, details, position?, now)`
- `UpdateItem(itemId, details, now)`
- `RemoveItem(itemId, now)`
- `MoveItem(itemId, dayNumber, position?, now)`
- `ReorderDay(dayNumber, itemIds, now)`

`details` (`ItineraryItemDetails`) nosi naziv, fiksno vrijeme, trajanje, način puta i napomenu.
`TripDay` i `ItineraryItem` gube javne settere. Baza ne garantuje redoslijed učitavanja, pa svaka
izmjena prvo poreda stavke, a zatim ih ponovo numeriše od 0. Time se popravi i dan u koji su dva
istovremena zahtjeva upisala isti broj.

### Endpointi (grupa `/api/trips/{id}`, prijava obavezna)

| Metoda | Ruta | Tijelo |
|---|---|---|
| POST | `/days/{dayNumber}/items` | `placeId` ili `title`, `startTime`, `durationMinutes`, `travelMode`, `notes`, `position` |
| PUT | `/items/{itemId}` | `title` (samo slobodna stavka), `startTime`, `durationMinutes`, `travelMode`, `notes` |
| DELETE | `/items/{itemId}` | nema |
| POST | `/items/{itemId}/move` | `dayNumber`, `position` |
| PUT | `/days/{dayNumber}/order` | `itemIds` |

- Svaki uspjeh vraća 200 i cijeli `TripDetailsResponse`. Novu stavku klijent prepoznaje kao jedini id
  kojeg prije nije bilo.
- `PUT` mijenja cijelu stavku: izostavljeno polje se briše.
- `position` je mjesto stavke u danu poslije izmjene, od 0. `null` znači na kraj.
- `startTime` se šalje kao `"12:30"`, a vraća kao `"12:30:00"`.
- Stavka u odgovoru: `id`, `order`, `title`, `startTime`, `durationMinutes`, `travelMode`, `notes`,
  `place`. Uz slobodnu stavku je `place` `null`, a uz mjesto je `title` `null`.

| Status | `code` | Kada |
|---|---|---|
| 400 | nema | Neispravan ulaz |
| 404 | nema | Putovanje ne postoji ili nije korisnikovo |
| 404 | `day-not-found` | Dan ne postoji, npr. putovanje je skraćeno u drugom tabu |
| 404 | `item-not-found` | Stavka nije na ovom putovanju |
| 404 | `place-not-found` | Mjesto ne postoji |
| 409 | `item-limit` | Dan već ima 15 stavki |
| 409 | `stale-itinerary` | Redoslijed ne sadrži tačno stavke tog dana, pozicija više ne postoji, red u bazi je u međuvremenu nestao ili ga je drugi zahtjev već dodao |

Nema rate limita: endpointi traže prijavu, ne zovu eksterne API-je i ulaz im je ograničen. Limit od 15
je meki, kao i limit od 50 putovanja: dva istovremena zahtjeva ga mogu preći za jednu stavku. Takav dan
se i dalje može preurediti, a nova stavka ne može ući.

### Testovi

- `TripItineraryTests` (domen): redoslijed poslije dodavanja, brisanja i premještanja (isti i drugi dan), limiti, zaštite.
- `TripItineraryServiceTests`: granice polja, tuđe putovanje, nepoznat dan, stavka i mjesto, zastario redoslijed.
- `TripEndpointsTests`: prijava, statusi i kodovi, oblik odgovora, `"12:30"` kao vrijeme.
- `TripRepositoryTests` (PostGIS): dodavanje na praćeni dan, zamjena redoslijeda u jednom snimanju,
  premještanje u oba smjera, check ograničenja, stavka obrisana u drugom zahtjevu, dan pun preko limita.

## 4. Naredni PR-ovi

**PR 2, `feature/itinerary-editor`:**
- Prvo tip `ItineraryItem` u `web/app/lib/api.ts`: `place` može biti `null`, a `trip-view.tsx` danas
  čita `item.place.name`.
- `tripProblem` (`web/app/lib/trips.ts`) danas ne poznaje nove kodove i prikazuje opštu grešku. Na
  `stale-itinerary` putovanje se ponovo učita.
- Izmjena je odmah na ekranu, a na server ide jedna po jedna. Greška vraća prethodno stanje.
- "Poništi" šalje suprotnu radnju: brisanje vraća `POST` sa istim poljima i pozicijom (stavka dobija
  nov id), premještanje vraća `move`, a najkraći redoslijed vraća `order`.
- Uređivanje skuplja promjene i šalje jedan `PUT` kad korisnik zastane ili zatvori polje.

**PR 3** je 2026-12-25 podijeljen na `feature/itinerary-route` (ruta i raspored u listi) i `feature/itinerary-map`
(mapa); plan je u `docs/superpowers/plans/2026-12-25-itinerary-route.md`. Zajedno donose: `GET /days/{dayNumber}/route` (limit 30/min po korisniku, dnevni
plafon od 300 zahtjeva, `no-store`), mapa, živi raspored i najkraći redoslijed. `UseRateLimiter` ide
iza `UseAuthentication`. Uz rutu stoji upozorenje koje Mapbox traži.

**PR 4:** traka svjetla sa prognozom, "Dodaj u dan" sa stranice destinacije i dva istovremena `POST /{id}/destinations`:
ista destinacija se doda jednom i oba zahtjeva dobiju putovanje, a dvije različite ostaju obje. Plan za mapu i PR 4 je u
`docs/superpowers/plans/2026-12-25-itinerary-map-and-light.md`.

## 5. Nalazi iz prototipa

- **Najkraći redoslijed mora mjeriti trud, a ne kilometre.** Inače jedna vožnja van grada sakrije
  nepotrebno hodanje. Prototip računa 15,6 po km hoda i 1,3 po km vožnje + 2 (približno minute).
- **Tačno rješenje za 15 stavki je dovoljno brzo:** dinamičko programiranje nad podskupovima sa
  tipiziranim nizovima traje oko 14 ms. Verzija koja čuva cijele putanje trajala je oko 450 ms.
- **"Poništi" važi do sljedeće izmjene.** Poruka koja se gasi mora ignorisati klik, inače vrati
  pogrešno stanje.
- **Pribadače se grupišu** ("1, 3, 4") kad je jedna stavka daleko, a razdvajaju se zumiranjem.
- **`Reorder.Board` iz `motion`** pomjera stavke između dana i tastaturom. Provjereno u jsdom-u.
- **Uzimanje tastaturom nije imalo vidljivo stanje**, samo najavu za čitač ekrana. Sada ima okvir.
- **Prekidač pješke/autom na hover se ne primijeti**, a na dodir ne postoji. Zato je uvijek vidljiv.
- **`:hover` ostaje poslije dodira:** dodirnuto dugme je ostajalo obojeno do sljedećeg dodira.

**Nije provjereno:** prototip ima 27 automatskih testova (pravila, DOM i sedam veličina ekrana), ali
oni ne vide izgled ni stvarni dodir. Prevlačenje prstom, štipanje i izgled potvrđuje korisnik.

## 6. Šta pogledati u prototipu

1. Mobitel: prevuci stavku za ručku, otvori meni, dodirni broj stavke, pa štipaj mapu.
2. Tablet uspravno: usidrena mapa, prevlačenje (mapa se skloni), sakrij i vrati mapu.
3. Tablet položeno: mapa uz listu, okretanje uređaja usred rada.
4. Desktop: Tab do stavke, razmaknica, strelice, Esc.

## Nije u planu

- Izvoz u kalendar (.ics): sadržavao bi vremena izvedena iz Mapbox ruta.
- Radno vrijeme mjesta: nemamo ga u bazi.
- Smještaj kao početak i kraj dana: urađen uz sekciju "Smještaj" (`2026-12-26-accommodation-design.md`, "Itinerer").
- Rute do Dubrovnika, Splita i Beograda, zajedničko uređivanje uživo i rad bez interneta: V2.
