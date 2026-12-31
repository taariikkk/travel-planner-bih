# Podaci i uvoz

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Strategija podataka (API-first + ručni sloj)

Cilj je najbolji mogući kvalitet uz što manje hardcodiranja. Sadržaj o
destinacijama se **ne piše u kod**. Ide u bazu na jedan od dva načina:

1. **Uvoz iz API-ja** — činjenice i širina pokrivenosti.
2. **Ručni sloj** (`Source = manual`) — urednička dopuna i ispravke.

| Podatak | Izvor | Napomena |
|---|---|---|
| Pronalaženje mjesta (grad, planina, selo), koordinate, tip, nadmorska visina, stanovnici | Wikidata | Besplatno, CC0 |
| Opisi | Wikipedia REST API (prvo `bs`, fallback `en`) | Besplatno, CC BY-SA — čuvati izvor i URL za atribuciju |
| Slike | Wikimedia Commons ili Unsplash API | Čuvati autora, licencu i URL; slike se linkuju, ne kopiraju |
| Restorani, atrakcije, vrhovi, POI | OpenStreetMap / Overpass | Keširati u bazi |
| Vrijeme, mjesečni klimatski prosjeci | Open-Meteo | Keširati u `WeatherSnapshot` |
| Smještaj | Ručno kuriran dataset | Nema besplatnog API-ja, iza `IHotelProvider` |
| Ispravke opisa, tagovi/budžet/trajanje kuriranih destinacija, dopuna mjesta | Ručno | Mali urednički sloj |

**Pravila:**

- Svaki uvezeni zapis čuva `Source`, `ExternalId` (npr. Wikidata Q-id), `ImportedAt`
  i podatke za atribuciju.
- **Ručna vrijednost uvijek ima prednost nad uvezenom.** Ponovni uvoz nikad ne
  briše ni ne prepisuje ručno unesena polja (odvojena override polja ili flag po polju).
- **Uvoz radi na zahtjev sa TTL kešom** (bez Hangfirea): prvi put kad se mjesto
  otvori ili pronađe, povuče se i spremi; poslije se osvježava kad TTL istekne.
  Pred-uvoz liste destinacija: `dotnet run --project TravelPlanner.WebAPI -- preimport`
  (iz `api/`) uvozi Q-id-eve iz `SeedData/preimport-destinations.json` istim tokom
  (TTL, ručni sloj, kontrola kvaliteta), jedan po jedan, i izlazi bez HTTP servera.
  Q-id u listi se provjerava na wikidata.org, kao i u konfiguraciji; kurirane
  destinacije ne idu u listu (imaju `seed-wikidata-ids.json`).
- **Kontrola kvaliteta**: zapis bez opisa ili sa preslabim opisom ne ulazi u
  preporuke; UI mora imati smislen prazan prikaz umjesto lošeg sadržaja.
- **Atribucija je obavezna** u UI-ju gdje god se prikazuje Wikipedia tekst ili slika.
- **Wikimedia API pozivi moraju slati opisan `User-Agent`** i poštovati rate limit.
- **Pretraga** ide prvo nad lokalnom bazom (`unaccent` + `pg_trgm`, mora naći
  "Bjelasnica" za "Bjelašnica"), a tek ako nema dovoljno rezultata pada na Wikidata pretragu.
  Ne koristiti Nominatim za autocomplete (zabranjeno politikom korištenja).
- **Mapbox rezultate geocodinga ne pohranjivati** u bazu (ograničenja uslova
  korištenja) — Mapbox služi za prikaz mape i Directions, ne kao izvor podataka.
- **Udaljenosti** između mjesta u bazi računati PostGIS-om; Mapbox Directions
  samo za stvarne rute (itinerer).
- **Ručni podaci** (mjesta, smještaj) žive u JSON fajlovima u repou koje učitava
  idempotentan seeder (`Source = manual`), ne u C# kodu. Ručni zapis povezan sa OSM
  zapisom preko `ExternalId` nadjačava uvezeni, bez duplikata. Ručna mjesta su u
  `SeedData/manual-places/{slug}.json`, jedan fajl po destinaciji; `key` i
  `externalId` su jedinstveni preko svih fajlova. Kategoriju birati najužu
  (`museum`, `viewpoint`, `historic`...), ne `attraction` za sve, jer po njoj
  rade filteri na stranici destinacije.
