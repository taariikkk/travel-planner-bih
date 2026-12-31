# Frontend i dizajn

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Frontend i dizajn

**Rute (planirane):** početna, `/recommendations` (preporuke), `/explore`
(stranica "Istraži"), `/destinations/[slug]`, `/settings`, `/dashboard`, `/trips`, `/trips/[id]`,
`/trips/[id]/budget`, `/budget` i `/share/[token]` (javna). Poslije prijave i registracije se otvara `/dashboard`, osim kad je korisnik krenuo sa druge
stranice (`lib/auth-return-to.ts`).

**Navigacija:** jedan gornji navbar ("ostrvo", `app/components/site-header/`) za
sve, bez lijevog sidebara. Gost vidi Kako funkcioniše, Istraži, Prijava, BS/EN i
Kreiraj račun. Prijavljeni korisnik vidi Pregled, Istraži, Preporuke, Putovanja,
Budžet, BS/EN i avatar sa menijem računa (ime, email, Postavke, Odjava); Postavke
idu kroz `getAccountItems()`, ne u glavnu traku. Na mobilnom isti sadržaj ide u
hamburger meni. Moduli koji još ne postoje imaju smisleno prazno stanje.
Prijava i registracija su bez navbara (`hasSiteHeader()`): nose samo znak, koji vodi na početnu, i BS/EN.
Prelazi ostrva idu samo kroz `transform`/`opacity` (motion `layout`, FLIP); ne
animirati širinu, visinu, padding ni `backdrop-filter`.

**Dizajn sistem — redizajn u toku (početna stranica je referenca):**

Vizuelni identitet se mijenja ekran po ekran. Nova početna stranica
(`app/page.tsx`, `app/components/home/`, `app/home.module.css`) je referenca za
sve naredne ekrane. Pravac: "Tok" — stranica prati vodu od planinske magle do
kamenih mostova, kinematski i fotografski vođeno.

- Paleta: duboka šumska noć `#10211d` (pozadina) sa tonskim nijansama za dubinu
  sekcija (`#0b1815` dublja, `#152924` i `#1c332d` izdignute površine), krečnjak
  `#ece6da` (tekst), kamen `#a89f8c` (sekundarni tekst), i **jedna** akcentna
  boja: Neretva žad `#5dc1ac` (jedini izuzetak su Preporuke, vidi ispod). Nema bijelih/krem sekcija na novim ekranima;
  razlika između sekcija se gradi tonom noći i blagim žad sjajem.
- Tipografija: Fraunces za naslove (krupno, usko, kurziv za cijele redove, ne za
  pojedinačne riječi), Inter za tekst. Bez novih fontova. Nazivi voda na kartama
  (rijeke, more) su u Fraunces kurzivu, kao na štampanim kartama.
- Motiv oblika BiH: početak i kraj stranice se zrcale (hero fotografija se na
  skrol zatvara u obris BiH, završna se otvara iz njega), a znak u navigaciji je
  isti obris sa rutom. Geometrija dolazi iz `app/lib/bih-geo.ts` (generisano iz
  Natural Earth skriptom `web/scripts/build-bih-geo.mjs`), ne crta se ručno.
- Motiv luka (raspon kamenog mosta): slike poglavlja stoje u plitkom, širokom
  luku (ne polukrug) sa blago zaobljenim donjim uglovima i tankom unutrašnjom
  linijom, a otkrivaju se lukom koji izranja odozdo.
- Animacije su dozvoljene i poželjne kad imaju smisla: učitavanje hero teksta,
  scroll-povezane tranzicije, magnetna dugmad, otkrivanje slika. Fotografije se
  ne pomjeru same pri učitavanju, samo uz skrol. Jedini izuzetak je završna
  scena: tihi cinemagraph (kamera mirna, pomjeraju se samo voda i svjetla) koji
  krene tek kad se oblik BiH otvori, a uz reduced motion ostaje fotografija.
  Koristi `motion` (`motion/react`). Obavezno poštovati `prefers-reduced-motion`.
