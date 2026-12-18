/**
 * Photographs behind the interest arches. Decoration for the choice, not destination content:
 * place names and descriptions are in the i18n dictionary (rec.interestPhotos). Every credit stays
 * visible next to its photo; Commons photos also name their licence.
 * All were graded with scripts/grade-photo.mjs (options in its header).
 */
export type InterestPhoto = {
  src: string;
  author: string;
  source: "Unsplash" | "Wikimedia Commons";
  /** Shown for Commons photos; Unsplash photos use the Unsplash License. */
  license?: string;
  url: string;
};

export const interestPhotos: Record<string, InterestPhoto> = {
  historija: {
    src: "/rec-historija-radimlja-boris-maric.jpg",
    author: "Boris Maric",
    source: "Wikimedia Commons",
    license: "CC0",
    url: "https://commons.wikimedia.org/wiki/File:Radimlja_necropolis_near_Stolac.JPG",
  },
  kultura: {
    src: "/rec-kultura-bascarsija-hongbin.jpg",
    author: "Hongbin",
    source: "Unsplash",
    url: "https://unsplash.com/photos/OT8bxxMA3j0",
  },
  priroda: {
    src: "/rec-priroda-kravica-jakub-moravec.jpg",
    author: "Jakub Moravec",
    source: "Unsplash",
    url: "https://unsplash.com/photos/BbSJgwVE5k4",
  },
  planina: {
    src: "/rec-planina-stefan-kostic.jpg",
    author: "Stefan Kostić",
    source: "Unsplash",
    url: "https://unsplash.com/photos/9ky2BVnQXGM",
  },
  avantura: {
    src: "/rec-avantura-neretva-nh53.jpg",
    author: "NH53",
    source: "Wikimedia Commons",
    license: "CC BY 2.0",
    url: "https://commons.wikimedia.org/wiki/File:Rafting_on_the_Neretva_River_(3886718503).jpg",
  },
  hrana: {
    src: "/rec-hrana-lepinja-nancy-hann.jpg",
    author: "Nancy Hann",
    source: "Unsplash",
    url: "https://unsplash.com/photos/cnktbiZJICw",
  },
  vino: {
    src: "/rec-vino-medjugorje-piotr-frydecki.jpg",
    author: "Piotr Frydecki",
    source: "Wikimedia Commons",
    license: "CC BY-SA 3.0",
    url: "https://commons.wikimedia.org/wiki/File:Medziugorie_-_Me%C4%91ugorje_02.JPG",
  },
  rijeka: {
    src: "/rec-rijeka-una-sporisevic.jpg",
    author: "Sporisevic Photography",
    source: "Unsplash",
    url: "https://unsplash.com/photos/yOaSD0P8sG4",
  },
};
