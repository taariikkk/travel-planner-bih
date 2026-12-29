import type { Interest } from "../lib/recommendation-choice";

/**
 * The nine landscapes: a photo and a colour for every interest. They stand for the interest and are not destination content;
 * what is on them is described in the i18n dictionary (rec.landscapePhotos). scripts/build-landscapes.mjs cuts them from the
 * originals. The credit stays on the photo, and the links to its source and licence are in the list at the end of the page.
 */
export type InterestPhoto = {
  src: string;
  author: string;
  source: "Unsplash" | "Wikimedia Commons";
  license: string;
  licenseUrl: string;
  url: string;
  /** Which part of the photo stays when its height is cut: 0 the top, 1 the bottom. */
  focusY: number;
  /** The colour of the interest: `line` is drawn, `tint` is a little lighter so that words can be read on the night. */
  line: string;
  tint: string;
};

const unsplash = { source: "Unsplash", license: "Unsplash License", licenseUrl: "https://unsplash.com/license" } as const;

export const interestPhotos: Record<Interest, InterestPhoto> = {
  planina: {
    ...unsplash, src: "/landscape-planina-sporisevic.jpg", author: "Sporisevic Photography", url: "https://unsplash.com/photos/EeNBQewq7RM",
    focusY: 0.42, line: "#a9c6e6", tint: "#b4cfeb",
  },
  priroda: {
    ...unsplash, src: "/landscape-priroda-jakub-moravec.jpg", author: "Jakub Moravec", url: "https://unsplash.com/photos/BbSJgwVE5k4",
    focusY: 0.42, line: "#97bd57", tint: "#a6cb67",
  },
  avantura: {
    source: "Wikimedia Commons", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0",
    src: "/landscape-avantura-nh53.jpg", author: "NH53",
    url: "https://commons.wikimedia.org/wiki/File:Rafting_on_the_Neretva_River_(3886718503).jpg",
    focusY: 0.62, line: "#ff7043", tint: "#ff8a63",
  },
  rijeka: {
    ...unsplash, src: "/landscape-rijeka-sporisevic.jpg", author: "Sporisevic Photography", url: "https://unsplash.com/photos/yOaSD0P8sG4",
    focusY: 0.5, line: "#5dc1ac", tint: "#6fd0bb",
  },
  historija: {
    source: "Wikimedia Commons", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    src: "/landscape-historija-boris-maric.jpg", author: "Boris Maric",
    url: "https://commons.wikimedia.org/wiki/File:Radimlja_necropolis_near_Stolac.JPG",
    focusY: 0.45, line: "#dccaa3", tint: "#e3d3b0",
  },
  kultura: {
    ...unsplash, src: "/landscape-kultura-hongbin.jpg", author: "Hongbin", url: "https://unsplash.com/photos/OT8bxxMA3j0",
    focusY: 0.3, line: "#c48a63", tint: "#dfa27b",
  },
  hrana: {
    ...unsplash, src: "/landscape-hrana-nancy-hann.jpg", author: "Nancy Hann", url: "https://unsplash.com/photos/cnktbiZJICw",
    focusY: 0.45, line: "#f2c14e", tint: "#f2c14e",
  },
  vino: {
    source: "Wikimedia Commons", license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    src: "/landscape-vino-piotr-frydecki.jpg", author: "Piotr Frydecki",
    url: "https://commons.wikimedia.org/wiki/File:Medziugorie_-_Me%C4%91ugorje_02.JPG",
    focusY: 0.45, line: "#cf4f70", tint: "#ec7f9a",
  },
  more: {
    ...unsplash, src: "/landscape-more-zac-wolff.jpg", author: "Zac Wolff", url: "https://unsplash.com/photos/WRgFsiqqGIg",
    focusY: 0.5, line: "#3d9be0", tint: "#62b1ec",
  },
};

const whole = (words: string) => words.replaceAll(" ", "\u00a0");

/** The credit on the photo itself: "Foto: Jakub Moravec, Unsplash". Where it needs two lines, the second one starts after the author. */
export const photoCredit = (label: string, { author, source, license }: InterestPhoto) =>
  `${whole(`${label}: ${author}`)}, ${whole(source === "Unsplash" ? source : license)}`;