- Zaobljena "pill" dugmad sa ikonom strelice u krugu; primarno dugme je žad.
- Fotografije: po mogućnosti iz BiH, najmanje 2560 px po dužoj strani za
  full-bleed, obrađene istom skriptom (`web/scripts/grade-photo.mjs`) da imaju
  isti ton. Svi fotografski krediti (Unsplash, uz lokaciju) moraju ostati
  vidljivi uz fotografiju.
- Početna stranica prati jedan dan: zora (hero) → jutro → podne → zalazak →
  sumrak (Počitelj) → noć (Mostar). AI (Higgsfield) se koristi samo da se
  stvarna fotografija ponovo osvijetli u to doba dana; mjesto, arhitektura i
  kompozicija ostaju stvarni, a kredit dobija "AI obrada svjetla" / "AI-relit".
  Ne generisati izmišljena mjesta niti ih predstavljati kao BiH.
- Zajednički sloj je `web/app/components/tok/` (pill dugmad, presets, maske), a tokeni boja su na `:root` u `globals.css`.
- Naslov koji izranja iz maske koristi `tok.lineMask` i kreće sa `LINE_HIDDEN` (`motion-presets.ts`); maska ostavlja mjesta za kvačice i donje dijelove slova (`title-mask.test.mjs`).
- Tema po ruti ide kroz `isNightRoute()` u `app/lib/navigation.ts`: rutu dodati tamo kad pređe na novi stil (navbar i pozadina `html`-a je prate).
- Navbar "ostrvo" je fiksan; ljepljivi elementi koriste `top: var(--chrome-top)`, koji prati stanje navbara.
- Pregledna mapa na "Istraži" je SVG iz `BIH_PROJECTION` (`app/lib/bih-projection.ts`), bez Mapboxa; Mapbox ostaje za mape destinacija i rute.
- Hero "Istraži": Lukomir (Mujo Hasanovic, Unsplash), obrađen `grade-photo.mjs` (opcije su u skripti); kredit ostaje vidljiv.
- Preporuke (`app/recommendations/`, opis u `docs/superpowers/specs/2026-12-29-recommendations-streams-design.md`): bez hera i bez koraka. Naslov
  je rečenica koju korisnik piše izborom ("Vuku me rijeka i vino."), a ispod je devet krajolika od planine do mora, na početku svi skupljeni.
  Svaka promjena odmah traži mjesta (`lib/live-results.ts`), a stara ostaju dok nova ne stignu. Izbor i otvoreno mjesto stoje u adresi
  (`lib/recommendation-choice.ts`), a profil se ne mijenja. Ovo je **jedini ekran sa više boja**: svako interesovanje ima svoju, uvijek uz svoj
  naziv (`interest-photos.ts`). Nema ni motiva luka ni zajedničkog tona fotografija: krajolike u prirodnoj boji siječe `build-landscapes.mjs`, a
  CSS im gasi filter. Kredit stoji na krajoliku, a linkovi na izvor i licencu u listi na dnu, jer link ne smije biti u dugmetu.
- Mjesta na Preporukama (`places.tsx`): od svakog izabranog krajolika teče tok njegove boje do fotografije otvorenog mjesta. Od 900 px je lista
  lijevo, a velika fotografija sa obalom desno; ispod toga je fotografija u samom redu, a tokovi leže uz njen gornji rub. Uvijek je otvoreno tačno
  jedno mjesto. Tokovi idu redom krajolika, pa se nikad ne ukrste i ne prelaze preko teksta (`ribbon-paths.test.mjs` prolazi svih 511 izbora).
- Preporuke se crtaju mimo React stanja, najviše jednom po kadru i samo dok se nešto kreće: krajolici u `landscape-drawing.ts`, mjesta u
  `places-drawing.ts` i `phone-places.ts`. React samo postavi dijelove (`data-part`) i nikad ne dira stil koji crtež postavi. Krajolici javljaju gdje
  stoje kroz `ground.ts`, a na telefonu mjestima posuđuju svoje linije, da se tok vuče prstom zajedno sa njima. Mjere i pravila su čiste funkcije u
  `lib/landscape-strips.ts`, `lib/places-layout.ts` i `lib/ribbon-paths.ts`; prelom i mjere koje stoje i u CSS-u poredi `recommendations-style.test.mjs`.
