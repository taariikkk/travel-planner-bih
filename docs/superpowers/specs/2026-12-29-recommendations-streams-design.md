# Preporuke: od krajolika do mjesta

Datum: 2026-12-29. Plan izvođenja: `docs/superpowers/plans/2026-12-29-recommendations-streams.md`. Zamjenjuje hero sa vrelom
Bune, pitanja u četiri koraka i kartice u luku.

Izgled i kretanje pokazuje klikabilni prototip "Nova A" (Stitch, "Recommendations page: three directions"). **Korisnik ga je
potvrdio 29.12.2026**, zajedno sa svih 16 fotografija.

## Cilj

Izbor i odgovor su jedan ekran. Čovjek klikne krajolik koji ga vuče i odmah vidi mjesta koja mu odgovaraju, i zašto.

## Zahtjev korisnika

- Stara stranica je prejednostavna, loše koristi prostor i ima jednu boju. Kartice u obliku luka mu se ne sviđaju.
- Na početku su svi krajolici skupljeni. Klik otvori krajolik sa animacijom, a i prelazak miša ima svoju.
- Linije između izbora i mjesta moraju biti uredne, nazivi mjesta ljepši, a telefon jasno raspoređen.
- Velika fotografija izabranog mjesta mu se posebno sviđa i ostaje.
- Sprint od 2-3 zadatka, jedan po jedan.

## Odluke

| Odluka | Zašto |
|---|---|
| Nema koraka ni dugmeta "Prikaži preporuke": svaka promjena odmah traži nova mjesta | Izbor je igra, a ne formular |
| Interesovanja idu u zahtjevu (`interests`). Stranica ne upisuje profil | Upis u profil na svaki klik bi mijenjao Postavke dok se čovjek samo igra |
| Stranica kreće skupljena i kad profil ima sačuvana interesovanja. Tada uz uputu stoji "Kreni od sačuvanih: …", koje ih otvori jednim klikom | Korisnik traži skupljen početak, a Postavke obećavaju da preporuke znaju za ta interesovanja |
| Izbor je u adresi (`?interests=rijeka,vino&days=5&season=autumn&budget=premium`); piše se samo ono što nije početno. Otvoreno mjesto dodaje `place`, osim kad je prvo | "Nazad" sa destinacije, osvježavanje i prijava vrate isti izbor i isto mjesto |
| Mjesta sa bar jednim pogotkom idu prva, pa bodovi, pa broj pogođenih interesovanja, pa naziv | Bijeljina je bila u 26 od 32 izbora, većinom bez ijednog pogotka |
| **More** je deveto interesovanje (EN "Sea"), i u Postavkama. Neum je za samo More prvi u svakoj sezoni | Neum već ima oznaku `more`, a nije se mogao izabrati. Van ljeta uz njega piše kad je najljepši |
| Svako interesovanje ima svoju boju, uvijek uz svoj naziv | Boja povezuje krajolik, tok i mjesto. Sama nikad ne nosi značenje |
| Fotografije na ovoj stranici su u prirodnoj boji, bez zajedničkog filtera i noćne obrade | Korisnik traži više boja, a obrada je sve fotografije svodila na isti ton |
| Kanton 10 nije destinacija, a `Q18279` (kanton) ide u `Wikidata:ExcludedClasses` | Administrativna jedinica je izlazila kao preporuka za Prirodu |
| Kredit stoji na svakom krajoliku, a linkovi na izvor i licencu u listi na dnu stranice | Link unutar dugmeta nije ispravan HTML, a CC licence traže link |

**Pretpostavka:** početne vrijednosti su 3 dana, ljeto i srednji budžet, kao u prototipu.

**Nije dio ovoga:** atmosfera po sezoni (latice, lišće, snijeg). Bila je u prvom planu, ali ne i u potvrđenom crtežu.

## Prvi ekran: izbor

Od 900 px širine je računar, ispod toga telefon. Mjere su u CSS pikselima.

- **Rečenica** je naslov stranice: "Vuče me ~~~", "Vuče me rijeka.", "Vuku me rijeka, kultura i vino." Riječi su u boji
  interesovanja, a nova izroni odozdo. Na računaru je 64 px i smanjuje se da stane u red (najmanje 30 px, pa dva reda); na
  telefonu 38, preko tri izbora 31, preko šest 26 px.
