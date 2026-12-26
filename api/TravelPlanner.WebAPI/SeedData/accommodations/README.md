# Smještaj po destinacijama

Jedan fajl po destinaciji, nazvan po njenom slugu: `sarajevo.json`, `mostar.json`, `neum.json`. API ih čita pri pokretanju i
upisuje u bazu. Za novi grad ne treba mijenjati kod.

## Novi grad

1. Napravi `{slug}.json` u ovom folderu. Slug je zadnji dio adrese stranice destinacije (`/destinations/mostar`).
2. Upiši niz objekata:

```json
[
  {
    "key": "mostar-hotel-primjer-001",
    "destination": "mostar",
    "name": "Hotel Primjer",
    "type": "hotel",
    "location": { "latitude": 43.3401, "longitude": 17.8123 },
    "address": "Primjer 1, 88000 Mostar",
    "descriptionBs": "Dvije rečenice: gdje je i po čemu se razlikuje.",
    "descriptionEn": "Two sentences: where it is and what sets it apart.",
    "pricePerNightKm": [80, 140],
    "priceCheckedOn": "2026-12-26",
    "priceSource": "https://example.com/stranica-sa-cijenom",
    "contactLink": "https://example.com/",
    "phone": "+387 36 000 000",
    "externalId": "node/123456789"
  }
]
```

3. Provjeri fajl:

```
dotnet test api.tests/TravelPlanner.Api.Tests.csproj --filter CuratedAccommodations
```

Greška kaže fajl, objekat i polje, npr.
`accommodations/mostar.json: mostar-hotel-primjer-001: pricePerNightKm: vrijedi 0 <= min <= max <= 10000.`

## Polja

| Polje | Obavezno | Pravilo |
|---|---|---|
| `key` | da | Počinje slugom destinacije; mala slova, brojevi i crtice. Jedinstven u svim fajlovima. Ne mijenjaj ga kad ispravljaš objekat. |
| `destination` | da | Isto kao naziv fajla |
| `name` | da | Do 100 znakova |
| `type` | da | `hotel`, `guesthouse` (pansion), `hostel`, `apartment` ili `chalet` (planinska kuća) |
| `location` | da | Decimalni stepeni, do 50 km od destinacije |
| `address` | da | Do 200 znakova |
| `descriptionBs`, `descriptionEn` | da | Do 600 znakova, svojim riječima (ne prepisivati sa stranice objekta) |
| `pricePerNightKm` | da | `[najniža, najviša]` cijena sobe za dvoje, po noći, u KM. Kad je jedna, upiši je dvaput. |
| `priceCheckedOn` | da | Dan kad je cijena provjerena, `godina-mjesec-dan` |
| `priceSource` | da | `https` stranica na kojoj je cijena nađena |
| `priceApproximate` | ne | `true` ako se izostavi. `false` samo za cijenu koju je objekat potvrdio. |
| `contactLink`, `phone` | bar jedno | Stranica objekta i telefon |
| `externalId` | ne | OpenStreetMap id (`node/…`, `way/…`, `relation/…`), jedinstven u svim fajlovima |
| `image` | ne | Vidi ispod. Objekat bez slike se prikazuje bez nje. |

Nepoznato ili ponovljeno polje je greška, da slovna greška ne prođe neprimijećeno.

## Slike

Samo slika koju smijemo objaviti: sa Wikimedia Commonsa ili uz izričitu dozvolu objekta. Slike sa Bookinga i sa stranica hotela
nisu slobodne.

```json
"image": {
  "url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Primjer.jpg",
  "author": "Ime autora",
  "license": "CC BY-SA 4.0",
  "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
  "sourceUrl": "https://commons.wikimedia.org/wiki/File:Primjer.jpg",
  "altBs": "Šta se vidi na slici.",
  "altEn": "What the photo shows."
}
```

- Osim `licenseUrl`, sva polja su obavezna.
- `url` je adresa originala, ne umanjene verzije, i bez dodatka iza `.jpg` (`?utm_source=…`). Stranica sama traži potrebnu
  širinu.
- Sliku koju je objekat dozvolio stavi u `web/public/accommodations/`, a u `url` upiši njenu putanju, npr.
  `/accommodations/mostar/hotel-primjer.jpg`. U `license` upiši npr. "Uz dozvolu hotela", a u `sourceUrl` stranicu objekta.

## Izmjena i uklanjanje

- Izmjena polja ažurira isti objekat pri sljedećem pokretanju API-ja.
- Uklonjen objekat se više ne nudi, ali ostaje u bazi, jer može biti u nečijem putovanju. Kad ga vratiš, vraća se isti.
- Cijena starija od šest mjeseci na stranici dobija napomenu da se možda promijenila. Provjeri je i upiši novi datum.
