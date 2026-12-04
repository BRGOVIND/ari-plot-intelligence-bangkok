# UI ↔ engine contract

## Integration update, 4 December 2026

The React interface in `src/Tool.tsx` is now the active UI. The detailed sections below record the original imperative UI handoff; their engine types, legal rules, data schemas and geometry conventions still apply. References below to `src/main.ts`, its DOM helpers and its stale-error behavior are **historical**. The build entry is `src/main.tsx`; `src/main.ts` remains in the repo but is not loaded.

| Active call | Exact input and result | Cadence / failure |
|---|---|---|
| `calculate(input, revision)`, `src/api.ts` | `(PlotInput, number) => Promise<GeometryResult>`. Wraps `geometry.worker.ts` and maps worker errors to `Error(message)`. Transport revisions are unique; result revision matches caller revision. | UI debounces 70 ms. No cancellation of worker work; older replies are ignored. On error, React clears prior result and map volume. |
| `loadSiteData()`, `src/ariMap.ts` | `() => Promise<SiteData>`; fetches four static `/data/*.geojson` snapshots in parallel. `SiteData` has `buildings`, `roads`, `zones`, `plots`, each a `Collection`. | Called once on Tool mount. HTTP failure rejects with a named snapshot error. |
| `inputFromFeature(feature,zones)`, `src/ariMap.ts` | `(Feature,Collection) => PlotInput`; strips the GeoJSON ring's closing vertex and selects official zone `OBJECTID 330`. | Called on saved-plot selection. Missing zone throws. |
| `AriMap`, `src/ariMap.ts` | `new AriMap(container:HTMLElement,data:SiteData,onEdit:(PlotInput)=>void)`. UI calls `setInput(PlotInput,fit?:boolean)`, `updateInput(PlotInput)`, `setResult(GeometryResult|undefined)`, `setView(0|1|2)`, `setMode('normal'|'draw'|'edges')`, `fitPlot()`, `destroy()`; all return `void`. Map clicks and marker drags return edited `PlotInput` through `onEdit`. | Marker positions/sketch update during drag, then 70 ms worker recompute. Drawing waits for Finish; edge pick toggles nearest plot segment within 25 projected metres. Map result clearing does not call `EnvelopeLayer.setGeometry` with an empty plot. |

React shows the worker's `Check.status` without treating a returned design as legal approval. The map exposes three views: combined allowed volume, Concept A and Concept B. It does not expose individual FAR/OSR/setback/height-plane layer toggles, a machine-readable rules object, or per-floor plates. The four building-height provenance classes are visible in the map legend. The site uses an inline MapLibre style and local snapshots; no runtime tile API.

The included ZIP's duplicate `src/types.ts` and `src/api.ts` were mocks. The real engine types in this repo were kept, and the active `src/api.ts` was replaced with the worker wrapper above.

This records the code as it exists on 4 December 2026. It is an integration contract, not a new API design or a legal certificate. `contract.ts` re-exports the **actual** public types from `src/geo.ts` and `src/types.ts`; it introduces no parallel schema. The UI currently owns the worker, static-data loading, drawing state and rendering. There is no HTTP calculation endpoint.

## 1. Exact types and geometry conventions

| Type / field | Current encoding |
|---|---|
| `LngLat` | `[longitude, latitude]` numeric degrees, WGS 84 / EPSG:4326. Not `[lat, lng]`. |
| `XY` | `[easting, northing]` metres, WGS 84 / UTM zone 47N, EPSG:32647. All legal distances and areas are calculated here. |
| `Ring` | `XY[]`; output plot and polygon rings are closed (`last === first` by coordinate value). No orientation guarantee is published by the app. Ring 0 of a polygon is the exterior; subsequent rings are holes. |
| `Multi` | `Ring[][]`: array of polygons, each an exterior ring plus zero or more hole rings. It is 2D metric geometry, **not a 3D mesh**. Disjoint components are retained. |
| `PlotInput.coordinates` | WGS84 `LngLat[]`, normally **unclosed**. The saved GeoJSON ring is closed; `selectPlot()` removes its last point. The worker closes a ring if necessary. Index `i` denotes edge `coordinates[i] → coordinates[(i+1) % length]`. Input winding is not normalized; clockwise and counterclockwise are accepted by the road-plane function. |
| `PlotInput.zonePolygons` | WGS84 `LngLat[][][]`: GeoJSON MultiPolygon coordinates, or a one-element array wrapping a GeoJSON Polygon. Rings arrive closed from the snapshot. The worker projects them to EPSG:32647. |
| `GeometryResult.plot` | Closed EPSG:32647 ring. `envelope`, `Design.footprint` and `Design.podium` are closed EPSG:32647 `Multi` polygons returned by `polygon-clipping`. Do not assume a fixed winding or vertex count. |
| Map display GeoJSON | Closed WGS84 coordinates converted from metric results by `toLngLat()`. Three.js converts metric XY back to WGS84 only to place 3D vertices in MapLibre's Mercator scene. Height is metres above the map ground plane. |

