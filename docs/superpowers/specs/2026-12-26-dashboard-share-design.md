# Pregled (dashboard) i dijeljenje putovanja: dizajn

Datum: 2026-12-26. Plan izvođenja: `docs/superpowers/plans/2026-12-26-dashboard-share.md`.

Klikabilni prototip je privatni artifact: https://claude.ai/artifact/4azErCbdFYaEGJhc4YGiD2. Njegov kod se ne prenosi u
aplikaciju. **Korisnik je potvrdio izgled drugog kruga** (26.12.2026).

## Cilj

Jedna stranica na kojoj prijavljeni korisnik započne putovanje, vidi šta još fali i riješi to na licu mjesta, a tokom puta vidi
šta je sljedeće. Uz to link kojim putovanje pokaže drugima.

## Zahtjev korisnika (2026-12-26)

- ROADMAP, "Dashboard i dijeljenje": pretraga s datumima, `GET /api/dashboard`, stranica `/dashboard` i `ShareLink`.
- Najbolja stranica u aplikaciji: kreativna, intuitivna, moderna, sa dosta animacija i interakcija.
- Referentna slika je primjer, ne predložak. Dodavanje i izbacivanje bira Claude.

## Povratna informacija na prvi prototip (2026-12-26)

- **Sviđa mu se:** ideja mosta, prvi ekran (most, fotografija, dugmad, navbar), tema sajta i karta BiH na dnu.
- **Ne sviđa mu se:** raspored je čudan i prostor nije iskorišten. Ispod mosta je sve jednolično, ista boja i "samo neki tekst", bez
  "događaja" koji privlače pažnju.
- **Tražio je** novu ideju za taj dio. Drugi krug (nebo dana, tri luka, fotografija kroz luk) mu odgovara.

## Odluke (Claude, korisnik ih može promijeniti)

| Odluka | Zašto |
|---|---|
| Putovanje je most: luk je dan, stub je noć, voda je novac, a svjetlo je putnik | Jedan crtež odgovara na sva četiri pitanja sa referentne slike, a most i voda su već jezik aplikacije |
| Tačni brojevi i radnje stoje uz crtež kao tekst; crtež je `aria-hidden` | Slika pokazuje odnos, tekst nosi vrijednost |
| Nema lijevog menija, svijetle teme ni zvona sa slike | Projekat ima jedan navbar i tamni "Tok", a obavijesti su V2 |
| "Novo putovanje" otvara postojeći `TripForm`, već popunjen, pa vodi na `/trips/{id}` | Naziv, broj putnika, limiti i greške su tamo već riješeni |
| Vlastiti kalendar za od – do | Polje pregledača ne pokazuje raspon, broj noći ni dane kad korisnik već putuje |
| Poslije prijave se otvara `/dashboard`, ne više `/recommendations` | Povratnik traži svoje putovanje; novi korisnik na istoj stranici ima link na Preporuke |
| Bez Mapboxa na ovoj stranici | Nalog ima 5.000 učitavanja mape mjesečno; mapa je SVG obris BiH kao na "Istraži" |
| Link pokazuje naziv, datume, broj putnika, destinacije, dane i smještaj, a nikad napomene, budžet, ime, email ni id-eve | Korisnik ne može znati ko je link proslijedio dalje |
| `edit` postoji u modelu i bazi, a izdaje se samo `read` | ROADMAP traži dozvolu, a uređivanje preko linka je V2 |
| Mala fotografija se ne koristi u listama; umjesto nje je obris BiH sa tačkom | Uz svaku fotografiju mora stajati kredit, a tačka kaže i gdje je mjesto |

**Nije dio ovoga:** obavijesti, link za uređivanje, kopiranje tuđeg putovanja u svoj nalog, komentari, pregled linka sa nazivom
putovanja (Open Graph) i mjesto za AI asistenta.

## Razmotrene varijante

| Varijanta | Zašto ne |
|---|---|
| Kartice i blokovi kao na slici | Četiri odvojena broja ne govore dokle je putovanje stiglo, a kartice nisu u "Tok" stilu |
| Jedan luk, a dani su njegovo kamenje | Klin je premala meta za dodir, a 30 dana se ne može razlikovati |
| Rijeka dana sa klizačem | Liči na itinerer koji već postoji, pa stranica ne bi rekla ništa novo |

## Most

