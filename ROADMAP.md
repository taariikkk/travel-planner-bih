# Roadmap — Travel Planner BiH (solo developer, 4-8 sedmica)

> **Bez provjera u browseru** (Chrome ekstenzija i Playwright MCP nisu dostupni):
> zadatak se zatvara kad prođu testovi, lint, typecheck i build.

Ovo je radni checklist. Čekiraj `[x]` kako završavaš zadatke. Svaki zadatak je
namjerno dovoljno mali da bude **jedan zadatak za AI agenta** (Claude Code ili
Codex) — ako ti se čini prevelik, razbij ga dalje prije nego ga zadaš.

Redoslijed unutar sedmice je preporučen, ali ne strogo obavezan — neki zadaci
(npr. seed podataka) mogu ići paralelno sa drugima.

**Pravila koja važe za sve zadatke** (detalji u `AGENTS.md`):
unit test uz svaku cjelinu, sadržaj destinacija ide u bazu (uvoz ili
`Source = manual`), vizuelni identitet prati redizajn "Tok" iz `AGENTS.md`
(stari krem/zeleni stil se ne miješa sa novim na istom ekranu), svi tekstovi kroz
BS/EN i18n, nove izmjene modela samo kroz nove migracije.

---

## Sedmica 1-2 — Temelj

### Infrastruktura
- [x] Next.js + TypeScript + Tailwind scaffold (`web/`)
- [x] ASP.NET Core Web API scaffold (`api/`)
- [x] Docker Compose sa PostgreSQL + PostGIS
- [x] `.env.example` i `appsettings.Development.json.example` šabloni (bez pravih vrijednosti) commitovani
- [x] GitHub Actions CI: build backenda, `dotnet test`, lint/typecheck frontenda
      (napomena 2026-12-18: bilo je čekirano, ali workflow nikad nije bio u repou;
      dodan je `.github/workflows/ci.yml`)
- [x] CI: PostGIS servis + `dotnet ef database update` + `TEST_POSTGIS_CONNECTION`,
      da se integracijski testovi ne preskaču (2026-12-23: 28 PostGIS testova, lokalno
      provjereno na praznoj bazi samo sa migracijama: 307 prošlo, 0 preskočeno)

### Baza podataka i EF Core
- [x] `ApplicationDbContext` povezan na PostgreSQL
- [x] `User` entitet (Id, Email, PasswordHash, DisplayName, CreatedAt, Preferences)
- [x] `Destination` entitet (Id, Name, Region, Description, BestTimeToVisit, Tags[])
- [x] `Place` entitet (Id, DestinationId, Name, Category, Location [PostGIS point], Source [OSM/manual])
- [x] `Trip` entitet (Id, UserId, Title, StartDate, EndDate, Travelers)
- [x] `TripDay` entitet (Id, TripId, DayNumber, Date)
- [x] `ItineraryItem` entitet (Id, TripDayId, PlaceId, Order, Notes)
- [x] `Expense` entitet (Id, TripId, Category, AmountKM, Description)
- [x] `Accommodation` entitet (Id, DestinationId, Name, Type, PricePerNightKM, ContactLink)
- [x] `WeatherSnapshot` entitet (Id, DestinationId, FetchedAt, RawData)
- [x] Prva migracija (`dotnet ef migrations add InitialCreate`) i primjena na lokalnu bazu
- [x] PostGIS ekstenzija uključena u migraciji (`CREATE EXTENSION IF NOT EXISTS postgis`)

### Autentifikacija
- [x] Registracija endpoint (`POST /api/auth/register`) — hash lozinke (bcrypt/Argon2)
- [x] Login endpoint (`POST /api/auth/login`) — vraća JWT access token
- [x] JWT middleware/autorizacija na backend-u
- [x] Endpoint za profil (`GET/PUT /api/users/me`) uključujući preferencije
- [x] Unit testovi za auth logiku (hashing, token generisanje)

### Seed podaci
- [x] Seed skripta/migracija sa 10-15 BiH destinacija (tabela 1.2 iz specifikacije: Sarajevo, Mostar, Trebinje i Hercegovina, Neum, Jahorina i Bjelašnica, Banja Luka, Travnik, Počitelj, Višegrad, Jajce)
- [x] Svaka destinacija ima opis, best time to visit, tagove (historija/priroda/grad/hrana)

Napomena: ovaj seed postaje **kurirano jezgro** (`Source = manual`). Širina
pokrivenosti (sela, planine, ostali gradovi) dolazi kroz uvoz iz API-ja, vidi
Sedmicu 3-4.

**Definicija završenosti Sedmice 1-2**: korisnik se može registrovati, prijaviti,
podesiti preferencije; baza ima 10-15 destinacija; migracije rade bez grešaka.

---

## Sedmica 3-4 — Discovery, podaci i mape

