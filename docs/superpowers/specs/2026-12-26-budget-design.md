# Budžet putovanja: dizajn

Datum: 2026-12-26. Plan izvođenja: `docs/superpowers/plans/2026-12-26-budget.md`.

> **Izgled iz ovog dokumenta više ne važi.** Zamijenio ga je "Broj" (`2026-12-31-budget-number-design.md`): vodostaj pod mostom je ostao samo na
> Pregledu. Pravila novca, API i odluke korisnika odavde i dalje važe, uz dan troška iz novog dokumenta.

## Cilj

Korisnik za svako putovanje upiše troškove u KM, vidi zbir po kategorijama i koliko mu je ostalo od planiranog iznosa,
uz opcioni prikaz u EUR.

## Odluke korisnika (2026-12-26)

- Putovanje ima opcioni planirani budžet, jedan iznos.
- Troškovi se vode na `/trips/[id]/budget`. `/budget` je pregled svih putovanja, a na `/trips/[id]` stoji jedan red sa zbirom.
- Glavni prikaz je "vodostaj pod mostom": luk je plan, voda je potrošeno.

## Ostale odluke

| Odluka | Zašto |
|---|---|
| Pet kategorija: smještaj, hrana, prijevoz, aktivnosti, ostalo | U bazi i API-ju su ključevi `accommodation`, `food`, `transport`, `activities`, `other`, a naziv daje i18n |
| Unos je uvijek u KM. EUR se samo prikazuje uz KM, a izbor pamti pregledač | Nema zabune u kojoj je valuti polje |
| Trošak nema datum ni dan putovanja; najnoviji stoji prvi | Unos ostaje na dva polja. Može se dodati kasnije kao opciona kolona |
| Opis je opcion, do 120 znakova | Na putu je dovoljno: iznos i kategorija |
| Trošak 0,01-100.000 KM, plan 0,01-1.000.000 KM, najviše dvije decimale, 500 troškova po putovanju | Ograničen ulaz. Treća decimala se odbija, ne zaokružuje tiho |
| Plan smije biti manji od potrošenog | To je stvarno stanje: "Plan je probijen za ..." |
| Svaka izmjena vraća cijeli budžet, a zbirove računa server u `decimal` | Klijent ne sabira novac i ne treba red izmjena kao itinerar |
| Izmjena čeka odgovor servera; forma ostaje otvorena ako ne uspije | Novac se ne prikazuje kao upisan dok nije |
| Brisanje je u formi troška i traži potvrdu | Nema "Poništi", pa mora biti namjerno |
| Uz zbir piše i iznos po osobi kad je putnika više od jednog | Računa se iz `Travelers`, bez novog polja |
| Trošak ne mijenja `Trip.UpdatedAt` | Upis troška ne smije premještati putovanje na vrh liste |
| `/trips/[id]/budget` u navigaciji pripada "Budžetu" | Isto kao što destinacija pripada "Istraži" |

**Nije dio ovoga:** plan po kategorijama, podjela troškova među saputnicima, unos u EUR, izvoz, procjena iz dnevnog budžeta
destinacije (ima ga samo Mostar) i AI alat `add_expense` (kasnije ide kroz `IBudgetService`).

## Razmotrene varijante

| Pitanje | Varijanta | Zašto ne |
|---|---|---|
| Gdje | Sve na `/budget`, uz izbor putovanja | Korisnik je već u putovanju kad upisuje trošak, a adresa ne bi vodila na jedno putovanje |
| Gdje | Panel na `/trips/[id]` | Ta stranica već nosi dane, mapu, rutu i svjetlo dana |
| Izgled | Pritoke: svaka kategorija je rječica koja se ulijeva u zbir | Širine se teško porede, a male kategorije nestanu |
| Izgled | Samo broj i trake | Jasno, ali ne kaže ništa o planu i ne liči na ostatak aplikacije |

## Izgled

```
/trips/[id]/budget                                      /budget
← Hercegovina u maju                                    Budžet
                                                        U toku
      __________________                                 ⌒≈  Hercegovina u maju   412,40 od 800 KM
   .-'                  '-.    412,40 KM                 Nadolazeća
  /                        \   od 800 KM                 ⌒   Vikend u Jajcu       bez plana
 |                          |  Ostalo 387,60 KM
 |~~~~~~~~~~~~~~~~~~~~~~~~~~|  206,20 KM po osobi       /trips/[id], ispod podataka putovanja
 |##########################|  [Dodaj trošak ->]         Budžet: 412,40 od 800 KM ->
                               Izmijeni plan · Uz EUR

 Smještaj   ############  240,00 KM  58 %
 Hrana      ######        112,40 KM  27 %
 Prijevoz   ###            60,00 KM  15 %
 Aktivnosti                 0,00 KM
 Ostalo                     0,00 KM
 Troškovi: opis ili kategorija ........ iznos   (red otvara formu)
```

- Voda raste do tjemena luka (tjeme je plan). Preko plana pređe tjeme, a tekst kaže "Plan je probijen za 62 KM". Paleta nema
  crvenu, pa upozorenje nosi krečnjak i riječi.
- Bez plana luk je isprekidan i suh, a uz zbir stoji "Postavi plan".
- Voda se pomjera samo kad se iznos promijeni. Uz `prefers-reduced-motion` odmah stoji na mjestu.
- Od 960 px luk i brojke stoje jedno uz drugo, a ispod toga jedno iznad drugog. Forma je postojeći `TripDialog`.

## API

| Metoda i putanja | Tijelo | Greške |
|---|---|---|
| `GET /api/budgets` | – | 401 |
| `GET /api/trips/{id}/budget` | – | 404 |
| `PUT /api/trips/{id}/budget` | `{ plannedKm }`, `null` uklanja plan | 400, 404 |
| `POST /api/trips/{id}/expenses` | `{ category, amountKm, description }` | 400, 404, 409 `expense-limit` |
| `PUT /api/trips/{id}/expenses/{expenseId}` | isto | 400, 404, 404 `expense-not-found` |
| `DELETE /api/trips/{id}/expenses/{expenseId}` | – | 404, 404 `expense-not-found` |

`GET /api/budgets` vraća listu putovanja sa planom i zbirom. Sve ostalo vraća 200 sa cijelim budžetom putovanja: plan, zbir,
zbir za svih pet kategorija (i sa nulom) i troškovi, najnoviji prvi. Tuđe i nepostojeće putovanje su 404 bez koda.
