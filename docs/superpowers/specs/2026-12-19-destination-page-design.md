# Stranica destinacije: dizajn

> Izvor: odobreni plan `docs/superpowers/plans/2026-12-19-destination-page-redesign.md` (sekcije "Kontekst" i "Dizajn"). Gdje se razilazi sa `AGENTS.md`, važi `AGENTS.md`.

## Kontekst

Stranica `/destinations/[slug]` je posljednji veliki ekran u starom krem/zelenom stilu. Korisnik traži sljedeće:

- Fotografija destinacije više ne smije biti u luku.
- Činjenice (stanovnici, visina, regija) trebaju prirodno mjesto.
- Prognoza ide iza ikonice koja otvara detalje.
- Opis treba ljepše izgledati.
- "Istraži mjesta" je najvažniji dio i treba mnogo bolje izgledati, posebno popup s detaljima i mapa.
- Animacije i tranzicije koje ne djeluju generički.
- Banner "Satellite imagery is currently unavailable…" ne smije se pojavljivati.
- **Lokacija se piše "Bosna i Hercegovina, {entitet}".** Korisnik je ovo naglasio kao vrlo bitno.
- Dozvoljeno je predložiti i uraditi korisne dodatke.

Odluke iz upitnika:

1. **Vrh stranice: leća na mapi BiH.** Fotografija preko cijelog ekrana se na skrol zatvara u malu leću tačno na lokaciji destinacije na obrisu BiH. Oko leće su visina, broj stanovnika i isprekidana linija do Sarajeva s udaljenošću. Bez fotografije, vrh stranice je sama mapa.
2. **Mjesta: kompas, pa mapa na klik.** Kompas "oko centra" prikazuje stvarni smjer i udaljenost svakog mjesta, s prstenovima, legendom kategorija i izdvojenim mjestima. Klik otvara explorer preko cijelog ekrana: mapa, pretraga, filteri i detalji u bočnom panelu. Mapbox se učitava tek tada.
3. **Mapa: noćna, s dugmetom Satelit.** Podrazumijevana je tamna Mapbox Standard mapa u Tok paleti, a satelit je na zahtjev. Kad satelit nije dostupan, prekidač to tiho kaže s odbrojavanjem, bez bannera.
4. **Dodatak: destinacije u blizini.** Prikazuju se 4 najbliže destinacije (PostGIS), preko novog javnog endpointa s rate limitom i testovima. Izlazak/zalazak sunca, vrijeme hoda i dijeljenje nisu odabrani.

**Goal:** Stranica destinacije u Tok noćnom stilu. Ima jedan kinematski trenutak (leća) i kartografski jezik kroz cijelu stranicu (leća, kompas, linija rute). Mapa je pouzdana i bez bannera, a lokacija je uvijek "Bosna i Hercegovina, entitet".

## Dizajn

**Tok stranice:** Dolazak (leća) → O mjestu → Mjesta (kompas + explorer) → Sljedeća stanica (u blizini) → Kraj → footer.

**Dolazak.** Na učitavanju se vidi fotografija preko cijelog ekrana i tekst dole lijevo:
- link "Sve destinacije";
- red lokacije "Bosna i Hercegovina, Federacija BiH";
- ogromno Fraunces ime s otkrivanjem kroz masku reda;
- chip tipa.

Dole desno su pill prognoze, Sačuvaj i kredit fotografije. Na skrol se fotografija zaokruži, smanji i "uplovi" u leću na stvarnoj lokaciji. Iza nje izranja obris BiH s rijekama. Na kraju se crta isprekidana linija do Sarajeva s udaljenošću, a uz leću iskoče visina i broj stanovnika.

```
┌───────────────────────────────────────────────────────────────┐
│ [navbar ostrvo]               ╭──── obris BiH ─────╮          │
│                              ╱  Una    ~Sava~       ╲         │
│  Mostar                     │          · Sarajevo    │        │
│  Bosna i Hercegovina,       │        ╱ 92 km od Sarajeva…     │
│  Federacija BiH             │   (◉)─╯    leća 88 px  │        │
│                             │    ├ 60 m nad morem    │        │
│                              ╲   └ 105.797 stanovnika╱        │
│ [☀ 24° Pretežno vedro] [♡ Sačuvaj]        Foto: autor, CC BY │
└───────────────────────────────────────────────────────────────┘
```

**Explorer (desktop).** Mapa je preko cijelog ekrana. Lijevo pluta stakleni panel od 400–440 px. Gore desno je prekidač "Mapa | Satelit", a desno kontrole mape.

