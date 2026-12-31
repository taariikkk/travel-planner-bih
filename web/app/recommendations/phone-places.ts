import { mix, smooth, softPath } from "../lib/landscape-strips";
import { nameSpacing, nameTop, phoneOutline, phonePicture, type PhoneSize, phoneWave, TAGS_GAP } from "../lib/places-layout";
import { PHONE_LINE_Y, phoneRibbon, phoneStream, seenRuns } from "../lib/ribbon-paths";
import type { Ground } from "./ground";
import { px } from "../components/tok/parts";
import type { RibbonParts, RowParts } from "./place-parts";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Where the photo of a place begins now, from the top of its row. */
const leadOf = (row: RowParts) => row.lead.get() * smooth(row.open.get());

/** The credit stands this far above the foot of a small picture and of a large one, or this far under the top beside the name. */
const CREDIT = { small: 17, large: 13, up: 20 } as const;

type RowNow = {
  size: PhoneSize; width: number; height: number;
  /** How open the row is, and how near the mouse. */
  open: number; nearer: number;
};

/** A row on a phone: a picture as wide as the page, that grows into the photo with the name and the words under it. */
export function drawPhoneRow(row: RowParts, { size, width, height, open, nearer }: RowNow) {
  const grown = smooth(open);
  const lead = leadOf(row);
  const photo = mix(Math.min(height, size.closed), size.photo, grown);

  row.strip.style.transform = `translateY(${px(lead)})`;
  row.strip.style.clipPath = `path("${softPath(...phoneOutline({ slot: row.slot.get(), width, height: photo, open: grown }))}Z")`;
  const picture = phonePicture({ width, full: size.photo, height: photo, aspect: row.aspect, focusY: Number(row.picture.dataset.focus), open: grown });
  row.picture.style.width = px(picture.size.width);
  row.picture.style.height = px(picture.size.height);
  row.picture.style.transform = `translate(${px(picture.x)}, ${px(picture.y)}) scale(${picture.scale.toFixed(4)})`;
  row.shade.style.transform = `translateX(${px(-70 * nearer)})`;
  row.shade.style.opacity = ((1 - grown) * (1 - 0.12 * nearer)).toFixed(3);

  // The credit goes where the row is still small, and comes back in the corner of the large photo.
  const large = open >= 0.5;
  row.credit.toggleAttribute("data-large", large);
  row.credit.style.transform = row.up && !large ? `translateY(${px(lead + CREDIT.up)})` : `translateY(calc(${px(lead + photo - (large ? CREDIT.large : CREDIT.small))} - 100%))`;
  row.credit.style.opacity = Math.abs(1 - 2 * open).toFixed(3);

  const small = size.name * row.scales.closed;
  const top = mix(nameTop({ height, small, tags: row.tagsHeight, open: 0 }), lead + photo + 22, grown);
  const scale = mix(row.scales.closed, row.scales.open, grown);
  const pull = 9 * nearer;
  row.name.style.transform = `translate(${px(pull - 1)}, ${px(top)}) scale(${scale.toFixed(4)})`;
  row.name.style.letterSpacing = `${nameSpacing(open).toFixed(4)}em`;
  row.tags.style.transform = `translate(${px(pull)}, ${px(top + small + TAGS_GAP)})`;
  row.tags.style.opacity = clamp(1 - open * 3, 0, 1).toFixed(3);
  const said = smooth((open - 0.5) * 2);
  row.words.style.visibility = said < 0.004 ? "hidden" : "";
  row.words.style.opacity = said.toFixed(3);
  row.words.style.transform = `translateY(${px(top + size.name * scale + 16 + 14 * (1 - grown))})`;
}

/** So far beside the page a ribbon goes on, for a finger that swipes the landscapes faster than they are drawn. */
const AHEAD = 200;

type RibbonNow = {
  ground: Ground; index: number;
  /** The place it flows to. */
  row: RowParts | undefined;
  lent: SVGPathElement;
};

/**
 * A ribbon on a phone. That of the first place begins at the line under the name, so it is drawn in the picture of the
 * landscapes (`lent`) and goes along when they are swiped. Beside a place further down it comes in from the right edge.
 */
export function drawPhoneRibbon(ribbon: RibbonParts, { ground, index, row, lent }: RibbonNow) {
  const { lines, swiped, width } = ground;
  const { left, right, share } = lines[index];
  const flow = row ? clamp(ribbon.flow.get(), 0, 1) : 0;
  const lane = ribbon.lane.get();
  const slot = row?.slot.get() ?? 0;
  const top = row ? row.y.get() + leadOf(row) : 0;
  const bank = (x: number) => top + phoneWave(slot, x);
  const light = (drawn: number) => (clamp(ribbon.fade.get(), 0, 1) * clamp(drawn / 26 - 0.15, 0, 1)).toFixed(3);

  const joined = flow > 0.004 && (ribbon.from === "leftwards" || ribbon.from === "rightwards");
  lent.style.display = share > 0.004 || joined ? "" : "none";
  if (joined) {
    const towards = ribbon.from === "leftwards" ? -1 : 1;
    const run = phoneRibbon({
      lane, right, towards, flow, crowd: lines[index + towards]?.open ?? 0,
      // The line is always drawn from its right end, so a ribbon that goes on there begins where the line has come to.
      left: towards < 0 ? left : mix(right, left, share),
      bank: (x) => bank(x - swiped),
      until: towards < 0 ? Math.max(-30, swiped - AHEAD) : swiped + width + AHEAD,
    });
    lent.setAttribute("d", softPath(seenRuns([run], towards < 0 ? share : 1, flow)[0]));
    lent.style.opacity = light((right - left) * share + flow * width);
  } else {
    const drawn = (right - left) * share;
    lent.setAttribute("d", `M${right.toFixed(1)} ${PHONE_LINE_Y}h${(-drawn).toFixed(1)}`);
    lent.style.opacity = light(drawn);
  }

  const beside = flow > 0.004 && ribbon.from === "edge";
  ribbon.line.style.display = beside ? "" : "none";
  if (beside) {
    const points = phoneStream({ lane, bank, towards: -1, from: width + 30, until: -30 });
    ribbon.line.setAttribute("d", softPath(seenRuns([{ points, under: 0 }], 1, flow)[0]));
    ribbon.line.style.opacity = light(flow * width);
  }
}
