# Smještaj: dizajn

Datum: 2026-12-26. Plan izvođenja: `docs/superpowers/plans/2026-12-26-accommodation.md`.

## Cilj

Korisnik na stranici destinacije uporedi cijene smještaja, nađe objekat na mapi, upiše trošak u budžet i postavi smještaj
kao početak i kraj dana u planu.

## Odluke korisnika (2026-12-26)

- Slike su samo slobodne, sa Wikimedia Commonsa, uz autora i licencu. Objekat bez slike se prikazuje bez nje. Fajl prima i
  sliku koju objekat izričito dozvoli.
- Cijena je za sobu za dvoje, po noći, i uvijek je označena kao okvirna.
- Izgled je "cijene na istoj skali": svaki objekat je red sa rasponom cijene, uz pomičnu granicu "do 150 KM".
- Dodaci: najbliži smještaj, prikaz u EUR, upis u budžet i smještaj u itinereru.
- Svaki grad ima svoj fajl.

## Ostale odluke

| Odluka | Zašto |
|---|---|
| `SeedData/accommodations/{slug}.json`, umjesto jednog `accommodations.json` iz ROADMAP-a | Isti raspored kao `manual-places` i `curated-destinations`; greška odmah kaže u kojem je gradu |
| Cijena je raspon (najniža i najviša), ne jedan broj | Cijena zavisi od sezone i sobe, a jedan broj bi izgledao kao ponuda |
| Objekat uklonjen iz fajla se skriva (`IsActive = false`), ne briše | Putovanje koje ga koristi ostaje ispravno, a vraćanje u fajl ga vraća sa istim id-em |
| Tipovi: `hotel`, `guesthouse`, `hostel`, `apartment`, `chalet` | `chalet` su kuće na Jahorini i Bjelašnici |
| Provjera cijene starija od 6 mjeseci dobija napomenu | Datum sam po sebi se lako previdi |
| Lokacija mora biti do 50 km od destinacije | Hvata zamijenjene koordinate i objekat u pogrešnom fajlu |
| Smještaj na mapi ide u postojeći prikaz preko cijelog ekrana | Nova mapa na stranici bi trošila Mapbox kvotu (5.000 učitavanja mjesečno) |
| Nema rezervacije | Samo link na stranicu objekta i telefon |

**Nije dio ovoga:** dostupnost i stvarne cijene po datumu, ocjene, plaćeni provajder i AI alat `search_accommodation` (kasnije
ide kroz `IHotelProvider`).

## Razmotrene varijante

| Pitanje | Varijanta | Zašto ne |
|---|---|---|
| Izgled | Kartice sa slikom | Većina objekata nema slobodnu sliku, a kartice sa sjenkom nisu u "Tok" stilu |
| Izgled | Lista sa cijenom kao brojem | Rasponi se teško porede čitanjem |
| Skala | Linearna | Raspon 51-816 KM bi većinu hotela zbio uz lijevu ivicu |
| Itinerer | Smještaj kao stavka dana | Stavka je u jednom danu, a noć spaja dva; korisnik bi isti hotel upisivao dvaput |
| Itinerer | Boravak "od dana do dana" | Preklapanja i promjena broja dana traže posebna pravila; hotel po noći ih nema |

## Podaci

Jedan niz po fajlu. Polja su opisana u `SeedData/accommodations/README.md`. Seeder ih upisuje na startu po polju `key`.
Neispravan fajl zaustavlja start API-ja, a poruka imenuje fajl, objekat i polje.

## API

`GET /api/accommodations?destinationId=`, bez prijave, 60 zahtjeva u minuti po IP adresi.

| Status | Kada |
|---|---|
| 200 | Lista, prvo najniža cijena; prazna kad destinacija nema smještaj |
| 400 | `destinationId` nedostaje ili nije ispravan |
| 404 | Destinacija ne postoji |

Objekat: `id`, `name`, `type`, `latitude`, `longitude`, `address`, `descriptionBs`, `descriptionEn`,
`pricePerNight { minKm, maxKm, isApproximate, checkedOn, sourceUrl }`, `contactLink`, `phone`, `distanceKm` (od centra),
`imageUrl`, `imageAttribution`, `imageAltBs`, `imageAltEn`, `sourceUrl`.

`GET /api/destinations/{slug}` dobija `accommodation { count, fromKm, nearest }`. `nearest { slug, name, distanceKm }` postoji
samo kad destinacija nema svoj smještaj, a druga ga ima do 50 km.

## Stranica destinacije

