# Step 3: drag responsiveness, local build (5 December 2026)

No public deploy. No worker, geometry engine or rule logic changed. Probe: clean headless Chrome 158 on Windows, Intel i7-13650HX (20 logical threads), NVIDIA RTX 4060 Laptop GPU present; the probe did not establish which GPU Chrome used. Desktop viewport 1350×940, 4× DevTools CPU throttle, 30 mouse moves about 17 ms apart. Each run used a fresh browser with the default Noble plot. Numbers are local and are not public-site results.

## Profile before edit

| Run | Frames/s | Release to new KPI | Geometry-worker request/reply |
|---|---:|---:|---:|
| 1 | 5.6 | 1,101 ms | 613 ms |
| 2 | 5.6 | 799 ms | 525, 281 ms |
| 3 | 5.7 | 853 ms | 380 ms |

One separate CDP trace slowed the drag further to 3.5 frames/s, so it is for attribution, not the comparative frame-rate result. During that trace, main-thread `RunTask` totalled 11.86 s and `FunctionCall` 8.29 s; nested events overlap, so these totals cannot be added. Animation-frame callbacks occupied 4.71 s, post-message handling 2.79 s, and input event dispatch 1.88 s. Layout 9 ms, style 137 ms and paint 68 ms were much smaller. The trace groups MapLibre/Three rendering with other animation callbacks; it cannot reliably split their individual CPU cost. Worker request/reply was 513–833 ms in this trace, including main-thread scheduling and delivery; it is **not** pure worker compute time. Worker work is on another thread, so it does not itself occupy a drag frame. The per-move React state update, three GeoJSON `setData` calls and marker movement were observed in the drag path. Repeated worker results also rebuilt the 3D envelope.

## Edit

During vertex drag, MapLibre's marker moves normally and an SVG preview updates its plot outline directly. There is no React state update or GeoJSON `setData` for each move. A 140 ms pause commits the plot to MapLibre and React; release commits immediately. The existing 70 ms calculation debounce remains. Each move invalidates older calculations by revision, while the start hides the previous result; the 3D envelope rebuilds only when a new result arrives. Desktop MapLibre pixel ratio is capped at 1.5, matching the prior phone cap. No layout measurements run on each move.

## Same three-run probe after edit

| Run | Frames/s | Release to new KPI | Geometry-worker request/reply |
|---|---:|---:|---:|
| 1 | 57.3 | 272 ms | 33 ms |
| 2 | 58.2 | 281 ms | 33 ms |
| 3 | 32.5 | 786 ms | 341 ms |

An extra visual probe, which inserted a CDP query mid-drag, measured 25.7 frames/s and 1,854 ms to new KPI. That probe confirmed the preview path had coordinates and was visible mid-drag, then hidden after release. It is not directly comparable to the three-run timing protocol, but **30 frames/s is not guaranteed** on this laptop under 4× throttle. The long release tail also remains possible. A real phone was not used for this step.

`npm test` passed, including the hand-computed 60×80 m plot: site area 4,800 m², selected inset area 2,016 m², counted GFA 28,224 / 27,072 m². `npm run build` passed. All 29 independent geometry audit lines were byte-identical to the pre-edit baseline. No engine output regression was found. The extra SVG overlay adds one map DOM element during drag. A public performance claim awaits deployment and live retest.