### Izbor preferencija i scoring
- [x] Frontend: wizard komponenta (interesovanja, budžet, broj dana, sezona)
- [x] Novi izgled `/recommendations` umjesto wizarda (`docs/superpowers/plans/2026-12-29-recommendations-streams.md`)
      - [x] Rečenica i devet krajolika, odgovor na svaku promjenu, izbor u adresi, "More" kao deveto interesovanje
      - [x] Tokovi, mjesta i velika fotografija na računaru
      - [x] Telefon i uklanjanje starog izgleda rezultata
- [x] Backend: `search_bih_destinations` logika — scoring algoritam koji upoređuje
      preferencije korisnika sa tagovima destinacija
- [x] Endpoint `POST /api/destinations/recommend` vraća rangiranu listu sa
      objašnjenjem ("Trebinje — odgovara tvom interesu za vino i historiju")
- [x] Unit testovi za scoring i recommend endpoint
- [x] Objašnjenja preporuka spojiti u jednu prirodnu rečenicu (umjesto ponavljanja
      "Odgovara … i Odgovara …"), na BS i EN

### Stranica destinacije
- [x] Frontend: dinamička ruta `/destinations/[slug]`
- [x] Prikaz: pregled, tipično trajanje boravka, tagovi
- [x] Osnovna integracija Mapbox mape (glavni marker destinacije, markeri
      obližnjih `Place` zapisa kad postoje)
- [x] Brze činjenice: udaljenost od Sarajeva (PostGIS), najbolja sezona;
      nadmorska visina i prosječna temperatura prikazuju se samo kad postoje podaci
- [x] Lista "top mjesta" u blizini (iz `Place`, najbližih 6)
- [x] Prazna mjesta (skeleton) za prognozu, smještaj i dugme "Isplaniraj mi 2 dana"
      koja se povezuju u kasnijim sedmicama
- [x] Ispravke sadržaja: neutralni naslov "O destinaciji: Bjelašnica", regija Bjelašnice
      (Sarajevski kanton, ne Centralna Bosna)
- [x] Redizajn rasporeda stranice destinacije po uzoru na referencu (u postojećem stilu,
      bez kartica sa sjenkama): hero blok sa slikom, nazivom i osnovnom statistikom
      (stanovnici, nadmorska visina, region, udaljenost od Sarajeva), srce za omiljeno,
      zatim blokovi "O destinaciji", "Vrijeme", "Brze činjenice" i "Top mjesta"
- [x] Prikaz broja stanovnika (kad postoji `Population`)
- [x] "Top mjesta" prikazuju sliku mjesta kad postoji

### Navigacija i layout
Prvobitno dva layouta u starom stilu (krem, zelena, serifni naslovi): javni sa
gornjim navbarom i aplikacijski sa lijevim sidebarom nakon prijave.
**Zamijenjeno:** sad postoji jedan gornji navbar ("ostrvo") za sve, bez
sidebara (vidi `AGENTS.md`, Navigacija). Stavke ispod su istorija.

- [x] Layout za javne stranice (Next.js) sa gornjim navbarom: Kako funkcioniše,
      Istraži, Prijava, Kreiraj račun, BS/EN
- [x] Aplikacijski layout za prijavljene korisnike sa lijevim sidebarom: Dashboard,
      Destinacije (Istraži), Preporuke, Moja putovanja, Budžet, Postavke; u dnu blok
      sa korisnikom (ime, email, odjava) i BS/EN prekidač
- [x] Aktivno stanje linka; na mobilnom se sidebar pretvara u hamburger/drawer
- [x] Smislena prazna stanja za stavke čiji moduli još ne postoje (Dashboard,
      "Moja putovanja", "Budžet")
- [x] Stranica Postavke: profil i preferencije (koristi postojeći `GET/PUT /api/users/me`);
      2026-12-23 prebačena na "Tok" stil (`isNightRoute()`)

### Model podataka — proširenje (nova migracija, ne mijenjati postojeće)
Ostale tabele dodaju se tek kad zatrebaju: `ShareLink` u Sedmici 5-6,
`AiConversation`/`AiMessage` u Sedmici 7-8. `Place` i `Accommodation` proširenja
idu uz Overpass, odnosno Smještaj.

- [x] `Destination`: Type (grad/planina/selo/…), Source, ExternalId (Wikidata Q-id),
      ImportedAt, ElevationM, Population, ImageUrl + atribucija (autor, licenca, URL),
      izvor i jezik opisa
- [x] Odvojena override polja/flag po polju tako da ručne izmjene nadjačavaju uvoz;
      postojeći seed zapisi dobijaju `Source = manual`
- [x] PostgreSQL ekstenzije `unaccent` i `pg_trgm` u migraciji (+ trigram indeks na nazivu)
- [x] `SavedPlace` entitet (UserId, DestinationId/PlaceId, CreatedAt) — uz spremanje omiljenih