| Dio | Značenje |
|---|---|
| Zidan luk | dan sa bar jednom stavkom |
| Isprekidan luk | dan bez stavki |
| Luk boje krečnjaka sa svjetlom u otvoru | izabrani dan |
| Prozor u stubu | noć poslije tog dana; svijetli kad ima smještaj. Zadnji dan nema noć, pa je noći za jednu manje nego dana |
| Voda | potrošeno. Tačkasta crta je planirani budžet; bez plana je korito suho |
| Žad svjetlo | putnik: prije puta čeka na lijevoj obali, svaki dan bliže; na putu prelazi današnji luk kako sati odmiču; bez datuma ga nema |

**Geometrija** (CSS pikseli, y raste nadolje). Čiste funkcije, isti oblik kao `lib/bridge-gauge.ts`.

| | Širina od 720 px | Ispod 720 px |
|---|---|---|
| Visina, kolovoz, grba, tjeme, korito | 306, 46, 16, 88, 236 | 226, 34, 8, 64, 174 |
| Raspon jednog dana | 36–440 | 108–250 |
| Obala lijevo i desno, debljina kolovoza | 72, 10 | 30, 8 |

- Raspon je `(širina - 2 × obala) / broj dana` u tim granicama. Na računaru i 30 dana stane bez skrola; na telefonu se most vuče.
- Stub je 13 % raspona (8–30 px, na telefonu do 20). Prsten kamena je 11 % raspona, najmanje 4,5, najviše 12 (9).
- Luk je blago šiljat, kao u Konjicu i Višegradu, a prsten ima neparan broj klinova, pa je jedan uvijek ključni kamen.
- Plan je na **52 %** visine otvora, ne u tjemenu. Zato lukovi, brojevi i prozori ostaju suhi i pri 115 % plana, gdje crtež staje.
- Kad je raspon manji od 62 px, ispod luka je samo broj dana u mjesecu ("8."), a naziv mjeseca uz prvi dan i uz 1. u mjesecu.

## Izgled

Od 960 px (sadržaj do 1240 px, a rijeka ide od ivice do ivice):

```
 Dobro veče, Amra.              3 putovanja   7 sačuvanih mjesta   500 KM ukupno potrošeno
 (  Odredište: Kuda dalje?     |  Od – do: Dodaj datume      |  Novo putovanje (↗)  )

 Zimski vikend u Hercegovini   Proljeće u Krajini   Jahorina                Sva putovanja
 ───────────────────────────
 ● Još 13 dana do polaska                          ░▒▓  fotografija destinacije   ▓▒░
 Zimski vikend u Hercegovini                       ░▒▓  izabranog dana, izranja   ▓▒░
 8.–11. januar 2027, 2 putnika                     ░▒▓  iz magle, bez okvira      ▓▒░
 Mostar, Blagaj, Počitelj                          ░▒▓                            ▓▒░
 (Otvori putovanje ↗) (Podijeli)                              Foto: autor, licenca
  ●
═══════════════════════════════════════════════════════════════─ ─ ─ ─ ─ ─ ─ ─ ═══
       .---▣---.   |■|   .---▣---.   |■|   .---▣---.   |□|   . - - - - .
      /    1    \  | |  /    2    \  | |  /    3    \  | |  :     4     :
 · · | · · · · · | | | | · · · · · | | | | · · · · · | | | : · · · · · : · plan 800 KM
 ~~~~|~~~~~~~~~~~|~| |~|~~~~~~~~~~~|~| |~|~~~~~~~~~~~|~| |~:~~~~~~~~~~~:~ 320 KM
        pet 8. 1.          sub 9. 1.          ned 10. 1.          pon 11. 1.
        4 stavke           3 stavke           5 stavki            slobodan

▓ NEBO DANA, od ivice do ivice, drži ekran dok se skrola; boja prati sat ▓▓▓▓▓▓▓▓▓▓▓▓
  Petak, 8. januar                        (sunce)                              12:45
  Mostar, do 11 °C                 /\      planine      /\
  (Otvori dan ↗)          ~~~~~~~~~~~~~~~ rijeka ~~~~~~~~~~~~~~~~~~~~   kamena kuća
  ●───────────────●───────────────○───────────────○───────────────○─────────────────
  10:30                           13:00                           Noć: Motel Neretva
  Stari most      Kujundžiluk     Ručak           Muzej

 Šta još fali do polaska
 ( luk: sunca )              ( luk: prozori )               ( luk: voda )
 3 od 4                      2 od 3                         320 od 800 KM
 dana sa planom              noći sa smještajem             potrošeno
 Isplaniraj 4. dan           Nađi smještaj za 3. noć        Dodaj trošak

 Čeka na tvojoj listi        ░▒▓ fotografija sačuvane destinacije stoji iza luka, a skrol
 Višegrad                    ░▒▓ je otvori preko cijelog ekrana
 (Planiraj put ↗) ♥                                          Foto: autor, licenca

 Sačuvana mjesta
 (luk Višegrad) (luk Una) (luk Sarajevo)         obris BiH sa pribadačama;
 Kravica     vodopad, Ljubuški   Dodaj u dan ♥   red i pribadača se osvijetle zajedno
```

