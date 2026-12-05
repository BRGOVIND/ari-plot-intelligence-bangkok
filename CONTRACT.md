# UI ↔ engine contract

## Integration update, 4 December 2026

**Clause 53, 5 December:** `Design.roadside` is the actual `RoadsideLine` type from `src/clause53.ts` plus `alternativeApplied:boolean`. It reports the longest continuous exterior building line facing one selected plot-road segment, its strict one-eighth threshold, perimeter, selected edge index and whether the roadside branch was used. All distances are EPSG:32647 metres. The mapped road edge is not a surveyed public-road boundary. This is an **UNVERIFIED legal proxy** applied to both MR50 and lower-class candidates. If it fails, both classes use a 12 m selected-road front-space study inset; the MR50 6 m clearance remains on every edge, and lower-class clause 50 road / 3 m other-edge insets remain. The UI exposes separate setback-footprint and road-height-shell display switches; FAR and OSR remain scalar budgets, not geometric layers. The full current worker examples below were recaptured after this change.

**Loading update, 5 December:** `Tool.tsx` imports `loadSiteData()` and `inputFromFeature()` from lightweight `src/siteData.ts`, and dynamically imports `src/ariMap.ts`. This lets controls, rules table and a limits note render before MapLibre/Three and static site data finish loading. `AriMap` now calls `onReady` after its map `load` handler; the map loading overlay remains until then. When no design fits, indicative cards live in a closed `<details>` section. These are UI changes only; worker request and result types are unchanged.

**Phase 2, 5 December:** `src/classification.ts` classifies each design at height ≥23.00 m or counted floor area ≥10,000 m². Its `requiredMR50RoadWidth()` uses 10 m through 30,000 m² and 18 m only above 30,000 m². `Design.classification` holds `{highRise,extraLarge,subjectToMR50}`; `Design.setbackEnvelope` is that design's EPSG:32647 setback polygon. `GeometryResult.envelopeBasis` is `mr50` or `lower-unverified`. A lower-building envelope is an **UNVERIFIED study**, because BMA clauses 52(6) and 53 front-space interaction is not fully modelled.

**Phase 3, 5 December:** `Design.variant` is `'A'|'B'` and `Design.verdict` is `'fit'|'indicative'|'rejected'`; the worker only **returns** `fit` or `indicative` designs. A fit means all implemented numeric checks avoid `fail` **and** the building is in the MR50 class; it is not a permit finding, and review rows remain. A lower-class design is always `indicative`. `GeometryResult.blocker` is `{rule,change}|null`; `omitted` names a missing A/B concept and its reason. The UI binds map buttons to `variant`, so a lone B cannot appear as A. Search tries floors, ground inset and tower inset; failed candidates are internal only. The earlier phase-3 lower-class study used a **conservative, UNVERIFIED 12 m selected-road / 3 m other-edge inset**, with the BMA clause 50 road branch if larger. The clause-53 update above now chooses the roadside or front-space study branch per candidate for both classes. The examples at this document's end were recaptured from the **current** worker by `node scripts/capture-contract.mjs`.

The React interface in `src/Tool.tsx` is now the active UI. The detailed sections below retain the original imperative UI handoff; their types and geometry conventions still apply, while the active worker's changed validation is recorded below. References to `src/main.ts`, its DOM helpers and its stale-error behavior are **historical**. The build entry is `src/main.tsx`; `src/main.ts` remains in the repo but is not loaded.

