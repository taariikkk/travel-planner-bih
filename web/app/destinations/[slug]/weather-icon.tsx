import type { WeatherCondition } from "./weather-presentation";
import styles from "./weather.module.css";

type Props = { condition: WeatherCondition | "thermometer"; size?: number; animated?: boolean; className?: string };

const SUN_RAYS = "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4";
const CLOUD = "M7.5 18.5h9a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.6 9.6 4.5 4.5 0 0 0 7.5 18.5Z";
const SMALL_CLOUD = "M9 19h7.5a3.4 3.4 0 0 0 .5-6.76A4.7 4.7 0 0 0 8.1 11.4 3.8 3.8 0 0 0 9 19Z";

/**
 * Line icons for the forecast, one per weather condition. Moving parts carry data-motion; CSS animates them only
 * in the panel's large icon and on the pill's hover, and never with reduced motion.
 */
export function WeatherIcon({ condition, size = 24, animated = false, className }: Props) {
  return (
    <svg
      className={`${styles.icon} ${className ?? ""}`}
      data-animated={animated || undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shape(condition)}
    </svg>
  );
}

function shape(condition: Props["condition"]) {
  switch (condition) {
    case "clear":
      return <>
        <circle cx="12" cy="12" r="4.2" />
        <path d={SUN_RAYS} data-motion="spin" />
      </>;
    case "mostlyClear":
      return <>
        <g transform="translate(-3 -3) scale(.8)"><circle cx="12" cy="12" r="4" /><path d={SUN_RAYS} data-motion="spin" /></g>
        <path d={SMALL_CLOUD} data-motion="drift" />
      </>;
    case "fog":
      return <>
        <path d={CLOUD} transform="translate(0 -3)" />
        <path d="M4 19.5h11M8 22h12" data-motion="drift" />
      </>;
    case "drizzle":
      return <>
        <path d={CLOUD} transform="translate(0 -3)" />
        <path d="M8.5 19v.5M12 20v.5M15.5 19v.5" data-motion="fall" />
      </>;
    case "rain":
      return <>
        <path d={CLOUD} transform="translate(0 -3)" />
        <path d="M8.5 18.5 7.5 21M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5" data-motion="fall" />
      </>;
    case "showers":
      return <>
        <g transform="translate(-4 -5) scale(.7)"><circle cx="12" cy="12" r="4" /><path d={SUN_RAYS} /></g>
        <path d={SMALL_CLOUD} transform="translate(0 -3)" />
        <path d="M10.5 19.5 9.8 21.5M14 19.5l-.7 2" data-motion="fall" />
      </>;
    case "snow":
      return <>
        <path d={CLOUD} transform="translate(0 -3)" />
        <path d="M8.5 19.5h.01M12 21h.01M15.5 19.5h.01" strokeWidth="2.4" data-motion="fall" />
      </>;
    case "storm":
      return <>
        <path d={CLOUD} transform="translate(0 -3)" />
        <path d="m12.5 15.5-2 3.5h3l-2 3.5" data-motion="flash" />
      </>;
    case "thermometer":
      return <>
        <path d="M10 13.6V5a2 2 0 1 1 4 0v8.6a4 4 0 1 1-4 0Z" />
        <path d="M12 9v6.2" data-motion="rise" />
      </>;
    case "cloudy":
    case "unknown":
    default:
      return <path d={CLOUD} data-motion="drift" />;
  }
}