- **Zaglavlje**: `h1` je pozdrav (doba dana po satu uređaja, prva riječ imena), uz njega tri zbira koji vode dalje.
- **Jezičci putovanja** se vide kad ih ima više od jednog. Redoslijed je kao u `groupTrips`, bez prošlih, uz kratak rok ("za 13 dana",
  "u toku", "bez datuma"). "Sva putovanja" vodi na `/trips`.
- **Fotografija** je slika destinacije putovanja najbliže izabranom danu (`placeOfDay`), sa kreditom. Završava se iznad mosta:
  voda nikad ne dođe do nje, jer poplavljen grad nije ukras.
- **Očitanja** su tri luka ispod neba, svaki u boji svog sata: sunca za dane (zalazak), prozori za noći (ljubičasta noć), voda za novac
  (Neretva). Isprekidano sunce i ugašen prozor su ono što fali. Cijeli luk vodi tamo gdje i njegova radnja. Naslov je "Šta još fali do
  polaska", na putu "Šta još fali", a kad ništa ne fali "Sve je spremno". Prva dva imaju radnju dok nešto fali, a kad je gotovo kvačicu ("Svaki dan ima plan"). Putovanje od
  jednog dana nema očitanje noći. Kad ništa ne fali, status kaže "Još 13 dana do polaska, sve je spremno".
- **Dan** je nebo: skrol vodi sunce od stavke do stavke, a nebo prelazi zora → dan → zlatni sat → sumrak → noć po stvarnom izlasku i
  zalasku (`sunTimes`). Zadnja stanica je kuća; prozori joj se uveče upale samo ako noć ima smještaj. Stavka bez fiksnog vremena dobija
  procijenjen sat samo za svjetlo, i on se nigdje ne ispisuje kao njeno vrijeme. Klik na stavku skrola na njen sat. Dugačak dan se
  pomjera u stranu dok se skrola. Tu su i vrijeme i "Otvori dan" (`/trips/{id}#day-N`). Prazan dan nudi do tri
  sačuvana mjesta do 60 km zračne linije kojih nema u planu, i "Nađi nešto drugo".
- **Fotografija kroz luk**: najnovija sačuvana destinacija sa fotografijom koje nema u otvorenom putovanju, inače prva sa fotografijom. Ta
  se destinacija ne ponavlja među lukovima ispod. Bez sačuvane destinacije sa fotografijom nema ni ove scene.
- **Sačuvano**: ostale destinacije kao plitki lukovi sa kreditom i "Planiraj put", mjesta kao redovi sa "Dodaj u dan". Prvih 12, pa "Prikaži sva".

Telefon (ispod 720 px): jedna kolona, pretraga u dva reda, most se vuče i staje na luk (oko tri na ekranu), **pa nebo dana, pa tri
luka** jedan ispod drugog. Slobodan dan na telefonu ne drži ekran, jer su tri prijedloga viša od njega. Kalendar i dijalozi izlaze odozdo.

## Interakcije

