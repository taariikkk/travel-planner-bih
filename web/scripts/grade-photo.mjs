// Applies the home page "Tok" grade to a photo so every image shares one look:
// shadows lifted toward forest night (#10211d), highlights rolled off toward
// limestone, calmer saturation and a soft vignette. Output is a progressive JPEG.
//
// usage: node scripts/grade-photo.mjs <input.jpg> <public/output.jpg> [options]
//   --width 2560        long edge for full-bleed photos (use ~1600-2000 for chapter images)
//   --saturation 0.8    1 keeps the original saturation
//   --hue 0             hue rotation in degrees (small positive values cool greens toward teal)
//   --brightness 0.9
//   --lift 0.6          0..1, how far blacks move toward forest night
//   --contrast 1.05
//   --vignette 0.4      0..1
// The photos on the home page used: Sutjeska --saturation .7 --hue 8 --brightness .86 --lift .75 --vignette .5 --contrast 1.08,
// Mostar at dusk --saturation .96 --brightness 1.02 --lift .5 --vignette .35 --contrast 1.02.
// The explore hero (Lukomir, a midday photo) used --saturation .6 --hue 8 --brightness .8 --lift .8 --contrast 1.08 --vignette .55.
// The recommendations hero (Blagaj, daylight) used --saturation .62 --hue 8 --brightness .8 --lift .8 --contrast 1.08 --vignette .55;
// its eight interest arches used --width 1200 --saturation .72 --hue 6 --brightness .86 --lift .7 --contrast 1.06 --vignette .45.
// The login and register arch (Stari Most, Yu Siang Teo) used the Blagaj settings: --saturation .62 --hue 8 --brightness .8 --lift .8 --contrast 1.08 --vignette .55.
import sharp from "sharp";

const [input, output, ...rest] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node scripts/grade-photo.mjs <input> <output> [--width n] [--saturation n] [--hue n] [--brightness n] [--lift n] [--contrast n] [--vignette n]");
  process.exit(1);
}
const options = { width: 2560, saturation: 0.8, hue: 0, brightness: 0.9, lift: 0.6, contrast: 1.05, vignette: 0.4 };
for (let i = 0; i < rest.length; i += 2) {
  const key = rest[i].replace(/^--/, "");
  if (!(key in options)) throw new Error(`Unknown option ${rest[i]}`);
  options[key] = Number(rest[i + 1]);
}

const NIGHT = [16, 33, 29];
const LIMESTONE = [242, 236, 224];

const resized = sharp(input).rotate().resize({ width: options.width, height: options.width, fit: "inside", withoutEnlargement: true });
const { info } = await resized.clone().toBuffer({ resolveWithObject: true });

// Per channel: out = in * a + b. b lifts blacks toward night, a rolls whites off toward limestone.
const b = NIGHT.map((channel) => channel * options.lift);
const a = LIMESTONE.map((channel, i) => ((channel - b[i]) / 255) * options.contrast);
const offset = b.map((value, i) => value + (128 - (128 * a[i] + value)) * 0.6);

const edge = (strength, base) => Math.round(255 - base * strength);
const vignette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">
  <defs><radialGradient id="v" cx="50%" cy="48%" r="75%">
    <stop offset="55%" stop-color="#fff"/>
    <stop offset="100%" stop-color="rgb(${edge(options.vignette, 150)},${edge(options.vignette, 128)},${edge(options.vignette, 132)})"/>
  </radialGradient></defs>
  <rect width="100%" height="100%" fill="url(#v)"/></svg>`);

const result = await resized
  .modulate({ saturation: options.saturation, hue: options.hue, brightness: options.brightness })
  .linear(a, offset)
  .composite([{ input: vignette, blend: "multiply" }])
  .jpeg({ quality: 84, mozjpeg: true, progressive: true, chromaSubsampling: "4:4:4" })
  .toFile(output);

console.log(`${output}: ${result.width} x ${result.height}, ${Math.round(result.size / 1024)} KB`);
