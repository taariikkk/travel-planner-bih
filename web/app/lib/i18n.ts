export type Language = "bs" | "en";
export const LANGUAGE_COOKIE = "travelPlanner.language";
export const getLanguage = (value: string | undefined): Language => value === "en" ? "en" : "bs";

const tagTranslations: Record<string, Record<Language, string>> = {
  historija: { bs: "Historija", en: "History" }, kultura: { bs: "Kultura", en: "Culture" }, priroda: { bs: "Priroda", en: "Nature" }, planina: { bs: "Planina", en: "Mountain" }, avantura: { bs: "Avantura", en: "Adventure" }, hrana: { bs: "Hrana", en: "Food" }, vino: { bs: "Vino", en: "Wine" }, rijeka: { bs: "Rijeka", en: "River" }, grad: { bs: "Grad", en: "City" }, selo: { bs: "Selo", en: "Village" }, jezero: { bs: "Jezero", en: "Lake" }, ostalo: { bs: "Ostalo", en: "Other" }, more: { bs: "More", en: "Sea" }, porodica: { bs: "Porodica", en: "Family" }, wellness: { bs: "Wellness", en: "Wellness" }, zima: { bs: "Zima", en: "Winter" },
};
export function formatTagLabel(tag: string, language: Language) { const label = tagTranslations[tag.toLocaleLowerCase("bs")]?.[language] ?? tag; return `${label.charAt(0).toLocaleLowerCase(language)}${label.slice(1)}`; }
export function formatTag(tag: string, language: Language) { const label = formatTagLabel(tag, language); return `#${label.charAt(0).toLocaleUpperCase(language)}${label.slice(1)}`; }
export function formatDestinationType(type: string, language: Language) { const label = tagTranslations[type.toLocaleLowerCase("bs")]?.[language] ?? type; return `${label.charAt(0).toLocaleUpperCase(language)}${label.slice(1)}`; }

/** A destination's region is its BiH entity; the API stores the Bosnian name (Wikidata:Regions in appsettings.json). */
const regionTranslations: Record<string, Record<Language, string>> = {
  "federacija bih": { bs: "Federacija BiH", en: "Federation of BiH" },
  "republika srpska": { bs: "Republika Srpska", en: "Republika Srpska" },
  "brčko distrikt": { bs: "Brčko distrikt", en: "Brčko District" },
};
export function formatRegion(region: string, language: Language) { return regionTranslations[region.toLocaleLowerCase("bs")]?.[language] ?? region; }

const countryNames = new Set(["bosna i hercegovina", "bih", "bosnia and herzegovina"]);
/** A destination's location as shown in the UI: "Bosna i Hercegovina, {entity}". The country is never repeated or dropped. */
export function formatLocation(region: string | null | undefined, language: Language): string {
  const country = text[language].destination.country;
  const trimmed = region?.trim() ?? "";
  if (!trimmed || countryNames.has(trimmed.toLocaleLowerCase("bs"))) return country;
  return `${country}, ${formatRegion(trimmed, language)}`;
}

/** What a curated daily budget leaves out (the API sends these keys). */
const budgetExclusions: Record<Language, Record<string, string>> = {
  bs: { accommodation: "smještaj", transport: "prijevoz", activities: "ture" },
  en: { accommodation: "accommodation", transport: "transport", activities: "tours" },
};