| Kad | Šta se desi |
|---|---|
| Prvo otvaranje u posjeti | lukovi izrone iz rijeke slijeva nadesno (780 ms, razmak ukupno do 520 ms), prozori se upale jedan po jedan, svjetlo dođe na mjesto. Ukupno do 1,6 s. Voda miruje |
| Klik, strelice, Home, End ili prevlačenje pritisnutim mišem | izabrani dan pređe u krečnjak, svjetlo klizne ispod mosta iza stubova, stavke dana uđu iz istog smjera, nebo pređe na njegovo svjetlo, a fotografija kroz maglu |
| Dodavanje u prazan dan | sačuvano mjesto poleti kao ključni kamen; klinovi se slažu od oba kraja, zid ih prati, a kamen sjedne zadnji. "Poništi" u poruci |
| Izbor smještaja | prozor te noći se upali |
| Trošak ili plan | voda se prelije, vrati i smiri (1300 ms). Pomjera se samo kad se iznos promijeni |
| Drugo putovanje | stari most potone, novi izroni, a voda pređe sa starog na novi nivo. Dok se učitava, stari sadržaj je prigušen |
| Skrol kroz nebo dana | sunce, boja neba, sat, planine i stavke prate skrol; na kraju mjesec, zvijezde i prozori kuće |
| Skrol kroz fotografiju | luk se širi dok fotografija ne ispuni ekran |
| Nešto dodano ili uklonjeno | novo sunce ili prozor se upali, a voda u luku pređe sa starog na novi nivo |
| Miš preko mosta | mala svjetiljka osvijetli kamen, a na vodi ostanu krugovi. Samo miš, bez značenja |
| Biranje datuma | u kalendaru raste mali most: "4 dana, 3 noći" |
| Miš ili fokus na sačuvanom mjestu | red i pribadača na karti se osvijetle zajedno |

- Sve radi mišem, dodirom i tastaturom, a dani su `tablist`. Bez hovera se ne gubi nijedan podatak.
- `prefers-reduced-motion` i ekran niži od 560 px: stanje se mijenja odmah, bez leta, talasa i izranjanja. Scene ne drže ekran: nebo stoji
  na satu prve stavke dok se ne klikne druga, a fotografija je odmah otvorena.
- Animiraju se samo `transform`, `opacity`, položaj vode i `clip-path` luka uz skrol. Nebo je šest slojeva čija se vidljivost mijenja. Dodir je najmanje 44 px.

## Stanja

| Stanje | Šta se vidi |
|---|---|
| Nadolazeće | kao na skici, otvoren 1. dan |
| U toku | "Danas je 2. od 4 dana", otvoren današnji, prošli lukovi prigušeni, "Sljedeće u 14:00: …" i "Navigacija". Pretraga se spusti ispod plana dana kao "Sljedeće putovanje" |
| Bez datuma | dani bez datuma i bez svjetla, a "Postavi datume" otvara formu putovanja |
| Bez plana budžeta | suho korito, "0 KM potrošeno, bez plana", "Postavi budžet" |
| Preko plana | voda iznad crte, "potrošeno, 120 KM preko plana" |
| Destinacija bez fotografije ili kredita, putovanje bez destinacije | obris BiH, sa tačkom kad je mjesto poznato |
| Novi korisnik ili samo prošla putovanja | "Kuda prvo?" / "Kuda dalje?": velika pretraga, karta kuriranih destinacija (klik upiše odredište), isprekidan most koji dobija lukove sa datumima i link na Preporuke |
| Učitavanje | pozdrav i pretraga odmah, mjesto za most je zadržano |
| Greška | "Pregled se nije učitao" i "Pokušaj ponovo"; pretraga i dalje radi |
| Izmjena u drugom tabu | tiho osvježavanje po povratku u tab i kad se u Sarajevu promijeni datum. Obrisano putovanje zamijeni sljedeće, uz poruku |
| Istekla prijava | prijava, pa nazad na Pregled |

## API pregleda

`GET /api/dashboard`, uz prijavu, `Cache-Control: no-store`. Bez limita: čita samo bazu, a ulaza nema.

| Polje | Sadržaj |
|---|---|
| `today` | datum u Sarajevu |
| `trip` | putovanje koje se prvo otvara, isti oblik kao `GET /api/trips/{id}`, ili `null` |
| `daysUntilStart`, `currentDay` | za to putovanje; najviše jedno od njih ima vrijednost, a bez datuma nijedno |
| `totals` | `spentKm` i `plannedKm` svih putovanja, zbir u `decimal` |
| `trips` | sva putovanja sa planom i zbirom, isti oblik kao `GET /api/budgets` |
| `saved` | sva sačuvana mjesta, najnovija prva, isti oblik kao `GET /api/saved-places` |

- **Koje putovanje**: u toku, pa najbliže nadolazeće, pa zadnje mijenjano bez datuma, pa `null`. Isto pravilo kao `groupTrips`.
  Ako je obrisano dok se odgovor slagao, uzima se sljedeće.
- `trips` ne nosi destinacije: jezičcima, kalendaru i vodi trebaju samo naziv, datumi i novac, pa je to jedan upit. Dane drugog
  putovanja daje postojeći `GET /api/trips/{id}`.
