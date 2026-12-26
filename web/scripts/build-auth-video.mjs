// Builds the river of the login and register screens from Helifilm's portrait reel (used with their permission).
//
// The source (720x1280, 23 s) stays out of the repo; keep it in web/public/videos/ (ignored by git).
// - Two pieces, both cut on shot changes: it opens on Stari Most, and the Kravica shot from the start closes the loop.
//   The title card at the end is left out.
// - The top 230 px carry burned-in lyrics, so they are cropped away. Helifilm's logo, bottom right, stays in the picture.
// - The grade follows grade-photo.mjs: blacks lifted toward forest night, whites rolled off toward limestone, calmer colour.
// - No sound: the video plays muted behind a form.
//
// Needs ffmpeg on PATH.
// usage: node scripts/build-auth-video.mjs [public/videos/Bosna_i_Hercegovina_helifilm.mp4]
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";

const input = process.argv[2] ?? "public/videos/Bosna_i_Hercegovina_helifilm.mp4";
const VIDEO = "public/auth-bih-helifilm.mp4";
const POSTER = "public/auth-bih-helifilm.jpg";

/** Seconds in the source, [from, to), each on a cut. */
const PIECES = [[1.4, 20.48], [0.68, 1.4]];
const CROP = "crop=720:1050:0:230";
// Straight lines from forest night (#10211d, 60 %) to limestone (#f2ece0), per channel.
const GRADE = "eq=saturation=.78:contrast=1.05:brightness=-.035,curves=r='0/.038 1/.95':g='0/.077 1/.925':b='0/.068 1/.88'";

const trims = PIECES.map(([from, to], index) => `[0:v]trim=${from}:${to},setpts=PTS-STARTPTS[p${index}]`).join(";");
const joined = PIECES.map((_, index) => `[p${index}]`).join("");
const filter = `${trims};${joined}concat=n=${PIECES.length}:v=1,${CROP},${GRADE},format=yuv420p[v]`;

const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });

ffmpeg("-i", input, "-filter_complex", filter, "-map", "[v]", "-an", "-map_metadata", "-1",
  "-c:v", "libx264", "-preset", "slow", "-crf", "31", "-profile:v", "high", "-movflags", "+faststart", VIDEO);
// The first frame, so the picture does not jump when the video takes over.
ffmpeg("-i", VIDEO, "-frames:v", "1", "-q:v", "3", POSTER);

for (const file of [VIDEO, POSTER]) console.log(`${file}: ${(statSync(file).size / 1024).toFixed(0)} KB`);