```
Gdje odsjesti
30 objekata, od 51 KM za noć. Cijene su okvirne, za dvoje.

(Sve 30) (Hoteli 26) (Pansioni 2) (Hosteli 1) (Apartmani 1)      Najbliže | Najjeftinije   o Uz EUR

                      50     100     200     400     800
Do 150 KM             ─────────────●────────────────────        21 od 30
Hotel Europe                       │         ━━━━━            295-458 KM
Pansion Stari Grad           ━━━━━━│                           92-151 KM
Hotel Story           ━━━━━━━━━━━━━│━━━                        53-184 KM
  └ otvoreno: opis, slika u luku ako postoji, adresa, kontakt, datum i izvor cijene, "Prikaži na mapi"

[Prikaži sve (30)]   [Otvori mapu smještaja]
```

- Skala je logaritamska. Traka je žad do granice, a prigušena iznad nje. Granica propušta objekat čija je najniža cijena ispod
  nje. Ispod 600 px traka ide ispod naziva.
- Granica je ručica na samoj skali, a ne poseban klizač: njena linija ide kroz redove i pokazuje šta siječe. Skala je ljepljiva dok
  se lista čita. Ista tabla stoji i u panelu mape.
- Redoslijed je prvo po blizini. Cijenu već pokazuje skala, a po najnižoj cijeni bi prvih osam redova bilo na njenom lijevom kraju.
- Raspon uvijek stoji i kao tekst; traka je `aria-hidden`.
- Bez smještaja nema sekcije, a završna sekcija kaže gdje je najbliži.
- Mapa: prikaz mjesta preko cijelog ekrana dobija prekidač "Mjesta / Smještaj".

## Budžet

"Upiši u budžet" u detaljima objekta: putovanje, broj noći i soba (jedna na dva putnika), pa iznos. Predložen je sredina
raspona, uz ispisan račun, a korisnik ga potvrđuje. Upis ide kroz postojeći `POST /api/trips/{id}/expenses`.

- Noći: dani manje jedan, najmanje jedna, kad putovanje ide samo u tu destinaciju. Sa još nekom destinacijom predložena je jedna
  noć, jer se ne zna kako su podijeljene.
- Iznos prati noći i sobe dok ga korisnik ne upiše. Upisan iznos se ne prepisuje, a "Vrati prijedlog" ga vraća na račun.
- Opis troška je "Hotel Story, 3 noći", a sa više soba i njihov broj. Predugačak naziv se skraćuje (120 znakova).
- Izgubljen odgovor se provjerava u budžetu prije novog slanja, istom logikom kao na ekranu budžeta.
- Upis ne dodaje destinaciju u putovanje. Plan po danima mijenja samo uz označeno "Upiši noći i u plan putovanja" (na početku
  isključeno), sa izborom prve noći. Prvo se šalju noći, pa trošak, jer se noći smiju poslati ponovo. Kad je noći više nego što
  putovanje ima dana, u plan ulaze one koje stanu, a forma to kaže.

## Itinerer

Svaki dan pamti gdje se spava **te noći** (`TripDay.AccommodationId`). Dan zato počinje u smještaju prethodne noći, a završava u
svom. Prvi dan nema polazak iz smještaja.

- `PUT /api/trips/{id}/nights` sa `{ nights: [{ dayNumber, accommodationId }] }` mijenja samo navedene noći i vraća cijelo
  putovanje. Isti oblik zahtjeva služi i za "Poništi".
- Dionica od smještaja do prvog mjesta koristi način puta tog mjesta. Dionica nazad je uvijek automatska (do 1,5 km pješke).
- Skraćivanje putovanja briše izbor za uklonjene noći bez posebnog upozorenja: ponovni izbor je jedna radnja.
- "Najkraći redoslijed" i dalje drži prvo mjesto, ali računa i put nazad u večerašnji smještaj.
- Dan bez mjesta vodi iz sinoćnjeg smještaja u večerašnji. Kad je isti, nema dionice.
- I zadnji dan ima red "Noć": neko ostaje i tu noć.
- Prazan dan je tamo gdje se putnik budi (vrijeme, svjetlo dana, predložen grad u biraču mjesta).
- Server prima i objekat koji je u međuvremenu sakriven, da "Poništi" može vratiti noć kakva je bila. Liste ga ne nude.
- Birač predlaže broj noći: ostatak boravka koji se mijenja, ili slobodne noći do kraja puta (jednu kad ima više destinacija).
  Kaže čije bi noći zamijenio. Isti hotel na manje noći vraća ostatak tog boravka, a "Ukloni" dira samo noći tog hotela.
- Kad dan počinje slobodnom stavkom (doručak), prvi red kaže "Početak dana", bez vremena polaska.
