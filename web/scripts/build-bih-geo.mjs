// Builds web/app/lib/bih-geo.ts from Natural Earth 1:10m (public domain).
// Data: download ne_10m_admin_0_countries, ne_10m_rivers_lake_centerlines and
// ne_10m_rivers_europe (GeoJSON, github.com/nvkelso/natural-earth-vector) into one folder
// as countries10.geojson, rivers10.geojson and rivers_eu.geojson.
// usage: node scripts/build-bih-geo.mjs <data dir> app/lib/bih-geo.ts
import { readFileSync, writeFileSync } from "node:fs";

const [dir, out] = process.argv.slice(2);
const countries = JSON.parse(readFileSync(`${dir}/countries10.geojson`, "utf8"));
const bih = countries.features.find((f) => f.properties.ADM0_A3 === "BIH");
const ring = bih.geometry.coordinates[0];

let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
for (const [lon, lat] of ring) {
  minLon = Math.min(minLon, lon); maxLon = Math.max(maxLon, lon);
  minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
}
const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
const WIDTH = 1000;
const scale = WIDTH / ((maxLon - minLon) * k);
const HEIGHT = Math.round((maxLat - minLat) * scale);
const project = ([lon, lat]) => [(lon - minLon) * k * scale, (maxLat - lat) * scale];

const outline = ring.map(project);

// ---------- geometry helpers ----------
function perpDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  if (!len) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = perpDist(points[i], points[s], points[e]);
      if (d > max) { max = d; idx = i; }
    }
    if (max > tolerance && idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return points.filter((_, i) => keep[i]);
}
function simplifyRing(points, tolerance) {
  // Split the closed ring at its farthest pair so the endpoints are stable.
  const open = points.slice(0, -1);
  let far = 0, best = 0;
  for (let i = 1; i < open.length; i++) {
    const d = Math.hypot(open[i][0] - open[0][0], open[i][1] - open[0][1]);
    if (d > best) { best = d; far = i; }
  }
  const a = simplify(open.slice(0, far + 1), tolerance);
  const b = simplify([...open.slice(far), open[0]], tolerance);
  return [...a, ...b.slice(1, -1)];
}
function inside(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function boundaryDist(p, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, perpDist(p, poly[j], poly[i]));
  return d;
}
const r1 = (n) => Math.round(n * 10) / 10;
const toPath = (pts, close) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}${close ? "Z" : ""}`;

// ---------- outline ----------
const heroOutline = simplifyRing(outline, 0.9);
const logoOutline = simplifyRing(outline, 22);

// Pole of inaccessibility: the hero scales the shape around this point.
let anchor = [0, 0], radius = 0;
for (let step = 8, cx = WIDTH / 2, cy = HEIGHT / 2, span = WIDTH; step >= 0.5; step /= 4) {
  for (let x = cx - span / 2; x <= cx + span / 2; x += step) {
    for (let y = cy - span / 2; y <= cy + span / 2; y += step) {
      if (!inside([x, y], outline)) continue;
      const d = boundaryDist([x, y], outline);
      if (d > radius) { radius = d; anchor = [x, y]; }
    }
  }
  cx = anchor[0]; cy = anchor[1]; span = step * 8;
}

// ---------- rivers ----------
const riverSources = [
  ["rivers10.geojson", ["Sava", "Drina"]],
  ["rivers_eu.geojson", ["Una", "Vrbas", "Bosna", "Neretva"]],
];
const rivers = [];
for (const [file, names] of riverSources) {
  const data = JSON.parse(readFileSync(`${dir}/${file}`, "utf8"));
  for (const name of names) {
    const lines = data.features
      .filter((f) => f.properties.name === name)
      .flatMap((f) => (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates))
      // rivers_europe also tags the Šuica–Trebižat karst line (rising near Kupres) as "Neretva".
      .filter((line) => !(name === "Neretva" && line[0][0] < 17.5))
      // Drina is digitised from its mouth upstream; draw every river in the direction it flows.
      .map((line) => (name === "Drina" ? [...line].reverse() : line));
    const runs = [];
    for (const line of lines) {
      let run = [];
      for (const coord of line) {
        const p = project(coord);
        // Border rivers (Sava, Drina, Una) sit on the outline: keep what hugs it.
        const keep = inside(p, outline) || boundaryDist(p, outline) < 7;
        if (keep) run.push(p);
        else { if (run.length > 1) runs.push(run); run = []; }
      }
      if (run.length > 1) runs.push(run);
    }
    // Join runs end-to-start where they touch, then keep runs with some length.
    const merged = [];
    for (const run of runs) {
      const last = merged[merged.length - 1];
      if (last && Math.hypot(last.at(-1)[0] - run[0][0], last.at(-1)[1] - run[0][1]) < 2) last.push(...run.slice(1));
      else merged.push([...run]);
    }
    const kept = merged
      .map((run) => simplify(run, 1.2))
      .filter((run) => run.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) : 0), 0) > 25);
    const longest = kept.reduce((best, run) => (run.length > best.length ? run : best), kept[0]);
    const label = longest[Math.floor(longest.length * 0.5)];
    rivers.push({ name, d: kept.map((run) => toPath(run, false)).join(" "), label: [r1(label[0]), r1(label[1])], runs: kept.length, pts: kept.reduce((s, r) => s + r.length, 0) });
  }
}

// ---------- pins (illustration only: decorative positions on the landing-page map) ----------
const places = {
  "Banja Luka": [17.191, 44.7722],
  Jajce: [17.2706, 44.3419],
  Travnik: [17.6658, 44.2264],
  Sarajevo: [18.4131, 43.8563],
  Jahorina: [18.565, 43.735],
  "Bjelašnica": [18.26, 43.715],
  Mostar: [17.8081, 43.3433],
  "Počitelj": [17.7319, 43.1342],
  Trebinje: [18.3439, 42.7117],
  Neum: [17.6156, 42.9236],
  "Višegrad": [19.2925, 43.7822],
};
const pins = Object.fromEntries(Object.entries(places).map(([name, c]) => {
  const p = project(c);
  if (!inside(p, outline)) console.warn("pin outside outline:", name);
  return [name, [r1(p[0]), r1(p[1])]];
}));

// Brand mark: the coarse outline fitted to a 40 x 40 box, centred.
const logoScale = 34 / Math.max(WIDTH, HEIGHT);
const logoX = 3 + (34 - WIDTH * logoScale) / 2;
const logoY = 3 + (34 - HEIGHT * logoScale) / 2;
const toLogo = ([x, y]) => [logoX + x * logoScale, logoY + y * logoScale];

const ts = `// Bosnia and Herzegovina as drawing data. Generated by scripts/build-bih-geo.mjs
// from Natural Earth 1:10m (public domain, naturalearthdata.com): admin-0
// countries for the outline, rivers_lake_centerlines (Sava, Drina) and
// rivers_europe (Una, Vrbas, Bosna, Neretva). Equirectangular projection
// scaled by cos(${(((minLat + maxLat) / 2)).toFixed(2)}°), north up, ${WIDTH} units wide. Do not edit by hand.
//
// Assumption (flagged for review): this is a design asset for the landing
// page, not destination content. Pin positions only place labels on the
// illustration; destination coordinates used by the product live in the database.

