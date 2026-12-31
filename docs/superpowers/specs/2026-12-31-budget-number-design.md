# Budžet, "Broj": dizajn

Datum: 2026-12-31. Plan izvođenja: `docs/superpowers/plans/2026-12-31-budget-number.md` (tri sesije).
Zamjenjuje izgled iz `2026-12-26-budget-design.md`. Pravila o novcu iz njega i dalje važe, osim gdje ovdje piše drugačije.

## Cilj

Jedan pogled kaže koliko je novca ostalo i na šta je otišlo, a novi trošak se upiše na mjestu na kojem se i vidi: na traci svoje
kategorije.

## Zahtjev korisnika

- Redizajn `/budget`, budžeta jednog putovanja i svega što se na njih veže. Premium, moderno i originalno, sa puno kretanja i više boja
  koje se uklapaju u stranicu, bez gubitka preglednosti i brzine. Za računar i telefon.
- Lijeva strana sa fotografijama ostaje kakva je bila u prijedlogu "Rukavci". Upis i izmjena moraju biti jednostavni.
- Kad se upiše trošak, nešto se vidljivo desi ("kap koja padne u rijeku", ne mora biti doslovno kap).
- Trošak može imati dan putovanja. Dan nije obavezan.
- Od tri prijedloga izabran je **"Broj"**: iznos koji je ostao napisan je velikim ciframa u kojima stoji voda, a ispod su trake pet kategorija.

## Prototip

`../Materijali za travel-planner-bih/budzet-prototip/` (van repoa). U `s2/screens/` je šest stranica koje se otvaraju i klikaju u
pregledaču: `broj-budzet-*`, `broj-putovanje-*` i `broj-upis-*`, za `racunar` (1440 × 900) i `telefon` (390 × 844). Izvor je u `p2/src/`
(`lijevo.js` fotografije i riječi, `broj.js` broj i trake, `ui.js` forme, `core.js` opruge i podaci).

Prototip je mjera za izgled i kretanje. Njegov kod se ne prenosi: tamo su podaci izmišljeni, nema servera, čekanja, grešaka ni engleskog,
a svaki kadar ponovo pravi cijeli crtež.

## Odluke

| Odluka | Zašto |
|---|---|
| Broj pokazuje ono što je ostalo. Bez plana pokazuje potrošeno, a preko plana iznos preko | To je pitanje zbog kojeg se stranica otvara |
| Voda u ciframa je udio plana koji je ostao. Bez plana, kad je plan potrošen i preko plana cifre su prazne | Isto značenje na svim ekranima: voda je novac koji još imaš |
| Traka kategorije je dugačka koliko je na nju otišlo, prema najvećoj. Uz nju uvijek stoje naziv i iznos | Poredi se dužina, ne boja. Boja nikad ne stoji sama |
| Forma za trošak se otvara u traci svoje kategorije, pa se kategorija ne bira posebno | Jedno polje manje. Klik na drugu traku premjesti formu i promijeni kategoriju |
| Voda se prelije iz broja u traku tek kad server potvrdi upis. Dok čeka, stoji nagnuta | Novac se ne prikazuje kao upisan dok nije |
| Brisanje i svaka druga izmjena nude "Poništi" osam sekundi, a brisanje više ne pita | Povratak umjesto pitanja. Vrijedi i za upis i za plan |
| Na `/budget` su putovanja redovi fotografija, a desno je broj onog na kojem je miš ili fokus | Poređenje bez otvaranja; klik otvori stranicu |
| `/budget` i `/trips/[id]/budget` dijele jednu scenu | Izabrana fotografija se otvori u stranicu putovanja, a broj i trake samo pređu na novo mjesto |
| Vodostaj pod mostom odlazi sa stranica budžeta. Most na Pregledu ostaje | Dva vodostaja sa dva značenja na istom ekranu bi zbunjivala |
| "Uz EUR" ostaje, isti izbor na svim ekranima | Strani putnici računaju u eurima |

### Šta je drugačije nego u prototipu