`src/types.ts` is the exact shape of `PlotInput`, `Check`, `Design`, `GeometryResult`, `WorkerRequest` and `WorkerResponse`. `WorkerResponse` is typed with *optional* `result` and `error`, not as a discriminated union. Runtime sends one or the other. Check `error` first, then check `result`. There is no runtime schema validation for arbitrary JavaScript callers.

## 2. Integration calls and responses

These are the project-owned calls the current UI makes. MapLibre and DOM methods are third-party/platform APIs, not engine endpoints.

| Name / file | Call and return | Input → output | Bad input / cadence |
|---|---|---|---|
| Worker `self.onmessage`, `src/geometry.worker.ts` | `worker.postMessage(request)`; one asynchronous `worker.onmessage` reply. No Promise and no HTTP. | `WorkerRequest {revision:number,input:PlotInput}` → `WorkerResponse {revision:number,result?:GeometryResult,error?:string}`. The successful `result.revision` repeats the revision. | Worker catches thrown calculation/validation errors and posts `{revision,error:string}`. No cancellation API. UI ignores replies whose revision differs from its newest request. |
| `requestCalculation()`, `src/main.ts` | Direct internal call; posts to worker and immediately writes a loading message. | `() → void`; reads mutable `current: PlotInput`, increments `revision`. | Returns without posting if fewer than 3 vertices or while drawing mode is active. Direct calls on plot selection, road-edge toggle, road selection and drag end. |
| `scheduleCalculation()`, `src/main.ts` | Direct internal call from vertex drag, road-width input and qualifying-unit input. | `() → void`. | Clears prior **70 ms timer**, then invokes `requestCalculation()`. This coalesces rapid changes but does not interrupt work already queued/running in the worker. |
| `toMetric()` / `toLngLat()`, `src/geo.ts` | Direct imports, synchronous. | `(LngLat) → XY` / `(XY) → LngLat`. | `proj4` conversion; no application-level finite-coordinate guard. Called per plotted/context vertex. |
| `pointSegmentDistance()`, `src/geo.ts` | Direct import, synchronous; used to pick a boundary edge. | `(p:XY,a:XY,b:XY) → number` metres. | Zero-length denominator is guarded with `|| 1`; no input validation. Edge is toggled only when nearest distance is ≤25 m. |
| `EnvelopeLayer.setGeometry()`, `src/envelopeLayer.ts` | Direct method on the MapLibre custom layer; triggers a synchronous Three.js geometry rebuild and repaint. | `(polygons:Multi,plot:Ring,roadEdges:number[],roadWidthM:number) → void`; polygon/plot EPSG:32647 metres, width metres. | No separate error response; malformed geometry can throw in renderer. Called after every accepted successful worker reply. |
| `EnvelopeLayer.setVisible()`, `src/envelopeLayer.ts` | Direct method; repaint requested. | `(value:boolean) → void`. | UI shows it only in envelope tab after a result exists and drawing is finished. |
| Static `fetch()`, `src/main.ts:start()` | Four parallel browser Promises via `Promise.all`, once on app startup. | `GET /data/buildings.geojson`, `/data/roads.geojson`, `/data/zones.geojson`, `/data/plots.geojson` → parsed GeoJSON `Collection`. | Any non-2xx response throws `Error('<name> snapshot is unavailable')`; JSON/network errors reject. `start().catch()` writes `Map data failed to load: ...`. No retry, timeout, cancellation or schema validation. |

