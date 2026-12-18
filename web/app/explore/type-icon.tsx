type Glyph = { paths: string[] };

// Small line drawings, one per kind of place the import knows. Anything else gets a dot.
const glyphs: Record<string, Glyph> = {
  grad: { paths: ["M3.5 20V10l4-3 4 3v10", "M11.5 20V5.5h6V20", "M17.5 20v-7h3v7", "M2.5 20h19", "M7.5 13v.5M7.5 16v.5M14.5 9v.5M14.5 12.5v.5M14.5 16v.5"] },
  planina: { paths: ["M2.5 19.5 9 8.5l4 6.5", "M10.8 11.6 14.5 6l7 13.5h-19", "M12.6 8.8l1.9 1.6 1.4-1.4"] },
  selo: { paths: ["M3.5 11 12 4.5l8.5 6.5", "M5.5 9.5V20h13V9.5", "M10 20v-5h4v5"] },
  jezero: { paths: ["M3 10.5c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0", "M5 15c1.6-1.3 3.2-1.3 4.8 0s3.2 1.3 4.8 0 3.2-1.3 4.8 0", "M8 19.5h8"] },
  rijeka: { paths: ["M7.5 3.5c-3 3.2 4.5 5 1.8 8.6s-4.6 5.2-1.6 8.4", "M14.5 3.5c-3 3.2 4.5 5 1.8 8.6s-4.6 5.2-1.6 8.4"] },
  more: { paths: ["M2.5 8c2.4-1.8 4.8-1.8 7.2 0s4.8 1.8 7.2 0 3.6-1.4 4.6-.6", "M2.5 12.5c2.4-1.8 4.8-1.8 7.2 0s4.8 1.8 7.2 0 3.6-1.4 4.6-.6", "M2.5 17c2.4-1.8 4.8-1.8 7.2 0s4.8 1.8 7.2 0 3.6-1.4 4.6-.6"] },
};

/** Icon for a destination type (grad, planina, selo, jezero, rijeka, more); every other type, "ostalo" included, is a dot. */
export function TypeIcon({ type }: { type: string }) {
  const glyph = glyphs[type.toLocaleLowerCase("bs")];
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {glyph
        ? glyph.paths.map((d) => <path key={d} d={d} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />)
        : <circle cx="12" cy="12" r="3" fill="currentColor" />}
    </svg>
  );
}