### Uvoz podataka iz API-ja (API-first)
Cilj: širina i činjenice iz API-ja, kvalitet kroz ručni sloj. Uvoz radi na
zahtjev sa TTL kešom, bez Hangfirea.

- [x] `IDestinationDataProvider` interfejs + `WikidataProvider` (pretraga, koordinate,
      tip, nadmorska visina, stanovnici)
- [x] `WikipediaSummaryProvider` (opis na bosanskom, fallback engleski; čuva izvor i URL)
- [x] `IImageProvider` + implementacija (Wikimedia Commons ili Unsplash) sa atribucijom
- [x] Servis za uvoz: prvi pristup mjestu → povuci, spremi, zabilježi `ImportedAt`;
      osvježi kad TTL istekne
- [x] Pravilo prioriteta: ručna vrijednost > uvezena; ponovni uvoz nikad ne prepisuje ručna polja
- [x] Uvezene destinacije i preporuke: tagovi se izvode iz tipa mjesta, a budžet,
      tipično trajanje i sezona dobijaju podrazumijevane vrijednosti (konfiguracija,
      ne hardkodirano) uz ručnu korekciju; destinacija bez dovoljno podataka ne
      učestvuje u preporukama wizarda
- [x] Opisan `User-Agent` i poštovanje rate limita za Wikimedia pozive
- [x] Kontrola kvaliteta: zapis bez opisa ili sa preslabim opisom ne ulazi u preporuke
- [x] UI prikazuje smisleno prazno stanje umjesto lošeg sadržaja
- [x] Prikaz slike i atribucije (Wikipedia tekst, slike) i nadmorske visine iz Wikidata
      na stranici destinacije
- [x] Opciono: komanda za pred-uvoz liste destinacija (`dotnet run --project TravelPlanner.WebAPI
      -- preimport`, lista u `SeedData/preimport-destinations.json`: 11 provjerenih Q-id-eva)
- [x] Unit testovi (mapiranje odgovora, prioritet ručnih polja, TTL) i integration test adaptera
      (`DestinationImportServiceTests`; adapteri `WikidataProviderTests`,
      `WikipediaSummaryProviderTests` i `WikimediaCommonsImageProviderTests` rade nad
      snimljenim fixture-ima, bez živih poziva)

### Pretraga i "Istraži"
- [x] `GET /api/search?q=` — prvo lokalna baza (`unaccent` + `pg_trgm`), zatim Wikidata
      fallback ako je rezultata premalo; filter po tipu
- [x] Test: "Bjelasnica" pronalazi "Bjelašnica"
- [x] Frontend: stranica `/explore` — search bar, filteri po tipu i regiji, lista
      destinacija (kurirane prve, zatim uvezene) u postojećem editorijalnom stilu
      (bez kartica sa sjenkama)
- [x] Prikaz punog opisa i slike destinacije sa atribucijom
- [x] Dugme "Dodaj u plan" (skriveno/onemogućeno dok Trip modul ne postoji)
- [x] Spremanje omiljenih: `SavedPlace` endpointi (dodaj/ukloni/lista) i UI (zahtijeva prijavu)
- [x] Loading, prazna i error stanja; BS/EN

### Mapbox — puni potencijal (novo, prošireno nakon prvog prolaza)
Osnovna mapa radi (marker Mostara, "Oko tebe 0" ispravno prikazuje prazno
stanje dok `Place` tabela nije popunjena). Ovi zadaci nadograđuju taj isti
prikaz da iskoristi više Mapbox mogućnosti, bez izmjene backend logike:

- [x] Marker clustering — kad destinacija ima puno `Place` zapisa (npr.
      Sarajevo nakon Overpass integracije), grupiše markere u brojeve
      umjesto preklapanja; testirati na destinaciji sa najviše mjesta
- [x] Oporavak od Mapbox HTTP 429: rezervna mapa ulica, očuvanje kamere i
      odabira, zajedničko stanje obje mape i ručni retry nakon cooldowna;
      unit testovi i Firefox provjera uspješnog i neuspješnog oporavka
- [x] Popup/tooltip na klik markera — naziv mjesta, kategorija (Atrakcija/
      Restoran), bez napuštanja stranice
- [x] Fit bounds — mapa se automatski centrira/zumira da prikaže destinaciju
      i sva obližnja mjesta odjednom, umjesto fiksnog zoom nivoa
- [x] Pripremiti Directions API poziv kao reusable funkciju/servis iza
      `IRoutingProvider` (koristi se kasnije za rutu u itinereru, Sedmica 5-6 —
      ne implementirati punu funkcionalnost ovdje, samo osnovni wrapper)