- Prijava i registracija (`app/(auth)/`, opis u `docs/superpowers/specs/2026-12-26-auth-river-design.md`): video je rijeka između dvije obale, prijava na jednoj, registracija na drugoj. Obje rute dijele layout, a formu crta `auth-scene.tsx`, pa se video ne prekida kad rijeka pređe ekran. Obala je `clip-path` iz `lib/river-bank.ts`; `BANK_REACH` i `--reach`, kao i `WIDE` i CSS upit, moraju ostati isti (`auth-style.test.mjs`). Voda se pomjera samo kao odgovor na radnju. Video (Helifilm, uz dozvolu) pravi `web/scripts/build-auth-video.mjs`; kredit ostaje vidljiv, a original nije u repou.
- Postavke (`app/settings/`): bez fotografije (nema kurirane slike za taj ekran). Naslov stoji lijevo (sticky), forma desno; polja su pill kao na prijavi, email je samo za čitanje (isprekidan pill), a odabrano interesovanje se puni žadom slijeva kao Tok dugmad.
- Putovanja (`app/trips/`): bez hero fotografije. Red u listi i zaglavlje putovanja nose plitki luk sa fotografijom prve destinacije (obris BiH kad je nema) i vidljiv kredit (`components/trips/trip-arch.tsx`). Forma je `components/trips/trip-form.tsx` u nativnom `<dialog>` (`trip-dialog.tsx`), ista za kreiranje, izmjenu, "Dodaj u plan", "Dodaj u dan" (`components/trips/add-to-plan.tsx`, `add-to-day.tsx`), "Upiši u budžet" (`destinations/[slug]/add-stay-cost.tsx`) i novo putovanje sa Pregleda; izbor putovanja im je zajednički (`components/trips/trip-chooser.tsx`). Izmjena postojećeg putovanja je `trip-edit-dialog.tsx`, a poruka sa "Poništi" pri dnu ekrana `notices.tsx`, i u itinereru i na Pregledu. Pravila datuma, grupisanja i forme su u `app/lib/trips.ts`. Greške sa API-ja se prikazuju po statusu i `code` (`tripProblem`), ne porukom servera.
- Stranica destinacije (`app/destinations/[slug]/`): fotografija nije u luku, nego se na skrol zatvara u leću na stvarnoj lokaciji na obrisu BiH (geometrija u `arrival-geometry.ts`). Mjesta su na mapi u samoj stranici (`places-map-preview.tsx`, kooperativni gestovi da skrol stranice ne zumira mapu), a kompas (`places-compass-dial.tsx`) je ruža vjetrova u uglu mape: sjever gore, svako mjesto po stvarnom smjeru i udaljenosti, i ono van prikaza mape. Hover se dijeli između kompasa, mape i izdvojenih mjesta; klik otvara explorer preko cijele stranice. Mapa na stranici učitava Mapbox tek kad se približi ekranu. Explorer učitava svoju mapu najviše jednom po posjeti. Raspored sekcije mjesta ide po linijama grida, bez `grid-area`.
- "Gdje odsjesti" (`destinations/[slug]/stays-section.tsx`): svaki objekat je red sa trakom od najniže do najviše cijene, a sve trake dijele jednu
  logaritamsku skalu (pravila u `lib/accommodations.ts`). Granica cijene je ručica na samoj skali, a njena linija ide kroz sve redove; zato `.axis` i
  `.row` moraju imati iste kolone (`stays-style.test.mjs`). Ista tabla (`stay-board.tsx`) stoji i u panelu mape, pa joj raspored prati vlastitu širinu
  (container query), a filteri su zajednički (`stays-context.tsx`). Mapa smještaja je prekidač "Mjesta / Smještaj" u exploreru, ne nova mapa. Broj
  objekata i najniža cijena dolaze uz destinaciju, a lista se učitava kad se sekcija približi ekranu.