| Active call | Exact input and result | Cadence / failure |
|---|---|---|
| `calculate(input, revision)`, `src/api.ts` | `(PlotInput, number) => Promise<GeometryResult>`. Wraps `geometry.worker.ts` and maps worker errors to `Error(message)`. Transport revisions are unique; result revision matches caller revision. | UI debounces 70 ms. No cancellation of worker work; older replies are ignored. On error, React clears prior result and map volume. |
| `loadSiteData()`, `src/siteData.ts` | `() => Promise<SiteData>`; fetches four static `/data/*.geojson` snapshots in parallel. `SiteData` has `buildings`, `roads`, `zones`, `plots`, each a `Collection`. | Called once on Tool mount, in parallel with dynamic map import. HTTP failure rejects with a named snapshot error. |
| `inputFromFeature(feature,zones)`, `src/siteData.ts` | `(Feature,Collection) => PlotInput`; strips the GeoJSON ring's closing vertex and selects official zone `OBJECTID 330`. | Called on saved-plot selection. Missing zone throws. |
| `AriMap`, `src/ariMap.ts` | `new AriMap(container:HTMLElement,data:SiteData,onEdit:(PlotInput)=>void,onReady:()=>void)`. UI calls `setInput(PlotInput,fit?:boolean)`, `updateInput(PlotInput)`, `setResult(GeometryResult|undefined)`, `setView(0|1|2)`, `setMode('normal'|'draw'|'edges')`, `fitPlot()`, `destroy()`; all return `void`. Map clicks and marker drags return edited `PlotInput` through `onEdit`. | Dynamically imported after Tool shell mounts. `onReady` runs after map load and layer setup. Marker positions/sketch update during drag, then 70 ms worker recompute. Drawing waits for Finish; edge pick toggles nearest plot segment within 25 projected metres. |

React shows the worker's `Check.status` without treating a returned design as legal approval. The map exposes three views: the class-dependent envelope, Concept A and Concept B. In the envelope view, setback footprint and road-height shell have independent visibility switches. FAR/OSR are displayed as scalar budgets; a machine-readable rules object and per-floor plates are NOT IMPLEMENTED. The four building-height provenance classes are visible in the map legend. The site uses an inline MapLibre style and local snapshots; no runtime tile API.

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
| Zone `ย.10-2`, BMA GIS `OBJECTID 330`; zone-exit tolerance 0.001 m² for floating-point noise | Bangkok 2556 plan clause 17 as partially amended in 2569; HIGH for base values; BMA GIS for boundary. | A plot with more than 0.001 m² outside the zone returns `{error}` and no design. Exact split-zone rules NOT IMPLEMENTED. |
| Base FAR ≤8.0 | Plan clause 17; HIGH. Floor-area exclusions UNVERIFIED. | `Design.far = Design.floorAreaM2 / GeometryResult.areaM2`; garage decks are counted provisionally. No FAR bonus. |
| Zoning OSR ≥4% of counted floor area | Plan clauses 4 and 17; HIGH on ratio. Qualifying open-area treatment MEDIUM. | `Design.osrPercent = 100 × max(0, site area − podium area − 0.05 × site area) / floorAreaM2`. The 5% drive reserve is an **assumption**, not a legal constant. |
| Residential ground open ≥30% of land | BMA 2544 ordinance clause 52(1), MR50 amended MR33 clause 6; HIGH for printed threshold. | `Design.openGroundPercent = 100 × max(0, site area − podium area) / site area`. No drawn landscaping schedule. |
| Permeable planted ground ≥50% of qualifying open space | Plan clause 17; HIGH threshold. | Always `review`; actual planted geometry NOT IMPLEMENTED. |
| High-rise/extra-large boundary clearance 6 m | MR50 clause 7 amending MR33 clause 4; HIGH. | Applied only when `heightM >= 23` or `floorAreaM2 >= 10000`; not assigned as a low-building pass. |
| Lower-building inset and roadside branch | BMA ordinance clauses 50, 52(6), 53–55; HIGH for printed clauses, mapped-road and facade-line interpretation UNVERIFIED. | Clause 50 road / 3 m other-edge study inset when the candidate passes the clause 53 proxy; otherwise 12 m selected-road front-space study. Both branches remain indicative. |
| Clause 53 roadside proxy for both classes | BMA 2544 ordinance clause 53; HIGH printed one-eighth and 20 m values; application to a mapped plot edge UNVERIFIED. | `Design.roadside` returns `applies`, `frontageM`, `requiredM`, `perimeterM`, `roadEdge`, `alternativeApplied`. Strict `frontageM > perimeterM/8` and within 20 m. One continuous exterior run facing one selected road edge is measured; separate runs/roads are not summed. If it fails, a 12 m selected-road front-space study overlays the class setback. Clause 52(6)'s one-sixth open-space continuity and 6 m internal road are NOT IMPLEMENTED. |
| Road height ≤2 × horizontal distance to opposite ROW boundary | BMA 2544 ordinance clause 49; HIGH rule, ROW survey UNVERIFIED. | `roadPlaneAt(p)=2 × (roadWidthM + signed inward distance from selected plot edge)`, metres. Minimum of all selected edge planes. Road-edge/ROW coincidence is an assumption; special corner exceptions NOT IMPLEMENTED. |
| Public road width ≥10 m when assessed floor area ≤30,000 m²; ≥18 m above 30,000 m²; plot frontage ≥12 m | MR50 clause 5 amending MR33 clause 2; HIGH for source text. | Check appears only for high-rise/extra-large designs. Code uses `Design.floorAreaM2` (including provisional garages) as the area switch. Continuity to a qualifying wider public road and 12 m on-site access strip NOT IMPLEMENTED. |
| Parking requirement: max(`ceil(floorAreaM2/120)`, entered count of condo units ≥60 m²) | BMA 2544 ordinance clauses 83(3), 83(16), 84(3), 84(16), 85; HIGH source text, exact assessed area/mixed uses UNVERIFIED. | `parkingRequired`; assumed capacity is `floor(podiumArea/32) × basementCount`. 32 m² per stall and up to 8 basement decks are modelling assumptions. Blank unit count gives `review` even when indicative stalls exceed area-derived minimum. |
| Parking road connection under 6 m | BMA 2544 ordinance clause 90; HIGH text; surveyed width UNVERIFIED. | Adds an issue when `0 < roadWidthM < 6`; lower-building candidates with ≥15 indicative spaces receive a failing road-access check and are excluded from returned studies. Continuous access is not analysed. |
| EIA at ≥80 units **or** ≥4,000 m² usable area | MNRE 2566 EIA Annex 4 row 31; HIGH threshold. The 2568 amendment replaces rows 20/27, not row 31. Exact usable-area accounting UNVERIFIED. | Always `review`; no unit total/usable-area ledger or approval check. |