### OpenStreetMap / Overpass integracija
Napomena: Overpass API ne zahtijeva API ključ niti registraciju — javni
endpoint `https://overpass-api.de/api/interpreter` prima upite direktno.
Ovo je zaseban podatkovni sloj od Mapboxa: Overpass popunjava `Place`
tabelu stvarnim podacima, Mapbox samo prikazuje ono što je već u bazi.
Mapbox rezultati geocodinga se ne pohranjuju u bazu.

- [x] Proširenje `Place` (nova migracija): opis, adresa, vrsta kuhinje, cjenovni nivo,
      web/kontakt link, `ExternalId` (OSM id), datum zadnje provjere, opciona slika
      sa atribucijom (autor, licenca, URL)
- [x] `IPlacesProvider` interfejs (provider abstraction pattern)
- [x] `OverpassPlacesProvider` implementacija — upit za restorane/atrakcije po gradu
- [x] Keširanje Overpass odgovora u bazi (izbjeći ponovljene pozive za istu
      destinaciju — Overpass javni server ima rate limit)
- [x] Fallback na alternativni Overpass mirror (npr. `overpass.kumi.systems`)
      ako glavni endpoint ne odgovori — opciono, ne blokira MVP
- [x] Povezivanje ručnog zapisa sa OSM zapisom preko `ExternalId`: ručni zapis
      nadjačava uvezeni, bez duplikata
- [x] JSON seeder za ručne lokacije (`SeedData/manual-places/{slug}.json`): idempotentan, validira
      ulaz i učitava zapise sa `Source = manual`; podaci žive u JSON fajlu, ne u C# kodu

### Ručni sadržaj (radiš ti, ne AI agent)
Ne radi se prije nego što Overpass uvoz radi i vidiš šta nedostaje.

- [ ] Must-see lokacije i restorani (30-50 po prioritetnom gradu) u `manual-places/{slug}.json`
      (urađeno: Sarajevo 30, Mostar 36)
      — opisi svojim riječima, koordinate iz OSM-a ili sa mape, bez kopiranja tekstova
      sa Google Mapsa, Bookinga ili TripAdvisora
- [ ] Kratki opisi na BS i EN za kurirane destinacije tamo gdje je Wikipedia slaba
      (`curated-destinations/{slug}.json`; urađeno: Mostar)
- [ ] Izbor glavne slike za kurirane destinacije (urađeno: Mostar)
- [ ] Korekcija tagova, budžeta i tipičnog trajanja za kurirane destinacije
      (urađeno: Mostar, uz dnevni budžet u KM i najbolje mjesece)
- [ ] Pregled uvezenih opisa (ispravke ručnim vrijednostima)

### Open-Meteo integracija
- [x] `IWeatherProvider` interfejs
- [x] `OpenMeteoWeatherProvider` implementacija (prognoza + mjesečni klimatski prosjeci)
- [x] Endpoint `GET /api/weather?lat=&lng=&date=`
- [x] Keširanje u `WeatherSnapshot` sa osvježavanjem po isteku TTL-a (na zahtjev, bez Hangfirea)
- [x] Prikaz prognoze i prosječne temperature na stranici destinacije

**Definicija završenosti Sedmice 3-4**: korisnik odgovori na wizard, dobije
rangirane preporuke sa objašnjenjem, koristi navigaciju (gornji navbar), na stranici "Istraži"
pretražuje bilo koji grad/planinu/selo i pregleda destinacije, otvori stranicu
destinacije sa opisom, mapom (u dizajn sistemu, sa markerima i clusteringom),
stvarnim obližnjim mjestima iz OSM-a i vremenskom prognozom, i može sačuvati
omiljeno mjesto.

---

## Sedmica 5-6 — Trip planner

### Trip CRUD
- [x] `GET /api/trips` — lista korisnikovih putovanja (zadnje mijenjana prva)
- [x] `POST /api/trips` — kreiranje putovanja (naslov, opcioni datumi, broj dana, broj putnika)
- [x] `GET /api/trips/{id}` — čitanje sa danima i stavkama itinerera
- [x] `PUT /api/trips/{id}` — izmjena
- [x] `DELETE /api/trips/{id}`
- [x] Autorizacija: korisnik vidi/mijenja samo svoja putovanja
- [x] `TripDestination` (više poredanih destinacija po putovanju) + `POST /api/trips/{id}/destinations`
- [x] Opcioni datumi: dani nastaju iz `dayCount`; skraćivanje preko dana sa stavkama daje 409
      dok korisnik ne potvrdi (`removePlannedDays`)
- [x] Stranice `/trips` i `/trips/[id]` (PR 2)
- [x] Povezati dugme "Dodaj u plan" na Trip, samo na stranici destinacije (odluka 2026-12-23; PR 3)
- [x] Dorade forme i "Dodaj u plan": upozorenje o brisanju planiranih dana čita stanje sa servera, 404 za
      destinaciju nosi `code: "destination-not-found"`, najave za čitače ekrana i fokus u biraču destinacija