The UI's own local helpers in `src/main.ts` are **not exported as an engine API**. Their exact signatures and effects: `selectPlot(feature: Feature, fit = true): void` creates `PlotInput` from saved GeoJSON and posts a worker request; `zoneRings(): LngLat[][][]` selects zoning feature `OBJECTID === 330`; `refreshPlotSource(): void` updates map GeoJSON; `setupMarkers(): void` creates draggable vertices; `hideExistingSiteBuildings(): void` filters overlapping context buildings; `fitPlot(): void` animates the camera; `updateMode(): void`, `updateTabs(): void` and `showResult(): void` update DOM/map layers. `addLayers(): void` registers local sources and style layers, `bindControls(): void` attaches handlers, and `start(): Promise<void>` loads data then constructs the map. `setData(id:string,data:Collection):void` calls MapLibre `GeoJSONSource.setData`; `polygonFeature(id:string,rings:LngLat[][],properties:Record<string,any>={}):Feature` and `multiFeatures(multi:Multi,prefix:string,properties:Record<string,any>={}):Collection` build display GeoJSON. `pointInside(p:XY,ring:XY[]):boolean` and `ringsIntersect(a:XY[],b:XY[]):boolean` are local context-hiding tests. `collection(features:Feature[]=[]):Collection`, `fmt(value:number):string`, `escape(value:string):string`, and `$(id:string):HTMLElement` are UI helpers. All are synchronous except `start()`, the worker reply, MapLibre rendering and static fetches. The local `Feature`/`Collection` types use `any` for coordinates and `Record<string, any>` properties; they are **not exported**, so `contract.ts` cannot faithfully re-export a precise site-data schema without changing existing code.

### Road selection is an edge index, not a road ID

`PlotInput.roadEdges: number[]` indexes **plot boundary segments**; it never contains OSM `osm_id`. In edge-pick mode, a map click is projected to EPSG:32647, the nearest plot segment within 25 m is toggled, and the worker receives the indices. The road-name dropdown only sets one `roadWidthM` (30 for Phahonyothin, 12 for Ari/Soi 7); `Other / assumed` leaves the current width for manual entry. It does **not** match a plot edge to a saved road feature or assign a separate width to each edge. Every selected edge shares one width. The real saved plot begins with edges `[0,15,16]`, assumed width 30 m. A public right-of-way survey is still needed.

## 3. Rules and area model actually implemented

**Runtime rules object: NOT IMPLEMENTED.** Numeric values live in `src/geometry.worker.ts`, `src/geo.ts` and UI strings. Source clauses/confidence live in `RESEARCH.md`; they are **not fields in `WorkerResponse`**. The table below joins existing code with that research for the UI handoff. `HIGH` describes confidence in quoted source text, not in an unsurveyed plot's compliance.