| Razlika | Zašto |
|---|---|
| Broj i trake prate visinu prozora | Na laptopu 1440 × 900 (oko 765 px bez okvira pregledača) peta traka je bila odsječena |
| Cifre nemaju unutrašnje linije | Fraunces je crtan od dijelova koji se preklapaju, pa ih je obris pokazivao |
| Cifre su rez od 60 pt i 600 (u prototipu 620) | Statični rez bez novog fonta; razlika se ne vidi |
| Voda se smiri oko 5 s poslije zadnje radnje i zadrži oblik | Ništa se ne kreće samo od sebe duže od pet sekundi (WCAG 2.2.2), i štedi bateriju |
| "Dan po dan" pokazuje "Bez dana", dane koji imaju trošak i današnji. Prazni dani se izostavljaju | Putovanje od 30 dana bi inače bilo stranica praznih redova |
| Dan se bira u `<select>`, stiliziranom gdje pregledač to zna | Tastatura, čitač ekrana i točak na telefonu rade sami |
| Lista putovanja smije biti duga; desna strana je tada ljepljiva | U prototipu ih je bilo šest, a limit je 50 |
| Ispod 1200 px fotografija se sužava | Desnoj strani na 900 px bi ostalo 470 px |
| Naziv na fotografiji vodi na putovanje | Povratak sada vodi na sve budžete, pa put do putovanja mora ostati |
| "+" je 44 px i na telefonu | Najmanja meta za dodir |
| Kraj najduže trake se računa iz izmjerene širine naziva i iznosa | U prototipu je bio stalan broj piksela, pa bi "1.250,00 KM" na telefonu stajalo preko boje |
| Ispod 380 px širine uz iznose u trakama nema "KM" | Na 360 px bi za poređenje traka ostalo 18 px, a ovako ostane 53 |
| Kategorija "Smještaj" je na EN "Stays", ne "Accommodation" | Duga je 160 px i na telefonu ne ostavlja mjesta za trake. Sajt i drugdje kaže "stay" |
| Novi iznos se dok se piše vidi sa 35 % boje, ne 45 % | Naziv prazne kategorije stoji na toj boji i mora ostati čitljiv (kontrast 4,5) |
| "Na svim putovanjima zajedno otišlo je …" umjesto "Na svih šest putovanja …" | Vrijedi za svaki broj putovanja, bez padeža uz broj |

**Nije dio ovoga:** plan po kategorijama i po danu, podjela troškova među saputnicima, unos u EUR, izvoz, prevlačenje troškova, zvuk,
AI alat `add_expense`.

## Budžet jednog putovanja, od 900 px

```
+--------------------+---------------------------------------------------------------+
|  (navbar preko fotografije)                                                         |
|                    |  <- Svi budžeti                                                |
|   fotografija      |  Od 1.400 KM ostalo je                                         |
|   prve             |   _  _   _  _    __                                            |
|   destinacije,     |  |_||_|   ||  | |  |  KM      cifre sa vodom                   |
|   valovita         |    |  |   ||  , |__|                                           |
|   desna ivica      |  Za još 4 dana to je 111,92 KM dnevno.                         |
|                    |  [Dodaj trošak +]  (Promijeni plan)  Uz EUR                    |
|                    |~~Smještaj~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~        525,00 KM  (+)~~ |
|                    |~~Hrana~~~~~~~~~~~~~~~                          214,30 KM  (+)~~ |
| Hercegovina u maju |~~Prijevoz~~~~~~                                 96,00 KM  (+)~~ |
| 14.–20. maj, 2     |~~Aktivnosti~~~                                  60,00 KM  (+)~~ |
| Foto: …            |~~Ostalo~~~                                      57,00 KM  (+)~~ |
+--------------------+---------------------------------------------------------------+
|  Dan po dan   15 troškova, 476,15 KM po osobi. Klikni na trošak da ga izmijeniš.    |
|  Bez dana 525,00   Pet 14. 134,00   Sub 15. 129,50   Ned 16. 99,80   Danas 64,00    |
+-------------------------------------------------------------------------------------+
```

- **Fotografija** je prva destinacija putovanja (kao na stranici putovanja), od vrha stranice do dna scene. Pri vrhu i pri dnu je tamniji
  veo, da se čitaju navbar i naziv. Naziv je Fraunces 42 px i link na `/trips/{id}`, ispod su datumi i broj putnika, pa kredit (12 px).
  Bez fotografije stoji noć sa obrisom BiH i tačkom (`bih-locator.tsx`).