- **Kurirane destinacije** (Sarajevo, Mostar...) su u
  `SeedData/curated-destinations/{slug}.json`, jedan fajl po destinaciji, ne u
  C# kodu. `CuratedDestinationsSeeder` ih na startu upisuje po slugu (prvi u nizu
  seedera), a svako polje koje fajl postavi ide u `ManualOverrideFields`, pa ga
  uvoz ne prepisuje. Fotografija je izuzetak: bez bloka `image` daje je uvoz.
  `bestMonths` (iz kojih se izvode sezone: sezona važi kad su dva od njena tri
  mjeseca najbolja) ili `bestSeasons` uz tekst `bestTimeToVisitBs/En`, nikad
  oboje. Dnevni budžet je u KM po osobi (`budget.perPersonPerDayKm`), okvirno;
  `excludes` su ključevi `accommodation`, `transport`, `activities`. Seeder
  nikad ne briše destinaciju čiji je fajl uklonjen.
- **Smještaj** je u `SeedData/accommodations/{slug}.json`, jedan fajl po destinaciji (polja i primjer za
  novi grad su u `README.md` u tom folderu). `CuratedAccommodationsSeeder` ga upisuje po polju `key`, zadnji u
  nizu seedera. Objekat uklonjen iz fajla dobija `IsActive = false` i ne briše se, jer može biti u nečijem
  putovanju; svaki upit koji nudi smještaj zato filtrira `IsActive`. Cijena je raspon u KM za sobu za dvoje, po
  noći, uvijek sa danom provjere i izvorom. Slika je samo sa Commonsa ili uz izričitu dozvolu objekta; slike sa
  Bookinga i stranica hotela nisu slobodne. Zajednička pravila čitanja JSON-a su u `SeedJson.cs`.
- **Šta nije destinacija**: tip dolazi iz `Wikidata:ClassTypeMappings` (P31), a
  `Wikidata:ExcludedClasses` (stadion, aerodrom, stanica, općina, kanton, grad i regija
  kao administrativne jedinice, zanat, nematerijalna baština) označava zapis kao
  `IsDestination = false`, osim kad entitet ima i mapiranu klasu (Banja Luka je i
  "city" i općina). Takav zapis ostaje u bazi (slug), ali ga nema u Wikidata
  pretrazi, lokalnoj pretrazi, filterima "Istraži" ni preporukama. Osvježavanje
  prati klase u oba smjera; kurirana destinacija je uvijek destinacija. Klasa koju
  nijedna lista ne pokriva (događaj, fakultet, biskupija) ide kroz ručni sloj.
  Ručne ispravke uvezenih destinacija (tip, tagovi, `isRecommendationEligible`,
  `isDestination`) idu u `SeedData/manual-destinations.json` po Q-id;
  `isDestination: false` povlači i izlazak iz preporuka. Seeder ih primjenjuje na
  start, a uvoz na prvi uvoz. `Source` ostaje `wikidata` (atribucija), a polja idu u
  `ManualOverrideFields`.
- **Uvezene destinacije i preporuke**: tagovi se izvode iz tipa mjesta, a budžet,
  tipično trajanje i sezona dobijaju podrazumijevane vrijednosti (konfiguracija)
  uz ručnu korekciju. Destinacija bez dovoljno podataka ne učestvuje u preporukama.
- **Wikidata Q-id u konfiguraciji** (`appsettings.json`, `Wikidata`) se provjerava
  na wikidata.org prije commita. `Wikidata:Regions` mapira entitete BiH na naziv
  regije: `Q11198` → "Federacija BiH", `Q11196` → "Republika Srpska",
  `Q194483` → "Brčko distrikt"; `Q225` je BiH. (Ranije je tu greškom stajao
  `Q230`, Gruzija.)
- **Regija destinacije je entitet** (jedan od tri naziva iz `Wikidata:Regions`),
  i za uvezene i za kurirane destinacije; kanton ili kraj ("Hercegovina") se ne
  upisuje u `Region`. Baza i URL čuvaju bosanski naziv, a frontend ga prevodi
  kroz `formatRegion()` u `web/app/lib/i18n.ts`.
- **Lokacija u UI-ju se piše "Bosna i Hercegovina, {entitet}"** kroz
  `formatLocation()` (država se ne ponavlja i ne ispada). Filteri regije
  (`region-picker.tsx`, chip u `explore-results.tsx`) ostaju samo entitet.