Other code constants are **software choices, not statutory rules**: maximum 100 plot edges; minimum 4 m² signed plot area; minimum 0.3 m edge; 100 m² minimum concept/envelope component; 3.2 m per above-ground floor; Concept A cap 10 floors, Concept B cap 18; searched additional ground insets `0,2,4,6,8,12` m and B tower insets `2,4,6` m; garage search 0–8 decks with assumed 32 m² per stall; entered width must be a finite number from 0–80 m; 0.001 m² zone-exit and parking-overlay tolerances; 70 ms UI debounce; 25 m edge-pick radius. There is one building type, **condominium**; building-type selection/options are NOT IMPLEMENTED.

### Geometry layers and budgets

`GeometryResult.envelope` is the **2D setback footprint for the first returned concept** (or the lower front-space study if none), in EPSG:32647. Each design also has its own `setbackEnvelope`. `EnvelopeLayer.setGeometry()` privately triangulates the displayed footprint, clips the roof against the selected road-height planes and renders the translucent 3D shell. The roof triangles, per-edge setback strips and per-road plane meshes are **not returned** to the UI. Existing map layers are `envelope-ground`, `legal-volume` (Three.js custom layer) and `design-extrusion`. The UI can independently hide the setback footprint and road-height shell; FAR and OSR are scalar budgets/checks, not volumes that can be toggled geometrically.

`GeometryResult.areaM2` is drawn land area. `envelopeAreaM2` is setback footprint area, not buildable GFA. Each design exposes `floorAreaM2` (provisional GFA, m²), `far` (dimensionless ratio), `osrPercent` (%), `openGroundPercent` (%), `siteCoverage` (0–1), `parkingRequired` and `parkingIndicative` (car counts). FAR allowed is the hard-coded 8; allowed area `8 × areaM2` and OSR-required area `0.04 × floorAreaM2` are **not separately serialized**. Above-ground GFA and basement GFA are also **not separate fields**. Current formula: `floorAreaM2 = area(footprint) × floorCount + area(podium) × basementCount`.