- Prvi izbor donese drugu rečenicu: "Imam **3 dana**, putujem **ljeti**, budžet je **srednji**." Podvučene riječi otvaraju
  mali izbor. Dani ostaju otvoreni dok se broje, sezona i budžet se zatvore na izbor. Escape i klik sa strane zatvaraju, a
  fokus se vraća na riječ.
- **Devet krajolika** ide redom od planine do mora, od ivice do ivice: planina, priroda, avantura, rijeka, historija, kultura,
  hrana, vino, more. Na početku su jednaki i ispunjavaju ostatak prvog ekrana (vrh na 264 px). Poslije izbora traka se spusti
  na 44 % visine ekrana (300-470 px), a na telefonu na 39 % (292-336 px), da prvo mjesto stane na isti ekran.
- **Granice su obale:** svake dvije trake dijele istu valovitu liniju, koja se pri kretanju zatalasa i smiri. Gornji rub je blag
  val, a donji se pretapa u noć.
- **Prelazak mišem** (i fokus tastaturom) raširi traku i podigne joj svjetlo. Fotografija prati miša, ispod naziva se povuče
  linija u boji, a riječ se nagovijesti u praznom mjestu rečenice.
- **Klik** otvori traku, a drugi je vrati. Ostale se skupe i potamne. Svaka traka je dugme sa `aria-pressed`.
- **Telefon:** devet uspravnih traka sa uspravnim nazivima. Poslije izbora su zatvorene 46, a otvorena 164 px; traka se vuče
  prstom, a otvorena dođe u sredinu.
- **Nazivi i krediti uvijek imaju mjesta:** zatvorena traka na računaru nije uža od 68 px, dugi kredit na niskom ekranu pređe u
  drugi red iza autora, a na telefonu uspravni naziv i kredit stanu jedan pored drugog kad po visini nema mjesta za oba.
- **Pri otvaranju** se trake jednom rašire iz sredine. Kad adresa već nosi izbor, stoje odmah otvorene.

| | Odnos širine (računar) | Zatamnjenje | Naziv (od 46 px) |
|---|---|---|---|
| Početak | 1 | 20 % | 56 % |
| Prelazak | 1,95 (uz izbor 1,65) | 6 % | 80 % (uz izbor 62 %) |
| Izabrano | 2,6 (prelazak 2,8) | 0 | 100 % |
| Ostalo uz izbor | 1 | 56 % | 44 % |

Boje (linija / riječ na tamnom): planina `#a9c6e6`/`#b4cfeb`, priroda `#97bd57`/`#a6cb67`, avantura `#ff7043`/`#ff8a63`, rijeka
`#5dc1ac`/`#6fd0bb`, historija `#dccaa3`/`#e3d3b0`, kultura `#c48a63`/`#dfa27b`, hrana `#f2c14e`/`#f2c14e`, vino
`#cf4f70`/`#ec7f9a`, more `#3d9be0`/`#62b1ec`.

## Drugi dio: tokovi i mjesta

- **Tok:** iz linije ispod svakog izabranog krajolika koji mjesto pogađa poteče puna traka u njegovoj boji (10 px, razmak 7) i
  prati ivicu velike fotografije. Trake idu redom kojim stoje krajolici, pa se nikad ne ukrste i ne prelaze preko teksta. Dolaze
  odozgo, zdesna uz gornji rub fotografije ili slijeva iznad prvog reda, a krivina nije oštrija od 40 px (četiri širine toka).
  Tok koji mijenja stranu prvo presuši, pa poteče iznova.
- **Mjesta** su harmonika na lijevoj obali, do pet: zatvoreno je fotografska traka sa nazivom i pogođenim interesovanjima u boji,
  a otvoreno ima krupan naziv, rečenicu zašto, savjet o vremenu i trajanju i "Otvori destinaciju". Uvijek je otvoreno tačno jedno.
- **Fotografija** otvorenog mjesta zauzima ostatak ekrana, sa obalom umjesto okvira, a nova prelije staru kao voda. U uglu su kredit i
  mali obris BiH sa svim mjestima. Kredit zatvorenog reda stoji uz oznake, a kad tu nema mjesta, uz naziv.
