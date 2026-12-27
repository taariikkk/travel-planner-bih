import { memo, useId } from "react";
import { LAND, RIDGES } from "../lib/day-sky";
import styles from "./trip-readings.module.css";

/* The pictures behind the three readings, 400 by 290: suns for days, windows for nights, water for money. Each has the
   colour of its own hour. They are only pictures; the same is always said in words below them. */
const WIDTH = 400;
const HEIGHT = 290;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 10) / 10;

function Picture({ children }: { children: React.ReactNode }) {
  return <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">{children}</svg>;
}

function Backdrop({ id, stops }: { id: string; stops: readonly (readonly [colour: string, at: number])[] }) {
  return (
    <>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{stops.map(([colour, at]) => <stop key={at} offset={at} stopColor={colour} />)}</linearGradient>
      <rect width={WIDTH} height={HEIGHT} fill={`url(#${id})`} />
    </>
  );
}

const Glow = ({ id }: { id: string }) => (
  <radialGradient id={id}><stop offset="0" stopColor="#ffd58a" stopOpacity=".75" /><stop offset="1" stopColor="#ffc56b" stopOpacity="0" /></radialGradient>
);

function Land({ ridge, y, tall, fill }: { ridge: number; y: number; tall: number; fill: string }) {
  return <path d={RIDGES[ridge].path} transform={`translate(-60 ${y}) scale(${round((560 / LAND.width) * 1000) / 1000} ${tall})`} fill={fill} />;
}

/** One sun for every day, along the arc of a day: whole when the day has a plan, only its outline while it is free. */
export const Suns = memo(function Suns({ filled }: { filled: readonly boolean[] }) {
  const id = useId();
  const count = filled.length;
  const radius = round(clamp(150 / count, 5, 27));
  const crowded = count > 14;
  return (
    <Picture>
      <Backdrop id={id} stops={[["#33303f", 0], ["#87513f", 0.42], ["#d98d4e", 0.7], ["#f4cb88", 0.86]]} />
      <Glow id={`${id}-glow`} />
      {filled.map((full, index) => {
        const share = count === 1 ? 0.5 : index / (count - 1);
        return (
          <g key={index} className={styles.one} data-full={full || undefined} transform={`translate(${round(52 + 296 * share)} ${round(186 - Math.sin(Math.PI * (0.1 + 0.8 * share)) * 112)})`}>
            <circle className={styles.missing} r={radius} fill="#332324" fillOpacity=".5" stroke="#ffe9c0" strokeWidth="1.6" strokeDasharray={crowded ? "2 2.5" : "4 4"} />
            <g className={styles.there}><circle r={round(radius * 2.3)} fill={`url(#${id}-glow)`} opacity={crowded ? 0.35 : 0.8} /><circle r={radius} fill="#ffe3a6" /></g>
          </g>
        );
      })}
      <Land ridge={0} y={168} tall={0.3} fill="#7a4a3f" /><Land ridge={1} y={172} tall={0.3} fill="#4c302f" /><Land ridge={2} y={160} tall={0.33} fill="#241b1d" />
    </Picture>
  );
});

const NIGHT_STARS = [[70, 74], [122, 40], [188, 58], [251, 30], [318, 62], [352, 104], [40, 128], [212, 92]] as const;
const TALLER = [0, 22, 9, 30, 14];