- **Trake** počinju ispod ivice fotografije i idu do desne ivice prozora. Tekst i "+" staju 48 px od desne ivice, a sadržaj nije širi od
  1180 px.
- **Zaglavlje trake** je dugme: otvori troškove te kategorije (red 42 px: opis, dan, iznos). Klik na red otvori izmjenu. Prazna kategorija kaže
  "Još nema troškova.". Otvorena je najviše jedna.
- **Naslov** je prava rečenica, a iznos u njoj je za čitač ekrana običan tekst. Crtež broja je `aria-hidden`.

Na telefonu (ispod 900 px) sve ide jedno ispod drugog: fotografija visoka 252 px sa valovitom donjom ivicom (povratak gore, naziv i
kredit pri dnu), naslov, broj preko cijele širine bez "KM", riječi, dugmad, trake od ivice do ivice, pa "Dan po dan" u jednoj koloni.

## Svi budžeti, od 900 px

```
+--------------------------------------+---------------------------------------------+
| ================ fotografija ======= |  Hercegovina u maju                          |
|                                      |  Ostalo je                                   |
|  Hercegovina u maju     952,30 KM    |  447,70 KM        cifre sa vodom, 168 px     |
|  U toku, 4. dan od 7    od 1.400 KM  |  Plan je 1.400 KM. Za još 4 dana …           |
| ==================================== |  [Dodaj trošak +]  (Promijeni plan)          |
|  Ljeto u Neumu            Plan 900 KM|  Na svim putovanjima zajedno otišlo je …     |
|  Počinje za 53 dana  ništa potrošeno |~~Smještaj~~~~~~~~~~~~~~~~~~     525,00 KM (+)|
| ==================================== |~~Hrana~~~~~~~~                  214,30 KM (+)|
|  …                                   |  …                                          |
+--------------------------------------+---------------------------------------------+
```

- Redoslijed je onaj iz `groupTrips`: u toku, nadolazeća, bez datuma, prošla. Naslova grupa nema, jer svaki red kaže svoje stanje.
- Prvi red je visok 372 px, ostali 106, razmak 9. Red pod mišem ili fokusom naraste na 206, a prvi se toliko smanji, pa se lista ispod ne
  pomjera. Desna strana pokazuje to putovanje dok se ne izabere drugo.
- Red je link na `/trips/{id}/budget`. Kad je lista viša od prozora, desna strana je ljepljiva ispod navbara.
- Na telefonu je gore prvo putovanje (naziv, riječi, broj, dugmad, trake od 44 px), a ispod su redovi: prvi 236 px, ostali 104, razmak 8. Dodir
  otvara putovanje.
- Bez ijednog putovanja: prazne cifre 0,00, "Još nema putovanja, pa ni troškova." i dugme koje vodi na `/trips`.

## Mjere

Od 900 px je računar. Isti upit stoji u `lib/budget-scene.ts` (`WIDE_QUERY`) i u CSS-u, i test ih poredi. `h` je visina prozora (`svh`).

| | Putovanje | Svi budžeti | Telefon (putovanje / svi) |
|---|---|---|---|
| Ivica fotografije, udio širine od 1200 px | 0,355 | 0,468 | – |
| Isto na 900 px (između ravnomjerno) | 0,28 | 0,42 | – |
| Prostor za broj | `clamp(112px, 21svh, 206px)` | `clamp(96px, 17svh, 168px)` | 122 px |
| Traka | `clamp(44px, 6.4svh, 60px)` | `clamp(44px, 6svh, 56px)` | 56 / 44 px |
| Razmak traka | 8 (7 ispod 800 px visine) | 8 | 7 |
| Naslov | 34 px | 32 px, a iznad njega naziv 25 px | 27 px (naziv 18) |
| Riječi ispod broja | 17 px | 17 px | 16 px |
| Naziv trake, Fraunces kurziv | 26 px | 26 px | 23 px |
| Iznos u traci | 25 px | 25 px | 21 px |
| Desna ivica iznosa do desne ivice "+" (`amountInset`) | 62 px | 62 px | 56 px |
| Od ivice fotografije do teksta | 62 px | 62 px | 20 px od ivice ekrana |