- Mapa destinacije je noćni Mapbox Standard u Tok paleti, a satelit je na zahtjev. Oporavak od 429 i grešaka tokena je u `map-recovery.ts`: satelit tiho pada na noćnu mapu, a prekidač odbrojava. Nema bannera.
- Itinerer (`app/trips/[id]/`): od 960 px zaglavlje i dani stoje lijevo, a mapa dana desno; na uspravnom tabletu mapa je usidrena pri dnu, a na telefonu se otvara dugmetom "Mapa" preko cijelog ekrana. Pribadače nose iste brojeve i boju kao lista (žad), a ono što se gleda je krečnjak i u listi i na mapi. Upozorenje uz rutu, Mapbox logo i izvori ostaju vidljivi. Dan sa datumom ispod naslova ima traku neba od 04:00 do 24:00 (`day-light.tsx`): stavke stoje u njoj, vremena izlaska i zalaska ispod nje, a "sada" samo danas. Dnevne boje neba stoje samo u toj traci i ispod mosta na Pregledu (`/dashboard`).
- Budžet (`app/trips/[id]/budget/`, pregled u `app/budget/`): glavni prikaz je vodostaj pod mostom (`components/budget/bridge-gauge.tsx`, geometrija u `lib/bridge-gauge.ts`). Tjeme luka je plan, voda je potrošeno; bez plana je luk isprekidan i suh, a preko plana voda pređe kamen. Voda miruje i pri učitavanju, a pomjeri se samo kad se iznos promijeni. Tik ispod i tik iznad plana crtež se drži malo dalje od tjemena, da se vidi na kojoj je strani, a tačan broj nosi tekst. Crtež je `aria-hidden`. Trake kategorija su jedne boje (žad), uz naziv, postotak i iznos.
- Pregled (`app/dashboard/`): putovanje je most (`components/trips/day-bridge.tsx`, geometrija u `lib/day-bridge.ts`). Luk je dan, prozor u stubu je noć, voda je novac, a žad svjetlo je putnik. Crtež je `aria-hidden`, a tačan broj i radnja uvijek stoje i kao tekst. Ispod mosta su nebo izabranog dana (`day-scene.tsx`, boje u `lib/day-sky.ts`), tri luka sa onim što fali i sačuvana mjesta. Fotografija se završava iznad mosta: voda je nikad ne dodirne. Gdje za kredit nema mjesta, umjesto male fotografije stoji obris BiH sa tačkom (`components/bih-locator.tsx`). Karte su SVG (`places-map.tsx`, natpisi u `lib/map-labels.ts`), bez Mapboxa.
- Commons slike se traže samo u standardnim širinama (120, 250, 330, 500, 960, 1280, 1920, 3840) kroz `web/app/lib/commons-image.ts`. Nestandardne širine Wikimedia ograničava (429). Unsplash slike destinacija (`images.unsplash.com`) idu kroz isti `photoThumbnail`/`photoLoader` sa parametrom `w` u istim koracima.
- Kad se od fotografije vidi samo traka, `#xywh=percent:0,50,100,30` na kraju `image.url` kurirane destinacije kaže koji dio mora ostati vidljiv (most, minaret). Čita ga `photoFocus()`, a fragment ne odlazi na server. Bez njega je to horizont, malo iznad sredine.
- Kurirana fotografija destinacije ima alt tekst na oba jezika i link licence (`licenseUrl`); kredit tada ima dva linka (autor → izvor, licenca → tekst licence) kroz `components/tok/photo-credit.tsx`. Mostar: Kenneth Sonntag, Unsplash (`XVv47YyUBXM`).

Ostali ekrani će se prebacivati na novi stil postepeno; dok se to ne desi, ne
miješati stari krem/zeleni stil sa novim unutar istog ekrana.

**Lokalizacija:** aplikacija je dvojezična (BS/EN). Svi korisnički tekstovi idu
kroz i18n rječnik, ne hardkodirani u komponentama. Uvezeni opisi se prikazuju na
jeziku korisnika kad postoje, uz fallback. Chrome i Edge nemaju bosanska pravila za `Intl`, a Node ih ima, pa se to u testovima
ne vidi: nabrajanje ide kroz `joinNames()`, nazivi mjeseci iz rječnika, a brojevi kroz `numberFormat()` (`Intl.ListFormat("bs")` izgubi "i",
`Intl.DateTimeFormat("bs")` piše "M12", a `Intl.NumberFormat("bs")` "1,250.50").
