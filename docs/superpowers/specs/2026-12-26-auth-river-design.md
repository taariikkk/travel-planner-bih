# Prijava i registracija: rijeka između obala

Datum: 2026-12-26. Zamjenjuje ekran sa Starim mostom u luku.

## Zašto

Korisnik je stari ekran ocijenio kao ružan, prejednostavan i nekreativan. Tražio je video
`Bosna_i_Hercegovina_helifilm.mp4` na stranici, polja i dugmad sa interakcijom i animacijom, i ekran bez navbara.

## Cilj i granice

- Video je glavni element, a forma ostaje mirna i čitljiva.
- Nakon učitavanja se ništa ne pomjera samo osim videa; sve ostalo odgovara na radnju korisnika.
- API, sesija i `returnTo` se ne mijenjaju. "Zaboravljena lozinka" i prijava preko drugih servisa nisu dio ovoga.

## Razmotreni pravci

| Pravac | Zašto da | Zašto ne |
|---|---|---|
| **Rijeka između obala (izabrano)** | Uspravan video stoji u uspravnom prostoru, skoro 1:1; prelaz između formi ima smisao | Najviše koda |
| Video preko cijelog ekrana | Najviše atmosfere | 720 px razvučeno 2-3 puta, brzi rezovi trepere iza polja |
| Video u obrisu BiH | Veza sa početnom | Najmanje vidljivog videa, sličan efekat već postoji |

## Kako radi

- `/login` i `/register` dijele `app/(auth)/layout.tsx`. Scena čita rutu, pa video teče i dok se ruta mijenja.
- Obje forme stoje u istom polju mreže, svaka na svojoj obali. Rijeka pri prelazu pređe preko stare i otkrije novu, pa se
  forme ne pomjeraju. Forma koja odlazi je `inert`, a email i ime ostaju. Lozinka se ne prenosi.
- Obala je `clip-path: path()` iz `lib/river-bank.ts`. Okvir rijeke je širi od vode za `BANK_REACH` sa svake strane, a daleka
  obala je iza ruba ekrana. Pomjeranje strana ide kroz `transform`; putanja se računa samo dok se val mijenja.
- Do 959 px rijeka je pojas na vrhu sa valovitom donjom obalom i ne prelazi ekran.
- Pravila forme (`lib/auth-form.ts`) prate `AuthService.cs`. Odgovor servera se prikazuje po statusu, na jeziku aplikacije.

## Video

`web/scripts/build-auth-video.mjs` iz originala pravi `public/auth-bih-helifilm.mp4` i `.jpg`: izrezani titlovi, bez zvuka i
završne špice, ublažene boje. Helifilm logo ostaje u kadru na širokom ekranu, a kredit "Video: Helifilm" stoji uvijek.
Korisnik je 2026-12-26 potvrdio da ima dozvolu Helifilma. Original nije u repou (`web/public/videos/` je u `.gitignore`).

## Pristupačnost

Dugme za pauzu; uz reduced motion ili štednju podataka samo fotografija i mirna obala; fokus poslije prelaza ide na naslov,
a poslije neispravnog slanja na prvo pogrešno polje.
