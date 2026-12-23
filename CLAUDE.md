@AGENTS.md

# Claude Code — dodatna pravila

`AGENTS.md` (uvezen iznad) je izvor istine za projekat. Ovdje su samo pravila
specifična za Claude Code. Kad se nešto mijenja u arhitekturi ili konvencijama,
mijenja se `AGENTS.md`, ne ovaj fajl, da Codex i Claude ne bi imali različita pravila.

## Komunikacija

- Odgovori korisniku idu na bosanskom. Kod, komentari u kodu, nazivi testova i
  commit poruke su na engleskom (kao postojeći kod). Korisnički tekstovi idu kroz
  i18n rječnik (`web/app/lib/i18n.ts`) na BS i EN.
- Pretpostavke se navode eksplicitno (u odgovoru, komentaru ili commit poruci),
  a ne nagađaju tiho.

## Okruženje (Windows)

- Shell je PowerShell 7; Git Bash je dostupan za POSIX skripte.
- Node se instalira preko `fnm` i nije na PATH-u nove PowerShell sesije. Prije
  `npm`/`npx` u istoj komandi pokrenuti:
  `fnm env --shell power-shell | Out-String | Invoke-Expression; fnm use default`
- Docker Desktop pokreće PostGIS (`docker compose up -d`, port `55432`).
- Browser provjere nisu moguće (vidi vrh `AGENTS.md`). Ne pokušavati Playwright
  MCP ni Chrome; vizuelne izmjene se opisuju i prepuštaju korisniku da ih pogleda.

## Korištenje Serena MCP-a

Serena (`plugin:serena:serena`) daje semantički pristup kodu kroz language servere
za C# i TypeScript. Koristi se selektivno: kad semantika daje stvarnu prednost nad
ugrađenim alatima, ne za svaki zadatak.

**Pokretanje (jednom po sesiji, prije prvog Serena poziva)**

1. `initial_instructions` daje Serena session id.
2. `activate_project` sa `travel-planner-bih`, uz taj session id.
3. Odgovor treba prikazati `Active language servers: csharp, typescript`. Ako jezik
   nedostaje, provjeriti `.serena/project.yml` (`language_servers`).
- Nakon reconnecta MCP servera (`/mcp`) session id je nov, pa se oba koraka ponavljaju.
- Serena ne čita ponovo `.serena/project.yml` pri aktivaciji. Izmjena tog fajla traži
  reconnect.
- Onboarding se ne radi i Serena memorije se ne koriste. Izvor istine su `AGENTS.md`,
  ovaj fajl i Claude memorija, da ne bi postojala dva skupa pravila.

**Kada Serena**

- Prije promjene potpisa, vidljivosti ili settera: `lsp.find_referencing_symbols` nalazi
  sve upotrebe, uključujući testove. Primjer: `new Trip { ... }` u `PlacesIntegrationTests`.
- Preimenovanje i brisanje simbola: `lsp.rename_symbol` i `lsp.safe_delete_symbol`, ne
  ručno traženje i zamjena.
- Implementacije interfejsa (`I*Provider`, `I*Repository`): `lsp.find_implementations`.
- Pregled velikog fajla: `lsp.get_symbols_overview`, pa tijelo samo potrebnog simbola,
  umjesto čitanja cijelog fajla (npr. `ApplicationDbContext`, veće komponente).
- Zamjena cijele metode ili klase: `edit.replace_symbol_body`.
- Brza provjera nakon izmjene C#/TS fajla: `lsp.get_diagnostics_for_file`. Ona ne
  zamjenjuje build, testove ni `npm run typecheck`.

**Kada ugrađeni alati**

- Kratki fajlovi koji se ionako čitaju cijeli, i izmjena nekoliko redova unutar metode
  (Read/Edit).
- CSS Modules, JSON (`SeedData/`), markdown i i18n rječnik. `i18n.ts` je jedan veliki
  objekat, pa se u njemu traži Grepom.
- EF migracije (generiše ih `dotnet ef`, ne uređuju se simbolički).
- Build, testovi, git i ostale komande idu kroz PowerShell/Bash, ne kroz `s.shell`.

Brojevi linija u Serena rezultatima počinju od 0.

## Način rada

- Prije nove funkcionalnosti: kratak plan, pa test koji pada (TDD), pa kod.
  Za veće cjeline koristiti skillove `superpowers:brainstorming`,
  `superpowers:writing-plans` i `superpowers:test-driven-development`.
- Prije tvrdnje "gotovo": pokrenuti provjere iz `AGENTS.md` ("Komande i provjera")
  za dio koda koji je mijenjan i navesti rezultat. Ne tvrditi da nešto radi bez toga.
- Za API biblioteka (Next 16, motion, mapbox-gl, EF Core, ASP.NET) koristiti
  Context7 ili `web/node_modules/next/dist/docs/`, ne pamćenje.
- UI rad: `frontend-design` skill uz dizajn sistem "Tok" iz `AGENTS.md`.
  Za animacije pročitati `web/.agents/skills/motion/SKILL.md` (motion skill je
  postavljen za Codex, pa ga Claude ne učitava sam).
- Kad se radi u `web/`, Claude učitava i `web/CLAUDE.md` → `web/AGENTS.md`
  (pravila za Next 16).

## Git

- Ne commitovati i ne pushati bez izričitog zahtjeva. Rad ide na granu
  (`feature/...`, `redesign/...`, `fix/...`) i kroz pull request na `main`.
- Commit poruka opisuje stvarnu izmjenu (npr. "Rate-limit auth endpoints"), ne
  generički "Refactor code structure..." kao u ranijim commitovima.
- Lokalni tragovi alata se ne commituju (`.superpowers/sdd/` logovi,
  `.github/modernize/`).

## Materijali van repoa

`../Materijali za travel-planner-bih/` sadrži originalnu specifikaciju
(`Travel_Planner_BiH.docx`), `frontend.md` (brief za dizajn), fotografije i
screenshotove. Specifikacija je istorijska polazna tačka; gdje se razilazi sa
`AGENTS.md`, važi `AGENTS.md`. U tom folderu je i fajl sa Mapbox tokenom: ne
otvarati ga i ne kopirati token u repo, logove ili odgovore.