/** One window for every night: lit when there is a place to sleep. */
export const Windows = memo(function Windows({ filled }: { filled: readonly boolean[] }) {
  const id = useId();
  const count = filled.length;
  const each = count <= 3 ? 1 : count <= 8 ? 2 : count <= 15 ? 4 : 6;
  const across = each === 1 ? 1 : 2;
  const houses = Math.ceil(count / each);
  const step = 372 / houses;
  const wide = Math.min(step - 7, 112);
  const rows = Math.ceil(each / across);
  const pane = clamp(wide / (across * 2.6), 7, 24);
  const high = pane * 1.55;
  const roof = clamp(wide * 0.34, 14, 36);

  return (
    <Picture>
      <Backdrop id={id} stops={[["#12162e", 0], ["#33294d", 0.5], ["#7d4f6d", 0.92]]} />
      <Glow id={`${id}-glow`} />
      {NIGHT_STARS.map(([x, y], index) => <circle key={x} cx={x} cy={y} r={1 + (index % 3) * 0.4} fill="#f3e6d4" opacity={0.45 + (index % 4) * 0.13} />)}
      <Land ridge={0} y={142} tall={0.3} fill="#2d2747" />
      {Array.from({ length: houses }, (_, house) => {
        const x = 14 + step * house + (step - wide) / 2;
        const body = Math.max(74, rows * (high + 13) + 30) + TALLER[house % TALLER.length];
        const top = 262 - body;
        return (
          <g key={house}>
            <path d={`M${round(x - 6)} ${round(top + 1)}L${round(x + wide * 0.24)} ${round(top - roof)}H${round(x + wide * 0.76)}L${round(x + wide + 6)} ${round(top + 1)}Z`} fill="#6d5a77" />
            <rect x={round(x)} y={round(top)} width={round(wide)} height={round(body + 30)} fill={house % 2 ? "#3d3452" : "#463a5b"} />
            {filled.slice(house * each, house * each + each).map((full, index) => {
              const left = x + (wide * ((index % across) + 1)) / (across + 1) - pane / 2;
              const y = top + 17 + Math.floor(index / across) * (high + 13);
              const shape = `M${round(left)} ${round(y + high)}V${round(y + pane / 2)}a${round(pane / 2)} ${round(pane / 2)} 0 0 1 ${round(pane)} 0V${round(y + high)}Z`;
              return (
                <g key={index} className={styles.one} data-full={full || undefined}>
                  <path className={styles.missing} d={shape} fill="#14142a" stroke="#9c90ac" strokeWidth="1.2" />
                  <g className={styles.there}>
                    <ellipse cx={round(left + pane / 2)} cy={round(y + high / 2)} rx={round(pane * 1.9)} ry={round(high * 1.4)} fill={`url(#${id}-glow)`} opacity=".8" />
                    <path d={shape} fill="#ffdc97" />
                  </g>
                </g>
              );
            })}
          </g>
        );
      })}
      <rect y="262" width={WIDTH} height="30" fill="#1a1730" />
    </Picture>
  );
});

/** The planned budget stands here, as a share of the picture from its foot; the water never leaves the opening. */
const PLAN = 0.62;
const FULL = 0.78;
const wave = (y: number, tall: number) => `M-40 ${y}${Array.from({ length: 12 }, (_, index) => `q20 ${index % 2 ? tall : -tall} 40 0`).join("")}`;

/** What was spent, as water under the bridge. `share` is the part of the plan; without a plan the bed is dry. */
export const Water = memo(function Water({ share }: { share: number | null }) {
  const id = useId();
  const level = share === null ? 0 : Math.min(FULL, share * PLAN) * HEIGHT;
  const plan = HEIGHT * (1 - PLAN);
  return (
    <Picture>
      <Backdrop id={id} stops={[["#0f3038", 0], ["#2d6b6b", 0.6], ["#7fb8a6", 1]]} />
      <linearGradient id={`${id}-water`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3fb3a2" /><stop offset=".3" stopColor="#187a76" /><stop offset="1" stopColor="#0a4347" /></linearGradient>
      <Land ridge={0} y={92} tall={0.42} fill="#2a5c5e" /><Land ridge={1} y={128} tall={0.4} fill="#174145" />
      <path d="M0 0H26V290H0ZM374 0H400V290H374Z" fill="#7d7f72" />
      <path d="M0 60H26M0 112H26M0 164H26M0 216H26M374 60H400M374 112H400M374 164H400M374 216H400" stroke="#4d564f" strokeWidth="2" />
      {share === null ? (
        <>
          <path d="M0 262Q200 244 400 262V290H0Z" fill="#26433f" />
          <path d="M60 268q10-8 20 0M130 262q9-7 18 0M210 266q12-9 24 0M290 262q9-7 18 0M336 269q10-8 20 0" fill="none" stroke="#a9b3a0" strokeWidth="2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <g className={styles.pool} style={{ transform: `translateY(${round(-level)}px)` }}>
            <path d={`${wave(HEIGHT, 7)}V640H-40Z`} fill={`url(#${id}-water)`} opacity=".94" />
            <path d={wave(HEIGHT, 7)} fill="none" stroke="#c9f5e8" strokeWidth="2" />
            <path d={wave(HEIGHT + 20, 4)} fill="none" stroke="#c9f5e8" strokeOpacity=".34" strokeWidth="1.5" />
            <path d={wave(HEIGHT + 44, 4)} fill="none" stroke="#c9f5e8" strokeOpacity=".18" strokeWidth="1.5" />
          </g>
          <path d={`M26 ${plan}H374`} stroke="#f3ead6" strokeWidth="2" strokeDasharray="3 8" strokeLinecap="round" />
        </>
      )}
    </Picture>
  );
});
