# Ari Plot Intelligence

A browser tool for exploring **condominium massing in one Bangkok planning zone, Ari ย.10-2**. Choose or draw a plot, mark the edges facing a road, and enter an assumed road width. The tool shows the setback footprint, a 3D road-height envelope, floor-area and open-space budgets, and up to two concept studies with checks. It updates as you edit the plot.

This is a **massing study, not a permit check**. Some plots have no fitting design. Indicative studies are labelled separately.

## Try it

Open `/tool`. Pick Noble Around Ari and drag a corner. Change the road width to 4 m. Draw a bow-tie to see the crossing-edge error. Toggle the setback footprint and road-height plane, then read **Known limits**.

## Run locally

Use Node.js and npm from the repository root:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. To check and build:

```sh
npm test
node scripts/audit-geometry.mjs
npm run build
```

`npm test` includes a hand-worked 60 × 80 m rectangle. The separate audit runs 29 geometry and area cases. `npm run build` writes the static site to `dist/`. The tool serves its map data and fonts from that build; it does not call a mapping or planning API at runtime.

## Known limits

- Condominium only, in Ari ย.10-2. Other building types are shown as unavailable.
- Plot boundaries and road widths are not surveyed. All selected road edges share one assumed width.
- The BMA 52(6)/53 roadside interpretation and floor-area accounting are **UNVERIFIED**. The frontage method was tuned on two approximate Noble footprints, so that comparison is not independent validation.
- Garage decks count toward the modelled floor area. Parking layout, units, structure, fire design, EIA and permits are not designed or approved here.
- Most surrounding building heights are estimated or unknown; the map distinguishes them.
- Two fitting concepts are not guaranteed. FAR and open space limit area, not the 3D envelope's shape.

The rule research, decisions, errors caught and full audit are in [RESEARCH.md](RESEARCH.md), [DECISIONS.md](DECISIONS.md), [MISSED.md](MISSED.md) and [ASSESSMENT.md](ASSESSMENT.md).

## What we used

- **App:** React, TypeScript and Vite. MapLibre draws the map; Three.js draws the envelope. Geometry calculations run in a Web Worker using projected **EPSG:32647 metres**; the map displays WGS84 coordinates.
- **Site snapshot:** 390 OpenStreetMap building footprints and 207 roads, plus Bangkok Metropolitan Administration zone polygons. The runtime data is bundled in `public/data/`; source snapshots and hashes are in `research-evidence/`.
- **Heights:** two Noble heights from a ONEP EIA record; one OSM height tag; 104 estimates from OSM floor counts; 283 unknown heights shown as placeholders.
- **Rights:** OSM data is [ODbL](https://www.openstreetmap.org/copyright). BMA planning data and ONEP records are publicly accessible, but their redistribution licences were not confirmed. The supplied videos and still images have no stated source or licence. Fonts are self-hosted under the SIL Open Font Licence. **No code licence is declared** in this repository.