Provjera za laptop (765 px): navbar 88 + povratak 44 + naslov 45 + broj 161 + riječi 40 + dugmad 66 + razmak 22 + trake 5 × 49 + 4 × 7 = 739.
Ispod 720 px visine, a od 1200 px širine, dugmad stoje desno od riječi, u istom redu; tada sve stane i u 640 px.

"Dan po dan": naslov 40 px (32 na telefonu), kolone `repeat(auto-fit, minmax(228px, 1fr))` sa razmakom 40 / 32 px, naslov dana 21 px, red troška
najmanje 46 px sa pločicom boje 22 × 8.

### Ivica fotografije, veo i riječi na redu

Neravna ivica je svuda isti zbir: `n(x, k) = 0,62 sin(x/190 + k) + 0,28 sin(x/83 + 2,3k) + 0,1 sin(x/37 + 1,7k)`. `W` je širina prozora, `y` ide od vrha
scene, a `i` je broj reda ispod ivice.

| Ivica | Računar | Telefon |
|---|---|---|
| Desna, putovanje | `udio · W + 13 · n(1,5y; 1,2)` | van ekrana |
| Donja, putovanje | `visina scene − 6 + 9 · n(1,4x; 0,8)` | `252 + 6 · n(1,4x; 0,8)` |
| Desna, svi budžeti | `udio · W + 15 · n(1,7y; 4,2)` | van ekrana |
| Između redova | `6 · n(1,3x; 1,9i)` | `4 · n(1,3x; 1,9i)` |
| Iznad prvog reda | 14 px iznad ekrana | `4 · n(1,3x; 3)` |

Veo je `#0c1b17`. Neprozirnost po putu (mjesto: vrijednost):

| | |
|---|---|
| Prvi red, slijeva | 0: 0,9; 0,3: 0,68; 0,62: 0,12; 0,76: 0,06; 1: 0,62 |
| Ostali redovi, slijeva | 0: 0,9; 0,28: 0,68; 0,48: 0,18; 0,56: 0,14; 0,7: 0,46; 0,84: 0,7; 1: 0,76 |
| Putovanje, odozgo | 0: 0,62; 0,16: 0,2; 0,34: 0; 0,62: 0,02; 0,84: 0,62; 1: 0,86 |
| Putovanje na telefonu, odozgo | 0: 0,78; 0,42: 0,5; 0,6: 0,24; 0,78: 0,55; 1: 0,86 |

- Red visine `h` je otvoren `r = (h − 106) / 266` (telefon `(h − 104) / 132`), između 0 i 1. Riječi stoje oko tačke `y`, od `h/2 + 2` do `h − 62` (telefon od
  `h/2 + 11` do `h − 58`): naziv se skalira od 0,5 do 1 (telefon od 0,86), vrh mu je na `y − 72` (telefon 36), a stanje na `y + 10` (8). Iznos desno ide od
  `h/2 − 20` do `h − 55` (telefon `y + 3`). Na računaru prvi red mjesto uvijek računa kao da je `r = 1`.
- Kredit je 11 px od vrha reda, a na prvom redu na računaru 92 px, ispod navbara.
- Fotografija je 12 px veća od reda sa svake strane, da ivica nikad ne otkrije prazno. Po visini je siječe `photoFocus()`.
- **Prelaz na putovanje:** obris i kadar izabrane fotografije pređu tačku po tačku, a ostali redovi odu 90 px ulijevo i nestanu do 60 % puta.

## Boje

Uvijek uz naziv. Provjerene za daltonizam i kontrast na noćnoj podlozi.

| | Boja | Svjetlija | Tekst na boji |
|---|---|---|---|
| Smještaj | `#9c4f97` | `#d59bd0` | `#fbf1fa` |
| Hrana | `#f0c04f` | `#f4cd71` | `#241b04` |
| Prijevoz | `#3f93dd` | `#86bff0` | `#04121f` |
| Aktivnosti | `#ec6238` | `#f59376` | `#260a02` |
| Ostalo | `#b9ad95` | `#cfc5b0` | `#1b170f` |
| Ostaje (voda) | `#5dc1ac` | `#83d6c4` | `#10211d` |

