# ARI / Plot Intelligence

A static, client-side 3D feasibility study for condominium massing in Bangkok's Ari ย.10-2 subzone. It renders a frozen OSM/BMA context, accepts arbitrary drawn plot polygons, computes a metric setback and road-height envelope, and offers two deterministic massing concepts with rule-by-rule results. All open legal and survey questions are visible in the interface.

## Run

```bash
npm install
npm run dev
```

`npm run build` type-checks and packages the static site in `dist/`. The normal tool needs no map, geocoding or regulatory API at runtime. `/research.html` explains rules and assumptions. The full Thai source audit is in `RESEARCH.md`.

`npm test` checks the metric polygon and road-height calculations against the saved passing and adversarial plots, including corner, narrow-soi, concave L, sliver collapse, zone-straddle and invalid self-crossing cases.

## Data

- `research-evidence/` contains the dated source snapshots, reproducible fixture/data scripts and SHA-256 manifest.
- `public/data/` is the frozen runtime package: 390 building footprints, 207 road ways, BMA zone polygons and six site fixtures.
- Roads, building footprints and the real demonstration outline are derived from OpenStreetMap data, © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright). The map credits OSM and links to its licence. Zoning polygons come from the BMA planning MapServer cited in `RESEARCH.md`.
- `research-evidence/make-plots.py` reconstructs the real OSM demonstration polygon and five explicitly synthetic stress plots. `research-evidence/build-context.py` rebuilds the runtime data.
- EPSG:32647 (WGS 84 / UTM zone 47N) is used for every legal area and distance calculation. MapLibre receives WGS84 coordinates only for display.

## Limits

The real Noble Around Ari outline is mapped, not cadastral; actual title area differs by ~1%. Road edges and widths need a legal ROW survey. The two concept garages are indicative, and FAR accounting counts every roofed floor plate provisionally. The model cannot issue a permit conclusion. It does not implement special corner-road exceptions, all zoning overlays, exact unit-size parking schedules, fire-truck manoeuvring or EIA approval. See `RESEARCH.md`, `DECISIONS.md` and `MISSED.md` for provenance and decisions.