- [x] Naslovi više ne odsijecaju kvačice i donje dijelove slova (zajednička maska `tok.lineMask`)

### Itinerar dan-po-dan
Plan odobren 2026-12-23. Dani nastaju iz putovanja (Trip CRUD), pa nema endpointa za ručno dodavanje dana.

- [x] Plan i odluke: rijeka dana uz mapu; "živi raspored" (čuvaju se samo fiksno vrijeme i trajanje,
      ostala vremena se računaju); slobodne stavke bez `PlaceId` ("Ručak") su dozvoljene
- [x] Klikabilni prototip (van repoa, kod se ne prenosi u aplikaciju)
- [x] Pregled i dorada prototipa (mobitel, tablet uspravno i položeno, desktop) i dizajn dokument:
      `docs/superpowers/specs/2026-12-23-itinerary-design.md`

**PR 1: API stavki**
- [x] Migracija `AddItineraryPlanning`: `PlaceId` opcion, `Title`, `StartTime`, `DurationMinutes`,
      `TravelMode`; indeks `(TripDayId, Order)` više nije jedinstven
- [x] `POST /api/trips/{id}/days/{dayNumber}/items` — dodavanje mjesta ili slobodne stavke
- [x] `PUT` i `DELETE /api/trips/{id}/items/{itemId}` — izmjena i brisanje
- [x] `POST /api/trips/{id}/items/{itemId}/move` i `PUT /api/trips/{id}/days/{dayNumber}/order`
- [x] Limit od 15 stavki po danu
- [x] Zahtjev nad zastarjelim danom (stavka ili dan obrisani u drugom tabu) vraća 409 `stale-itinerary`

**PR 2: uređivanje dana**
- [x] Tip `ItineraryItem` u `web/app/lib/api.ts` prati API (`place` može biti `null`, nova polja)
- [x] Prikaz stavki po danima, birač mjesta (pretraga, vrste, sačuvana), napomena, trajanje, fiksno vrijeme
- [x] Prevlačenje unutar dana i između dana, uz tastaturu i meni; "Poništi" za brisanje i premještanje
- [x] `GET /api/saved-places` uz `placeId` vraća i mjesto, da birač ponudi sva sačuvana (odluka 2026-12-24)
- [x] Zaglavlje putovanja na mobitelu: mali luk desno od naslova, kredit u svom redu

**PR 3a: ruta i raspored u listi** (PR 3 podijeljen 2026-12-25, plan:
`docs/superpowers/plans/2026-12-25-itinerary-route.md`)
- [x] `GET /api/trips/{id}/days/{dayNumber}/route` (Mapbox Directions, wrapper iz Sedmice 3-4), limit po
      korisniku i dnevni plafon; rute se ne čuvaju u bazi ni kešu
- [x] Pješke ili autom po dionici, vrijeme i dužina puta u listi
- [x] Živi raspored: slobodno vrijeme i upozorenje na kašnjenje
- [x] Najkraći redoslijed dana (računa se kod nas, hodanje se broji teže od vožnje)

**PR 3b: mapa** (plan za PR 3b i PR 4: `docs/superpowers/plans/2026-12-25-itinerary-map-and-light.md`)
- [x] Mapa koja prati dan na svim širinama ekrana, pribadače i kartica dana
- [x] Zaglavlje putovanja uz listu na desktopu
- [x] Dnevni plafon ruta spušten sa 3.000 na 300: nalog bez kartice ima 10.000 mjesečno

**PR 4: svjetlo dana**
- [x] Traka izlaska i zalaska sunca sa prognozom i oznakom "sada"
- [x] "Dodaj u dan" sa stranice destinacije
- [x] Dva istovremena `POST /api/trips/{id}/destinations` ne smiju dati 500

Izbačeno iz MVP-a: rute do graničnih gradova (Dubrovnik, Split, Beograd) idu u V2; izvoz u kalendar
(.ics) se ne radi jer bi izvozio vremena izvedena iz Mapbox ruta.

### Budžet
- [x] `Expense` CRUD endpoint-i, sve u KM, uz opcioni planirani budžet putovanja
- [x] Endpoint koji vraća zbir po kategorijama (smještaj, hrana, prevoz, aktivnosti, ostalo)
- [x] Frontend: prikaz budžeta sa opcionim EUR prikazom (fiksni kurs 1,95583)
- [x] Budžet putovanja (`/trips/[id]/budget`), pregled svih (`/budget`) i red sa budžetom na stranici putovanja
- [x] Redizajn "Broj" (dizajn: `docs/superpowers/specs/2026-12-31-budget-number-design.md`): veliki broj sa vodom, traka za
      svaku kategoriju, "Dan po dan", dan uz trošak, "Poništi" za svaku izmjenu i prelaz između dvije stranice