| Current check / model value | Source clause and confidence | Runtime output / caveat |
|---|---|---|
| Zone `ย.10-2`, BMA GIS `OBJECTID 330`; full-zone test `zoneFraction > 0.999` | Bangkok 2556 plan clause 17 as partially amended in 2569; HIGH for base values; BMA GIS for boundary. | `GeometryResult.zoneFraction` 0–1; design zone check `pass` or `review`, never `fail` for a crossing. Exact split-zone rules NOT IMPLEMENTED. |
| Base FAR ≤8.0 | Plan clause 17; HIGH. Floor-area exclusions UNVERIFIED. | `Design.far = Design.floorAreaM2 / GeometryResult.areaM2`; garage decks are counted provisionally. No FAR bonus. |
| Zoning OSR ≥4% of counted floor area | Plan clauses 4 and 17; HIGH on ratio. Qualifying open-area treatment MEDIUM. | `Design.osrPercent = 100 × max(0, site area − podium area − 0.05 × site area) / floorAreaM2`. The 5% drive reserve is an **assumption**, not a legal constant. |
| Residential ground open ≥30% of land | BMA 2544 ordinance clause 52(1), MR50 amended MR33 clause 6; HIGH for printed threshold. | `Design.openGroundPercent = 100 × max(0, site area − podium area) / site area`. No drawn landscaping schedule. |
| Permeable planted ground ≥50% of qualifying open space | Plan clause 17; HIGH threshold. | Always `review`; actual planted geometry NOT IMPLEMENTED. |
| High-rise/extra-large boundary clearance 6 m | MR50 amended MR33 clause 4; HIGH. | Worker **always assumes this regime** and subtracts finite 6 m capsules around every plot edge. It preserves disjoint envelope pieces. Classification/low-rise switching NOT IMPLEMENTED. |
| Road height ≤2 × horizontal distance to opposite ROW boundary | BMA 2544 ordinance clause 49; HIGH rule, ROW survey UNVERIFIED. | `roadPlaneAt(p)=2 × (roadWidthM + signed inward distance from selected plot edge)`, metres. Minimum of all selected edge planes. Road-edge/ROW coincidence is an assumption; special corner exceptions NOT IMPLEMENTED. |
| Public road width ≥10 m when assessed floor area ≤30,000 m²; ≥18 m above 30,000 m²; plot frontage ≥12 m | MR50 amended MR33 clause 2; HIGH for source text. | One check combines width and longest contiguous selected-edge chain. Code uses `Design.floorAreaM2` (including provisional garages) as the area switch. Continuity to a qualifying wider public road and 12 m on-site access strip NOT IMPLEMENTED. |
| Parking requirement: max(`ceil(floorAreaM2/120)`, entered count of condo units ≥60 m²) | BMA 2544 ordinance clauses 83(3), 83(16), 84(3), 84(16), 85; HIGH source text, exact assessed area/mixed uses UNVERIFIED. | `parkingRequired`; assumed capacity is `floor(podiumArea/32) × basementCount`. 32 m² per stall and up to 8 basement decks are modelling assumptions. Blank unit count gives `review` even when indicative stalls exceed area-derived minimum. |
| Parking road connection under 6 m | BMA 2544 ordinance clause 90; HIGH text; surveyed width UNVERIFIED. | Adds a free-text issue when `0 < roadWidthM < 6`. The design's ≥10/18 m road check generally fails too. Continuous access is not analysed. |
| EIA at ≥80 units **or** ≥4,000 m² usable area | MNRE 2566 EIA Annex 4 row 31; HIGH threshold. The 2568 amendment replaces rows 20/27, not row 31. Exact usable-area accounting UNVERIFIED. | Always `review`; no unit total/usable-area ledger or approval check. |

Other code constants are **software choices, not statutory rules**: maximum 100 plot edges; minimum 4 m² signed plot area; minimum 0.3 m edge; 100 m² minimum concept/envelope component; 3.2 m per above-ground floor; Concept A cap 10 floors and 0 m extra inset; Concept B cap 18 floors and 2 m extra inset; garage search 0–8 decks; width clamped to 0–80 m; zone pass threshold 99.9%; 70 ms UI debounce; 25 m edge-pick radius. There is one building type, **condominium**; building-type selection/options are NOT IMPLEMENTED.

### Geometry layers and budgets

`GeometryResult.envelope` is the **2D 6 m setback footprint**, in EPSG:32647. `EnvelopeLayer.setGeometry()` privately triangulates that footprint, clips the roof against the selected road-height planes and renders the translucent 3D shell. The roof triangles, per-edge setback strips and per-road plane meshes are **not returned** to the UI. Existing map layers are `envelope-ground`, `legal-volume` (Three.js custom layer) and `design-extrusion`. Independent setback/height/FAR/OSR layer toggles are **NOT IMPLEMENTED**. FAR and OSR are scalar budgets/checks, not volumes that can be toggled geometrically.

`GeometryResult.areaM2` is drawn land area. `envelopeAreaM2` is setback footprint area, not buildable GFA. Each design exposes `floorAreaM2` (provisional GFA, m²), `far` (dimensionless ratio), `osrPercent` (%), `openGroundPercent` (%), `siteCoverage` (0–1), `parkingRequired` and `parkingIndicative` (car counts). FAR allowed is the hard-coded 8; allowed area `8 × areaM2` and OSR-required area `0.04 × floorAreaM2` are **not separately serialized**. Above-ground GFA and basement GFA are also **not separate fields**. Current formula: `floorAreaM2 = area(footprint) × floorCount + area(podium) × basementCount`.