Prazna traka `#1b342d`, pod mišem `#213d35`. Voda u ciframa je preliv `#7fdac6` → `#3f9c89`, zadnji val `#3f9c89` sa 75 %, a površina linija
`#b5efe2` od 2 px. Prazna cifra je `#35423d` (krečnjak 17 % preko noći, ali neproziran), obris `#ece6da` 2,2 px (1,6 na telefonu), a "KM" `#b3aa97`.
Budžet je, uz Preporuke, drugi ekran sa više boja.

## Broj i voda

- Cifre su obrisi iz Fraunces reza 60 pt / 600 (`lib/budget-digits.ts`, pravi ga `scripts/build-budget-digits.mjs`). Širine su zato poznate prije
  crtanja, ništa se ne učitava i ništa ne poskoči.
- Obris bez unutrašnjih linija: prvo ista cifra sa linijom dvostruke debljine, preko nje neprozirna prazna cifra, pa voda isječena ciframa.
- Veličina je `min(0,98 · visina / 0,7, širina / najšira)`, gdje je "najšira" isti broj sa svim nulama, pa se slova ne smanjuju i ne povećavaju dok
  se odbrojava. Lijeva ivica stoji.
- Mjesto: lijeva ivica je `0,035 · veličina` lijevo od teksta, da prva cifra stoji pod rečenicom. Za "KM" se od širine teksta ostavi 84 px (na telefonu 4). Linija
  pod ciframa je dno prostora za broj, a na telefonu `0,5 · prostor + 0,36 · veličina` od njegovog vrha.
- "KM" je velik `0,2 · veličina`, od 26 do 50 px, i stoji `0,07 · veličina` iza zadnje cifre, na istoj liniji. Na telefonu ga nema.
- Uvijek dvije decimale. Do 1.000.000,00 stane i na 360 px. Dok odbrojava, prikazani iznos se drži na nuli ili iznad nje: među ciframa nema minusa.
- Nivo je `ostalo / plan`, ali dok ima ičega najmanje 5 %, da se vidi. Pun plan puni cifre do vrha.
- Dok se piše iznos, voda se nagne prema tome koliki je: `0,03 + √KM · 0,0075`, najviše 0,16 radijana.

## Trake

- Kraj trake je `naziv + iznos / najveći · ostatak`: i najmanji iznos drži cijeli naziv u boji, a najveći staje tik prije iznosa. Kategorija bez
  troška nema boju, a prvi trošak je izvuče ispod fotografije.
- `bandRoom` te dužine računa iz onoga što zaista piše u redovima: najduži naziv i najduži iznos se izmjere na stranici, i ponovo kad se promijene
  širina, jezik ili iznosi. Razmak je 22 px (12 na telefonu) i drži i zaobljeni kraj.
- Gornja i donja ivica su blago talasaste (3,2 px), kraj je zaobljen i talasa se. Ispod gornje ivice ide svjetlija linija 1,8 px.
- Tekst preko obojenog dijela ima svoju boju, a van njega je krečnjak; granica prolazi i kroz slovo. Isto važi za iznos, za slučaj da na vrlo uskom
  ekranu boja ipak zađe pod cifre.
- Dok se piše novi iznos, iza kraja trake se vidi koliko bi narasla (`ghostLength`: svjetlija boja, `GHOST_OPACITY`, najmanje 8 px, najviše do "+").

## Kretanje

Opruge su `krutost / prigušenje`. Crta se mimo React stanja, najviše jednom po kadru i samo dok se nešto kreće.

| Šta | Opruga ili trajanje |
|---|---|
| Iznos u broju | 95 / 19,5 |
| Nivo vode | 58 / 8 |
| Nagib vode | 90 / 7 |
| Dužina trake (`grown` i `share` iz `bandShares`, ne pikseli) | 62 / 9 |
| Prostor za trake (`full` iz `bandRoom`), kad se promijeni najduži iznos | 70 / 16 |
| Otvaranje trake | 110 / 20 |
| Veličina cifara | 90 / 19 |
| Prelaz između `/budget` i putovanja | 58 / 15,2 |
| Visina redova | 90 / 18 |
| Cifre u trakama i danima | 0,9 s `cubic-bezier(.16, 1, .3, 1)`, svaka lijevo od prethodne 22 ms kasnije |