- [ ] Pregled budžeta na pravom telefonu: dodir, tastatura i brzina

### Smještaj
Dizajn: `docs/superpowers/specs/2026-12-26-accommodation-design.md`.

**PR 1: podaci i API**
- [x] Proširenje `Accommodation` (nova migracija): koordinate (PostGIS point), opis,
      slika, oznaka da je cijena okvirna, datum zadnje provjere cijene
- [x] `IHotelProvider` interfejs sa implementacijom nad kuriranim datasetom
- [x] JSON seeder za smještaj, idempotentan, sa validacijom: jedan fajl po destinaciji
      (`SeedData/accommodations/{slug}.json`), uputstvo je u `README.md` u tom folderu
- [x] Endpoint `GET /api/accommodations?destinationId=` i sažetak (broj, najniža cijena,
      najbliži smještaj) uz destinaciju
- [ ] Ručno kuriran `Accommodation` dataset, radiš ti, opisi svojim riječima
      (urađeno: Sarajevo, 30 objekata; ostaju Mostar, Neum, Trebinje, Jahorina, Bjelašnica)

**PR 2: stranica destinacije**
- [x] Prikaz prijedloga smještaja na stranici destinacije ("Gdje odsjesti") i na mapi
- [x] Najbliži smještaj kad ga destinacija nema
- [x] Cijene smještaja i u EUR

**PR 3: budžet**
- [x] "Upiši u budžet" iz detalja objekta, na stranici i u panelu mape: noći, sobe i predložen iznos

**PR 4: itinerer**
- [x] `PUT /api/trips/{id}/nights`: smještaj po noći, za jednu ili više noći odjednom
- [x] Smještaj po noći: dan počinje i završava u njemu, u rasporedu, ruti i na mapi
- [x] Red "Noć" u itinereru, birač smještaja po udaljenosti od zadnjeg mjesta dana, "Poništi"
- [x] "Upiši u budžet" na zahtjev upisuje iste noći i u plan putovanja

### Dashboard i dijeljenje
- [x] Pretraga s datumima na dashboardu (odredište + od/do, vlastiti kalendar) kreira putovanje i otvara ga
      za uređivanje; koristi `TripForm` iz stranica putovanja (preseljeno iz "Trip CRUD")
- [x] `GET /api/dashboard` — sažetak za prijavljenog korisnika (nadolazeće putovanje,
      broj sačuvanih mjesta, dana do polaska, ukupni budžet u KM)
- [x] Stranica `/dashboard` u "Tok" stilu (dizajn: `docs/superpowers/specs/2026-12-26-dashboard-share-design.md`):
      pozdrav i zbirovi, putovanje kao most (luk je dan, prozor je noć, voda je budžet), nebo izabranog dana,
      tri luka sa onim što još fali, trošak, plan, smještaj i datumi na licu mjesta, sačuvana mjesta sa kartom i
      prikaz za novog korisnika. Poslije prijave se otvara ova stranica
- [ ] Pregled stranice `/dashboard` u browseru: računar, tablet, telefon, i sa smanjenim kretanjem
- [x] `ShareLink` entitet (TripId, token, dozvola read-only/edit) i share link ka
      putovanju (read-only) — bez real-time infrastrukture
- [x] Dugme i dijalog "Podijeli" na Pregledu i na stranici putovanja, javna stranica `/share/[token]`
- [ ] Pregled dijaloga "Podijeli" i stranice `/share/[token]` u browseru: računar, tablet, telefon, i sa smanjenim kretanjem

### UI polish
- [ ] Responzivan dizajn za mobilne uređaje (osnovni nivo — nije V4 native app)
- [ ] Loading i error stanja za sve API pozive

**Definicija završenosti Sedmice 5-6**: korisnik kreira putovanje, dodaje dane
i stavke, prati budžet u KM, vidi prijedloge smještaja i dashboard, može podijeliti
putovanje linkom — sve kroz responzivan UI.

---

## Sedmica 7-8 — AI asistent i poliranje

### AI provider integracija
- [ ] Odabir provajdera (Anthropic ili OpenAI API) i osnovni klijent u backend-u iza `IAiProvider`
- [ ] Definisanje tool schema-a za sve alate iz sekcije 8 specifikacije:
  - [ ] `search_bih_destinations`
  - [ ] `search_places`
  - [ ] `get_weather`
  - [ ] `get_route`
  - [ ] `search_accommodation`
  - [ ] `get_trip` / `update_itinerary`
  - [ ] `add_expense`