- **Rečenice:** "Rijeka, kultura i vino na istom mjestu.", "Rijeka je glavni razlog za dolazak.", "Odgovara sezoni i budžetu."
  Uz njih "Ljeto je dobro doba za posjetu, a 3 dana su taman." ili "Najljepše je od juna do septembra, a obično se ostaje 3–5
  dana."

## Treći dio: telefon

Izabrano mjesto je velika fotografija pune širine, tokovi su uporedne trake uz njen gornji rub (8 px), a naziv, rečenice i dugme
stoje ispod. Ostala mjesta su uredne fotografske trake. Lijeva margina je svuda ista kao u zaglavlju (`--page-gutter`), a preko teksta ne ide nijedna linija.

- Tokovi prvog mjesta silaze sa krajolika i vuku se prstom zajedno sa njima. Do mjesta niže u listi dolaze sa desne ivice. Jedan jedini tok iz
  lijeve polovine ekrana teče udesno, jer bi ulijevo odmah izašao sa stranice.
- Otvoreno mjesto dođe na vrh ekrana dok se redovi pomjeraju oko njega. Prst, točkić i tastatura to prekidaju.
- Na položenom telefonu fotografija uzima najviše 80 % visine ekrana.

## Stanja

| Stanje | Šta se vidi |
|---|---|
| Ništa izabrano | Samo rečenica i krajolici, bez rezultata |
| Prvi odgovor na putu | Najava da se mjesta traže |
| Promjena izbora | Stara mjesta ostaju dok ne stignu nova. Kasni odgovor na stariji izbor se odbacuje |
| Greška | Poruka i "Pokušaj ponovo" umjesto mjesta, jer bi stara pripadala drugom izboru |
| Istekla sesija | Prijava, pa povratak na isti izbor |
| Profil nedostupan | Stranica radi, samo bez "Kreni od sačuvanih" |
| Fotografija se nije učitala | Traka ostaje tamna, sa nazivom, a kredit nestane s njom. Fotografija bez potpunog kredita se ne prikazuje |
| Pregledač uveća samo tekst | Rečenice i oznake rastu, nazivi mjesta ostaju u svojoj mjeri, a krediti se sklone sa krajolika kad im nema mjesta |
| `prefers-reduced-motion` | Sve odmah stoji na svom mjestu, bez talasa i praćenja miša |

## Kretanje

Opruge iz `motion`. Crta se mimo React stanja, jednom po kadru, i samo dok se nešto kreće. Krutost i omjer prigušenja: granica
150 (manja što je dalje od dodirnute trake) i 0,82, otvaranje 90 i 0,9, naziv 130 i 0,85, svjetlo 120 i 1, visina 70 i 1,
zumiranje 60 i 1. Kod mjesta: red 105 i 0,95, otvaranje 80 i 1, tok 26 i 1 (povlači se sa 52), prelaz fotografije 26 i 1. Na računaru se
voda zatalasa poslije izbora i otvaranja mjesta, i smiri za 2,4 s.

## API

`POST /api/destinations/recommend` prima i `interests`: `null` ili izostavljeno znači interesovanja iz profila, a prazna lista
nijedno. Vrijede granice profila (do 20, svako 1-50 znakova), inače 400. Uz drugi dio odgovor dobija raspon boravka, najbolje
sezone bez ponavljanja i alt tekst fotografije.

## Fotografije

Krajolike iz originala pravi `web/scripts/build-landscapes.mjs` (izrezi i izvori su u skripti), 3:4, u prirodnoj boji. Sedam
kuriranih destinacija bez fotografije dobija je u `SeedData/curated-destinations/`: Neum (Zac Wolff), Počitelj, Trebinje i
Bjelašnica (Mujo Hasanovic), Višegrad (Luka Korica), Jahorina (Vlado Sestan), Travnik (Julian Nyča, Commons).

Red pokazuje samo trećinu visine fotografije. Koji dio mora ostati vidljiv, kaže `#xywh=percent:…` na kraju adrese (W3C Media Fragments):
mostovi u Mostaru i Višegradu i minaret u Počitelju. Ostale fotografije se sijeku po horizontu.