`Design.footprint` is one repeated above-ground outline at uniform `Design.heightM`; `Design.podium` is the conceptual garage outline. `floorCount` is above-ground storeys; `basementCount` is indicative garage decks; `heightM = floorCount × 3.2`. Distinct per-level floor plates, elevations, floor-to-floor variation, unit layout, garage ramps and a height-clipped plate at each level are **NOT IMPLEMENTED**. Concept generation takes the largest envelope component. It searches down from the archetype's floor cap and across discrete ground/tower insets, returning at most one A and one B with no implemented `fail` checks. A lower-class candidate is returned only as an indicative study. A sliver/collapse can return fewer than two designs or none; `Design[]` is not guaranteed length two.

Each `Check` has only `{label, status, detail}`. `status` is `'pass' | 'fail' | 'review'`. Machine-readable `item`/rule ID, `actual`, `limit`, units, clause and confidence per check are **NOT IMPLEMENTED**. UI must not infer legal certainty from `pass`: source gaps remain separate `review` checks. The boundary and road-access labels now depend on `Design.classification`; below both thresholds they are `Lower-building clearances (UNVERIFIED)` and `Lower-building road access` instead of the MR50 checks.

The following is a **documentation lookup**, not extra JSON fields:

| `Check.label` | Actual value available now | Compared with / clause | Status logic in worker |
|---|---|---|---|
| `Zone ย.10-2` | `GeometryResult.zoneFraction` | Full containment subject to 0.001 m² numerical tolerance; plan clause 17 and official BMA polygon | `pass` for accepted input; crossing/outside returns worker error |
| `Boundary clearances` | No measured minimum; 6 m erosion applied to this design's geometry | 6 m; MR50 clause 7 amending MR33 clause 4 | `pass` only on classified high-rise/extra-large designs; cadastral survey remains review |
| `Lower-building clearances (UNVERIFIED)` | Indicative road/side inset, no certified clearance | BMA clauses 50, 52(6), 53–55 | `review` below both MR50 thresholds; front-space interaction unresolved |
| `Road height plane` | `Design.heightM`; lowest sampled plane only inside `detail` | `roadHeightAt()` at footprint vertices; BMA ordinance clause 49 | `pass` if height ≤ sample, else `fail` |
| `Base FAR ≤ 8` | `Design.far`, `floorAreaM2` | ≤8; plan clause 17 | `pass` or `fail` |
| `Zoning OSR ≥ 4%` | `Design.osrPercent` | ≥4%; plan clauses 4, 17 | `pass` or `fail` |
| `Residential ground open ≥ 30%` | `Design.openGroundPercent` | ≥30%; BMA ordinance clause 52(1), MR50 amended MR33 clause 6 | `pass` or `fail` |
| `Road width + 12 m frontage` | `GeometryResult.roadWidthM`; frontage number appears only in `detail` | ≥10 or ≥18 m ROW by area and ≥12 m frontage; MR50 clause 5 amending MR33 clause 2 | `pass` or `fail` only on classified high-rise/extra-large designs |
| `Lower-building road access` | Entered width and indicative stall count in `detail` | BMA clauses 88, 90 | `fail` if ≥15 indicative stalls and width <6 m; otherwise `review` |
| `Garage count` | `Design.parkingIndicative`, `parkingRequired` | ≥max(area/120 rounded up, supplied ≥60 m² unit count); BMA ordinance clauses 83–85 | `fail` if insufficient; `review` when unit count blank; otherwise `pass` |
| `Permeable ground` | NOT IMPLEMENTED | ≥50% of qualifying open space; plan clause 17 | Always `review` |
| `EIA threshold` | Statutory usable area and total unit count NOT IMPLEMENTED | ≥80 units **or** ≥4,000 m²; MNRE 2566 Annex 4 row 31 | Always `review` |
| `Permits and source gaps` | No numeric actual | Survey, FAR accounting, garage, access, fire and EIA review | Always `review` |

