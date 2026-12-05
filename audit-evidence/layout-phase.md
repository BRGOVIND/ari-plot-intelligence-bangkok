# Step 2: layout shift, local build (5 December 2026)

No public deploy. Lighthouse 13.7.0, Chrome 158, default mobile 412×823 and desktop 1350×940, local production preview. Single runs below; tool mobile repeated because its score varies with load timing. The previous public audit measured tool mobile CLS 0.421, so the near-zero local mobile baseline must not be passed off as a public improvement.

| Page | Before CLS | After CLS | Largest Lighthouse shift sources before |
|---|---:|---:|---|
| Landing mobile | 0.769729 | **0** | 15 `span.roll-letter` entries, listed source scores sum about 0.37. |
| Landing desktop | 0.804670 | **0** | `span.roll-letter` about 0.37; `.hero-in` about 0.14. |
| Tool mobile | 0.001944 (repeat identical) | **0.001663** (repeat **0.000281**) | Map attribution link about 0.00166; panel toggle text about 0.00028. Earlier public run: footer about 0.419. |
| Tool desktop | 0.190805 | **0.000969** | Footer 0.1819; sidebar note 0.0089; map button under 0.001. |

A separate PerformanceObserver captured the desktop hero block moving **141–150 px down** as its height shrank by the same amount while web fonts loaded, before the English roll. The Thai/English measure spans remained in the DOM; they alone did not prevent that font swap. Letter glyph widths also moved following letters within the visible roll.

Fixes:

- Give each animated letter a fixed measured position and size; keep settled English slots instead of removing them. Reserve the wider Thai/English phrase in the existing hidden measure elements. On the landing route, load the self-hosted Latin and Thai fonts before mounting, with a 2.5 s escape timer. These removed the measured landing shifts. The font wait can delay landing content on a slow or broken network; public slow-3G impact is **NOT TESTED**.
- Set intrinsic 1280×720 dimensions on both videos and source dimensions on both photos. Their CSS boxes already had fixed aspect/height; Lighthouse did not attribute a large before-shift to media, so **no measured CLS gain is claimed** from this part.
- Keep the footer inside the tool route’s Suspense boundary so it is not painted at the top and then pushed down by the lazy tool. This removed the desktop footer source of 0.1819. Reserve the plot-card strip’s 93 px loaded height, removing most sidebar movement. Keep budget and result placeholders at the loaded default size. No roll nodes render in the tool.

**What got worse:** mobile tool Lighthouse performance score fell from 68 to 45/49. Its reported LCP changed from 0.79 s to 6.4–6.8 s: the old early footer was removed from the initial paint and the new LCP candidate is actual tool content. This is a measurement change with a real first-content delay exposed, not proof the tool got faster. The MapLibre main-thread work remains for step 3/4. No claim of public CLS improvement until deployment.

Regression after step 2: `npm test` pass; `npm run build` pass; 29 worker cases byte-identical to pre-step baseline; hand rectangle 4,800 m² plot, 2,016 m² inset, 28,224/27,072 m² GFA, zero differences. No engine or rule code changed.