`Design.footprint` is one repeated above-ground outline at uniform `Design.heightM`; `Design.podium` is the conceptual garage outline. `floorCount` is above-ground storeys; `basementCount` is indicative garage decks; `heightM = floorCount × 3.2`. Distinct per-level floor plates, elevations, floor-to-floor variation, unit layout, garage ramps and a height-clipped plate at each level are **NOT IMPLEMENTED**. Concept generation takes the largest envelope component. On a sliver/collapse it can return fewer than two designs or none; `Design[]` is not guaranteed length two.

Each `Check` has only `{label, status, detail}`. `status` is `'pass' | 'fail' | 'review'`. Machine-readable `item`/rule ID, `actual`, `limit`, units, clause and confidence per check are **NOT IMPLEMENTED**. UI must render `detail` as text and must not infer legal certainty from `pass`: source gaps remain separate `review` checks. Current labels are: Zone, Boundary clearances, Road height plane, Base FAR, Zoning OSR, Residential ground open, Road width + frontage, Garage count, Permeable ground, EIA threshold, Permits and source gaps.

The following is a **documentation lookup**, not extra JSON fields:

| `Check.label` | Actual value available now | Compared with / clause | Status logic in worker |
|---|---|---|---|
| `Zone ย.10-2` | `GeometryResult.zoneFraction` | >0.999; plan clause 17 and official BMA polygon | `pass` or `review` |
| `Boundary clearances` | No measured minimum; 6 m erosion already applied to geometry | 6 m; MR50 amended MR33 clause 4 | Always `pass` if a design was generated; cadastral survey remains a separate review |
| `Road height plane` | `Design.heightM`; lowest sampled plane only inside `detail` | `roadHeightAt()` at footprint vertices; BMA ordinance clause 49 | `pass` if height ≤ sample, else `fail` |
| `Base FAR ≤ 8` | `Design.far`, `floorAreaM2` | ≤8; plan clause 17 | `pass` or `fail` |
| `Zoning OSR ≥ 4%` | `Design.osrPercent` | ≥4%; plan clauses 4, 17 | `pass` or `fail` |
| `Residential ground open ≥ 30%` | `Design.openGroundPercent` | ≥30%; BMA ordinance clause 52(1), MR50 amended MR33 clause 6 | `pass` or `fail` |
| `Road width + 12 m frontage` | `GeometryResult.roadWidthM`; frontage number appears only in `detail` | ≥10 or ≥18 m ROW by area and ≥12 m frontage; MR50 amended MR33 clause 2 | `pass` or `fail` |
| `Garage count` | `Design.parkingIndicative`, `parkingRequired` | ≥max(area/120 rounded up, supplied ≥60 m² unit count); BMA ordinance clauses 83–85 | `fail` if insufficient; `review` when unit count blank; otherwise `pass` |
| `Permeable ground` | NOT IMPLEMENTED | ≥50% of qualifying open space; plan clause 17 | Always `review` |
| `EIA threshold` | Statutory usable area and total unit count NOT IMPLEMENTED | ≥80 units **or** ≥4,000 m²; MNRE 2566 Annex 4 row 31 | Always `review` |
| `Permits and source gaps` | No numeric actual | Survey, FAR accounting, garage, access, fire and EIA review | Always `review` |

## 4. Bad input, updates and measured latency

| Condition | Existing result |
|---|---|
| Fewer than three corners, signed area under 4 m², more than 100 corners, an edge under 0.3 m, or strict nonadjacent edge crossing | `validate()` throws inside worker; `self.onmessage` catches it and posts `{revision,error:<English message>}`. No `result`. **Validation order matters:** a symmetric self-crossing plot may report too-small signed area before edge crossing. |
| No road-facing edge | Not a thrown error. Successful `GeometryResult` with issue `No road-facing boundary is assigned...`, 2D setback envelope may remain, `designs: []`; height is zero for rendering. Do not label this a usable legal 3D envelope. |
| Width 0 with road edges | No explicit validation error; height function returns 0, concepts normally absent. Width is clamped to 0–80, but NaN/non-finite values and malformed geometry are not comprehensively checked. |
| Sliver after 6 m inset | Successful result, `envelope: []`, issue about no usable 100 m² component, `designs: []`. |
| Plot leaves or straddles ย.10-2 | Successful result, fractional `zoneFraction`, issue and design zone status `review`. One-zone compliance is not certified. |
| Candidate breaches a checked rule | Successful result with `Design.checks[i].status === 'fail'`; the candidate can still be returned and drawn. Do not treat presence of `Design` as a pass. |