## 4. Bad input, updates and measured latency

| Condition | Existing result |
|---|---|
| Fewer than three corners, more than 100 corners, an edge under 0.3 m, strict nonadjacent edge crossing, or absolute area under 4 m² | `validate()` throws inside worker; `self.onmessage` posts `{revision,error:<English message>}`. Crossings are checked before area, so a symmetric bow-tie reports crossed edges. |
| No road-facing edge | Not a thrown error. Successful `GeometryResult` with issue `No road-facing boundary is assigned...`, 2D setback envelope may remain, `designs: []`; height is zero for rendering. Do not label this a usable legal 3D envelope. |
| Width 0 with road edges | Valid numeric input; height function returns 0 and concepts normally absent. Negative, nonnumeric, non-finite or >80 m values return a worker error; React also shows an immediate visible field error and clears previous output. |
| Saved sliver | The clause 53 proxy qualifies the candidate facade on the mapped road edge, so the worker returns two **indicative** studies, no modelled fits, and a no-fit headline. This reverses the earlier zero-design conservative fallback; road status and legal facade interpretation remain UNVERIFIED. |
| Plot leaves or straddles ย.10-2 | Worker returns an error with the percent inside the zone; no Ari design or area result. Numeric overlay differences ≤0.001 m² are tolerated. |
| Candidate breaches a checked rule | Search rejects it internally. Returned `Design[]` contains no implemented `fail` row; a lower-class result can still be only an `indicative` study. When no fit exists, `blocker` supplies one rule and a suggested change. |

Vertex markers and the 2D sketch move immediately. Worker recomputation follows the 70 ms debounce during a vertex drag and runs immediately on drag end; a new polygon is **not analysed until Finish plot**. Width/unit inputs are debounced; plot/road selections and tab changes are direct. There is no cancellation or incremental preview engine. Older worker replies are ignored using `revision`, but queued worker work is not cancelled. On this machine, 50 warm runs of the real Noble plot took about **4.7 ms median, 10.5 ms p95** in Node after a ~27 ms first run; the saved narrow plot took ~5 ms, and validation error <1 ms. One observed public-browser width change took ~98 ms from input event to updated text, including 70 ms debounce. These are observations, **not a 60 fps guarantee**; rendering, device and plot complexity add cost.

**Historical UI only:** `src/main.ts` left prior geometry after a worker error. The active React `src/Tool.tsx` clears previous result cards, KPIs and envelope when a worker or road-width input error occurs.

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
- A permit-grade assertion from a returned design. `fit` means the implemented numeric checks pass; survey, frontage interpretation, planting, EIA and parking layout still need review. The active React UI does clear old geometry on worker validation errors.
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
| Normal saved Noble Around Ari plot | [`contract-examples/normal.json`](contract-examples/normal.json) | `revision:1`; two `fit` designs with no implemented `fail` checks. Real-location boundary, ROW and review items remain unverified. |
| No-fit saved sliver plot | [`contract-examples/failing.json`](contract-examples/failing.json) | `revision:2`; two `indicative` studies but **zero fitting** designs; `blocker.rule` names unverified lower-building frontage. The filename is retained for UI handoff compatibility. |
| Self-crossing plot | [`contract-examples/invalid.json`](contract-examples/invalid.json) | Exact reply: `{"revision":3,"error":"Plot edges cross. Move the affected vertex."}`. No `result` field. |

`normal.json` contains the full metric plot, envelope, footprints, podiums, budgets and checks; `failing.json` contains the full metric plot, two indicative studies and no-fit blocker. Coordinates are not shortened. Both saved inputs come from `plots.geojson`: remove the repeated closing vertex, use its `road_edges`/`assumed_road_width_m`/`note`, set `largeUnitCount:null`, and use BMA zone `OBJECTID:330`. The crossing input is four WGS84 points `[[100.544,13.778],[100.545,13.779],[100.544,13.779],[100.545,13.778]]` with no road edges. Regenerate these replies with `node scripts/capture-contract.mjs`; no key or environment file is involved.