- **Ulazak:** broj odbroji od plana do onoga što je ostalo, voda se napuni pa padne na svoj nivo (poslije 120 ms), a trake izrastu jedna za drugom
  (260 ms + 90 ms po traci). Isto je na oba ekrana. Kad se dođe sa `/budget`, ulazak se ne ponavlja.
- **Upis:** forma se zatvori, iz broja poteče mlaz u boji vode koji pri dnu dobije boju kategorije. Na 0,27 s udari u kraj trake: tada se novac
  pokaže u broju i u traci, prsne osam kapi, a kraj trake se zatalasa (prsten jačine 14 na toj traci). Mlaz nestane na 0,82 s. Pola širine mlaza je
  `7 + √KM · 1,1`, od 9 do 26 px (na telefonu 0,7 od toga). Put i oblik računaju `pourWay` i `pourPath`, a boja je žad do 72 % puta, pa prelazi u boju
  kategorije.
- **Brisanje i "Poništi":** isti mlaz ide nagore.
- **Izmjena:** trake i broj samo pređu na nove iznose.
- **Drugo putovanje** (`/budget`): voda se zaljulja, a cifre i trake pređu na njegove iznose.
- **Zamasi vode** su brzina dodana opruzi nagiba (rad/s): drugo putovanje 0,5, ulazak 0,6, novac koji ode u traku 0,9, novac koji se vrati −0,7. Vraćeni novac
  napravi i prsten jačine 12 na sredini broja.
- **Miš:** preko cifara i preko kraja trake voda se lagano zatalasa. Prototip to nema, pa se jačina bira u pregledaču, vidno manja od 12. "+" se okrene kad se
  otvori forma.
- **Mirovanje:** talas nosi `lib/budget-number.ts` (`waterLife`): 2,5 s pun, pa se do 5 s zaustavi i zadrži oblik.
- **Smanjeno kretanje:** sve odmah stoji na mjestu, bez mlaza, kapi i talasanja. Poruka i "Poništi" ostaju.

## Riječi

Kroz `i18n.ts`, bez rodnih oblika. Iznosi u rečenicama su `formatKm` ("1.400 KM", "111,92 KM"), u EN "1,400 BAM".

| Kad | Naslov, putovanje | Naslov, svi budžeti | Ispod broja |
|---|---|---|---|
| Ima plan, u toku | Od {plan} ostalo je | Ostalo je | Za još {n} dana to je {dnevno} dnevno. Zadnji dan: "Zadnji je dan, pa je to za danas." |
| Ima plan, nadolazeće ili bez datuma | isto | isto | Za {n} dana puta to je {dnevno} dnevno. Za jedan dan se izostavlja |
| Prošlo | isto | isto | Potrošeno je {zbir}, po osobi {po osobi}. |
| Plan tačno potrošen | isto | isto | Plan je tačno potrošen. |
| Preko plana | Plan od {plan} pređen je za | Preko plana je | Potrošeno je {zbir}, po osobi {po osobi}. |
| Bez plana, ima troškova | Potrošeno je | Potrošeno je | Po osobi {po osobi}. |
| Bez plana i troškova | Još nema plana ni troškova | isto | Upiši koliko planiraš potrošiti, ili dodaj prvi trošak i bez plana. |

| EN | |
|---|---|
| Od {plan} ostalo je / Ostalo je | Left of {plan} / Left to spend |
| Plan od {plan} pređen je za / Preko plana je | Over the {plan} plan by / Over the plan by |
| Potrošeno je | Spent so far |
| Još nema plana ni troškova | No plan and no expenses yet |
| Za još {n} dana to je {dnevno} dnevno. | That is {daily} a day for {n} more days. |
| Za {n} dana puta to je {dnevno} dnevno. | That is {daily} a day for a {n}-day trip. |
| Potrošeno je {zbir}, po osobi {po osobi}. | {total} spent, {each} per person. |