- [ ] Endpoint `POST /api/ai/chat` — tool-calling loop (poziv modela → izvršenje alata → povratak rezultata modelu)
- [ ] `AiConversation` i `AiMessage` entiteti i čuvanje AI conversation log-a u bazi

### Frontend AI asistent
- [ ] Chat komponenta na stranici putovanja ("Isplaniraj mi 2 dana u Mostaru")
- [ ] Dugme "Isplaniraj mi 2 dana" na stranici destinacije pokreće asistenta
- [ ] Prikaz predloženih izmjena itinerera prije nego korisnik odobri (ne direktan upis)

### Testovi
Unit testovi se pišu uz svaku cjelinu (vidi pravila iznad). Ovdje ostaju
integration i E2E, i provjera da nema duga:
- [ ] Integration testovi: autorizacija, perzistencija, OSM/Mapbox/Open-Meteo/Wikidata adapteri
- [ ] E2E testovi (Playwright): registracija → Istraži/pretraga → preporuka destinacije → kreiranje itinerera → AI izmjena → budžet
- [ ] Pregled: svaki endpoint ima unit test

### Deployment
- [ ] Frontend deployed na Vercel
- [ ] Backend deployed na Render ili Railway
- [ ] Baza na Supabase ili Neon (managed PostgreSQL + PostGIS, uključujući `unaccent` i `pg_trgm`)
- [ ] Environment varijable i tajne postavljene u produkciji (ne u kodu)
- [ ] `ForwardedHeaders` middleware sa `KnownProxies`/`KnownNetworks` platforme, prije
      `UseRateLimiter` (inače rate limit vidi samo IP proxyja)
- [ ] `Cors:AllowedOrigins` na produkcijski Vercel domen; Swagger ostaje samo u Development
- [ ] Mapbox public token ograničen na produkcijski domen (URL restrictions u Mapbox dashboardu)
- [ ] Sigurnosni headeri u `next.config.ts` (CSP, `X-Content-Type-Options`, `Referrer-Policy`,
      `frame-ancestors`) — access token je u `sessionStorage`, pa je CSP glavna zaštita od XSS-a
- [x] Globalni exception handler (`UseExceptionHandler` + ProblemDetails) da produkcija ne
      vraća stack trace (urađeno u sigurnosnoj reviziji, vidi dolje)
- [ ] Provjera da cijela aplikacija radi end-to-end u produkciji

### Portfolio materijal
- [ ] README ažuriran sa screenshot-ovima
- [ ] Kratak demo video (2-3 minuta) koji pokazuje ključne tokove
- [ ] CV tekst iz sekcije 17 specifikacije uključen/prilagođen

**Definicija završenosti Sedmice 7-8 (= definicija završenosti cijelog MVP-a)**:
vidi punu listu u README.md, sekcija "Definicija završenosti".

---

## Sigurnosna revizija (2026-12-18)

Pregled dokumentacije i koda prije Sedmice 5-6.

Urađeno u reviziji (uz testove):
- [x] Rate limit `auth` (10/min po IP-u) za `/api/auth/register` i `/api/auth/login`
- [x] Ograničenja ulaza: lozinka 8-128, ime do 100, email do 254, do 20 preferencija po 50 znakova
- [x] Prijava s nepoznatim emailom računa hash (vrijeme odgovora ne otkriva registrovane emailove)
- [x] API ne starta ako je `Jwt:Key` kraći od 32 bajta
- [x] `/api/weather` samo za koordinate u BiH (+ margina); keš zaokružen na 2 decimale
- [x] `Wikidata:RegionEntityIds`: `Q230` (Gruzija) zamijenjen sa `Q11198` (FBiH) i
      `Q11196` (RS), uz postojeći `Q194483` (Brčko). Kasnije zamijenjeno mapom
      `Wikidata:Regions` (vidi drugi krug)
- [x] User-Agent za Wikimedia/Overpass/Open-Meteo pokazuje na stvarni repo (kontakt po pravilima Wikimedije)
- [x] `api/TravelPlanner.WebAPI/.env.example` i `.github/workflows/ci.yml`

Drugi krug (odluke i popravke, uz testove):
- [x] `POST /api/destinations/import` uklonjen, zajedno sa rate limitom `destination-import`.
      Bio je anoniman, a frontend ga nije koristio; pretraga i dalje uvozi kroz Wikidata fallback
- [x] Regija je entitet za sve destinacije: "Federacija BiH", "Republika Srpska" ili
      "Brčko distrikt", iz mape `Wikidata:Regions` (Q-id → naziv). Migracija
      `UseEntityRegions` prebacuje 10 kuriranih destinacija sa kantona/kraja na entitet i
      briše nekanonsku regiju uvezenih zapisa. Osvježavanje (TTL 168 h) popunjava praznu
      regiju; ručno postavljena regija ostaje. Frontend prevodi naziv kroz `formatRegion()`