Vertex markers and the 2D sketch move immediately. Worker recomputation follows the 70 ms debounce during a vertex drag and runs immediately on drag end; a new polygon is **not analysed until Finish plot**. Width/unit inputs are debounced; plot/road selections and tab changes are direct. There is no cancellation or incremental preview engine. Older worker replies are ignored using `revision`, but queued worker work is not cancelled. On this machine, 50 warm runs of the real Noble plot took about **4.7 ms median, 10.5 ms p95** in Node after a ~27 ms first run; the saved narrow plot took ~5 ms, and validation error <1 ms. One observed public-browser width change took ~98 ms from input event to updated text, including 70 ms debounce. These are observations, **not a 60 fps guarantee**; rendering, device and plot complexity add cost.

**Important stale-state limitation:** on worker error, `src/main.ts` only replaces the result-panel text. It does not clear the previous envelope, design layers, area stats or stored `result`. A new UI must explicitly hide old geometry on an error if it wants that behavior. This is documentation of a current mismatch; engine code was not changed.

## 5. Static site data, basemap and fixtures

All four files under `public/data/` are served as **static** assets at the `/data/*.geojson` paths above. `src/main.ts` fetches them once; no live OSM, BMA, map tile, geocoder or planning API is used at runtime. The MapLibre style is inline with a flat background. Roads are local GeoJSON lines; buildings are local GeoJSON fill extrusions; zones are local GeoJSON fills/borders. `dist/index.html`, `dist/assets/*` (JS, worker, CSS, bundled fonts), `dist/data/*` and `dist/research.html` must all be served. The map is bounded to the Ari snapshot. No vector/raster tile URL exists.

| File / runtime use | Existing fields and provenance |
|---|---|
| `public/data/buildings.geojson` — 390 `Polygon` features, WGS84 closed rings | `osm_id:string`, `name:string`, `height_m:number`, `height_source:string`, `levels:string|null`, `building:string`. `height_source` values: `onep-eia-height` (2 official EIA heights), `osm-height-tag` (1 tagged), `estimated-from-osm-levels` (104 × assumed 3.2 m/floor), `unknown-9m-display-placeholder` (283). **`height_source` is the category/provenance field.** There is no separate per-building source URL or survey-grade flag; the last class's 9 m is display-only. |
| `public/data/roads.geojson` — 207 `LineString` features, WGS84 | `osm_id`, `name`, `highway`, `surface`, `legal_row_m` (`null` in the snapshot). Roads are drawn but not spatially joined to selected plot edges or passed to the worker. |
| `public/data/zones.geojson` — 3 `Polygon`/`MultiPolygon` features, WGS84 | BMA fields include `OBJECTID`, `LUP_SUBZON`, `LUP_FAR`, `LUP_OSR`, `LUP_ID`, `LAW_URL`, `TABLE_URL`. UI selects `OBJECTID === 330`, whose label is `ย.๑๐-๒`, GIS FAR 8, OSR 4. It passes that geometry as `zonePolygons`; the worker's numeric caps remain hard-coded. |
| `public/data/plots.geojson` — 6 `Polygon` features, WGS84 closed exterior rings | Properties `id`, `label`, `source`, `area_m2_epsg32647`, `road_edges:number[]`, `assumed_road_width_m:number`, `note`. `source`/`note` describe fixture origin, not a legal title survey. UI removes closing coordinate, copies `road_edges`, width and note into `PlotInput`, and sets `largeUnitCount:null`. |

Saved IDs: `noble-around-ari` (real-location approximate OSM outline), `corner`, `narrow-soi`, `l-shape`, `sliver`, `zone-straddle` (five synthetic stress plots). The five test geometries are **not real cadastral parcels**. Source snapshots and generation scripts live in `research-evidence/`; `public/data/` is the runtime package. Heights need the visible legend; 283 of 390 context buildings have unknown real height.