```
┌───────────────────────────────────────────────────────────────┐
│ ╭ panel ───────────────╮                       [Mapa|Satelit] │
│ │ Mjesta          [×]  │        ·  ·  ●                   [+] │
│ │ Mostar               │     ·   (◉)   ·                  [−] │
│ │ (⌕ Traži …        )  │   ·   ·    ●                     [⤢] │
│ │ [Sva 34][Restorani]… │                                  [◎] │
│ │ 34 mjesta  Najbliže|A–Ž                                     │
│ │ ○ Kafana X     250 m │                                      │
│ ╰──────────────────────╯                       © Mapbox © OSM │
└───────────────────────────────────────────────────────────────┘
```

**Ključni tekstovi (BS / EN).** Executor ne izmišlja formulacije.

| Smisao | BS | EN |
|---|---|---|
| Povratak | Sve destinacije | All destinations |
| Visina | {n} m nad morem | {n} m above sea level |
| Stanovnici | {n} stanovnik / stanovnika (`pluralBs`) | {n} resident / residents |
| Udaljenost | {n} km od Sarajeva zračnom linijom | {n} km from Sarajevo as the crow flies |
| Priča | O mjestu · Pročitaj cijeli opis / Prikaži manje · Kada doći · Koliko ostati | About the place · Read the full description / Show less · When to go · How long to stay |
| Prazan opis | Opis za ovu destinaciju još nije dostupan. | A description for this destination isn't available yet. |
| Kompas | Mjesta u krugu od {r} | Places within {r} |
| Kompas, objašnjenje | Svaka tačka je mjesto iz OpenStreetMapa, postavljeno po stvarnom smjeru i udaljenosti od centra. | Each dot is a place from OpenStreetMap, set by its real direction and distance from the centre. |
| Kompas, akcije | Sva mjesta · Otvori mapu mjesta | All places · Open the places map |
| Kompas, stanja | Za ovu destinaciju još nemamo mjesta u blizini. · Mjesta se trenutno ne mogu učitati. · Pokušaj ponovo | We don't have nearby places for this destination yet. · Places can't be loaded right now. · Try again |
| Prognoza | Otvori prognozu za 7 dana (aria) · Narednih 7 dana · Prosjek za {mjesec}: {t} °C ({period}) · Prognoza trenutno nije dostupna · Prikazujemo posljednju prognozu od {vrijeme}. · Padavine · Količina · Vjetar | Open the 7-day forecast · The next 7 days · {Month} average: {t} °C ({period}) · Forecast unavailable right now · Showing the last forecast from {time}. · Chance of rain · Amount · Wind |
| Explorer | Mjesta · Traži po imenu, adresi ili kuhinji · Najbliže · A–Ž · Sva mjesta · {d} od centra · Upute · Sačuvaj / Sačuvano · Kopiraj adresu / Adresa je kopirana · Prikaži mapu / Prikaži listu · Detalji · Zatvori · Nema mjesta za „{q}“. · Očisti pretragu | Places · Search by name, address or cuisine · Nearest · A–Z · All places · {d} from the centre · Directions · Save / Saved · Copy address / Address copied · Show map / Show list · Details · Close · No places match "{q}". · Clear search |
| Izvor mjesta | Izvor: OpenStreetMap · Urednički unos · provjereno {datum} | Source: OpenStreetMap · Editorial entry · verified {date} |
| Mapa | Mapa / Satelit · Satelit ponovo za {m:ss} · Mapa je trenutno zauzeta. Pokušaj ponovo za {m:ss}. · Mapa trenutno nije dostupna. Lista mjesta radi normalno. · Mapa se ne učitava. · Uvećaj · Umanji · Prikaži sva mjesta · Vrati na centar | Map / Satellite · Satellite again in {m:ss} · The map is busy right now. Try again in {m:ss}. · The map isn't available right now. The list of places still works. · The map isn't loading. · Zoom in · Zoom out · Show all places · Back to centre |
| U blizini | Sljedeća stanica · Najbliže destinacije, mjereno zračnom linijom. · Destinacije u blizini se trenutno ne mogu učitati. | Next stop · The closest destinations, measured as the crow flies. · Nearby destinations can't be loaded right now. |
| Kraj | Sačuvaj ovu destinaciju za svoj put. · Planer putovanja po danima stiže uskoro. · Dodaj u plan (uskoro) · Smještaj za ovu destinaciju dodajemo uskoro. · Nazad na Istraži | Save this destination for your trip. · The day-by-day trip planner is coming soon. · Add to plan (soon) · Accommodation for this destination is coming soon. · Back to Explore |
| Nije pronađeno | Ova destinacija ne postoji ili je uklonjena. · Pogledaj sve destinacije | This destination doesn't exist or was removed. · See all destinations |