- **Sačuvano mjesto** (`SavedPlaceResponse`) dobija `destination`: za sačuvanu destinaciju ona sama, a za mjesto najbliža destinacija
  kojoj pripada, po PostGIS-u, sa prednošću za `IsDestination`. Bez punog kredita nema fotografije.
- Klijent ne sabira novac. Poslije izmjene budžeta prikaže odgovor servera za to putovanje i tiho ponovo učita pregled zbog zbira.
- **Karta za novog korisnika** nema svoj endpoint: `GET /api/search` bez upita već vraća kurirane destinacije prve, pa karta uzme one sa
  `source = manual`, kao i mapa na "Istraži".

## Dijeljenje

`ShareLink`: `Id`, `TripId`, `Token`, `Permission` (`read`/`edit`), `CreatedAt`. Token su 22 znaka, 128 nasumičnih bita u
base64url. Jedinstveni su `Token` i par (`TripId`, `Permission`), brisanje putovanja briše i link, `CK_ShareLink_Permission`,
`ValueGeneratedNever()`, migracija `AddShareLink`.

| Metoda i putanja | Ponašanje |
|---|---|
| `GET /api/trips/{id}/share` | 200 `{ token, createdAt }`, ili 204 kad linka nema; tuđe putovanje je 404 |
| `PUT /api/trips/{id}/share` | napravi link ili vrati postojeći; dva zahtjeva odjednom dobiju isti |
| `DELETE /api/trips/{id}/share` | 204, i kad linka nema; novi `PUT` daje novi token |
| `GET /api/shared/{token}` | anoniman, `no-store`, limit `shared-trip` 60/min po IP-u. Neispravan, nepoznat i isključen token daju isti 404 |

- **Dijalog** "Podijeli putovanje": link sa "Kopiraj link", šta se vidi i šta ostaje samo korisniku, "Pogledaj kao primalac",
  sistemsko dijeljenje gdje postoji, i "Isključi link" uz potvrdu.
- **`/share/[token]`** prikazuje isti most bez vode i bez svjetla putnika, sve dane, "Navigacija" uz mjesta, izvore i "Napravi svoj
  plan". Podatke traži pregledač, da limit važi po posjetiocu, a ne po Next serveru. Stranica je `noindex` i `no-referrer`.
- **Token se ne loguje.** On je cijela dozvola, pa se čuva čitljiv samo zato da vlasnik može ponovo kopirati isti link.

## Nalazi iz prototipa

- Tijelo mosta se crta dvaput, iznad vode i kao odraz (y puta -0,55). `<use>` ne prenosi stanja iz CSS-a, pa mora biti ista
  komponenta dvaput, a svaka promjena ide na oba crteža.
- Svjetlo izabranog dana ide **ispod** lukova i stubova. Preko njih izgleda kao mrlja.
- Debljina prstena mora pratiti raspon. Sa stalnom debljinom se na 30 dana lukovi stope.
- Natpis "320 KM" stoji ispod površine dok je voda ispod plana, a iznad nje kad ga pređe. Inače padne na natpis plana.
- Dan u kojem se nešto mijenja prvo se dovede na ekran, pa se tek onda animira. Inače se promjena desi van pogleda.
- Izbor iz liste prijedloga ide na `click`, ne na `pointerdown`: dodir bi inače prošao do kalendara koji se otvori ispod.
- Kod novog korisnika kalendar prekriva most, pa on izroni tek kad se kalendar zatvori.

- Sunce se uz naslov dana drži niže od teksta, a digne se tek kad ga prođe. Inače naslov stoji na svijetlom krugu.
- Horizont stoji nisko: tekst stavki traži oko 236 px, a sve iznad pripada nebu. Sa horizontom na sredini donja četvrtina je prazna.

**Provjereno:** 16 tokova na 1440 i 390 px, sa animacijama i bez njih, kroz jsdom, i crtež mosta kao slika. **Nije provjereno:**
raspored teksta, dijalozi, dodir i glatkoća animacija. To može potvrditi samo korisnik, jer browser provjere nisu moguće.

## Pretpostavke

- Zadnja noć se ne računa (obično je kod kuće), isto kao kod upisa smještaja u budžet.
- "Ukupni budžet" iz ROADMAP-a su dva broja: putovanje na mostu i zbir svih putovanja.
- "Danas" je datum u Sarajevu i za korisnika koji je u drugoj vremenskoj zoni.
- Izabrano putovanje se ne pamti između posjeta: uvijek se otvara ono koje je najbliže.
