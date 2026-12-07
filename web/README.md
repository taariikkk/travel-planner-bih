This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project serves local Fraunces and Inter font files through `app/fonts.css`; no Google Fonts request is needed.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Presentation redesign — October 2026

The user-supplied `Meditation app design.zip` Figma Make export is the visual reference only. Its `src/app/App.tsx`, `src/styles/theme.css`, `src/styles/fonts.css`, and `src/index.css` define the cream/green palette, Fraunces/Inter typography, 224px sidebar, thin dividers, rectangular photography, compact controls, and editorial sections. Fonts in `public/fonts` are copied from that export. Export scripts and instructions were not adopted as project instructions.

Assumption: pages absent from the reference (public Home, authentication, recommendation wizard) retain their existing information architecture and use the reference's visual primitives. Dashboard, Trips, and Budget retain honest existing empty states rather than adopting the export's mock journeys, expenses, itinerary, or account. Existing photography, attribution, live maps, API contracts, authentication, localization, and routing remain authoritative. Exported static map tiles and mock data are intentionally omitted.

Responsive CSS uses a drawer below 1024px, Explore columns at desktop/tablet/mobile widths, and stacked destination sections on small screens. These rules require manual visual verification: repository AGENTS.md prohibits Chrome or similar browser checks. Browser screenshots, client console inspection, and interactive end-to-end flows are therefore not claimed as verified.

Run `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`. If this execution environment rejects Turbopack's local port binding, `npm run build -- --webpack` checks the production bundle with Next's supported alternative without changing project configuration.

Validation for this redesign: frontend tests 9/9; ESLint and TypeScript pass; production build passes with `--webpack`. The default Turbopack attempt fails on an environment port-binding restriction, including after requesting execution outside the sandbox. Backend tests: 156 passed, 21 skipped (PostGIS integration tests require `TEST_POSTGIS_CONNECTION`). Diff audits confirm unchanged authentication handlers, API calls, response handling, and map behavior; map changes are colors only. Static checks confirm exact local font copies and responsive media rules on all redesigned surfaces. No browser-based responsive, console, or interaction checks were performed.

## Satellite map redesign

### Recovery from Mapbox rate limits

Satellite imagery is the preferred basemap. A Mapbox HTTP 429 switches both
destination maps to Streets v12, preserving the camera, selected database
place, popups, clustering, filters and controls. The failed map is disposed
to cancel pending tile requests. The fallback is shared per public token for
the current client session, including navigation and reopening the explorer.
It stays active until the user explicitly retries satellite after a 60-second
cooldown. If Streets also returns 429, maps stop and a manual retry targets
Streets after the cooldown. Authentication failures and startup timeouts also
dispose the map; the existing places list remains available. BS/EN notices
describe the active basemap, and both Mapbox and OSM attribution remain visible.

This addresses the request cascade, not an upstream account/service restriction.
On 2026-11-12 a direct request with the configured public token returned 429
(`x-rate-limit-limit: -1`) for satellite WebP, JPEG and PNG tiles, while the
Streets style and a vector tile returned 200. The public documentation does
not define the meaning of `-1`. Persistent satellite rejection requires
Mapbox account/support investigation; changing Overpass or backend CORS cannot
fix it. Initial in-flight failed requests can still appear in Network before
the fallback takes over. No new provider, package or backend API is involved.

Regression checks: `npm test`, `npm run lint`, `npx tsc --noEmit`, and
`npm run build` in `web/`. The Firefox integration check is
`.playwright/map-recovery-check.cjs` at the repository root. Run it with an
existing Playwright module available via `PLAYWRIGHT_MODULE` (module name or
absolute module path), with the web/API servers running. `MAP_TEST_URL`
defaults to `http://localhost:3000`. It covers a successful satellite load,
a later injected 429, selection/popup preservation, mobile/reopening, and
both basemaps failing. Screenshots are saved under `/tmp/`.

Both destination maps now use Mapbox Standard Satellite with roads and labels, direct wheel/pinch zoom, and a north-up view. Local SVG category sprites, clustered counts, a separate selected-place layer, hover labels, and cream/green popups replace the circle-only presentation. Controls zoom, fit the currently filtered places, or return to the destination. The legend shows only categories present in the supplied places; data still comes from the existing API.

The initial destination zoom is 14; explicit place selection focuses at zoom 15 or closer. Refreshing/filtering data preserves the camera, removes stale popups, and keeps selected points visible inside clusters. A ResizeObserver handles hidden-to-visible mobile map transitions. Popup content uses safe text nodes and only available address/distance data. Motion respects reduced-motion settings; map/provider attribution remains visible.

`app/lib/map-presentation.test.mjs` covers category icons, unknown categories, invalid coordinates, selection independent of clusters, stale popups, explicit camera requests, fit padding, and resize cleanup. Manual visual acceptance remains necessary under the repository's browser-check restriction: inspect a dense city and sparse mountain destination at desktop and mobile widths, BS/EN labels, long names, zoom feel, cluster clicks, list/map selection, filtering with an open popup, and returning to the map from the mobile list.

Validation: 37 individual frontend tests pass, including eight new map tests; lint, TypeScript, and the Webpack production build pass. In this sandbox, subprocess output was empty, so tests were also run explicitly in-process with `node --experimental-strip-types --test --experimental-test-isolation=none app/lib/*.test.mjs`. The production build required execution outside the sandbox so Next could read the TypeScript subprocess output.