const monthNames: Record<Language, readonly string[]> = {
  bs: ["januar", "februar", "mart", "april", "maj", "jun", "jul", "august", "septembar", "oktobar", "novembar", "decembar"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

const weekdayNames: Record<Language, readonly string[]> = {
  bs: ["ned", "pon", "uto", "sri", "čet", "pet", "sub"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

/** Splits a "YYYY-MM-DD" date; the weekday is read in UTC, so the viewer's time zone cannot shift it. */
function dateParts(date: string, language: Language) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, day, month: monthNames[language][month - 1], weekday: weekdayNames[language][weekday] };
}

/** "12.–14. maj 2027", or "3 dana · bez datuma" for a trip that has no dates yet. */
export function formatTripDates(startDate: string | null, endDate: string | null, dayCount: number, language: Language): string {
  if (!startDate || !endDate) {
    return language === "bs"
      ? `${dayCount} ${pluralBs(dayCount, "dan", "dana", "dana")} · bez datuma`
      : `${dayCount} ${dayCount === 1 ? "day" : "days"} · no dates`;
  }
  const start = dateParts(startDate, language);
  const end = dateParts(endDate, language);
  const dayMonth = (part: typeof start) => (language === "bs" ? `${part.day}. ${part.month}` : `${part.month} ${part.day}`);
  const full = (part: typeof start) => (language === "bs" ? `${dayMonth(part)} ${part.year}` : `${dayMonth(part)}, ${part.year}`);
  if (startDate === endDate) return full(end);
  if (start.year !== end.year) return `${full(start)} – ${full(end)}`;
  if (start.month !== end.month) return `${dayMonth(start)} – ${full(end)}`;
  return language === "bs"
    ? `${start.day}.–${end.day}. ${end.month} ${end.year}`
    : `${end.month} ${start.day}–${end.day}, ${end.year}`;
}

/** "Dan 1 · pet, 14. maj", or just "Dan 1" without dates. */
export function formatTripDay(dayNumber: number, date: string | null, language: Language): string {
  const label = `${language === "bs" ? "Dan" : "Day"} ${dayNumber}`;
  if (!date) return label;
  const { day, month, weekday } = dateParts(date, language);
  return language === "bs" ? `${label} · ${weekday}, ${day}. ${month}` : `${label} · ${weekday}, ${month} ${day}`;
}

/**
 * Best months (1 = January) as ranges of neighbouring months, a range may run across the new year:
 * [4, 5, 9, 10] → "april–maj i septembar–oktobar". Null when there are no valid months.
 */
export function formatMonths(months: readonly number[] | null | undefined, language: Language): string | null {
  const set = new Set((months ?? []).filter((month) => Number.isInteger(month) && month >= 1 && month <= 12));
  if (set.size === 0) return null;
  if (set.size === 12) return text[language].destinationPage.story.allYear;
  const next = (month: number) => (month % 12) + 1;
  const previous = (month: number) => ((month + 10) % 12) + 1;
  const ranges: { start: number; end: number }[] = [];
  // A range starts at a month whose previous month is not a best month.
  for (let start = 1; start <= 12; start++) {
    if (!set.has(start) || set.has(previous(start))) continue;
    let end = start;
    while (set.has(next(end))) end = next(end);
    ranges.push({ start, end });
  }
  // In the order of the year: a range across the new year holds January, so it comes first.
  const firstMonth = ({ start, end }: { start: number; end: number }) => (start > end ? 1 : start);
  const names = monthNames[language];
  const labels = ranges.sort((left, right) => firstMonth(left) - firstMonth(right))
    .map(({ start, end }) => (start === end ? names[start - 1] : `${names[start - 1]}–${names[end - 1]}`));
  return new Intl.ListFormat(language, { style: "long", type: "conjunction" }).format(labels);
}

/** A KM (BAM) range per the language: "45–80 KM" in Bosnian, "45–80 BAM" in English. */
export function formatKmRange(range: { min: number; max: number }, language: Language): string {
  const number = new Intl.NumberFormat(language === "bs" ? "bs-BA" : "en-GB", { maximumFractionDigits: 2 });
  const amount = range.min === range.max ? number.format(range.max) : `${number.format(range.min)}–${number.format(range.max)}`;
  return `${amount} ${text[language].destinationPage.story.currency}`;
}

export function formatRecommendedStay(days: number, language: Language): string {
  return language === "bs" ? `idealno ${days} ${pluralBs(days, "dan", "dana", "dana")}` : `ideally ${days} ${days === 1 ? "day" : "days"}`;
}

export function formatStayRange(min: number, max: number, language: Language): string {
  const range = min === max ? `${max}` : `${min}–${max}`;
  const unit = language === "bs" ? pluralBs(max, "dan", "dana", "dana") : max === 1 ? "day" : "days";
  return `${range} ${unit}`;
}

/** Bosnian plural: 1, 21, 31… take `one`; 2–4, 22–24… take `few`; everything else, 11–14 included, takes `many`. */
export function pluralBs(count: number, one: string, few: string, many: string): string {
  const whole = Math.abs(Math.trunc(count));
  const lastDigit = whole % 10;
  const lastTwo = whole % 100;
  if (lastDigit === 1 && lastTwo !== 11) return one;
  if (lastDigit >= 2 && lastDigit <= 4 && (lastTwo < 12 || lastTwo > 14)) return few;
  return many;
}
const destinationWordBs = (count: number) => pluralBs(count, "destinacija", "destinacije", "destinacija");
const destinationWordEn = (count: number) => (count === 1 ? "destination" : "destinations");
const destinationsBs = (count: number) => `${count} ${destinationWordBs(count)}`;
const destinationsEn = (count: number) => `${count} ${destinationWordEn(count)}`;

export const text = {
  bs: {
    navigation: { how: "Kako funkcioniše", publicExplore: "Istraži", explore: "Istraži", login: "Prijava", register: "Kreiraj račun", dashboard: "Pregled", recommendations: "Preporuke", trips: "Putovanja", budget: "Budžet", settings: "Postavke", main: "Glavna navigacija", menu: "Otvori navigaciju", closeMenu: "Zatvori navigaciju", logout: "Odjavi se", loading: "Provjeravamo prijavu…", home: "Početna", menuLabel: "Meni", account: "Meni računa" },
    site: { data: "Podaci: Wikidata, Wikipedia i OpenStreetMap", photos: "Fotografije: Unsplash i Wikimedia Commons" },
    pages: { dashboard: { number: "01 — PREGLED", title: ["Tvoja putovanja,", "na jednom mjestu."], description: "Ovdje ćeš uskoro vidjeti nadolazeća putovanja, itinerer i sačuvana mjesta.", action: "Pronađi preporuke" }, budget: { number: "03 — BUDŽET", title: ["Jasan pregled,", "bez iznenađenja."], description: "Praćenje troškova u KM i opcioni prikaz u EUR bit će dostupni uz itinerer.", action: "Pogledaj putovanja" }, explore: { number: "01 — ISTRAŽI", title: ["Cijela BiH,", "bliže nego što misliš."], description: "Pretraga svih destinacija uskoro stiže. Do tada pronađi mjesta kroz preporuke po svojoj mjeri.", action: "Pronađi preporuke" } },
    settings: { title: ["Tvoj profil,", "tvoj način putovanja."], description: "Uredi ime i interesovanja koja koristimo za preporuke.", name: "Ime za prikaz", email: "Email", emailHint: "Email je tvoja prijava i ovdje se ne mijenja.", interests: "Interesovanja", interestsHint: "Odaberi sve što te privlači. Po njima se rangiraju preporuke.", selectedCount: (count: number) => (count === 0 ? "Ništa nije odabrano" : `Odabrano: ${count}`), save: "Sačuvaj promjene", saving: "Spremamo…", saved: "Promjene su sačuvane.", loadError: "Postavke trenutno nisu dostupne. Osvježi stranicu ili se prijavi ponovo.", saveError: "Promjene nisu sačuvane." },
    trips: {
      title: ["Putovanja", "koja čekaju put."],
      description: "Svako putovanje drži destinacije, dane i putnike na jednom mjestu.",
      newTrip: "Novo putovanje",
      groups: { current: "U toku", upcoming: "Nadolazeća", undated: "Bez datuma", past: "Prošla" },
      travelers: (count: number) => `${count} ${pluralBs(count, "putnik", "putnika", "putnika")}`,
      noDestinations: "Još bez destinacija",
      emptyTitle: ["Prvo putovanje", "počinje jednom destinacijom."],
      emptyText: "Kreiraj putovanje i dodaj destinacije koje želiš vidjeti.",
      explore: "Istraži destinacije",
      loading: "Učitavamo putovanja…",
      loadError: "Putovanja trenutno ne možemo učitati.",
      retry: "Pokušaj ponovo",
      photo: "Fotografija",
      form: {
        createTitle: "Novo putovanje",
        editTitle: "Uredi putovanje",
        name: "Naziv",
        namePlaceholder: "Npr. Hercegovina u maju",
        when: "Kada?",
        knowDates: "Znam datume",
        noDates: "Još ne znam",
        from: "Od",
        to: "Do",
        days: "Broj dana",
        travelers: "Putnici",
        fewer: (label: string) => `Smanji: ${label}`,
        more: (label: string) => `Povećaj: ${label}`,
        destinations: "Destinacije",
        destinationsHint: (max: number) => `Do ${max}, redom kojim ih obilaziš.`,
        addDestination: "Dodaj destinaciju",
        searchPlaceholder: "Npr. Mostar, Blagaj…",
        searching: "Tražimo…",
        noResults: "Nema destinacije pod tim nazivom.",
        alreadyChosen: "Destinacija pod tim nazivom već je na putovanju.",
        searchError: "Pretraga trenutno nije dostupna.",
        moveUp: (name: string) => `Pomjeri gore: ${name}`,
        moveDown: (name: string) => `Pomjeri dolje: ${name}`,
        remove: (name: string) => `Ukloni: ${name}`,
        destinationAdded: (name: string, position: number, count: number) => `Dodano: ${name}, ${position}. od ${count}.`,
        destinationMoved: (name: string, position: number, count: number) => `Pomjereno: ${name}, ${position}. od ${count}.`,
        destinationRemoved: (name: string) => `Uklonjeno: ${name}.`,
        destinationLimit: (max: number) => `Putovanje može imati najviše ${max} destinacija.`,
        create: "Kreiraj putovanje",
        save: "Sačuvaj promjene",
        saving: "Spremamo…",
        cancel: "Odustani",
        close: "Zatvori",
        errors: {
          titleRequired: "Upiši naziv putovanja.",
          titleTooLong: (max: number) => `Naziv može imati najviše ${max} znakova.`,
          datesMissing: "Odaberi datum početka i kraja.",
          datesOrder: "Kraj ne može biti prije početka.",
          datesRange: "Početak može biti od 2000. godine do pet godina od danas.",
          datesTooLong: (max: number) => `Putovanje može trajati najviše ${max} dana.`,
          invalid: "Provjeri unesene podatke i pokušaj ponovo.",
          tripLimit: "Sačuvano je 50 putovanja, koliko najviše može. Obriši neko staro pa pokušaj ponovo.",
          destinationGone: "Jedna od destinacija više ne postoji ili se ne može dodati u putovanje. Ukloni je i pokušaj ponovo.",
          tripGone: "Ovo putovanje više ne postoji.",
          unknown: "Putovanje nije sačuvano. Pokušaj ponovo.",
        },
        plannedDays: {
          title: "Ovo briše planirane dane",
          changed: "Putovanje je u međuvremenu promijenjeno.",
          confirm: "Obriši dane i sačuvaj",
          back: "Nazad",
          warning: (first: number, last: number, count: number) =>
            `${first === last ? `Dan ${first} ima` : `Dani ${first}–${last} imaju`} ${count} ${pluralBs(count, "stavku koja će biti obrisana", "stavke koje će biti obrisane", "stavki koje će biti obrisane")}.`,
        },
      },
      add: {
        button: "Dodaj u plan",
        loginRequired: "Prijavi se da dodaš destinaciju u putovanje",
        title: (name: string) => `Dodaj „${name}“ u putovanje`,
        added: "Već dodano",
        full: (max: number) => `Već ima ${max} destinacija`,
        adding: "Dodajemo…",
        done: (title: string) => `Dodano u „${title}“.`,
        created: (title: string) => `Kreirano je putovanje „${title}“.`,
        open: "Otvori putovanje",
        gone: "Ovo putovanje više ne postoji. Odaberi drugo putovanje.",
        notPlannable: "Ovo mjesto se ne može dodati u putovanje.",
        error: "Destinacija nije dodana. Pokušaj ponovo.",
      },
      details: {
        back: "Sva putovanja",
        edit: "Uredi",
        delete: "Obriši",
        days: "Dani",
        emptyDay: "Plan za ovaj dan stiže uz itinerer.",
        saved: "Promjene su sačuvane.",
        loading: "Učitavamo putovanje…",
        loadError: "Putovanje trenutno ne možemo učitati.",
        notFound: "Ovo putovanje ne postoji ili je obrisano.",
        deleteTitle: (title: string) => `Obrisati „${title}“?`,
        deleteText: "Brišu se i svi dani, stavke itinerera i troškovi ovog putovanja. Ovo se ne može vratiti.",
        deleteConfirm: "Obriši putovanje",
        deleting: "Brišemo…",
        keep: "Zadrži putovanje",
        deleteError: "Putovanje nije obrisano. Pokušaj ponovo.",
      },
    },
    explore: {
      eyebrow: "Atlas destinacija",
      title: ["Cijela BiH,", "bliže nego što misliš."],
      description: "Pretraži gradove, planine, sela i druga mjesta širom Bosne i Hercegovine.",
      photoAlt: "Duboki zeleni kanjon i planinski grebeni kod Lukomira na Bjelašnici, pod vedrim nebom",
      photoPlace: "Lukomir, Bjelašnica",
      photoCaption: "Fotografija: Mujo Hasanovic, Unsplash",
      searchLabel: "Pretraži destinacije",
      searchPlaceholder: "Npr. Bjelasnica, Mostar, Jajce…",
      search: "Pretraži",
      searchHint: "Npr.",
      clear: "Obriši pretragu",
      shortcutHint: "Pritisni / za pretragu",
      startWith: "Za početak",
      toResults: "Pogledaj rezultate",
      type: "Tip destinacije",
      allTypes: "Svi tipovi",
      region: "Regija",
      allRegions: "Sve regije",
      reset: "Poništi sve",
      removeFilter: (label: string) => `Ukloni filter ${label}`,
      query: (value: string) => `„${value}“`,
      results: destinationsBs,
      resultsWord: destinationWordBs,
      limitNote: "Prikazujemo najbolja poklapanja. Suzi pretragu za preciznije rezultate.",
      curated: "Kurirano",
      imported: "Uvezeno",
      details: "Otvori destinaciju",
      fallback: "Pretraga je dopunjena provjerenim podacima sa Wikidate.",
      emptyTitle: "Nismo pronašli destinaciju.",
      emptyText: "Pokušaj s drugim nazivom ili ukloni jedan od filtera.",
      imageAlt: (name: string) => `Fotografija destinacije ${name}`,
      photo: "Foto",
      loading: "Tražimo destinacije…",
      announce: (count: number) => `Pronađeno: ${destinationsBs(count)}`,
      errorTitle: "Pretraga trenutno nije dostupna.",
      errorText: "Pokušaj ponovo za nekoliko trenutaka.",
      retry: "Pokušaj ponovo",
      backHome: "Nazad na početnu",
      view: { showMap: "Prikaži mapu", showList: "Prikaži listu" },
      map: { legendCurated: "Kurirano", legendImported: "Uvezeno", onMap: (shown: number, total: number) => `${shown} od ${total} na mapi`, scale: "50 km", north: "S" },
      closing: {
        title: ["Ne znaš odakle krenuti?", "Reci nam šta voliš."],
        text: "Odaberi interesovanja, budžet i broj dana, a mi ćemo predložiti destinacije iz našeg izbora, uz objašnjenje zašto ti odgovaraju.",
        ctaGuest: "Pronađi svoje putovanje",
        ctaUser: "Otvori preporuke",
        photoAlt: "Četinarska šuma i doline u jutarnjoj magli na planini Javor",
        credit: "Javor · Fotografija: Nikola Knezevic, Unsplash",
      },
    },
    destinationExtras: {
      descriptionEmpty: "Pouzdan opis za ovu destinaciju još nije dostupan.", descriptionAttribution: "Izvor teksta: Wikipedia", mapCoordinatesEmpty: "Lokacija ove destinacije još nije dostupna na mapi.",
      osmAttribution: "© OpenStreetMap doprinositelji",
      weatherDetails: { attribution: "Vremenski podaci", conditions: { clear: "Vedro", mostlyClear: "Pretežno vedro", cloudy: "Oblačno", fog: "Magla", drizzle: "Rosulja", rain: "Kiša", snow: "Snijeg", showers: "Pljuskovi", storm: "Grmljavina", unknown: "Promjenjivo" } },
      categories: { restaurant: "Restoran", restoran: "Restoran", cafe: "Kafić", attraction: "Atrakcija", atrakcija: "Atrakcija", museum: "Muzej", viewpoint: "Vidikovac", historic: "Historijska lokacija", gallery: "Galerija", zoo: "Zoološki vrt", peak: "Vrh", waterfall: "Vodopad", cave: "Pećina" },
    },
    home: {
      skip: "Preskoči na sadržaj",
      hero: ["Blizu je.", "A toliko toga", "tek treba otkriti."],
      heroDescription: "Upoznaj Bosnu i Hercegovinu svojim tempom. Pronađi mjesta za sebe, od čaršijskih ulica do planinskih staza.",
      findTrip: "Pronađi svoje putovanje",
      exploreAll: "Istraži destinacije",
      scrollHint: "Skrolaj i kreni",
      photoAlt: "Kamena staza kroz livadu na Tjentištu, prema planinama koje u zoru obasjava prvo sunce iznad magle",
      heroPlace: "Tjentište, Sutjeska",
      photoCaption: "Fotografija: Lili Popper, Unsplash · AI obrada svjetla",
      heroMapTitle: "Bosna i Hercegovina",
      heroMapLine: "Od Une do Drine, od Save do Jadrana.",
      heroBorders: { sava: "Sava", drina: "Drina", una: "Una", sea: "Jadransko more" },
      statement: "Bosnu i Hercegovinu možeš preći za jedan dan, a upoznavati je cijeli život. Reci nam šta voliš, koliko dana imaš i koliko želiš potrošiti. Ostatak puta složit ćemo zajedno.",
      journeyTitle: ["Od planinske magle", "do kamenih mostova."],
      journeyIntro: "Četiri lica jedne male zemlje. Odaberi ono koje te zove i pogledaj gdje ga možeš pronaći.",
      journeyPlaces: "Gdje to pronaći",
      chapters: [
        { key: "mountains", image: "/trnovacko-lake.jpg", title: "Planine", description: "Jutra u magli, staze kroz borove šume i olimpijski vrhovi na sat vožnje od Sarajeva.", places: ["Jahorina", "Bjelašnica"], alt: "Planinari na stazi iznad Trnovačkog jezera, okruženog šumom i krečnjačkim vrhovima", credit: "Trnovačko jezero · AI obrada" },
        { key: "waterfalls", image: "/waterfall-morning-maria-ivanova.jpg", title: "Vodopadi", description: "Voda koja pada usred grada i izvori toliko hladni da ljeto zaboraviš na trenutak.", places: ["Jajce", "Travnik"], alt: "Vodopad koji se obrušava u tirkizno jezero, sunčevi zraci kroz izmaglicu", credit: "Fotografija: Maria Ivanova, Unsplash · AI obrada svjetla" },
        { key: "rivers", image: "/visegrad-luka-korica.jpg", title: "Rijeke i more", description: "Smaragdne rijeke, ćuprija na Drini i jedini izlaz na Jadran.", places: ["Višegrad", "Banja Luka", "Neum"], alt: "Most Mehmed-paše Sokolovića preko smaragdne Drine u Višegradu, snimljen iz zraka", credit: "Višegrad · Fotografija: Luka Korica, Unsplash" },
        { key: "stone", image: "/pocitelj-dusk-mujo-hasanovic.jpg", title: "Kamen i mostovi", description: "Čaršije, kamene kuće i mostovi koji stoljećima spajaju dvije obale.", places: ["Mostar", "Počitelj", "Trebinje", "Sarajevo"], alt: "Kupola i munara Hadži-Alijine džamije i sahat-kula u Počitelju, iznad doline Neretve u sumrak", credit: "Počitelj · Fotografija: Mujo Hasanovic, Unsplash · AI obrada svjetla" },
      ],
      route: {
        eyebrow: "Primjer rute · 7 dana",
        title: ["Sa sjevera na jug,", "rijeku po rijeku."],
        intro: "Rijeke su najbolji putokaz. Od Vrbasa i Plive, preko izvora Bosne, do Neretve i Trebišnjice: ovako bi mogla izgledati jedna sedmica. Svaku stanicu možeš zamijeniti svojom.",
        day: "Dan",
        cta: "Složi svoju rutu",
        stops: [["Banja Luka", "Tvrđava Kastel na obali Vrbasa"], ["Jajce", "Pliva pada usred grada"], ["Travnik", "Plava voda i stara tvrđava"], ["Sarajevo", "Baščaršija i Vrelo Bosne"], ["Mostar", "Stari most nad Neretvom"], ["Počitelj", "Kamena tvrđava iznad Neretve"], ["Trebinje", "Platani i Arslanagića most"]],
      },
      howTitle: ["Dobar početak", "svakog putovanja."],
      howIntro: "Ne moraš znati odakle krenuti. Kreni od onoga što voliš.",
      steps: [["Reci nam šta te privlači", "Historija, priroda, hrana ili malo od svega. Odaberi interesovanja, budžet i vrijeme za putovanje."], ["Otkrij mjesta koja ti odgovaraju", "Dobij preporuke iz našeg izbora BiH destinacija, uz objašnjenje zašto bi ti se mogle svidjeti."], ["Složi svoje putovanje dan po dan", "Dodaj mjesta u plan, prati troškove u KM i mijenjaj raspored kad god poželiš."]],
      preview: {
        label: "Primjer plana",
        interestsTitle: "Šta želiš doživjeti?",
        interests: ["Historija", "Priroda", "Hrana", "Planina", "Avantura", "Vino"],
        selected: [0, 1, 2],
        meta: ["3 dana", "Srednji budžet", "Proljeće"],
        recommendationName: "Mostar",
        recommendationRegion: "Federacija BiH",
        why: "Zašto ti odgovara",
        reason: "Odgovara tvojim interesovanjima (historija, hrana) i odabranoj sezoni.",
        match: "Podudaranje",
        itineraryTitle: "Tvoj plan",
        days: [["Dan 1", "Sarajevo", "Baščaršija i Vrelo Bosne"], ["Dan 2", "Mostar", "Stari most i Kujundžiluk"], ["Dan 3", "Počitelj", "Tvrđava i pogled na Neretvu"]],
        budget: "Planirani budžet",
        budgetValue: "420 KM",
      },
      closing: ["Od Sarajeva do Trebinja.", "Počni od znatiželje."],
      closingText: "Kreiraj račun za manje od minute i dobij prve preporuke odmah.",
      startExploring: "Počni istraživati",
      closingAlt: "Stari most u Mostaru u sumrak, sa osvijetljenim kamenim kulama i brdom Hum",
      closingPlace: "Mostar, Hercegovina",
      closingCaption: "Fotografija: Christian Lue, Unsplash · AI animacija",
      footer: "Putovanja počinju bliže nego što misliš.",
      existingAccount: "Već imaš račun? Prijavi se",
    },
    auth: { loginTitle: ["Dobro došao", "nazad."], registerTitle: ["Kreiraj", "svoj račun."], loginDescription: "Prijavi se da nastaviš s planiranjem putovanja.", registerDescription: "Sačuvaj svoja interesovanja i pronađi putovanje po svojoj mjeri.", displayName: "Ime za prikaz", email: "Email", password: "Lozinka", passwordHint: "Najmanje 8 znakova.", showPassword: "Prikaži lozinku", hidePassword: "Sakrij lozinku", show: "Prikaži", hide: "Sakrij", photoAlt: "Stari most iznad Neretve, kamene kuće Mostara i brdo Hum u popodnevnom svjetlu", photoPlace: "Stari most, Mostar", photoCaption: "Fotografija: Yu Siang Teo, Unsplash", login: "Prijavi se", register: "Registruj se", submitting: "Molimo sačekaj…", hasAccount: "Već imaš račun?", noAccount: "Nemaš račun?", loginFailed: "Prijava nije uspjela.", unexpectedError: "Došlo je do greške." },
    rec: { loadingProfile: "Učitavamo tvoj profil…", expired: "Sesija je istekla. Prijavi se ponovo.", profileUnavailable: "Profil nije dostupan.", interestsSaveFailed: "Interesovanja nisu sačuvana.", unavailable: "Preporuke nisu dostupne.", logout: "Odjavi se", title: ["Gdje te vodi", "znatiželja?"], description: "Reci nam šta voliš. Pronađimo tvoj sljedeći kutak Bosne i Hercegovine.", interestsTitle: "Šta želiš doživjeti?", interestsHint: "Odaberi sve što te privlači.", budget: "Tvoj budžet", budgetHint: "Okvirni nivo troška, bez iznosa u KM.", days: "Koliko dana imaš?", daysHint: "Od kratkog predaha do dužeg odmora.", daysUnit: "dana", season: "Kada putuješ?", seasonHint: "Svako godišnje doba ima svoj doživljaj.", saved: ["Interesovanja čuvamo na tvom profilu.", "Odabir možeš promijeniti kad god poželiš."], find: "Prikaži preporuke", finding: "Tražimo preporuke…", loading: "Učitavanje preporuka…", shown: (count: number) => `Prikazano preporuka: ${count}.`, resultsTitle: "Mjesta za tvoj ritam.", resultsDescription: "Tvoje preporuke, poredane prema odabranim preferencijama.", map: "Otvori mapu", why: "Zašto ti odgovara", about: "Više o destinaciji", bestTime: "Najbolje vrijeme za posjetu: ", points: "bodova", recommendationReason: { prefix: "Odgovara", fallback: "Kurirana početna preporuka za tvoje putovanje.", interests: (tags: string) => `tvojim interesovanjima (${tags})`, season: "odabranoj sezoni", budget: "budžetu", duration: "trajanju putovanja", conjunction: "i", usesSerialComma: false }, empty: ["Prvo tvoja interesovanja.", "Zatim mjesta koja vrijedi upoznati."], eyebrow: "Preporuke po tvojoj mjeri", start: "Počni", photoAlt: "Tekija na vrelu Bune ispod visoke stijene u Blagaju, sa slapom u prvom planu", photoPlace: "Vrelo Bune, Blagaj", photoCaption: "Fotografija: Mujo Hasanovic, Unsplash", flowLabel: "Tvoje preferencije", progress: "Koraci", stepNames: ["Interesovanja", "Budžet", "Trajanje", "Sezona"], stepOf: (current: number, total: number) => `Korak ${current} od ${total}`, next: "Dalje", back: "Nazad", noInterestsHint: "Bez odabira preporučujemo prema budžetu, trajanju i sezoni.", selectedCount: (count: number) => (count === 0 ? "Ništa nije odabrano" : `Odabrano: ${count}`), budgetDetails: { budget: "Hosteli, domaća kuhinja i javni prevoz.", standard: "Udoban smještaj i poneki izlet.", premium: "Butik smještaj, vođene ture, bez žurbe." }, daysLabel: (count: number) => `${count} ${pluralBs(count, "dan", "dana", "dana")}`, daysWord: (count: number) => pluralBs(count, "dan", "dana", "dana"), dayMarks: [[2, "Vikend"], [7, "Sedmica"], [14, "Dvije sedmice"]], fewerDays: "Dan manje", moreDays: "Dan više", seasonDetails: { spring: "Nabujale rijeke i livade u cvatu.", summer: "Kupanje, festivali i planinski vrhovi.", autumn: "Berba, šarene šume i mirniji gradovi.", winter: "Skijanje, snijeg i tople čaršije." }, summaryLabel: "Tvoj odabir", edit: "Uredi", editStep: (label: string) => `Uredi korak: ${label}`, noInterests: "Bez interesovanja", budgetLabel: (label: string) => `${label} budžet`, searching: "Tražimo mjesta po tvojoj mjeri…", resultsEyebrow: "Tvoje preporuke", topPick: "Najbolji pogodak", reasons: { interests: "Interesovanja", season: "Sezona", budget: "Budžet", duration: "Trajanje" }, matched: "pogođeno", notMatched: "nije pogođeno", open: "Otvori destinaciju", less: "Manje", retry: "Pokušaj ponovo", emptyResultsTitle: "Za ovaj odabir još nemamo mjesto.", emptyResultsText: "Probaj drugu sezonu ili trajanje, ili pregledaj sve destinacije.", exploreAll: "Istraži sve destinacije", photo: "Fotografija", descriptionAttribution: "Izvor teksta: Wikipedia", interestPhotos: { historija: ["Radimlja kod Stoca", "Kameni stećci na nekropoli Radimlja, iza njih red čempresa"], kultura: ["Baščaršija, Sarajevo", "Sebilj i džamija na Baščaršiji, ljudi šetaju trgom"], priroda: ["Kravica", "Slap Kravica okružen bujnim zelenilom"], planina: ["Planine Hercegovine", "Kameni vrhovi iznad zelenih padina"], avantura: ["Rafting na Neretvi", "Gumeni čamac na tirkiznoj Neretvi u dubokom kanjonu"], hrana: ["Lepinje, Sarajevo", "Tek pečene lepinje na drvenoj dasci"], vino: ["Vinogradi kod Međugorja", "Redovi vinove loze prema brdima Hercegovine"], rijeka: ["Una", "Una iz zraka, brzaci između stijena i zelenila"] }, interestOptions: [["historija", "Historija"], ["kultura", "Kultura"], ["priroda", "Priroda"], ["planina", "Planina"], ["avantura", "Avantura"], ["hrana", "Hrana"], ["vino", "Vino"], ["rijeka", "Rijeka"]], budgets: [["budget", "Niži"], ["standard", "Srednji"], ["premium", "Viši"]], seasons: [["spring", "Proljeće"], ["summer", "Ljeto"], ["autumn", "Jesen"], ["winter", "Zima"]] },
    destination: { country: "Bosna i Hercegovina", loading: "Učitavamo destinaciju…", retry: "Pokušaj ponovo", errorTitle: "Destinaciju trenutno ne možemo učitati.", errorText: "Pokušaj ponovo za nekoliko trenutaka." },
    destinationPage: {
      arrival: {
        back: "Sve destinacije",
        elevation: (value: string) => `${value} m nad morem`,
        population: (value: string, count: number) => `${value} ${pluralBs(count, "stanovnik", "stanovnika", "stanovnika")}`,
        distance: (value: string) => `${value} km od Sarajeva zračnom linijom`,
        photo: "Foto",
        photoAlt: (name: string) => `Fotografija destinacije ${name}`,
        facts: "Činjenice o destinaciji",
      },
      weather: {
        open: "Otvori prognozu za 7 dana",
        title: "Narednih 7 dana",
        days: "Dani prognoze",
        climate: (month: string, value: string, period: string) => `Prosjek za ${month}: ${value} °C (${period})`,
        average: (value: string) => `Prosjek ${value}°`,
        unavailable: "Prognoza trenutno nije dostupna",
        stale: (time: string) => `Prikazujemo posljednju prognozu od ${time}.`,
        precipitation: "Padavine",
        amount: "Količina",
        wind: "Vjetar",
        low: "Najniža",
        high: "Najviša",
        close: "Zatvori",
      },
      story: {
        title: "O mjestu",
        readMore: "Pročitaj cijeli opis",
        readLess: "Prikaži manje",
        whenToGo: "Kada doći",
        howLong: "Koliko ostati",
        allYear: "cijele godine",
        budget: "Dnevni trošak",
        budgetNote: "Po osobi, okvirno.",
        budgetParts: { mealsAndDrinks: "Hrana i piće", admissions: "Ulaznice" },
        budgetExcludes: (items: readonly string[]) => `Ne uključuje ${new Intl.ListFormat("bs", { type: "conjunction" }).format(items.map((item) => budgetExclusions.bs[item] ?? item))}.`,
        currency: "KM",
        tags: "Oznake",
        empty: "Opis za ovu destinaciju još nije dostupan.",
        languageNote: { bs: "Opis je dostupan samo na bosanskom.", en: "Opis je dostupan samo na engleskom." },
      },
      compass: {
        title: (radius: string) => `Mjesta u krugu od ${radius}`,
        titlePlain: "Mjesta",
        intro: "Mjesta iz OpenStreetMapa oko centra. Kompas u uglu mape pokazuje smjer i udaljenost svakog od njih, i onih van prikaza.",
        introNoMap: "Mjesta iz OpenStreetMapa u blizini ove destinacije.",
        all: "Sva mjesta",
        open: "Otvori mapu mjesta",
        empty: "Za ovu destinaciju još nemamo mjesta u blizini.",
        error: "Mjesta se trenutno ne mogu učitati.",
        retry: "Pokušaj ponovo",
        legend: "Kategorije mjesta",
        featured: "Izdvojena mjesta",
        directions: { north: "S", east: "I", south: "J", west: "Z" },
      },
      map: {
        mode: "Prikaz mape",
        night: "Mapa",
        satellite: "Satelit",
        satelliteAgain: (time: string) => `Satelit ponovo za ${time}`,
        busy: (time: string) => `Mapa je trenutno zauzeta. Pokušaj ponovo za ${time}.`,
        unavailable: "Mapa trenutno nije dostupna. Lista mjesta radi normalno.",
        stalled: "Mapa se ne učitava.",
        retry: "Pokušaj ponovo",
        loading: "Učitavamo mapu…",
        zoomIn: "Uvećaj",
        zoomOut: "Umanji",
        showAll: "Prikaži sva mjesta",
        reset: "Vrati na centar",
        controls: "Kontrole mape",
        region: (name: string) => `Mapa destinacije ${name}`,
        attribution: "Prikaži izvore mape",
        ctrlScroll: "Drži Ctrl i skrolaj da zumiraš mapu",
        cmdScroll: "Drži ⌘ i skrolaj da zumiraš mapu",
        twoFingers: "Pomjeraj mapu sa dva prsta",
      },
      explorer: {
        title: "Mjesta",
        close: "Zatvori",
        searchLabel: "Pretraži mjesta",
        searchPlaceholder: "Traži po imenu, adresi ili kuhinji",
        clearSearch: "Očisti pretragu",
        noResults: (query: string) => `Nema mjesta za „${query}“.`,
        emptyGroup: "U ovoj kategoriji trenutno nema mjesta.",
        count: (count: number) => `${count} ${pluralBs(count, "mjesto", "mjesta", "mjesta")}`,
        sort: "Redoslijed",
        nearest: "Najbliže",
        alphabetical: "A–Ž",
        groupsLabel: "Kategorije mjesta",
        groups: { all: "Sva", restaurants: "Restorani", cafes: "Kafići", attractions: "Atrakcije", museums: "Muzeji", viewpoints: "Vidikovci", nature: "Priroda" },
        back: "Sva mjesta",
        fromCentre: (distance: string) => `${distance} od centra`,
        directions: "Upute",
        save: "Sačuvaj",
        saved: "Sačuvano",
        savedMessage: "Mjesto je sačuvano.",
        removedMessage: "Mjesto je uklonjeno iz sačuvanih.",
        saveError: "Promjena nije sačuvana.",
        saveLoadError: "Sačuvana mjesta trenutno nisu dostupna.",
        copyAddress: "Kopiraj adresu",
        addressCopied: "Adresa je kopirana",
        address: "Adresa",
        cuisine: "Kuhinja",
        price: "Cjenovni nivo",
        prices: { budget: "Niži", standard: "Srednji", premium: "Viši" },
        phone: "Telefon",
        website: "Web stranica",
        sourceOsm: "Izvor: OpenStreetMap",
        sourceManual: "Urednički unos",
        verified: (date: string) => `provjereno ${date}`,
        showMap: "Prikaži mapu",
        showList: "Prikaži listu",
        details: "Detalji",
        loading: "Učitavamo sva mjesta…",
        error: "Mjesta se trenutno ne mogu učitati.",
        retry: "Pokušaj ponovo",
      },
      nearby: {
        title: "Sljedeća stanica",
        intro: "Najbliže destinacije, mjereno zračnom linijom.",
        error: "Destinacije u blizini se trenutno ne mogu učitati.",
        retry: "Pokušaj ponovo",
        loading: "Učitavaju se destinacije u blizini",
      },
      favorite: {
        save: "Sačuvaj",
        saved: "Sačuvano",
        loginRequired: "Prijavi se da sačuvaš destinaciju",
        added: "Destinacija je sačuvana.",
        removed: "Destinacija je uklonjena iz sačuvanih.",
        loadError: "Sačuvane destinacije trenutno nisu dostupne.",
        error: "Promjena nije sačuvana.",
      },
      closing: {
        title: "Sačuvaj ovu destinaciju za svoj put.",
        planner: "Dodaj je u postojeće putovanje ili napravi novo.",
        accommodation: "Smještaj za ovu destinaciju dodajemo uskoro.",
        backToExplore: "Nazad na Istraži",
      },
      notFound: {
        text: "Ova destinacija ne postoji ili je uklonjena.",
        link: "Pogledaj sve destinacije",
      },
    },
  },
  en: {
    navigation: { how: "How it works", publicExplore: "Explore", explore: "Explore", login: "Log in", register: "Create account", dashboard: "Overview", recommendations: "Recommendations", trips: "Trips", budget: "Budget", settings: "Settings", main: "Main navigation", menu: "Open navigation", closeMenu: "Close navigation", logout: "Log out", loading: "Checking your session…", home: "Home", menuLabel: "Menu", account: "Account menu" },
    site: { data: "Data: Wikidata, Wikipedia and OpenStreetMap", photos: "Photos: Unsplash and Wikimedia Commons" },
    pages: { dashboard: { number: "01 — OVERVIEW", title: ["Your travels,", "all in one place."], description: "Your upcoming trips, itinerary, and saved places will appear here soon.", action: "Find recommendations" }, budget: { number: "03 — BUDGET", title: ["A clear overview,", "without surprises."], description: "Expense tracking in BAM with an optional EUR view will arrive with the itinerary.", action: "View trips" }, explore: { number: "01 — EXPLORE", title: ["All of BiH,", "closer than you think."], description: "Search across every destination is coming soon. Until then, discover places through recommendations tailored to you.", action: "Find recommendations" } },
    settings: { title: ["Your profile,", "your way to travel."], description: "Edit your name and the interests we use for recommendations.", name: "Display name", email: "Email", emailHint: "Your email is how you sign in, so it cannot be changed here.", interests: "Interests", interestsHint: "Choose everything that appeals to you. Recommendations are ranked by them.", selectedCount: (count: number) => (count === 0 ? "Nothing selected" : `Selected: ${count}`), save: "Save changes", saving: "Saving…", saved: "Your changes have been saved.", loadError: "Settings are currently unavailable. Refresh the page or sign in again.", saveError: "Your changes could not be saved." },
    trips: {
      title: ["Trips", "waiting for the road."],
      description: "Each trip keeps its destinations, days and travellers in one place.",
      newTrip: "New trip",
      groups: { current: "Under way", upcoming: "Upcoming", undated: "No dates yet", past: "Past" },
      travelers: (count: number) => `${count} ${count === 1 ? "traveller" : "travellers"}`,
      noDestinations: "No destinations yet",
      emptyTitle: ["Your first trip", "starts with one destination."],
      emptyText: "Create a trip and add the destinations you want to see.",
      explore: "Explore destinations",
      loading: "Loading your trips…",
      loadError: "We cannot load your trips right now.",
      retry: "Try again",
      photo: "Photo",
      form: {
        createTitle: "New trip",
        editTitle: "Edit trip",
        name: "Name",
        namePlaceholder: "E.g. Herzegovina in May",
        when: "When?",
        knowDates: "I know the dates",
        noDates: "Not sure yet",
        from: "From",
        to: "To",
        days: "Days",
        travelers: "Travellers",
        fewer: (label: string) => `Decrease: ${label}`,
        more: (label: string) => `Increase: ${label}`,
        destinations: "Destinations",
        destinationsHint: (max: number) => `Up to ${max}, in the order you visit them.`,
        addDestination: "Add a destination",
        searchPlaceholder: "E.g. Mostar, Blagaj…",
        searching: "Searching…",
        noResults: "No destination by that name.",
        alreadyChosen: "A destination by that name is already on the trip.",
        searchError: "Search is unavailable right now.",
        moveUp: (name: string) => `Move up: ${name}`,
        moveDown: (name: string) => `Move down: ${name}`,
        remove: (name: string) => `Remove: ${name}`,
        destinationAdded: (name: string, position: number, count: number) => `Added: ${name}, ${position} of ${count}.`,
        destinationMoved: (name: string, position: number, count: number) => `Moved: ${name}, ${position} of ${count}.`,
        destinationRemoved: (name: string) => `Removed: ${name}.`,
        destinationLimit: (max: number) => `A trip can have at most ${max} destinations.`,
        create: "Create trip",
        save: "Save changes",
        saving: "Saving…",
        cancel: "Cancel",
        close: "Close",
        errors: {
          titleRequired: "Enter a trip name.",
          titleTooLong: (max: number) => `The name can have at most ${max} characters.`,
          datesMissing: "Choose a start and an end date.",
          datesOrder: "The end cannot be before the start.",
          datesRange: "The start can be from the year 2000 to five years from today.",
          datesTooLong: (max: number) => `A trip can last at most ${max} days.`,
          invalid: "Check the details and try again.",
          tripLimit: "You have 50 trips, the most you can keep. Delete an old one and try again.",
          destinationGone: "One of the destinations no longer exists or cannot be added to a trip. Remove it and try again.",
          tripGone: "This trip no longer exists.",
          unknown: "The trip was not saved. Try again.",
        },
        plannedDays: {
          title: "This removes planned days",
          changed: "The trip has changed in the meantime.",
          confirm: "Remove days and save",
          back: "Back",
          warning: (first: number, last: number, count: number) =>
            `${first === last ? `Day ${first} has` : `Days ${first}–${last} have`} ${count} ${count === 1 ? "item" : "items"} that will be deleted.`,
        },
      },
      add: {
        button: "Add to plan",
        loginRequired: "Log in to add the destination to a trip",
        title: (name: string) => `Add “${name}” to a trip`,
        added: "Already added",
        full: (max: number) => `Already has ${max} destinations`,
        adding: "Adding…",
        done: (title: string) => `Added to “${title}”.`,
        created: (title: string) => `The trip “${title}” was created.`,
        open: "Open trip",
        gone: "This trip no longer exists. Choose another trip.",
        notPlannable: "This place cannot be added to a trip.",
        error: "The destination was not added. Try again.",
      },
      details: {
        back: "All trips",
        edit: "Edit",
        delete: "Delete",
        days: "Days",
        emptyDay: "Plans for this day arrive with the itinerary.",
        saved: "Your changes have been saved.",
        loading: "Loading the trip…",
        loadError: "We cannot load this trip right now.",
        notFound: "This trip does not exist or was deleted.",
        deleteTitle: (title: string) => `Delete “${title}”?`,
        deleteText: "All days, itinerary items and expenses of this trip are deleted too. This cannot be undone.",
        deleteConfirm: "Delete trip",
        deleting: "Deleting…",
        keep: "Keep trip",
        deleteError: "The trip was not deleted. Try again.",
      },
    },
    explore: {
      eyebrow: "Destination atlas",
      title: ["All of BiH,", "closer than you think."],
      description: "Search cities, mountains, villages, and other places across Bosnia and Herzegovina.",
      photoAlt: "A deep green canyon and mountain ridges near Lukomir on Bjelašnica, under a clear sky",
      photoPlace: "Lukomir, Bjelašnica",
      photoCaption: "Photo: Mujo Hasanovic, Unsplash",
      searchLabel: "Search destinations",
      searchPlaceholder: "E.g. Bjelasnica, Mostar, Jajce…",
      search: "Search",
      searchHint: "E.g.",
      clear: "Clear search",
      shortcutHint: "Press / to search",
      startWith: "Start with",
      toResults: "See results",
      type: "Destination type",
      allTypes: "All types",
      region: "Region",
      allRegions: "All regions",
      reset: "Reset all",
      removeFilter: (label: string) => `Remove filter ${label}`,
      query: (value: string) => `“${value}”`,
      results: destinationsEn,
      resultsWord: destinationWordEn,
      limitNote: "Showing the best matches. Narrow your search for more precise results.",
      curated: "Curated",
      imported: "Imported",
      details: "Open destination",
      fallback: "Search was supplemented with verified Wikidata records.",
      emptyTitle: "No destination found.",
      emptyText: "Try another name or remove one of the filters.",
      imageAlt: (name: string) => `Photo of ${name}`,
      photo: "Photo",
      loading: "Searching destinations…",
      announce: (count: number) => `Found: ${destinationsEn(count)}`,
      errorTitle: "Search is currently unavailable.",
      errorText: "Try again in a moment.",
      retry: "Try again",
      backHome: "Back to home",
      view: { showMap: "Show map", showList: "Show list" },
      map: { legendCurated: "Curated", legendImported: "Imported", onMap: (shown: number, total: number) => `${shown} of ${total} on the map`, scale: "50 km", north: "N" },
      closing: {
        title: ["Not sure where to start?", "Tell us what you love."],
        text: "Choose your interests, budget and number of days, and we'll suggest destinations from our selection, with an explanation of why they suit you.",
        ctaGuest: "Find your trip",
        ctaUser: "Open recommendations",
        photoAlt: "A conifer forest and valleys in morning mist on Mount Javor",
        credit: "Javor · Photo: Nikola Knezevic, Unsplash",
      },
    },
    destinationExtras: {
      descriptionEmpty: "A reliable description for this destination is not available yet.", descriptionAttribution: "Text source: Wikipedia", mapCoordinatesEmpty: "This destination’s location is not available on the map yet.",
      osmAttribution: "© OpenStreetMap contributors",
      weatherDetails: { attribution: "Weather data", conditions: { clear: "Clear", mostlyClear: "Mostly clear", cloudy: "Cloudy", fog: "Fog", drizzle: "Drizzle", rain: "Rain", snow: "Snow", showers: "Showers", storm: "Thunderstorm", unknown: "Variable" } },
      categories: { restaurant: "Restaurant", restoran: "Restaurant", cafe: "Café", attraction: "Attraction", atrakcija: "Attraction", museum: "Museum", viewpoint: "Viewpoint", historic: "Historic site", gallery: "Gallery", zoo: "Zoo", peak: "Peak", waterfall: "Waterfall", cave: "Cave" },
    },
    home: {
      skip: "Skip to content",
      hero: ["So close.", "And so much", "left to discover."],
      heroDescription: "Explore Bosnia and Herzegovina at your own pace. Find places that suit you, from old-town lanes to mountain trails.",
      findTrip: "Find your trip",
      exploreAll: "Explore destinations",
      scrollHint: "Scroll to begin",
      photoAlt: "A stone path across a meadow at Tjentište, leading towards mountains lit by the first sun above the mist at dawn",
      heroPlace: "Tjentište, Sutjeska",
      photoCaption: "Photo: Lili Popper, Unsplash · AI-relit",
      heroMapTitle: "Bosnia and Herzegovina",
      heroMapLine: "From the Una to the Drina, from the Sava to the Adriatic.",
      heroBorders: { sava: "Sava", drina: "Drina", una: "Una", sea: "Adriatic Sea" },
      statement: "You can cross Bosnia and Herzegovina in a day and spend a lifetime getting to know it. Tell us what you love, how many days you have and how much you want to spend. We'll plan the rest of the way together.",
      journeyTitle: ["From mountain mist", "to stone bridges."],
      journeyIntro: "Four faces of one small country. Pick the one that calls you and see where to find it.",
      journeyPlaces: "Where to find it",
      chapters: [
        { key: "mountains", image: "/trnovacko-lake.jpg", title: "Mountains", description: "Misty mornings, trails through pine forest and Olympic peaks an hour's drive from Sarajevo.", places: ["Jahorina", "Bjelašnica"], alt: "Hikers on a trail above Trnovačko Lake, surrounded by forest and limestone peaks", credit: "Trnovačko Lake · AI-enhanced" },
        { key: "waterfalls", image: "/waterfall-morning-maria-ivanova.jpg", title: "Waterfalls", description: "Water falling through the middle of a town, and springs so cold you forget it's summer.", places: ["Jajce", "Travnik"], alt: "A waterfall pouring into a turquoise pool, sunbeams falling through the spray", credit: "Photo: Maria Ivanova, Unsplash · AI-relit" },
        { key: "rivers", image: "/visegrad-luka-korica.jpg", title: "Rivers and sea", description: "Emerald rivers, the bridge on the Drina and the country's only stretch of Adriatic coast.", places: ["Višegrad", "Banja Luka", "Neum"], alt: "The Mehmed Paša Sokolović Bridge over the emerald Drina in Višegrad, seen from above", credit: "Višegrad · Photo: Luka Korica, Unsplash" },
        { key: "stone", image: "/pocitelj-dusk-mujo-hasanovic.jpg", title: "Stone and bridges", description: "Old bazaars, stone houses and bridges that have joined two banks for centuries.", places: ["Mostar", "Počitelj", "Trebinje", "Sarajevo"], alt: "The dome and minaret of the Hajji Alija Mosque and the clock tower in Počitelj, above the Neretva valley at dusk", credit: "Počitelj · Photo: Mujo Hasanovic, Unsplash · AI-relit" },
      ],
      route: {
        eyebrow: "Sample route · 7 days",
        title: ["North to south,", "river by river."],
        intro: "Rivers make the best signposts. From the Vrbas and the Pliva, past the source of the Bosna, down to the Neretva and the Trebišnjica: this is what one week could look like. Swap any stop for your own.",
        day: "Day",
        cta: "Plan your own route",
        stops: [["Banja Luka", "Kastel fortress on the banks of the Vrbas"], ["Jajce", "The Pliva falls right in the middle of town"], ["Travnik", "Plava Voda spring and the old fortress"], ["Sarajevo", "Baščaršija and the source of the Bosna"], ["Mostar", "Stari Most over the Neretva"], ["Počitelj", "A stone fortress above the Neretva"], ["Trebinje", "Plane trees and the Arslanagić Bridge"]],
      },
      howTitle: ["A good beginning", "for every trip."],
      howIntro: "You don't need to know where to start. Start with what you love.",
      steps: [["Tell us what draws you in", "History, nature, food, or a little of everything. Choose your interests, budget, and travel dates."], ["Discover places that suit you", "Get recommendations from our curated selection of BiH destinations, with an explanation of why they may fit you."], ["Build your trip day by day", "Add places to your plan, track spending in BAM and rearrange it whenever you like."]],
      preview: {
        label: "Sample plan",
        interestsTitle: "What would you like to experience?",
        interests: ["History", "Nature", "Food", "Mountain", "Adventure", "Wine"],
        selected: [0, 1, 2],
        meta: ["3 days", "Medium budget", "Spring"],
        recommendationName: "Mostar",
        recommendationRegion: "Federation of BiH",
        why: "Why it fits",
        reason: "It suits your interests (history, food) and the selected season.",
        match: "Match",
        itineraryTitle: "Your plan",
        days: [["Day 1", "Sarajevo", "Baščaršija and Vrelo Bosne"], ["Day 2", "Mostar", "Stari Most and Kujundžiluk"], ["Day 3", "Počitelj", "The fortress and a view of the Neretva"]],
        budget: "Planned budget",
        budgetValue: "420 BAM",
      },
      closing: ["From Sarajevo to Trebinje.", "Begin with curiosity."],
      closingText: "Create an account in under a minute and get your first recommendations right away.",
      startExploring: "Start exploring",
      closingAlt: "Stari Most in Mostar at dusk, its stone towers lit up below Hum hill",
      closingPlace: "Mostar, Herzegovina",
      closingCaption: "Photo: Christian Lue, Unsplash · AI-animated",
      footer: "Trips begin closer than you think.",
      existingAccount: "Already have an account? Log in",
    },
    auth: { loginTitle: ["Welcome", "back."], registerTitle: ["Create", "your account."], loginDescription: "Log in to continue planning your trip.", registerDescription: "Save your interests and find a trip made for you.", displayName: "Display name", email: "Email", password: "Password", passwordHint: "At least 8 characters.", showPassword: "Show password", hidePassword: "Hide password", show: "Show", hide: "Hide", photoAlt: "Stari Most above the Neretva, Mostar's stone houses and Hum hill in afternoon light", photoPlace: "Stari Most, Mostar", photoCaption: "Photo: Yu Siang Teo, Unsplash", login: "Log in", register: "Register", submitting: "Please wait…", hasAccount: "Already have an account?", noAccount: "Don't have an account?", loginFailed: "Unable to sign in.", unexpectedError: "Something went wrong." },
    rec: { loadingProfile: "Loading your profile…", expired: "Your session has expired. Please log in again.", profileUnavailable: "Your profile is unavailable.", interestsSaveFailed: "Your interests could not be saved.", unavailable: "Recommendations are unavailable.", logout: "Log out", title: ["Where does", "curiosity take you?"], description: "Tell us what you love. Let’s find your next corner of Bosnia and Herzegovina.", interestsTitle: "What would you like to experience?", interestsHint: "Choose everything that appeals to you.", budget: "Your budget", budgetHint: "An approximate spending level, without BAM amounts.", days: "How many days do you have?", daysHint: "From a short break to a longer holiday.", daysUnit: "days", season: "When are you travelling?", seasonHint: "Every season has its own experience.", saved: ["We save interests to your profile.", "You can change your choices whenever you want."], find: "Show recommendations", finding: "Finding recommendations…", loading: "Loading recommendations…", shown: (count: number) => `Recommendations shown: ${count}.`, resultsTitle: "Places for your pace.", resultsDescription: "Your recommendations, ranked by the preferences you selected.", map: "Open map", why: "Why it fits", about: "About this destination", bestTime: "Best time to visit: ", points: "points", recommendationReason: { prefix: "It suits", fallback: "A curated starting suggestion for your trip.", interests: (tags: string) => `your interests (${tags})`, season: "the selected season", budget: "your budget", duration: "your trip length", conjunction: "and", usesSerialComma: true }, empty: ["First, your interests.", "Then, places worth getting to know."], eyebrow: "Recommendations made for you", start: "Begin", photoAlt: "The tekke at the spring of the Buna below a tall cliff in Blagaj, with a weir in the foreground", photoPlace: "Buna spring, Blagaj", photoCaption: "Photo: Mujo Hasanovic, Unsplash", flowLabel: "Your preferences", progress: "Steps", stepNames: ["Interests", "Budget", "Length", "Season"], stepOf: (current: number, total: number) => `Step ${current} of ${total}`, next: "Next", back: "Back", noInterestsHint: "With nothing selected, we recommend by budget, trip length and season.", selectedCount: (count: number) => (count === 0 ? "Nothing selected" : `Selected: ${count}`), budgetDetails: { budget: "Hostels, home cooking and public transport.", standard: "Comfortable stays and the odd day trip.", premium: "Boutique stays, guided tours, no rush." }, daysLabel: (count: number) => `${count} ${count === 1 ? "day" : "days"}`, daysWord: (count: number) => (count === 1 ? "day" : "days"), dayMarks: [[2, "Weekend"], [7, "A week"], [14, "Two weeks"]], fewerDays: "One day less", moreDays: "One day more", seasonDetails: { spring: "Full rivers and meadows in bloom.", summer: "Swimming, festivals and mountain peaks.", autumn: "Harvest, golden forests and quieter towns.", winter: "Skiing, snow and warm old bazaars." }, summaryLabel: "Your choices", edit: "Edit", editStep: (label: string) => `Edit step: ${label}`, noInterests: "No interests", budgetLabel: (label: string) => `${label} budget`, searching: "Finding places for your pace…", resultsEyebrow: "Your recommendations", topPick: "Best match", reasons: { interests: "Interests", season: "Season", budget: "Budget", duration: "Length" }, matched: "matched", notMatched: "not matched", open: "Open destination", less: "Less", retry: "Try again", emptyResultsTitle: "We have no place for this choice yet.", emptyResultsText: "Try another season or trip length, or browse all destinations.", exploreAll: "Explore all destinations", photo: "Photo", descriptionAttribution: "Text source: Wikipedia", interestPhotos: { historija: ["Radimlja near Stolac", "Stone stećci at the Radimlja necropolis, a row of cypresses behind them"], kultura: ["Baščaršija, Sarajevo", "The Sebilj fountain and a mosque in Baščaršija, people crossing the square"], priroda: ["Kravica", "The Kravica waterfall among lush greenery"], planina: ["Herzegovina mountains", "Rocky peaks above green slopes"], avantura: ["Rafting on the Neretva", "A raft on the turquoise Neretva deep in its canyon"], hrana: ["Lepinja, Sarajevo", "Fresh lepinja flatbreads on a wooden board"], vino: ["Vineyards near Međugorje", "Rows of vines leading to the hills of Herzegovina"], rijeka: ["Una", "The Una from above, rapids between rocks and green banks"] }, interestOptions: [["historija", "History"], ["kultura", "Culture"], ["priroda", "Nature"], ["planina", "Mountain"], ["avantura", "Adventure"], ["hrana", "Food"], ["vino", "Wine"], ["rijeka", "River"]], budgets: [["budget", "Lower"], ["standard", "Medium"], ["premium", "Higher"]], seasons: [["spring", "Spring"], ["summer", "Summer"], ["autumn", "Autumn"], ["winter", "Winter"]] },
    destination: { country: "Bosnia and Herzegovina", loading: "Loading destination…", retry: "Try again", errorTitle: "We cannot load this destination right now.", errorText: "Try again in a moment." },
    destinationPage: {
      arrival: {
        back: "All destinations",
        elevation: (value: string) => `${value} m above sea level`,
        population: (value: string, count: number) => `${value} ${count === 1 ? "resident" : "residents"}`,
        distance: (value: string) => `${value} km from Sarajevo as the crow flies`,
        photo: "Photo",
        photoAlt: (name: string) => `Photo of ${name}`,
        facts: "Destination facts",
      },
      weather: {
        open: "Open the 7-day forecast",
        title: "The next 7 days",
        days: "Forecast days",
        climate: (month: string, value: string, period: string) => `${month} average: ${value} °C (${period})`,
        average: (value: string) => `Average ${value}°`,
        unavailable: "Forecast unavailable right now",
        stale: (time: string) => `Showing the last forecast from ${time}.`,
        precipitation: "Chance of rain",
        amount: "Amount",
        wind: "Wind",
        low: "Low",
        high: "High",
        close: "Close",
      },
      story: {
        title: "About the place",
        readMore: "Read the full description",
        readLess: "Show less",
        whenToGo: "When to go",
        howLong: "How long to stay",
        allYear: "all year",
        budget: "Daily spend",
        budgetNote: "Per person, approximate.",
        budgetParts: { mealsAndDrinks: "Food and drink", admissions: "Admissions" },
        budgetExcludes: (items: readonly string[]) => `Excludes ${new Intl.ListFormat("en", { type: "conjunction" }).format(items.map((item) => budgetExclusions.en[item] ?? item))}.`,
        currency: "BAM",
        tags: "Tags",
        empty: "A description for this destination isn't available yet.",
        languageNote: { bs: "This description is only available in Bosnian.", en: "This description is only available in English." },
      },
      compass: {
        title: (radius: string) => `Places within ${radius}`,
        titlePlain: "Places",
        intro: "Places from OpenStreetMap around the centre. The compass in the corner of the map shows the direction and distance of each, even those outside the view.",
        introNoMap: "Places from OpenStreetMap near this destination.",
        all: "All places",
        open: "Open the places map",
        empty: "We don't have nearby places for this destination yet.",
        error: "Places can't be loaded right now.",
        retry: "Try again",
        legend: "Place categories",
        featured: "Featured places",
        directions: { north: "N", east: "E", south: "S", west: "W" },
      },
      map: {
        mode: "Map view",
        night: "Map",
        satellite: "Satellite",
        satelliteAgain: (time: string) => `Satellite again in ${time}`,
        busy: (time: string) => `The map is busy right now. Try again in ${time}.`,
        unavailable: "The map isn't available right now. The list of places still works.",
        stalled: "The map isn't loading.",
        retry: "Try again",
        loading: "Loading map…",
        zoomIn: "Zoom in",
        zoomOut: "Zoom out",
        showAll: "Show all places",
        reset: "Back to centre",
        controls: "Map controls",
        region: (name: string) => `Map of ${name}`,
        attribution: "Show map attribution",
        ctrlScroll: "Hold Ctrl and scroll to zoom the map",
        cmdScroll: "Hold ⌘ and scroll to zoom the map",
        twoFingers: "Use two fingers to move the map",
      },
      explorer: {
        title: "Places",
        close: "Close",
        searchLabel: "Search places",
        searchPlaceholder: "Search by name, address or cuisine",
        clearSearch: "Clear search",
        noResults: (query: string) => `No places match "${query}".`,
        emptyGroup: "There are no places in this category yet.",
        count: (count: number) => `${count} ${count === 1 ? "place" : "places"}`,
        sort: "Order",
        nearest: "Nearest",
        alphabetical: "A–Z",
        groupsLabel: "Place categories",
        groups: { all: "All", restaurants: "Restaurants", cafes: "Cafés", attractions: "Attractions", museums: "Museums", viewpoints: "Viewpoints", nature: "Nature" },
        back: "All places",
        fromCentre: (distance: string) => `${distance} from the centre`,
        directions: "Directions",
        save: "Save",
        saved: "Saved",
        savedMessage: "Place saved.",
        removedMessage: "Place removed from saved.",
        saveError: "The change could not be saved.",
        saveLoadError: "Saved places are currently unavailable.",
        copyAddress: "Copy address",
        addressCopied: "Address copied",
        address: "Address",
        cuisine: "Cuisine",
        price: "Price level",
        prices: { budget: "Lower", standard: "Medium", premium: "Higher" },
        phone: "Phone",
        website: "Website",
        sourceOsm: "Source: OpenStreetMap",
        sourceManual: "Editorial entry",
        verified: (date: string) => `verified ${date}`,
        showMap: "Show map",
        showList: "Show list",
        details: "Details",
        loading: "Loading all places…",
        error: "Places can't be loaded right now.",
        retry: "Try again",
      },
      nearby: {
        title: "Next stop",
        intro: "The closest destinations, measured as the crow flies.",
        error: "Nearby destinations can't be loaded right now.",
        retry: "Try again",
        loading: "Loading nearby destinations",
      },
      favorite: {
        save: "Save",
        saved: "Saved",
        loginRequired: "Log in to save this destination",
        added: "Destination saved.",
        removed: "Destination removed from saved.",
        loadError: "Saved destinations are currently unavailable.",
        error: "The change could not be saved.",
      },
      closing: {
        title: "Save this destination for your trip.",
        planner: "Add it to a trip you already have, or start a new one.",
        accommodation: "Accommodation for this destination is coming soon.",
        backToExplore: "Back to Explore",
      },
      notFound: {
        text: "This destination doesn't exist or was removed.",
        link: "See all destinations",
      },
    },
  },
} as const;