- Za jednog putnika se "po osobi" izostavlja. Na `/budget` ispred rečenice stoji "Plan je {plan}.".
- Dnevni iznos se zaokružuje nadolje na fening, da zbir po danima ne pređe ono što je ostalo. U toku se današnji dan računa.
- Kategorije na EN: Stays, Food, Transport, Activities, Other (i u formama i na Pregledu, gdje sada piše "Accommodation").
- "Uz EUR": ispod broja prvo stoji "U eurima je to {eur}.", a u trakama, danima i redovima iznos u eurima je manjim slovima uz KM.
- Redovi na `/budget`: "U toku, 4. dan od 7", "Počinje za 53 dana" ("sutra", "danas"), "Bez datuma", "Prošlo"; desno "952,30 KM / od 1.400 KM",
  "Plan 900 KM / ništa potrošeno", "Bez plana / ništa potrošeno", "410 KM / 30 KM preko plana", a za prošla "268,40 KM / od 350 KM, ostalo 81,60".

## Upis, izmjena, brisanje i plan

- **Gdje:** "+" na traci otvara formu u toj traci, a "Dodaj trošak" u Hrani. Zaglavlje druge trake premjesti formu, i kod izmjene promijeni
  kategoriju. "+" otvorene trake postane "×" i zatvara formu.
- **Polja:** iznos (62 px, fokus je odmah tu), dan i opis. Dan je na početku današnji kad je putovanje u toku, inače "Bez dana". Dani se zovu "Danas",
  "Pet 14.", a bez datuma "3. dan". Ispod iznosa piše kako je shvaćen kad bi se moglo pogriješiti (`parseKm`, "12,505" je 12.505).
- **Dugmad:** "Upiši" (kod izmjene "Sačuvaj"), "Odustani" i kod izmjene "Obriši trošak".
- **Stranica se pomjeri** samo toliko da se vidi cijela forma. Na telefonu i iznad tastature.
- **Plan:** forma stoji umjesto riječi, a na telefonu izađe odozdo: "Koliko planiraš potrošiti na cijelo putovanje?", iznos, dugmad 50 KM manje i više
  (na okrugle 50, najmanje 50), i rečenica šta to znači: "Potrošeno je {zbir}, pa ostaje {ostatak}.", "Već je potrošeno {iznos} više." ili "To je {dnevno}
  po danu.". Broj i voda prate svaku promjenu, a "Odustani" ih vrati. Kad plan postoji, tu je i "Ukloni plan".
- **Poruka** stoji osam sekundi umjesto riječi ispod broja, a na telefonu pri dnu ekrana; dok je miš ili fokus na njoj, ne nestaje. "{iznos} za {hranu}, upisano.",
  "Trošak je izmijenjen.", "{opis ili kategorija}, obrisano.", "Plan je sada {plan}.", "Plan je uklonjen.", svaka sa "Poništi".
- **"Poništi"** poslije upisa briše taj trošak, poslije izmjene vraća stare vrijednosti, poslije plana vraća stari plan, a poslije brisanja ponovo upiše isti
  trošak. Taj upis dobije novi id i vrijeme, pa je u svom danu zadnji. Ide kroz `expenseAdder`, da se ne upiše dvaput. Kad ne uspije, poruka to kaže i
  ostavi dugme.
- **Escape** redom zatvara: formu, otvorenu traku, a na putovanju vodi na sve budžete samo ako se odatle i došlo.
- **Forma na Pregledu** je ista, u dijalogu, sa pet dugmadi kategorija u njihovim bojama umjesto trake.

## "Dan po dan"

Svi troškovi po danima putovanja: "Bez dana" prvi, zatim dani sa troškom, a dok je putovanje u toku i današnji dan (žad), i kad je prazan
("Bez troškova."). U danu su troškovi redom kako su upisani. Uz dan stoji zbir. Klik na trošak otvori izmjenu u njegovoj traci i pomjeri stranicu do nje.
Naslov: "15 troškova, 476,15 KM po osobi. Klikni na trošak da ga izmijeniš.", a bez troškova "Ovdje će stajati svaki trošak.".

## Stanja