- [x] Regija se traži u svim P131 vrijednostima, ne samo prvoj (npr. Bijeljina:
      Grad Bijeljina → [Regija Bijeljina, Republika Srpska]), najviše 6 dohvata po zapisu
- [x] Filter regije u pretrazi na EN više ne poredi engleski label sa bosanskim filterom
- [x] Wikidata fallback u `/api/search`: najviše `DestinationSearch:MaxFallbackImports` (3)
      uvoza po pretrazi, a rezultati Wikidata pretrage (i prazni) se keširaju u memoriji
      `Wikidata:SearchCacheMinutes` (360) po normalizovanom upitu; greške se ne keširaju.
      Globalni dnevni budžet (kao Overpass) se uvodi ako se nakon deploya pokaže potreba
- [x] `POST /api/saved-places` sa nepostojećim `destinationId`/`placeId` vraća 404 (provjera
      prije upisa, a FK greška iz utrke takođe daje 404)
- [x] `DELETE /api/saved-places/{id}` za tuđi zapis vraća 404; vlasništvo je u upitu
- [x] Globalni exception handler: van Development okruženja `UseExceptionHandler` +
      ProblemDetails vraćaju 500 bez poruke izuzetka i stack tracea
- [x] Model i snapshot usklađeni: `CK_WeatherSnapshot_*` check constrainti (već dodani
      migracijom `ExpandWeatherSnapshotsForCoordinateCache`) sada su i u modelu. Novi test
      `Model_has_no_changes_missing_from_migrations` pada ako model i migracije razilaze
- [x] `DestinationImportService.ImportLocks`: tvrdnja da raste bez granice nije bila tačna.
      Semafor se uklanja kad ga zadnji pozivalac otpusti, a rijetku utrku dva procesa
      pokriva jedinstveni indeks na `Destination.ExternalId`
- [x] Odluka: registracija i dalje vraća 409 za postojeći email. Poruka je jasna korisniku,
      a `auth` limit (10/min po IP-u) ograničava nabrajanje emailova

Otvoreno:
- [x] Nadograditi EF Core, Npgsql, JwtBearer i AspNetCore.OpenApi sa 8.x na 10.x
      (.NET 8 van podrške od novembra 2026; projekat već cilja `net10.0`). Urađeno
      2026-12-23: EF Core 10.0.16, Npgsql 10.0.4, Swashbuckle 10.3.1 (Microsoft.OpenApi 2),
      `dotnet-ef` kao lokalni alat; model bez razlike, nova migracija nije trebala
- [x] Wikidata fallback uvozi i administrativne jedinice ("Grad Konjic", "Regija Bijeljina")
      kao destinacije. Odlučeno 2026-12-23: nova kolona `Destination.IsDestination` (migracija
      `AddDestinationIsDestination`) koju uvoz postavlja iz P31 klasa, a lokalna pretraga i
      filteri je poštuju. `ExcludedClasses` dobija "city of BiH" (Q102104752), "region of RS"
      (Q3931963) i administrativne nivoe (Q12357832, Q12357920), provjereno na wikidata.org.
      Stari zapisi koje lista ne pokriva (stanica "Banja Luka", koledž, "Banja Luka incident",
      biskupija, kovanica "Mostar") su u `manual-destinations.json` sa `isDestination: false`
- [x] Kurirane destinacije su prešle iz C# (`DestinationSeedData.cs`, HasData) u JSON seed
      `SeedData/curated-destinations/{slug}.json` (`CuratedDestinationsSeeder`)
- [ ] ForwardedHeaders, CSP, CORS i Mapbox URL restrikcije: vidi Deployment

## Poslije MVP-a (V2 i dalje — nije dio ovog roadmapa)

Ovi zadaci **namjerno nisu** dio 4-8 sedmičnog plana — dodaju se tek kad MVP radi
i deployovan je:

- [ ] Real-time saradnja (SignalR) — pozivanje saputnika, komentari, glasanje
- [ ] Rute i udaljenosti do graničnih gradova (Dubrovnik, Split, Beograd)
- [ ] Hotel API integracija (zamjena ručnog dataset-a)
- [ ] Kurirane aktivnosti/ture (rafting Neretva, ture Mostar/Sarajevo)
- [ ] Obavijesti (zvonce u zaglavlju aplikacije)
- [ ] Background uvoz/osvježavanje podataka (Hangfire)
- [ ] Regionalno proširenje — Hrvatska, Srbija, Crna Gora (ista arhitektura, novi seed podaci)
- [ ] Flight search (Duffel sandbox ili Travelpayouts) — samo ako treba za AI demo
- [ ] Mobile aplikacija (Android/iOS)
- [ ] Mapbox Isochrone API ("šta je dostupno za X minuta odavde") — napredna
      funkcija, nije potrebna za MVP

---
