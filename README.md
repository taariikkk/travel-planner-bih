# Travel Planner — Bosna i Hercegovina Edition

Full-stack platforma za planiranje putovanja fokusirana na Bosnu i Hercegovinu.
Otkrivanje destinacija (preporuke prema preferencijama, pretraga i pregled
destinacija), planiranje itinerera dan-po-dan, interaktivna mapa sa
rutama, budžetiranje u KM/EUR, i AI asistent koji koristi tool-calling nad
stvarnim podacima o BiH.

> Ovo je namjerno sužena, BiH-only verzija globalnog Travel Planner koncepta —
> ne umanjena verzija vizije, nego pametan prvi korak: izvodljiva za solo
> juniora u 4-8 sedmica, sa potpuno besplatnim skupom provajdera, koristeći
> istu arhitekturu na koju se kasnije regionalno proširuje.

## Sadržaj

- [Zašto BiH kao prvo tržište](#zašto-bih-kao-prvo-tržište)
- [Funkcionalnosti](#funkcionalnosti)
- [Strategija podataka](#strategija-podataka)
- [Tehnološki stack](#tehnološki-stack)
- [Arhitektura](#arhitektura)
- [Eksterne integracije](#eksterne-integracije)
- [Pokretanje projekta](#pokretanje-projekta)
- [Roadmap](#roadmap)
- [Definicija završenosti](#definicija-završenosti-mvp)
- [Sigurnost javnih endpointa](#sigurnost-javnih-endpointa)
- [Monetizacija (buduća faza)](#monetizacija-buduća-faza)

## Zašto BiH kao prvo tržište

Umjesto globalnog obima, MVP se namjerno ograničava na jednu zemlju: manje
edge-case-ova, realniji rok za solo developera, i jasan, demonstrabilan
proizvod za portfolio i tehnički intervju — uz punu mogućnost proširenja na
regiju (Hrvatska, Srbija, Crna Gora) kasnije, koristeći istu arhitekturu.

**Ciljani korisnici**: domaći turisti, dijaspora, regionalni posjetioci
(Hrvatska, Srbija, Crna Gora), strani turisti, grupe koje dijele troškove.

**Geografski obim MVP-a**: cijela BiH je pretraživa kroz uvoz podataka iz
API-ja. Ručno kuriran sadržaj (ručne dopune mjesta, smještaj)
pokriva: Sarajevo, Mostar, Trebinje i Hercegovina, Neum, Jahorina i Bjelašnica,
Banja Luka, Travnik/Počitelj/Višegrad/Jajce.

## Funkcionalnosti

| Oblast | Opis | Faza |
|---|---|---|
| Identity | Registracija, prijava, profil, preferencije | MVP |
| Navigacija | Jedan gornji navbar ("ostrvo") za goste i prijavljene, hamburger meni na mobilnom | MVP |
| Lokalizacija | Bosanski i engleski jezik (BS/EN) | MVP |
| Discover | Izbor krajolika koji korisnika vuku, dani, sezona i budžet, i preporuke sa objašnjenjem | MVP |
| Istraži | Pretraga grada/planine/sela, pregled destinacija sa opisima, filteri po tipu i regiji | MVP |
| Destinacija | Opis, brze činjenice, mapa, mjesta u blizini, vrijeme, smještaj | MVP |
| Saved places | Spremanje omiljenih mjesta | MVP |
| Places | Restorani, atrakcije (OSM uvoz + ručna dopuna) | MVP |
| Maps | Mapbox prikaz, rute, udaljenosti unutar BiH i do graničnih gradova (Dubrovnik, Split, Beograd) | MVP |
| Trips | Kreiranje putovanja, datumi, putnici, itinerer | MVP |
| Itinerary | Dani, aktivnosti, ručno uređivanje, prikaz rute | MVP |
| Dashboard | Najbliže putovanje kao most (dani, noći, budžet), plan izabranog dana, šta još fali, novo putovanje sa kalendarom, sačuvana mjesta | MVP |
| Weather | Open-Meteo prognoza za sve BiH lokacije | MVP |
| Budget | Procjena i praćenje troškova u KM/EUR | MVP |
| AI asistent | Tool-calling nad podacima iz baze + live mapa/vrijeme | MVP |
| Smještaj | Ručno kuriran dataset (20-40 objekata) | MVP (API u V2) |
| Saradnja | Share link ka putovanju (MVP); pozivanje saputnika, komentari, glasanje (V2) | MVP / V2 |
| Aktivnosti/ture | Kurirane preporuke (rafting, ture) | V2 |
| Letovi | Van obima — BiH ima samo 3 aerodroma | V3 |
| Mobile | Android/iOS | V4 |

## Strategija podataka

Cilj je najbolji mogući kvalitet uz što manje hardcodiranja. Sadržaj o
destinacijama se ne piše u kod: dolazi iz API-ja (širina i činjenice) i iz
malog ručnog sloja (kvalitet i ispravke), a sve se čuva u vlastitoj bazi.

| Podatak | Izvor |
|---|---|
| Pronalaženje mjesta, koordinate, tip, nadmorska visina, stanovnici | Wikidata |
| Opisi | Wikipedia (bosanski, uz fallback na engleski) |
| Slike | Wikimedia Commons / Unsplash, uz atribuciju |
| Restorani, atrakcije, vrhovi | OpenStreetMap / Overpass |
| Vrijeme i klimatski prosjeci | Open-Meteo |
| Smještaj | Ručno kuriran dataset |
| Ispravke opisa, tagovi i parametri kuriranih destinacija, dopuna mjesta | Ručno |

Principi:

- **Ručna vrijednost ima prednost** nad uvezenom i nikad se ne prepisuje ponovnim uvozom.
- **Uvoz na zahtjev sa keširanjem** (TTL) u bazi — bez background poslova u MVP-u.
- **Atribucija** izvora (Wikipedia, Commons, Unsplash) prikazana u UI-ju.
- **Kontrola kvaliteta**: slab ili prazan sadržaj se ne izlaže u preporukama.
- **Pretraga** ignoriše dijakritike (č/ć/š/đ/ž) i prvo koristi lokalnu bazu.
- **Ručni podaci** (mjesta, smještaj) čuvaju se u JSON fajlovima u repou i učitava ih
  seeder; ručni zapis nadjačava uvezeni.

## Tehnološki stack

| Sloj | Tehnologija |
|---|---|
| Web | Next.js + TypeScript |
| UI | React + Tailwind CSS |
| Backend | ASP.NET Core / C# |
| ORM/DB | EF Core + PostgreSQL + PostGIS |
| Cache/Realtime | Redis / SignalR *(odloženo za V2)* |
| Maps | Mapbox |
| Podaci o mjestima | Wikidata + Wikipedia |
| Places | OpenStreetMap (Overpass API) |
| Weather | Open-Meteo |
| AI | Anthropic ili OpenAI API |
| CI | GitHub Actions |
| Deployment | Vercel + Render/Railway + Supabase/Neon |

## Arhitektura

Modularni monolit — namjerno, ne mikroservisi. Manji obim podataka (samo BiH)
dodatno smanjuje potrebu za ranim raspadom na servise.

```
┌──────────────────────┐
│     Next.js Web       │
│  React + TypeScript   │
└───────────┬───────────┘
            │ HTTPS / JSON
┌───────────▼───────────┐
│   ASP.NET Core API     │
│          C#            │
└───────────┬───────────┘
            │
PostgreSQL (+ PostGIS)      Redis (opciono, V2)
            │
├── Users / Trips / Itineraries / SavedPlaces
├── BiH Destinations / Places (uvoz + ručni sloj)
└── AI conversation log

Eksterni provajderi (svi iza interfejsa):
Mapbox • Wikidata/Wikipedia • Overpass • Open-Meteo • AI provajder
```

Svi eksterni provajderi stoje iza interfejsa (provider abstraction pattern),
lako zamjenjivi za plaćenu alternativu kad projekat generiše prihod.

## Eksterne integracije

| Kategorija | Provajder | Zašto |
|---|---|---|
| Mape/rute | Mapbox | Besplatni tier, bez kartice (aktuelne limite provjeriti na mapbox.com/pricing) |
| Podaci o mjestima | Wikidata + Wikipedia | Besplatno, bez ključa, širok obuhvat sela i planina; traži atribuciju |
| Slike | Wikimedia Commons / Unsplash | Besplatno, uz atribuciju |
| Mjesta | OpenStreetMap / Overpass | Potpuno besplatno, bez ključa, solidna pokrivenost za veće gradove |
| Vrijeme | Open-Meteo | Potpuno besplatno, bez ključa, 10k poziva/dan |
| Smještaj | Ručno kuriran dataset | Amadeus/Kiwi self-service ugašeni 2026 — kuriranje je realna opcija |
| AI | Anthropic ili OpenAI API | Pay-as-you-go, minimalni trošak na MVP obimu |

**Ukupan mjesečni trošak infrastrukture: $0-5** dok projekat ne generiše
saobraćaj koji zahtijeva plaćene planove. AI pozivi su jedini varijabilni trošak.

## Pokretanje projekta

```bash
# Kloniraj repo
git clone <repo-url>
cd travel-planner-bih

# Podigni lokalno okruženje (Postgres + PostGIS)
docker compose up -d

# Backend
cd api
dotnet restore
dotnet tool restore   # dotnet-ef 10.x iz dotnet-tools.json
dotnet ef database update --project TravelPlanner.Infrastructure --startup-project TravelPlanner.WebAPI -- --environment Development
dotnet watch --project TravelPlanner.WebAPI --launch-profile http

# Frontend (u novom terminalu)
cd web
npm install
npm run dev
```

Backend koristi `http://localhost:5138` (Swagger: `/swagger`), a frontend
`NEXT_PUBLIC_API_URL=http://localhost:5138`.

Ako backend pri pokretanju prijavi `Failed to connect to 127.0.0.1:55432`,
PostGIS kontejner nije pokrenut. Iz korijena repozitorija pokreni
`docker compose up -d`, sačekaj da `docker compose ps` prikaže servis `db` kao
`Up`, zatim u `api/` ponovo izvrši:

```bash
dotnet ef database update --project TravelPlanner.Infrastructure --startup-project TravelPlanner.WebAPI -- --environment Development
```

Ako `dotnet watch` čeka promjenu nakon prethodnog pada, pritisni `Ctrl+R` ili ga
ponovo pokreni. Nova funkcionalnost koja ima EF migraciju može vratiti HTTP 500
dok ta migracija nije primijenjena.

Ako pokretanje prijavi `address already in use` za port `5138`, zaustavi
prethodnu instancu API-ja sa `Ctrl+C` u njenom terminalu. Ako terminal više nije
dostupan, pronađi proces i tek kada potvrdiš da je to ovaj API, zaustavi ga:

| | Pronađi proces | Provjeri | Zaustavi |
|---|---|---|---|
| Windows (PowerShell) | `Get-NetTCPConnection -LocalPort 5138 -State Listen` | `Get-Process -Id <PID>` | `Stop-Process -Id <PID>` |
| Linux | `ss -ltnp '( sport = :5138 )'` | `ps -p <PID> -o pid,ppid,args` | `kill -TERM <PID>` |

Pokreći samo jednu instancu:
`dotnet run`, `dotnet watch` i debugger koriste isti port; HTTP i HTTPS profili
također dijele HTTP port `5138`.

Environment varijable (API ključevi za Mapbox, AI provajder, connection
string) idu u `.env` fajlove koji **nisu** u Git-u. Šabloni:
`api/TravelPlanner.WebAPI/.env.example` (kopirati u `.env` u istom folderu) i
`web/.env.example` (kopirati u `web/.env.local`).

Backend solution `api/TravelPlanner.sln` sadrži četiri projekta:

- `TravelPlanner.Domain`: entiteti; bez EF Core-a, JWT-a i HTTP-a.
- `TravelPlanner.Application`: `DTOs`, `Interfaces`, `Services` i `Exceptions`; zavisi od Domain sloja.
- `TravelPlanner.Infrastructure`: `Persistence/Migrations`, `Repositories`, `Security`; implementira Application interfejse.
- `TravelPlanner.WebAPI`: `Program.cs`, `Endpoints`, `Properties`, konfiguracija, Swagger i CORS.

Prije prve migracije kreiraj lokalni, Git-ignorisan fajl
`api/TravelPlanner.WebAPI/.env`. Postavi `ConnectionStrings__DefaultConnection`
za lokalni Compose servis (`127.0.0.1:55432`, baza i korisnik `travelplanner`,
lozinka iz `POSTGRES_PASSWORD`) i `Jwt__Key` sa najmanje 32 nasumična bajta
kodirana kao hex. Svaka varijabla ide u poseban red u formatu `IME=vrijednost`.
Samo razvojni profil učitava ovaj fajl. Postojeće varijable okruženja imaju
prednost. U produkciji obje vrijednosti postavi kroz okruženje.

Iz foldera `api` pokreni `dotnet run --project TravelPlanner.WebAPI`.
Iz foldera `api/TravelPlanner.WebAPI` dovoljno je `dotnet run`.

Wikidata Q-id veze za ručno seedovane destinacije unose se u
`api/TravelPlanner.WebAPI/SeedData/seed-wikidata-ids.json`. Vrijednost `null`
znači da se taj slug preskače. Pri pokretanju API-ja se upisuju samo prazni
`ExternalId` zapisi, `Source` ostaje `manual`, a duplirani Q-id-ovi zaustavljaju
pokretanje s jasnom greškom.

Testovi: `dotnet test api/TravelPlanner.sln` (ili samo
`dotnet test api.tests/TravelPlanner.Api.Tests.csproj`). CI (`.github/workflows/ci.yml`) pokreće iste backend i frontend
provjere na svaki push na `main` i na pull request.
EF migracije ostaju sadržajno nepromijenjene; nove izmjene modela idu kroz nove migracije.
Namespace-ovi postojećih entiteta i konteksta zadržani su radi kompatibilnosti EF snapshot-a.
`NetTopologySuite.Point` ostaje geometrijski tip u Domain sloju;
PostGIS/EF konfiguracija je u Infrastructure sloju.

## Roadmap

Solo developer, realno 4-8 sedmica intenzivnog rada. Detaljan, granularan
checklist po zadacima (dovoljno mali da svaki bude jedan zadatak za AI agenta) vodi
se u [`ROADMAP.md`](./ROADMAP.md) — taj fajl se ažurira skoro svakodnevno
dok README ostaje stabilan pregled projekta.

Grubi pregled po sedmicama:

| Period | Fokus |
|---|---|
| Sedmica 1-2 | Temelj — setup, baza, autentifikacija, seed podaci |
| Sedmica 3-4 | Discovery i mape — wizard, preporuke, navigacija, uvoz podataka, Istraži i pretraga, mjesta, vrijeme |
| Sedmica 5-6 | Trip planner — itinerer, budžet, smještaj, dashboard |
| Sedmica 7-8 | AI asistent, testovi, deployment, portfolio materijal |
| Poslije MVP-a | Puna saradnja (V2), hotel API, regionalno proširenje |

## Definicija završenosti (MVP)

- Korisnik se može registrovati i podesiti preferencije
- Sistem preporučuje BiH destinacije sa objašnjenjem
- Stranica "Istraži" omogućava pretragu grada, planine ili sela i pregled destinacija
- Korisnik može otvoriti stranicu destinacije sa opisom, mapom, mjestima i prognozom
- Korisnik može sačuvati omiljena mjesta
- Korisnik može kreirati putovanje i itinerer dan-po-dan
- Rute i udaljenosti između gradova su prikazane na mapi
- Vremenska prognoza je dostupna za odabrane datume/lokacije
- Korisnik može pratiti budžet u KM
- AI asistent može predložiti i izmijeniti itinerer koristeći stvarne BiH podatke
- Aplikacija je dvojezična (BS/EN) i ima navigaciju (jedan gornji navbar, sadržaj zavisi od prijave)
- Aplikacija radi produkcijski (deployed), uz minimalne troškove
- README i demo materijal jasno pokazuju BiH fokus kao svjesnu odluku

## Napomene za stranicu destinacije

Mapbox mapa se oporavlja od HTTP 429 za satelitske pločice prelaskom na
mapu ulica, uz očuvanje kamere, markera i odabranog mjesta. Ponovni pokušaj
satelita je ručan, nakon 60 sekundi; ako i rezervna podloga vrati 429,
zahtjevi se zaustavljaju, a lista mjesta ostaje dostupna. Ovo ne mijenja
Overpass uvoz niti API ugovore. Detalji i Firefox regresijski test navedeni
su u [frontend dokumentaciji](web/README.md#recovery-from-mapbox-rate-limits).

Pretpostavka: „O destinaciji: {ime}” / „About: {name}” koristi nominativ i ne
zahtijeva ručnu deklinaciju. Obližnja mjesta su zapisi vezani za destinaciju,
sortirani PostGIS udaljenošću od postojećeg centra mape, najviše šest.
Udaljenost od Sarajeva računa se preko geography/WGS84 u kilometrima, zračnom
linijom. Visina i prosječna temperatura su nullable polja odgovora i ostaju
skriveni dok ne postoji izvor podataka; prognoza i smještaj su prazna stanja.

Migracija `CorrectBjelasnicaRegion` ispravlja regiju postojećeg seed zapisa.
PostGIS testovi koriste `TEST_POSTGIS_CONNECTION` (baza sa migracijama i seed
destinacijama). Test liste koristi privremenu tabelu i rollback, bez izmjene
stvarnih mjesta. Bez te varijable integracijski testovi se preskaču; unit test
SQL izraza i jedinica izvršava se uvijek. CI (`.github/workflows/ci.yml`) podiže
PostGIS servis, primijeni migracije i postavlja varijablu, pa tamo rade svi testovi.

## Napomene za pretragu i Istraži

`GET /api/search` prima opcione `q`, `type`, `region` i `language` parametre.
Prazan upit vraća do 12 lokalnih destinacija, sa ručno kuriranim zapisima prije
uvezenih. Pretraga naziva koristi indeksirani `unaccent` + `pg_trgm`, pa upit
`Bjelasnica` pronalazi `Bjelašnica`. Kada neprazan upit ima manje od šest lokalnih
rezultata, Wikidata fallback dopunjava bazu kroz postojeći TTL import tok; greška
vanjskog provajdera ne uklanja već pronađene lokalne rezultate. Jedna pretraga
uvozi najviše `DestinationSearch:MaxFallbackImports` kandidata (podrazumijevano 3),
a rezultat Wikidata pretrage se kešira u memoriji `Wikidata:SearchCacheMinutes`
minuta (podrazumijevano 360, 0 isključuje keš) po upitu bez razlike u velikim
slovima; greške se ne keširaju. `/explore` koristi server-renderovane URL
parametre, filtere po tipu i regiji i ne uvodi client-side biblioteku za dohvat
podataka.

Regija je entitet: "Federacija BiH", "Republika Srpska" ili "Brčko distrikt".
Uvoz je nalazi u lancu "nalazi se u" (P131) preko mape `Wikidata:Regions`
(Q-id → naziv), uz provjeru svih P131 vrijednosti i najviše šest dohvata po
zapisu. Kurirane destinacije koriste iste nazive (migracija `UseEntityRegions`
zamjenjuje ranije kantone i krajeve, uključujući vrijednost iz
`CorrectBjelasnicaRegion`). API i URL čuvaju bosanski naziv; frontend ga
prikazuje na jeziku korisnika kroz `formatRegion()`.

Zapis koji nije destinacija (`Destination.IsDestination = false`: administrativna
jedinica, stanica, događaj) ostaje u bazi, ali ga lokalna pretraga i filteri ne
prikazuju. Uvoz ga označava iz `Wikidata:ExcludedClasses`, a ostale ručni sloj
(`isDestination: false` u `manual-destinations.json`).

### Pred-uvoz destinacija

Uvoz inače radi na zahtjev. Da bi "Istraži" od početka imao širu ponudu, iz `api/`:

```bash
dotnet run --project TravelPlanner.WebAPI -- preimport
```

Komanda primijeni seedere, uveze Q-id-eve iz
`TravelPlanner.WebAPI/SeedData/preimport-destinations.json` redom (Wikimedia rate
limit važi), ispiše rezultat po zapisu i sažetak (uvezeno / svježe / greška) i
izađe sa kodom 1 ako je neki zapis pao. Zapis mlađi od TTL-a se preskače, pa je
ponovno pokretanje bezbjedno. Novi zapis u listi treba Q-id provjeren na
wikidata.org (mjesto, ne općina ili "Grad X").

## OpenStreetMap / Overpass mjesta

`GET /api/destinations/{slug}` i `GET /api/destinations/{slug}/map-places` samo
čitaju postojeće podatke iz baze i nikada ne čekaju Overpass. Javni
`POST /api/destinations/{slug}/places/refresh`, bez tijela zahtjeva, pokreće TTL
osvježavanje restorana i atrakcija u radijusu 10 km, ograničeno na BiH. Vraća
`refreshed` nakon potvrđenog upisa (uključujući uspješan prazan rezultat),
`cached` za svjež keš ili `deferred` za aktivan lease, cooldown, globalni limit,
grešku providera ili destinaciju bez validnih koordinata; `retryAt` je poznati
sljedeći termin ili `null`. Nepoznat slug vraća 404.

POST ima vlastiti timeout od 35 sekundi i nastavlja započeti import ako HTTP
klijent prekine vezu. Timeout odgađa novi pokušaj najmanje 15 minuta, a cleanup
lease-a koristi zaseban ograničeni token. Overpass puni bazu; Mapbox prikazuje
podatke i njegovi geocoding rezultati se ne pohranjuju. Oba GET endpointa
zadržavaju postojeći oblik odgovora; svako mjesto
ima opcioni `metadata` objekat (opisi, adresa, kuhinja, kontakt, porijeklo i datumi),
`imageUrl` i `imageAttribution`. Destinacija bez
koordinata koristi samo postojeća mjesta. Opisi imaju `descriptionBs`,
`descriptionEn` i izvorni `description`/`descriptionLanguage`; neoznačen OSM opis
ima jezik `und`. Cijene se ne procjenjuju iz OSM tagova.

Identitet OSM mjesta je `node/123`, `way/123` ili `relation/123`, globalno
jedinstven bez obzira na `Source`. Spojna tabela `DestinationPlace` omogućava
prikaz istog mjesta za više destinacija. Uspješno osvježavanje uklanja samo
zastarjele uvezene veze za tu destinaciju, nikada samo mjesto ili ručne veze.
Time ostaju važeće reference omiljenih mjesta i itinerera. Ne pokušavamo spajati
različite OSM identifikatore na osnovu sličnog naziva ili blizine.

`PlacesImport` konfiguracija: `RadiusMeters=10000` (najviše 50000), `TtlHours=168`,
`FailureCooldownMinutes=15`, `RefreshTimeoutSeconds=35` i
`CleanupTimeoutSeconds=3`. Kešira se i uspješan prazan odgovor. Potpis upita
uključuje koordinate, radijus i verziju kategorija. Zakup u bazi traje dvije
minute; zastarjeli vlasnik zakupa ne može upisati rezultate.

`Overpass` konfiguracija: `PrimaryUrl=https://overpass-api.de/api/interpreter`,
`MirrorUrl=https://overpass.private.coffee/api/interpreter` (null isključuje
fallback), `UserAgent`, `QueryTimeoutSeconds=10`, `HttpTimeoutSeconds=12`,
`MinImportIntervalSeconds=30`, `DailyAttemptLimit=90`. HTTP timeout mora biti
veći od query timeouta i najviše 45 sekundi. Zajednički limit u bazi važi za sve
API instance: jedan aktivan izlazni poziv, najmanje 30 sekundi između novih
uvoza, do 90 pokušaja po UTC danu. Fallback se računa kao dodatni pokušaj.
Odgovor je ograničen na 5 MB. Nema background servisa; klijent eksplicitno šalje
POST kada želi pokušati osvježavanje nakon isteka keša.

Timeout, mrežna greška ili 5xx dozvoljavaju jedan mirror pokušaj. HTTP 429/406
poštuje `Retry-After` (najmanje 30 sekundi) bez neposrednog mirrora. Neispravan
JSON i Overpass `remark` odbacuju cijeli odgovor. Greška zadržava stari keš i
odgađa uvoz najmanje 15 minuta; nedostupan globalni budžet samo odgađa pokušaj
do sljedećeg dozvoljenog termina. Prvi dohvat može trajati do dva HTTP timeouta;
pri nedostupnosti servera početna lista može ostati prazna. Strukturisani logovi
bilježe request ID i trajanje GET/POST zahtjeva, status importa, server, trajanje,
broj rezultata/preskočenih elemenata, keš stanje i eventualnu grešku cleanup-a.

### Kurirane destinacije

Kurirane destinacije su u `api/TravelPlanner.WebAPI/SeedData/curated-destinations/`,
jedan JSON objekat po destinaciji, nazvan po slugu (`mostar.json`). Seeder ih
upisuje pri pokretanju, prije ostalih seedera, i povezuje ih sa postojećim redom po
slugu (Id, Q-id i mjesta ostaju); novi slug postaje nova destinacija. Fajl se
validira u cjelini (regija mora biti entitet, lokacija u BiH, `min <= recommended <=
max`, ukupni dnevni budžet ne smije biti manji od zbira stavki, HTTPS URL-ovi, alt
tekst na oba jezika), a greška prekida pokretanje bez djelimičnih upisa. Iznosi su
u KM po osobi po danu i okvirni. Migracija `AddCuratedDestinationDetails` dodaje
kolone za mjesece, preporučeno trajanje, dnevni budžet, URL licence i alt tekst;
redovi koje su ranije migracije upisale ostaju.

```json
{
  "slug": "mostar",
  "name": "Mostar",
  "type": "grad",
  "region": "Federacija BiH",
  "location": { "latitude": 43.3373, "longitude": 17.815 },
  "descriptionBs": "…",
  "descriptionEn": "…",
  "bestMonths": [4, 5, 9, 10],
  "tags": ["historija", "grad", "hrana", "priroda"],
  "typicalStayDays": { "min": 1, "max": 2, "recommended": 2 },
  "budget": {
    "level": "standard",
    "perPersonPerDayKm": { "mealsAndDrinks": [35, 55], "admissions": [10, 25], "total": [45, 80] },
    "excludes": ["accommodation", "transport", "activities"]
  },
  "image": { "url": "https://…", "author": "…", "license": "…", "licenseUrl": "https://…",
             "sourceUrl": "https://…", "altBs": "…", "altEn": "…" }
}
```

Umjesto `bestMonths` destinacija može imati `bestSeasons` i tekst
`bestTimeToVisitBs`/`bestTimeToVisitEn` (npr. Jahorina: zima i ljeto). Blokovi
`perPersonPerDayKm`, `excludes` i `image` su opcioni. Adresa slike može završiti
sa `#xywh=percent:0,50,100,30` (x, y, širina i visina u postocima): to je dio
koji mora ostati vidljiv kad se od fotografije prikazuje samo uska traka.

### Ručna mjesta

Ručna mjesta su u `api/TravelPlanner.WebAPI/SeedData/manual-places/`, jedan fajl
po destinaciji, nazvan po njenom slugu (`sarajevo.json`, `mostar.json`). Svaki zapis
u fajlu mora navesti tu destinaciju u `destinations` (može i još neku, npr. mjesto
između dva grada), a `key` i `externalId` su jedinstveni preko svih fajlova.
Seeder čita sve `*.json` fajlove iz foldera pri pokretanju, nakon seedera Wikidata
identifikatora. Prije pokretanja API-ja primijeniti migracije. Folder se kopira u
build/publish izlaz. Neispravan fajl prekida pokretanje jasnom greškom (uz naziv
fajla) i bez djelimičnih upisa.
Primjer je isključivo ilustracija formata, nije kurirani sadržaj:

```json
[
  {
    "key": "primjer-rucnog-mjesta",
    "destinations": ["mostar"],
    "externalId": "node/123",
    "fields": {
      "name": "Primjer naziva",
      "category": "restaurant",
      "location": { "latitude": 43.3373, "longitude": 17.815 },
      "descriptionBs": "Vlastiti opis na bosanskom.",
      "descriptionEn": "Original description in English.",
      "priceLevel": "standard",
      "website": null
    }
  }
]
```

`key` je stabilan i jedinstven; `destinations` sadrži postojeće slugove.
`externalId` je opcion i mora odgovarati stvarnom OSM objektu ako se koristi.
Za novo mjesto obavezni su `name`, `category` (`restaurant` ili `attraction`) i
`location`. Za dopunu već uvezenog mjesta dovoljna su polja koja mijenjaš.
Ostala dozvoljena polja su `description`, `descriptionLanguage`, `address`,
`cuisine`, `phone`, `email`, `imageUrl`, `imageAuthor`, `imageLicense` i
`imageSourceUrl`. Cjenovni nivo je `budget`, `standard`, `premium` ili null.
Slika zahtijeva sva četiri polja za URL i atribuciju; za uklanjanje postaviti
sva četiri na null. URL-ovi moraju biti HTTP(S), bez korisničkih podataka.

Navedena polja postaju `ManualOverrideFields`; eksplicitni null briše i štiti
opcionu vrijednost. Izostavljena polja i zapisi se ne brišu. Ručni zapis dobija
`Source=manual`, a OSM ID i URL ostaju sačuvani. Seeder i uvoz dijele zaključavanje
kratkih upisnih transakcija. Konflikt ručnog ključa i OSM identiteta odbija se;
postojeća različita mjesta se ne spajaju automatski uz gubitak referenci.

Migracija čuva stare ID-jeve i veze; postojećim ručnim mjestima štiti naziv,
kategoriju i lokaciju. Povratak migracije odbija se ako mjesto ima više veza ili
nema vezu, jer stari model takvo stanje ne može predstaviti bez gubitka podataka.

### Smještaj

Smještaj je u `api/TravelPlanner.WebAPI/SeedData/accommodations/`, jedan fajl po
destinaciji (`sarajevo.json`). Za novi grad dovoljno je dodati njegov fajl; polja,
primjer i pravila za slike su u `README.md` u tom folderu. Seeder se pokreće pri
startu, a neispravan fajl ga zaustavlja porukom koja kaže fajl, objekat i polje.
Objekat uklonjen iz fajla se skriva, ne briše. Migracija `ExpandAccommodation`
zamjenjuje jednu cijenu rasponom i dodaje lokaciju, opise, sliku i izvor cijene.

`GET /api/accommodations?destinationId={id}` vraća objekte od najjeftinijeg, uz
udaljenost od centra destinacije. Cijene su okvirne, za sobu za dvoje po noći, i
nose dan kad su provjerene. Aplikacija ne rezerviše smještaj i ne prikazuje
dostupnost.

Stranica destinacije ih prikazuje u sekciji "Gdje odsjesti": sve cijene stoje na
istoj skali, a granica "do 150 KM" se povlači po njoj. Na mapi su iza prekidača
"Mjesta / Smještaj". Destinacija bez smještaja upućuje na najbližu koja ga ima, do
50 km.

"Upiši u budžet" u detaljima objekta predlaže trošak iz broja noći i soba (sredina
raspona, uz ispisan račun) i upisuje ga u budžet izabranog putovanja. Korisnik iznos
mijenja prije upisa. Uz "Upiši noći i u plan putovanja" iste noći ulaze i u itinerer.

U itinereru svaki dan završava redom "Noć", u kojem se bira smještaj za jednu ili više
noći. Dan tada počinje u smještaju prethodne noći i završava u večerašnjem: raspored
kaže kad se kreće i kad se stiže nazad, ruta ima obje dionice, a na mapi su pribadače sa
krevetom. Noći se upisuju kroz `PUT /api/trips/{id}/nights`, a dodaje ih migracija
`AddTripNights`.

### Provjera

`dotnet test api.tests/TravelPlanner.Api.Tests.csproj` koristi fiksne HTTP
odgovore, bez poziva javnom Overpass serveru. Za sve PostGIS testove postaviti
`TEST_POSTGIS_CONNECTION` na zasebnu bazu s primijenjenim migracijama. Novi
integracijski testovi rade u vlastitim privremenim shemama koje uklanjaju nakon
provjere. Frontend provjere: `npm run lint`, `npm run typecheck`, `npm test`,
`npm run build` iz `web/` direktorija. Browser provjere nisu korištene.

Za ručni živi smoke test pokrenuti API nad testnom bazom, otvoriti detalje jedne
destinacije preko HTTP klijenta i provjeriti `Place`, `DestinationPlace` i
`PlacesImportState`. Ponoviti detalje i `map-places`: `SucceededAt`, ID-jevi i
broj `OverpassRequestState.Attempts` moraju ostati isti. Ne pokretati masovni
uvoz tokom ove provjere.

## Napomene za Preporuke

`/recommendations` nema korake ni dugme za slanje. Korisnik klikne krajolike koji ga vuku i odmah vidi do pet mjesta.

- **Rečenica je izbor**: "Vuku me rijeka i vino. Imam 3 dana, putujem ljeti, budžet je srednji." Podvučene riječi se mijenjaju na klik.
- **Izbor je u adresi**, zajedno sa otvorenim mjestom, pa ga vrate "nazad", osvježavanje i prijava. Profil se ne mijenja: sačuvana
  interesovanja su samo ponuđena kao početak.
- **Redoslijed**: `POST /api/destinations/recommend` prvo daje mjesta koja imaju bar jedno izabrano interesovanje, pa po bodovima (interesovanje 4,
  sezona 3, budžet i trajanje po 2), pa po broju pogođenih. `interests` u zahtjevu je izbor sa stranice; bez tog polja važe interesovanja iz profila.
- Uz `prefers-reduced-motion` sve odmah stoji na svom mjestu. Stranica ne koristi Mapbox.

## Napomene za Pregled

`/dashboard` je stranica koja se otvara poslije prijave. Prikazuje putovanje u toku, pa najbliže nadolazeće,
pa zadnje mijenjano bez datuma, a kad ima više putovanja, bira se jezičcima.

- **Most je crtež putovanja.** Zidan luk je dan sa planom, isprekidan je slobodan dan, upaljen prozor u stubu je
  noć sa smještajem, a voda je potrošeni novac prema planu budžeta. Iste vrijednosti stoje i kao tekst.
- **Dan je nebo.** Skrol vodi sunce od stavke do stavke, po stvarnom izlasku i zalasku za to mjesto i datum. Uz
  `prefers-reduced-motion` i na niskom ekranu ništa ne prati skrol, a svi podaci ostaju.
- **Što fali, rješava se tu**: dodavanje sačuvanog mjesta u prazan dan, smještaj za noć, trošak, budžet i datumi.
- **Novo putovanje** kreće od odredišta i datuma (najviše 30 dana), a kalendar označi dane kad korisnik već putuje.
- Podaci dolaze iz `GET /api/dashboard` (samo baza, bez vanjskih servisa). Vrijeme za izabrani dan ide kroz postojeći
  `GET /api/weather`. Stranica ne koristi Mapbox.

## Napomene za Budžet

`/budget` pokazuje sva putovanja, svako kao traku svoje fotografije, a `/trips/[id]/budget` jedno. Klik na fotografiju je otvori u
stranicu putovanja, a "nazad" je vrati među ostale.

- **Broj je ono što je ostalo**, a voda u ciframa je udio plana koji je ostao. Bez plana piše koliko je potrošeno, a preko plana koliko je pređen.
- **Svaka kategorija je traka** dugačka koliko je na nju otišlo. Na njoj se vide troškovi i u njoj se upisuje novi, uz dan putovanja ako ga korisnik izabere.
- **Novac se ne prikazuje kao upisan dok ga server ne potvrdi.** Tada se prelije iz broja u traku. Svaka izmjena se osam sekundi može poništiti.
- **"Dan po dan"** pokazuje na šta je otišao koji dan. Dan uz trošak dodaje migracija `AddExpenseDay`.
- Iznosi su u KM, a "Uz EUR" dodaje prikaz po fiksnom kursu. Uz `prefers-reduced-motion` sve odmah stoji na svom mjestu.

## Napomene za dijeljenje putovanja

Dugme "Podijeli" na Pregledu i na stranici putovanja pravi link `/share/{token}`. Ko ga ima, vidi putovanje bez prijave
i ne može ga mijenjati.

- **Vidi se**: naziv, datumi, broj putnika, destinacije, dani, mjesta, slobodne stavke sa vremenima i smještaj po noćima.
- **Ne vidi se**: budžet, troškovi, napomene, ime i email vlasnika, ni interni id-evi.
- Link nastaje tek na "Napravi link". Isključen link odmah prestaje raditi, a novi ima drugu adresu.
- Token je 128 nasumičnih bita i on je cijela dozvola, pa ga aplikacija ne loguje, a stranica je `noindex` i `no-referrer`.
  Hosting i proxy ispred aplikacije obično loguju putanje zahtjeva, pa to treba provjeriti pri deployu.
- Javno čitanje (`GET /api/shared/{token}`) ima limit 60/min po IP-u. Traži ga pregledač, a ne Next server.

## Sigurnost javnih endpointa

API je javan nakon deploya, a eksterni provajderi imaju zajedničke besplatne
kvote, pa svaki anonimni endpoint ima rate limit po IP adresi (konfiguracija
`RateLimiting` u `appsettings.json`): `auth` 10/min (prijava i registracija),
`destination-search` 20/min, `destination-nearby` 30/min, `places-refresh` 20/min,
`weather` 10/min, `accommodations` 60/min, `shared-trip` 60/min.
Prekoračenje vraća HTTP 429. Ranije javni `POST /api/destinations/import` je
uklonjen; destinacije se uvoze samo kroz Wikidata fallback pretrage.

- Lozinka ima 8-128 znakova, ime do 100, email do 254, a profil najviše 20
  preferencija do 50 znakova. Prijava s nepoznatim emailom i dalje računa
  Argon2 hash, da vrijeme odgovora ne otkriva koji su emailovi registrovani.
- `Jwt:Key` mora imati najmanje 32 bajta, inače API ne starta.
- `GET /api/weather` prima samo koordinate unutar BiH (uz marginu od oko 30 km)
  i zaokružuje ih na dvije decimale (oko 1 km), pa keš ne raste od nasumičnih
  koordinata i Open-Meteo kvota se ne troši na lokacije van BiH.
- Tuđi ili nepostojeći resurs vraća 404: `DELETE /api/saved-places/{id}` za
  tuđi zapis i `POST /api/saved-places` sa nepostojećom destinacijom ili mjestom.
- Van Development okruženja neočekivana greška vraća 500 kao ProblemDetails
  (`application/problem+json`), bez poruke izuzetka i stack tracea.
- Prije deploya iza proxyja (Render/Railway) treba podesiti `ForwardedHeaders`
  (vidi `ROADMAP.md`, Deployment), inače svi korisnici dijele jedan limit.

## Monetizacija (buduća faza)

- Freemium model prilagođen BiH kupovnoj moći (5-10 KM/mjesečno Premium)
- Affiliate saradnja sa domaćim hotelima/pansionima i turističkim agencijama
- Sponzorisane preporuke restorana/tura, jasno označene
- Saradnja sa turističkim zajednicama gradova (Sarajevo, Mostar, Trebinje)

---

*Radni dokument • 2026 • Izveden iz globalne specifikacije Travel Planner projekta.*
