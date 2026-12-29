// Builds the nine landscapes of /recommendations: one upright 3:4 picture for every interest, in its natural colour.
// (The other photos of the site go through grade-photo.mjs; here every landscape keeps the colour of its own subject.)
//
// The originals stay out of the repo. Put them in one folder, named by the interest (planina.jpg, priroda.jpg...).
// Authors, licences and links are in app/recommendations/interest-photos.ts.
//
// usage: node scripts/build-landscapes.mjs <folder with originals>
import sharp from "sharp";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) {
  console.error("usage: node scripts/build-landscapes.mjs <folder with originals>");
  process.exit(1);
}

const WIDTH = 1200;
const HEIGHT = 1600;

/** Where the subject is, as shares of the original: the middle of the crop, its top and its height. */
const LANDSCAPES = {
  planina: { to: "landscape-planina-sporisevic.jpg", centre: 0.72, top: 0.06, height: 0.74, contrast: 1.12 },
  priroda: { to: "landscape-priroda-jakub-moravec.jpg", centre: 0.42, top: 0.04, height: 0.92 },
  avantura: { to: "landscape-avantura-nh53.jpg", centre: 0.545, top: 0.12, height: 0.86 },
  rijeka: { to: "landscape-rijeka-sporisevic.jpg", centre: 0.315, top: 0.2, height: 0.62 },
  historija: { to: "landscape-historija-boris-maric.jpg", centre: 0.53, top: 0.1, height: 0.82 },
  kultura: { to: "landscape-kultura-hongbin.jpg", centre: 0.275, top: 0, height: 1 },
  hrana: { to: "landscape-hrana-nancy-hann.jpg", centre: 0.6, top: 0.2, height: 0.56 },
  vino: { to: "landscape-vino-piotr-frydecki.jpg", centre: 0.43, top: 0.03, height: 0.9 },
  more: { to: "landscape-more-zac-wolff.jpg", centre: 0.335, top: 0, height: 1 },
};

const within = (value, max) => Math.round(Math.min(Math.max(value, 0), max));

for (const [interest, { to, centre, top, height, contrast }] of Object.entries(LANDSCAPES)) {
  // Upright first: some originals carry their rotation only in EXIF.
  const { data, info } = await sharp(join(folder, `${interest}.jpg`)).rotate().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const cropHeight = Math.round(info.height * height);
  const cropWidth = Math.min(info.width, Math.round((cropHeight * WIDTH) / HEIGHT));
  let picture = sharp(data, { raw: info }).extract({
    left: within(centre * info.width - cropWidth / 2, info.width - cropWidth),
    top: within(top * info.height, info.height - cropHeight),
    width: cropWidth,
    height: cropHeight,
  }).resize(WIDTH, HEIGHT);

  if (contrast) {
    // Snow against a white sky: away from the mean brightness, so the picture gets no darker.
    const pixels = await picture.png().toBuffer();
    const { channels: [grey] } = await sharp(pixels).greyscale().stats();
    picture = sharp(pixels).linear(contrast, grey.mean * (1 - contrast));
  }

  const file = await picture.jpeg({ quality: 82, mozjpeg: true, progressive: true }).toFile(join("public", to));
  console.log(`${to}: crop ${cropWidth} x ${cropHeight}, ${Math.round(file.size / 1024)} KB`);
}
