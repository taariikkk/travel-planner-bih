# Pregled i dijeljenje

Dio pravila iz `AGENTS.md`, sa istom težinom. Izdvojeno da se ne učitava u svaku sesiju.

## Pregled (dashboard)

- **Dizajn** je u `docs/superpowers/specs/2026-12-26-dashboard-share-design.md`. API i ekran su gotovi, kao i
  dijeljenje (sekcija "Dijeljenje").
- **`GET /api/dashboard`** (`DashboardService`) samo slaže ono što već odgovaraju budžeti, putovanja i sačuvana mjesta, pa nema svoj
  repozitorij ni pravila o novcu. Pokazuje putovanje u toku, pa najbliže nadolazeće, pa zadnje mijenjano bez datuma. To pravilo i
  `groupTrips` u `web/app/lib/trips.ts` moraju ostati isti. Putovanje obrisano dok se odgovor slaže zamijeni sljedeće.
- **"Danas" je datum u Sarajevu** (`LocalDates`), bez obzira na zonu korisnika.
- **Sačuvano mjesto** nosi i `destination`: najbližu destinaciju kojoj pripada (PostGIS), a zapis sa `IsDestination = false` samo kad druge
  nema. Sačuvana destinacija opisuje samu sebe. Sve čita jedan upit (`SavedPlaceRepository.ListForUserAsync`).
- **Stanje stranice** drži `createOverview` (`web/app/lib/overview-store.ts`): odgovor servera, otvoreno putovanje i izabran dan. Kasni
  odgovori se odbacuju, a poslije svake izmjene se prikaže odgovor servera i pregled tiho pročita ponovo. Isto se desi po povratku u tab i
  kad se u Sarajevu promijeni datum. Klijent ne sabira novac. Izabrano putovanje se ne pamti između posjeta.
- **Pravila** (pozdrav, rok, šta još fali, sljedeća stavka, izdvojena sačuvana destinacija) su u `lib/dashboard.ts`. Na putu se broje samo
  preostali dani i noći. Zadnja noć se ne računa.
- **Nijedan sat se ne izmišlja.** Stavka bez fiksnog vremena dobija procijenjen sat samo za položaj sunca, a on se nigdje ne ispisuje. Zato
  je i "Sljedeće u…" prva stavka sa fiksnim vremenom, pa i kad nema mjesto (tada nema dugmeta "Navigacija").
- **Scene uz skrol** (nebo dana, fotografija kroz luk) idu kroz `use-scene.ts` i crtaju mimo React stanja. Ekran drže samo uz
  `HELD_QUERY` (kretanje dozvoljeno i visina od 560 px), a isti upit mora stajati i u CSS-u. Njihovi roditelji smiju imati samo
  `overflow: clip`, jer `hidden` ugasi `position: sticky` (`dashboard-style.test.mjs`).
- **Pretraga sa kalendarom** (`trip-search.tsx`, `components/trips/range-calendar.tsx`, pravila u `lib/calendar.ts`): upit na server ide
  kroz `useDestinationSearch`, isto kao u formi putovanja. "Novo putovanje" samo otvara popunjen `TripForm` (`draftFromSearch`), pa vodi na
  `/trips/{id}`. Dok je bilo koje putovanje u toku, polje stoji ispod plana dana, a ne pomjera se dok ga korisnik koristi.
- **Sačuvana mjesta**: prijedlozi za prazan dan su do tri mjesta do 60 km zračne linije kojih nema u planu (`suggestionsFor` u
  `lib/itinerary.ts`). Prva stavka praznog dana prvo dovede most na ekran, pa kamen poleti na luk (`keystone-flight.ts`), i tek onda se
  luk sazida. Uklanjanje čeka server, a "Poništi" ponovo sačuva mjesto, pa se ono vrati kao najnovije.

## Dijeljenje

- **Token je cijela dozvola** (`ShareLink`, 22 znaka base64url, 128 bita). Ne loguje se, odgovori su `no-store`, a stranica je `noindex` i
  `no-referrer`. Neispravan, nepoznat i isključen token dobijaju isti 404. Nivo logovanja za `Microsoft.AspNetCore` zato ostaje `Warning`:
  `Information` ispisuje putanje, pa i token (`ShareEndpointsTests`).
- **Jedan link po putovanju i dozvoli.** `PUT /api/trips/{id}/share` vraća postojeći ili pravi novi, i kad stignu dva zahtjeva odjednom.
  `DELETE` ga gasi zauvijek, a novi ima drugi token. Baza poznaje i dozvolu `edit`, ali se izdaje samo `read`.
- **`SharedTripResponse` je zaseban DTO**, složen polje po polje u `TripPresentation.ToShared`: bez id-eva, napomena, načina puta, budžeta i
  vlasnika. Novo polje putovanja se tu ne pojavi samo; dodaje se tek ako ga smije vidjeti bilo ko, i tada se dopuni i spisak u dijalogu.
- **Dijalog** (`components/trips/share-dialog.tsx`) ne pravi link pri otvaranju, nego tek na "Napravi link". Kad gašenje ostane bez
  odgovora, ne tvrdi da je link ugašen, a na "Zadrži link" ga ponovo pročita.
- **`/share/[token]`** (`shared-trip.tsx`, pravila u `lib/shared-trip.ts`): podatke traži pregledač, da limit `shared-trip` (60/min po IP-u)
  važi po posjetiocu. `sharedTripView` od odgovora napravi putovanje istog oblika kao vlastito, pa važe ista pravila za most, dane i
  fotografiju. Most je bez vode i bez putnika, i nijedan dan nije "prošao" (`bridgeDays(trip, null)`).
- **Scena putovanja** (fotografija, naziv, most) je zajednička sa Pregledom: `components/trips/trip-stage.tsx`. `DayBridge` sa `panelId` ima
  dane kao tabove, a bez njega su to dugmad koja vode do dana na stranici.