export const BIH_SIZE = { width: ${WIDTH}, height: ${HEIGHT} } as const;

/** The projection behind every shape here: x = (lon - minLon) * kScale, y = (maxLat - lat) * scale. */
export const BIH_PROJECTION = { minLon: ${minLon.toFixed(6)}, maxLat: ${maxLat.toFixed(6)}, kScale: ${(k * scale).toFixed(6)}, scale: ${scale.toFixed(6)} } as const;

/** Closed outline as flat [x0, y0, x1, y1, ...] pairs, for clip paths rebuilt per frame. */
export const BIH_OUTLINE: readonly number[] = [${heroOutline.flatMap(([x, y]) => [r1(x), r1(y)]).join(",")}];

export const BIH_OUTLINE_PATH = "${toPath(heroOutline, true)}";

/** The point deepest inside the outline and its distance to the border. */
export const BIH_CORE = { x: ${r1(anchor[0])}, y: ${r1(anchor[1])}, radius: ${Math.floor(radius * 10) / 10} } as const;

/** Main rivers, each drawn in the direction it flows, with a point for its label. */
export const BIH_RIVERS: readonly { name: string; d: string; label: readonly [number, number] }[] = [
${rivers.map((r) => `  { name: "${r.name}", d: "${r.d}", label: [${r.label[0]}, ${r.label[1]}] },`).join("\n")}
];

/** Decorative pin positions in the outline's coordinate space. */
export const BIH_PINS: Readonly<Record<string, readonly [number, number]>> = {
${Object.entries(pins).map(([n, [x, y]]) => `  "${n}": [${x}, ${y}],`).join("\n")}
};

/** Coarse outline fitted to a 40 x 40 box for the brand mark; map points with x * scale + x0. */
export const BIH_LOGO = {
  path: "${toPath(logoOutline.map(toLogo), true)}",
  scale: ${logoScale.toFixed(5)},
  x0: ${logoX.toFixed(3)},
  y0: ${logoY.toFixed(3)},
} as const;
`;
writeFileSync(out, ts);
console.log({ WIDTH, HEIGHT, heroPts: heroOutline.length, logoPts: logoOutline.length, anchor, radius, rivers: rivers.map((r) => [r.name, r.label]) });