| Stanje | Šta se vidi |
|---|---|
| Učitavanje | Prazne trake sa nazivima i mjesto za broj; poslije 300 ms i "Učitavamo budžet…" |
| Greška pri učitavanju | Poruka i "Pokušaj ponovo", kao sada |
| Putovanje ne postoji ili je tuđe | Postojeća poruka i link na putovanja |
| Istekla sesija | Prijava, pa povratak na istu adresu |
| Upis traje | Dugme kaže "Upisujemo…", polja se ne mijenjaju, voda ostane nagnuta, druga izmjena se ne šalje |
| Upis nije uspio | Voda se vrati, forma ostane popunjena, razlog je iznad dugmadi |
| Odgovor se izgubio | `expenseAdder` prvo pročita budžet. Dok se ne zna, forma kaže da ne zna |
| Dan više ne postoji (`day-not-found`) | Budžet se ponovo pročita, dan se vrati na "Bez dana", a forma to kaže i čeka novi klik |
| Trošak obrisan u drugom tabu | Forma se zatvori, budžet se ponovo pročita, poruka to kaže |
| 500 troškova | Razlog u formi |
| Fotografija se ne učita | Obris BiH |
| Preko plana | Prazne cifre i riječi. Bez crvene i bez uzvičnika |

## API

| Metoda i putanja | Promjena |
|---|---|
| `POST /api/trips/{id}/expenses`, `PUT …/{expenseId}` | Tijelo prima i `dayNumber` (cijeli broj ili `null`). Izostavljen je `null`, kao i opis |
| `GET /api/trips/{id}/budget` i svaki odgovor sa budžetom | Trošak nosi `dayNumber`, a budžet i `destination` |
| `GET /api/budgets` (i `trips` u `GET /api/dashboard`) | Svako putovanje nosi i `travelers`, `byCategory` (svih pet, i sa nulom) i `destination` |

- `destination` je prva destinacija putovanja u istom obliku kao u putovanjima (sa fotografijom i kreditom), ili `null`.
- **Dan je veza na `TripDay`** (`Expense.TripDayId`, `ON DELETE SET NULL`), pa trošak prati broj dana: pomjeranje datuma ga ne dira, a kad se putovanje skrati,
  trošak ostaje bez dana. Ponovno produženje ga ne vraća. Troškovi na obrisanim danima ne traže potvrdu, jer se novac ne gubi.
- Nepoznat dan je 404 `day-not-found`, isto kao u itinereru. Redoslijed provjera: tijelo (400), putovanje (404), limit (409), trošak
  (404 `expense-not-found`), dan. Dan koji nestane dok se trošak upisuje dobija isti odgovor, ne 500.
- Trošak i dalje ne mijenja `Trip.UpdatedAt`.
- `GET /api/budgets` ostaje na stalnom broju upita, bez obzira na broj putovanja i troškova.

## Klijent

- **Zbirove računa server.** Izuzetak su zbir dana i zbir svih putovanja: sabiraju se u feninzima iz jednog odgovora servera, da bi `GET /api/budgets` ostao
  lista, a dan ne bi trebao svoj upit.
- **Poslije izmjene na `/budget`** odgovor zamijeni red tog putovanja, pa se lista tiho pročita ponovo. Troškovi jedne kategorije se traže tek kad se traka otvori.
- **Pravila** su čiste funkcije u `lib/`: `budget.ts` (figura, dnevni iznos, dani), `budget-number.ts` (cifre, voda, prstenovi) i `budget-bands.ts` (boje,
  dužine, ivice, mlaz, kapi). Crtanje je zaseban modul, a React samo postavi dijelove, kao na Preporukama.
- Opruge rade nad dužinama i iznosima za prikaz. Tačan iznos je uvijek tekst iz odgovora servera, nikad vrijednost opruge.

## Pristupačnost i brzina

- Crteži su `aria-hidden`. Isto stoji kao tekst: rečenica sa iznosom, dugmad traka sa nazivom i iznosom (`aria-expanded`), liste troškova.
- Mete za dodir su najmanje 44 px. Fokus je vidljiv i vraća se na dugme koje je otvorilo formu; poslije brisanja ide na zaglavlje trake.
- Poruke idu kroz `role="status"`, greške kroz `role="alert"`.
- Po kadru se mijenjaju samo putanje, `transform`, `opacity` i visina otvorene trake. Položaji se čitaju iz stranice samo kad se promijeni raspored.
- Cilj je do 4 ms rada po kadru na računaru i do 8 ms sa četiri puta sporijim procesorom. Kad ništa ne miče, nema ni kadrova.
- Fotografije idu kroz `commons-image.ts` u standardnim širinama. Na `/budget` se odmah učita samo prva, a ostale kad se približe ekranu.
