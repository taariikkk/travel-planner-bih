# Itinerar dan-po-dan: uređivanje dana (PR 2)

**Spec:** `docs/superpowers/specs/2026-12-23-itinerary-design.md` (ekran, pravila, API, "Naredni PR-ovi").
Grana `feature/itinerary-editor`. Radi se u jednoj sesiji, test prvo za svaku logiku.

**Cilj:** na `/trips/[id]` korisnik dodaje mjesta i slobodne stavke, uređuje ih, premješta i briše, na
mobitelu, tabletu i desktopu, mišem, prstom i tastaturom.

**Arhitektura:** ekran nikad ne mijenja putovanje direktno. Svaka izmjena ide u red (`itinerary-sync.ts`),
odmah se vidi na ekranu, a na server ide jedna po jedna. Prikaz je zadnje stanje sa servera plus izmjene
koje čekaju, pa greška sama vraća prethodno stanje.

## Odluke korisnika (2026-12-24)

- Nema primjedbi na dorađeni prototip.
- Filter "Sačuvana" prikazuje sva sačuvana mjesta: `GET /api/saved-places` uz `placeId` vraća i mjesto.

## Fajlovi

| Fajl | Uloga |
|---|---|
| `web/app/lib/itinerary.ts` | Pravila bez Reacta: limiti, raspored tokom prevlačenja, trajanja, birač |
| `web/app/lib/itinerary-sync.ts` | Red izmjena, optimistični prikaz, "Poništi", ponovno učitavanje |
| `web/app/trips/[id]/place-source.ts` | Mjesta destinacije, uz uvoz kad ih baza još nema |
| `web/app/trips/[id]/itinerary*.tsx` i `.module.css` | Traka dana, dan, stavka, meni, uređivanje, poruka |
| `web/app/trips/[id]/place-picker.tsx` i `.module.css` | Birač mjesta |

## Koraci

- [x] **1. API: sačuvano mjesto sa podacima.** Test: `List_describes_saved_places` (endpoint) i
  `List_loads_the_saved_place` (PostGIS). `SavedPlaceResponse` dobija `TripPlaceResponse? Place`, samo u listi.
- [x] **2. Tipovi i greške.** `ItineraryItem` prati API; `tripProblem` poznaje `item-limit`,
  `stale-itinerary` (409), `day-not-found`, `item-not-found`, `place-not-found` (404).
- [x] **3. Pravila (`itinerary.ts`).** Raspored tokom prevlačenja (`layoutOf`, `reorderDay`, `syncLayout`,
  `moveBetween`), `insertPosition` za više dodavanja zaredom, `stepDuration`, `defaultDuration`, `formatClock`,
  `formatDuration`, `plannedDays`, `distanceBetween`.
- [x] **4. Red izmjena (`itinerary-sync.ts`).**
  - `change` prikazuje odmah i šalje redom; `edit` skuplja kucanje i šalje jedan `PUT` poslije 700 ms ili na `release`.
  - Stavka zadržava isti id na ekranu i kad joj server dodijeli drugi (dodavanje, vraćena stavka).
  - Greška skida samo tu izmjenu i one koje bez nje nemaju smisla.
  - `stale-itinerary`, `day-not-found` i `item-not-found` prazne red i ponovo učitaju putovanje.
  - "Poništi" važi do sljedeće izmjene i nosi svoj id, pa poruka koja se gasi ne može vratiti pogrešno stanje.
- [x] **5. Ekran.** Dani, stavke, meni, uređivanje, prevlačenje (`Reorder.Board`), poruka sa "Poništi", traka dana.
- [x] **6. Birač.** Destinacije putovanja, sačuvana, druga destinacija, vrste, pretraga, slobodna stavka.
- [x] **7. Zaglavlje na mobitelu:** luk od 116 px desno od naslova, kredit u svom redu.
- [x] **8. Dokumentacija i provjere:** `ROADMAP.md`, `AGENTS.md`; lint, typecheck, testovi, build, API testovi.

## Na šta posebno paziti

- Dva brza dodavanja ili "Poništi" dok zahtjev još traje: ništa se ne gubi i ne duplira.
- Kucanje napomene dok stigne odgovor servera: tekst u polju se ne smije skratiti (server briše razmake s kraja).
- `PUT` mijenja cijelu stavku, pa način puta mora ostati i kad ga ovaj ekran ne prikazuje.
- Probni pregled sa mobitela ide preko `http://192.168…`, gdje `crypto.randomUUID` ne postoji.
- Putovanje bez destinacija i destinacija bez uvezenih mjesta ne smiju ostaviti prazan birač.

## Pretpostavke

- Mapa, ruta i raspored su PR 3, pa meni nema "Pokaži na mapi", dionice nemaju izbor pješke/autom, a dan ne
  piše kad je gotov. Do tada desktop ima dane lijevo i listu desno.
- Kafić traje 30 min (spec ga ne navodi), galerija i zoološki vrt 60 min.
- Udaljenost u biraču je zračna linija od zadnjeg mjesta prije pozicije dodavanja, računa se u browseru i
  služi samo za redoslijed i prikaz.
- Uvoz mjesta (`places/refresh`) birač traži samo kad destinacija nema nijedno mjesto.