## 6. UI states this engine cannot promise

- A numeric `rules` response with source clause and confidence; use this document/`RESEARCH.md` as static content or build that API separately.
- A separately togglable setback strip, each road-height plane, FAR volume or OSR volume; only combined envelope and scalar checks exist.
- Per-floor plates or a designed courtyard/landscape/parking layout; the concepts are repeated extruded footprints plus an indicative garage count.
- A unique road ID per frontage edge, per-edge ROW widths, surveyed opposite ROW boundaries, legal road continuity, exact corner exception or split-zone permit decision.
- A preview calculation before a newly drawn polygon is finished, a cancellable worker call, or a promise-returning calculation function.
- A machine-readable actual/limit/clause for each check, or a final legal permit pass. `review` is part of normal output.
- Reliable clearing of old geometry after a worker validation error; current UI leaves previous map/result state visible.
- Other building types or other Bangkok subzones. Only Ari `ย.10-2` condominium massing is modelled.

## 7. Run and deploy as currently configured

From the repository root, with Node/npm installed:

```powershell
npm ci
npm test
npm run dev
npm run build
npm run preview
```

`npm run dev` serves `http://127.0.0.1:5173/` by default; `npm run build` type-checks and writes `dist/`; `npm run preview` serves the built package at `http://127.0.0.1:4173/` by default. There is **no `npm run deploy` script**. The public source repo receives updates with `git push github HEAD:main`, but that **does not deploy** the app.

The existing production host is Sites project `appgprj_6b127867f20c8191bb1de7b1205acf9d`; `.openai/hosting.json` sets `static.directory` to `dist`. Actual publish sequence: build; obtain a short-lived write credential through Sites `create_source_repository_write_credential`; on this machine run:

```powershell
node C:\Users\LOQ\.codex\plugins\cache\openai-curated-remote\sites\1.1.7\scripts\site-workflow.mjs --project-id appgprj_6b127867f20c8191bb1de7b1205acf9d
```

That helper waits for hidden JSON on stdin containing the short-lived Sites credential, checkout path and archive destination; it pushes the exact source commit and packages `dist`. Then call Sites `save_site_version` with its returned full commit SHA and archive, call `deploy_site_version` with the saved version ID, and inspect deployment status if nonterminal. This is a control-plane workflow, **not a standalone shell deploy command**. No credential value belongs in this document. Current production URL: <https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site/>. Vercel/Cloudflare deployment commands are **NOT IMPLEMENTED** in this repo.

## 8. Captured worker replies

These are **complete worker replies** captured from the bundled `src/geometry.worker.ts` on 4 December 2026. JSON whitespace was compacted; values were not changed. They are files so the rebuilding UI can consume them directly:

| Case | Complete JSON payload | Observation |
|---|---|---|
| Normal saved Noble Around Ari plot | [`contract-examples/normal.json`](contract-examples/normal.json) | `revision:1`; 4,841.953125 m²; two designs; no `fail` checks, four `review` checks each. The real-location OSM outline and ROW assumption remain unverified. |
| Failing saved narrow-soi plot | [`contract-examples/failing.json`](contract-examples/failing.json) | `revision:1`; 4.5 m assumed ROW; both returned designs have `Road width + 12 m frontage: fail`. A returned design is not necessarily compliant. |
| Self-crossing plot | [`contract-examples/invalid.json`](contract-examples/invalid.json) | Exact reply: `{"revision":3,"error":"Plot edges cross. Move the affected vertex."}`. No `result` field. |

`normal.json` and `failing.json` contain the full metric plot, envelope, footprint, podium, numeric budgets, checks and issues. Their coordinate lists are intentionally not shortened. The sample input for `normal.json` and `failing.json` is derived from the corresponding saved `plots.geojson` feature: strip the final repeated exterior vertex, use `road_edges`/`assumed_road_width_m`/`note`, set `largeUnitCount:null`, and use the BMA zone feature with `OBJECTID:330` as `zonePolygons`. The self-crossing input was four WGS84 points `[[100.544,13.778],[100.545,13.7792],[100.5442,13.779],[100.545,13.778]]`, with no road edges; it produces the exact error shown above.
