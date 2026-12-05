# Assignment audit — 4 December 2026

**Audit only. No product code, rules or geometry were changed. Nothing was submitted.** I called `time_left` before `get_assignment`, then read the complete candidate-specific brief from the General Machines MCP server. At 17:35:27 UTC the server reported **33 h 32 m left**, deadline **6 December 2026, 03:07:43 UTC / 08:37:43 IST**, and no submission. Do not put the private key or personal PDF URL in this document.

The source brief asks for plot/location or zone/road/building type input; applicable FAR, open-space, setback and height rules; a 3D allowed space; at least two **fitting** designs with individual checks; arbitrary plot shapes, correct area sums, real surrounding buildings/roads, live no-reload interaction and client-ready performance. It judges Thinking, Working with AI, Execution, and Decisions and writing. The seven submission parts are listed in section G. The audit applies that source, not a local paraphrase.

## Evidence and test limits

- Public tool: <https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site/tool>. Opened in a newly created, unauthenticated, un-restored headless Chrome profile; first document, assets and four data fetches returned 200. [Normal 3D scene](audit-evidence/normal.png), [live crossing error](audit-evidence/bowtie.png), [invalid drag](audit-evidence/invalid-drag.png), [zone crossing](audit-evidence/zone-straddle.png), [390 px mobile view](audit-evidence/mobile.png).
- [Reproducible worker input and independent shoelace accounting](scripts/audit-geometry.mjs); [29 case results](audit-evidence/engine-results.jsonl). This invokes the actual production worker bundle but bypasses the UI for shapes that cannot be selected as saved plots. Browser and worker evidence are distinguished below.
- [4× CPU drag probe](scripts/audit-browser-perf.mjs) and [slow-network reload probe](scripts/audit-network.mjs). Chrome used the actual NVIDIA RTX 4060 Laptop GPU via ANGLE on a Windows laptop with an Intel i7-13650HX, 16 logical cores and 23.7 GiB RAM. A headless automated drag is not a human usability test on a low-end laptop.
- “Pass” means this tested requirement worked; “partial” means a concrete part worked and another did not; “fail” means the requested behavior is missing or contradicted. An untested claim is marked **NOT TESTED**, never counted as pass.

## A. What the brief says the tool must do

| Item | Result | Evidence and reviewer view |
|---|---|---|
| Plot, location/zone, road, building type input | **Partial** | User can choose six saved plots or draw/drag an outer polygon; location changes within a hard Ari map extent. User picks road-facing **plot edge indices**, not a road ID, and enters one assumed ROW width shared by all selected edges. Zone is fixed to Ari ย.10-2, not selectable. **There is no building-type control: condo is hard-coded. This does not meet changeable building type.** Live plot, width and frontage changes were observed. |
| Applicable FAR, open space, setback, height rules with sources | **Partial** | Sidebar shows “FAR 8 · OSR 4%”; design cards show FAR, OSR, ground open. Collapsed pass checks carry rule labels and small clause links; source notes are behind a disclosure. There is **no rules object**, no complete rules table and no per-rule confidence/UNVERIFIED status in worker output. A reviewer must expand checks and follow the single `RESEARCH.md` link to learn assumptions. Road-plane limit and measured clearance are “Not supplied” in checklist. |
| Allowed 3D space follows plot | **Partial** | Noble map shows an irregular plot outline and a 3D setback/road-height shell; worker returns its true polygon, not a bounding rectangle. Noble 4,842 m² plot yields 2,271 m² total setback envelope, split into two parts. Shapes with valid concavity work. The 6 m regime is applied to *all* shapes, road widths and boundaries are assumed, and road-plane corner exceptions/continuity are unresolved; “legal volume” is stronger wording than the evidence supports. |
| At least two designs that fit, each with pass/fail checklist | **Fail as a universal requirement; partial on the default** | Noble produces two concepts, both with no modeled failures but four review items each. Sliver, 64 m² plot, no road, zero width and invalid shapes produce **zero** designs. Narrow soi and 4 m road produce **two designs that fail road access**. A large plot and width 80 produce two designs failing FAR/OSR. The app shows failures, which is honest, but two cards are not two fitting designs. There are no per-level plates or genuine parking layouts. |

## B. Five “real execution” bullets

| Bullet | Result | Measured evidence |
|---|---|---|
| Any plot shape | **Partial** | Worker accepted L, U, triangle, 48 vertices, clockwise and counterclockwise; symmetric 4,800 m² rectangle in both windings gave identical 3,264 m² setback footprint. 101 vertices are rejected by a **software** cap; near-duplicate (<0.3 m) and a dragged coincident vertex return specific errors. Live drawn bow-tie showed “Plot edges cross”; a symmetric worker bow-tie with zero signed area misleadingly said “at least three corners and 4 m².” Only one outer ring is supported; holes and touching/collinear self-intersections were not proven. |
| Accurate; each rule visibly changes shape; floor areas add up | **Partial** | Setback footprint and road-height roof visibly shape the shell. FAR and OSR only change pass/fail text; there are no separate setback/height/FAR/OSR toggles or individual effect layers. **This part of the brief is not met.** Independent polygon shoelace sums over 38 generated designs in 29 cases yielded maximum delta **0.000 m² GFA, 0.000000 FAR, 0.000000 percentage points OSR/open ground** against reported values. See numbers below. This verifies internal accounting, not legal exclusions, parking geometry or per-floor plates. |
| Real site | **Partial** | The default mapped Noble Around Ari outline sits among frozen OSM road ways and 3D building footprints; 390 buildings and 207 roads load statically. Of 390 heights, **2 ONEP-documented, 1 OSM height tag, 104 estimated from levels, 283 unknown displayed at 9 m**. Only 3/390 have an explicit source height (the OSM tag is not a survey). Four colors and counts are visible in the legend. The plot boundary is an approximate OSM way, 50 m² below the developer's 4,892 m² site area. Road ROW is an assumption, not surveyed. |
| Live, no reload, no stale work | **Partial** | Live selecting plots, changing width 4.5→0→−1→80, toggling a selected road edge 1→0→1 and dragging a marker updated counts/cards without navigation. No road returned zero cards and a generic hint. Invalid coincident-vertex drag showed an error and cleared KPIs, cards and legal volume; **the old stale-result warning in `CONTRACT.md` describes `src/main.ts`, not the current React UI**. A 70 ms debounce and revision guard discard old replies, but worker calculations are not cancelled. Rapid width 80→0→12 ended on 12; no stale overwrite observed. Building type could not be changed. |
| Finished and smooth | **Partial** | At 4× CPU throttling, a 30-step marker drag measured **56.8 animation frames/s**, median gap 16.7 ms, worst gap 83.4 ms, and **156 ms from drag release to changed KPIs**. One run on the hardware above, not a broad device guarantee. Clean browser logged zero page errors and zero console messages in this run. At 390×844 the document had no horizontal overflow (`scrollWidth=390`), but the map begins at y≈799, below the initial screen. Slow 3G-like CDP throttling with cache disabled (400 ms latency, 50 KB/s download) reached computed KPIs in **23.2 s**. |

Independent normal-case accounting from the current worker (EPSG:32647 metres; closed polygon shoelace, holes subtracted):

| Concept | Footprint × floors | Garage plate × decks | Independent GFA | Reported GFA | FAR | OSR | Open ground |
|---|---:|---:|---:|---:|---:|---:|---:|
| Noble broad block | 1,627.5 m² × 10 | 1,627.5 m² × 4 | 22,784.9 m² | 22,784.9 m² | 4.706 | 13.05% | 66.39% |
| Noble slender tower | 1,127.8 m² × 18 | 1,627.5 m² × 5 | 28,437.3 m² | 28,437.3 m² | 5.873 | 10.45% | 66.39% |
| Narrow soi broad block, failing access | 1,624 m² × 6 | 1,624 m² × 3 | 14,616 m² | 14,616 m² | 5.22 | 7.1% | 42.0% |

The displayed rounded plate areas above need not multiply to the last decimal of unrounded GFA. Script computes with full precision. OSR uses `(plot area − podium area − assumed 5% of site) ÷ GFA`; open ground uses `(plot area − podium area) ÷ plot area`. The **5% circulation deduction is a product assumption**, not a verified legal constant. Every repeated tower floor is the same plate; this is massing arithmetic, not individual architectural floors.

## C. Adversarial and boundary cases

Unless “live” is stated, these are direct calls to the deployed worker source via the audit harness. The same worker runs in the browser; UI presentation is based on observed errors/zero-design states, but an unperformed map drawing is **not** claimed as a browser test.

| Case | Result | What happened / would user understand? |
|---|---|---|
| Corner, two roads | **Partial; worker** | Saved corner makes two candidates, both fail FAR, OSR and road-width/access checks. One width is shared by both edges; true two-road widths and corner rules cannot be expressed. UI notes corner uncertainty, but the single width is misleading. |
| 4 m soi | **Fail; live + worker** | Live narrow plot with width 4 displayed two cards, each with failed road-access check. Worker 4 m rectangle also produced two failing concepts. UI clearly shows one failed check, but cards still exist under “Concept A/B.” |
| L and U; triangle | **Partial; worker** | All produced two polygons/designs, so concavity is processed. U and triangle designs can fail scalar rules. Live drawing of these exact cases was not repeated. |
| Sliver | **Partial; live + worker** | Saved 880 m² sliver returned 0 m² setback footprint and zero designs. Live text: “No viable concept produced…” No explicit message says its 11 m width collapses under two 6 m clearances unless notes are expanded. |
| Tiny <100 m² | **Partial; worker** | 64 m² plot is valid input; 0 envelope/designs. UI would show the same generic no-concept warning. 100 m² design component is a software cutoff. |
| Huge >30,000 m² plot | **Fail; worker** | 40,000 m² plot yielded two designs with 636,192 and 689,024 m² GFA, both FAR 15.9/17.2, OSR <1%, open ground 11.64%, road-width failure. Huge *plot area* is not the legal 30,000 m² *building floor area* threshold. |
| Zone straddle | **Partial; live + worker** | Saved plot is **50.0%** inside Ari, yet still receives two cards with Ari FAR/OSR; zone check is “needs review.” UI exposes 50%, but does not stop non-applicable designs or split-zone rule calculation. |
| Fully outside zone / off static map extent | **Fail in worker; UI NOT TESTED** | Worker with 0% Ari overlap still produced two designs using Ari limits and “review,” not rejection. Browser map has hard Ari max bounds, so a +3 km plot cannot be drawn through normal pan; drawing at edge of static data was not separately tested. No proof of complete off-edge context. |
| No road selected | **Partial; live + worker** | Live toggled last road edge 1→0: 0 cards, generic no-concept hint; toggling back restored two. Worker returns a successful response and 2D setback footprint even though no road-height volume is valid. |
| Road width 0 / −1 / text / 80 | **Partial; live + worker** | Live width 0 and −1 gave no cards; −1 remained visibly entered despite `min=0`, while worker silently clamps it to 0. Entering text left the numeric field blank and no concepts; no dedicated validation error. Width 80 gave two cards with FAR and OSR failures. Worker caps widths above 80 to 80 (100 tested); this is a UI/model limit, not law. |
| Vertex onto vertex / near duplicate | **Pass for error handling; live + worker** | Live drag onto another marker showed “Plot has a duplicate or sub-30 cm edge”; prior KPIs/designs/volume disappeared. Worker 0.1 m edge returned same error. |
| Bow-tie | **Partial; live + worker** | Live crossing plot showed “Plot edges cross.” A symmetric worker bow-tie returned the wrong *reason* (“at least three corners and 4 m²”) due to validation order. No geometry was accepted. |
| 48 and 101 vertices; winding | **Partial; worker** | 48 accepted with two candidates; 101 rejected with clear “over 100 corners” error. CW/CCW yielded same 4,800 m² plot / 3,264 m² envelope. 40+ was not measured in live drag performance. |
| Exactly 23 m high | **Fail / NOT TESTABLE from UI** | [MR33 clause 1](https://www.baanwan.go.th/www/file/law/file7.2.pdf#page=1) says **ตั้งแต่ 23.00 เมตรขึ้นไป** (at least 23 m). Engine never branches at 23 m: it applies 6 m high-rise clearance to every plot. Floor heights are 3.2 m steps (22.4 then 25.6), so exact 23 m cannot be made. |
| Exactly 10,000 m² building | **Fail / NOT TESTABLE from UI** | Same MR33 clause 1 says **ตั้งแต่ 10,000 ตารางเมตรขึ้นไป** (at least 10,000 m²). Engine never branches there; it applies high-rise/extra-large restrictions even for a 1,050 m² plot whose concepts are 19.2/22.4 m high and only 3,726/2,690 m² GFA. The 10 m road access fail in this small case is therefore not justified by the high-rise/extra-large clause alone; other narrow-road/parking rules may still block it. |
| Exactly 30,000 m² building | **Partial; source and code, exact output NOT TESTED** | [MR50 clause 5 replacing MR33 clause 2](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=2) says **ไม่เกิน 30,000** uses ≥10 m ROW and **มากกว่า 30,000** uses ≥18 m. Worker uses `floorAreaM2 > 30000 ? 18 : 10`, so equality operator agrees. Exact 30,000 m² result was not constructed; statutory area accounting and road continuity remain unverified. |
| Exactly 80 units and 4,000 m² usable area | **Fail / not implemented** | [ONEP Annex 4 row 31](https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf#page=24) uses **ตั้งแต่** for both, so equality triggers EIA. Engine always marks EIA “review”; it has no total-unit input or statutory usable-area ledger. Optional ≥60 m²-unit count is for parking and is **not total condo units**. Tested 79/80/81 of this parking input; EIA status remained review. |

## D. Primary-source spot check and model constants

These Thai instruments were opened during this audit, not accepted from blog summaries. Clause IDs in the UI are static strings linking to `RESEARCH.md`, not to the clause PDF itself.

| Number | Thai clause and operative wording | Code / UI comparison | Result |
|---|---|---|---|
| 6 m | [MR50 clause 7, replacing MR33 clause 4](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=3): “ขอบเขตนอกสุด…ห่างจากเขตที่ดินของผู้อื่นหรือถนนสาธารณะไม่น้อยกว่า 6.00 เมตร” (outermost high-rise/extra-large extent at least 6 m from other land/public road). | Numeric 6 matches; code applies it unconditionally, even when neither classification applies. UI “MR50 §4” is an **imprecise citation**: §4 is the replaced MR33 clause, not MR50's amending clause. | **Partial** |
| 2× road height | [BMA ordinance 2544 clause 49](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=14): “ต้องไม่เกิน 2 เท่าของระยะราบ…ตั้งฉากกับแนวถนนด้านตรงข้าม…ใกล้…ที่สุด” (at most twice perpendicular distance to opposite line of nearest public road). | Code `2 × (assumed ROW width + signed inward distance)` matches a straight-edge approximation. It has no surveyed opposite road line, nearest-road selection, or special corner/broad-road rule. UI displays “pass” from assumptions. | **Partial** |
| FAR 8 | [Bangkok plan 2556 clause 17, as later amended](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf#page=37): “ไม่เกิน ๘ : ๑” (at most 8:1). | Code `far <= 8` matches base cap. Its inclusion of all garage plates and absence of a verified exclusion ledger are explicitly assumptions in RESEARCH, but pass card can look final. Bonus FAR intentionally omitted. | **Partial** |
| OSR 4% | [Same plan clause 17](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf#page=37): “ไม่น้อยกว่าร้อยละสี่” (at least 4%). | Code `osrPercent >= 4` matches threshold, but subtracts an invented 5% site area for vehicle circulation rather than measured layout. Permeable half of open space is review only. | **Partial** |
| Residential open ground 30% | [BMA ordinance clause 52(1)](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=15): “ไม่น้อยกว่า 30 ใน 100 ส่วนของพื้นที่ที่ดิน” (at least 30% of land). | Numeric `>=0.3` matches. Code treats land outside modeled podium as open; no actual site/driveway/covered-space design proves it. | **Partial** |
| Access ROW 10/18 m, frontage 12 m | [MR50 clause 5 replacing MR33 clause 2](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=2): “ไม่เกิน 30,000…12.00…10.00”; “มากกว่า 30,000…18.00” (≤30k building area: 12 m frontage, 10 m continuous road; >30k: 18 m continuous road). | Numeric test and 30k strict comparison match. Code checks only selected-edge length and **one entered local width**, not uninterrupted access to another road or 12 m clear route. It applies this test even below both high-rise/extra-large thresholds. UI “MR50 §2” is also an imprecise amending-instrument citation. | **Partial** |

**Behavioral constants that are software/model choices, not legal numbers:** 4 m² minimum accepted plot, 100-corner cap, 0.3 m shortest edge, strict-crossing epsilon `1e-8`, 32 points per capsule-end circle, 100 m² minimum concept footprint/podium, 2 m extra inset for concept B, 10/18 target floors, 3.2 m per conceptual floor, 0.01 m floor-rounding margin, maximum eight parking decks, 32 m² gross/deck/stall, **5% site area circulation reserve**, 99.9% zone-containment tolerance, 0–80 m entered-road clamp, 25 m map-click frontage tolerance, 70 ms calculation debounce, 3.2 m/OSM level estimate, 9 m unknown-height display placeholder, fixed camera/Ari bounds and visual map widths. Tiny geometric `1e-7` roof-plane tie tolerance is also software. No separate regulation establishes these values. The UI labels 30/12/4.5 m road widths “assumed,” and legend marks estimated/unknown heights; **it does not surface all other modeling choices near the apparently passing rule rows**. The “Legal volume” name and always-pass boundary check can be read as settled law. Cosmetic colors, spacing and animation timings are not regulatory claims.

## E. Deployment and robustness

| Check | Result | Evidence |
|---|---|---|
| Public, unauthenticated/private profile | **Pass for fresh profile** | Direct `/tool` loaded without login, 200 assets/data. Fresh profile is equivalent to logged-out/private for auth and cache, but an actual Chrome Incognito window was not separately opened. |
| Different network | **NOT TESTED** | One physical network only. Cannot claim reachability elsewhere. |
| Slow 3G-like and offline | **Partial** | Cache-disabled throttled reload completed in 23.2 s. After first load, setting browser offline then reloading gave `ERR_INTERNET_DISCONNECTED`; no offline shell/service worker. Offline after first load **fails**. |
| Public repo and clean clone | **Pass** | Public [GitHub repo](https://github.com/BRGOVIND/ari-plot-intelligence-bangkok) was accessible without sign-in. Fresh `git clone --depth 1`, `npm ci`, `npm run build`, and `npm test` succeeded. README gives run/build/data instructions. Vite warns that Tool JS is 1,738.55 kB uncompressed / 477.51 kB gzip, a slow-network cost. |
| Key in repo/history/build/public site | **Pass for tested surfaces; raw transcript unsafe** | Decrypted local key only in process memory and searched exact bytes: **0 matches** in tracked files, **0** in local Git history, **0** in `dist`, **0** across 14 fetched public HTML/JS/CSS/GeoJSON URLs. This is an exact-key search, not proof that every possible secret is absent. Earlier raw Codex JSONL **does include the key in a tool result**; do not publish it unedited. |
| Outside runtime API | **Pass for application code** | Network log shows same-origin JS/fonts/media, four frozen `/data/*.geojson` fetches and a local worker. No third-party map, geocoder or law API at runtime. Hosting adds same-origin Cloudflare challenge JS/XHR, an external service dependency of the host even though the application itself does not call an off-origin API. |
| Share/export safety | **Partial / actual link NOT TESTED** | [OpenAI's read-only share documentation](https://learn.chatgpt.com/docs/use-chatgpt) says snapshots omit tool calls, shell commands and tool input/output; those outputs therefore should not expose the key through that surface. It may include messages, images and diffs and still requires inspecting the actual link. A **raw session export is unsafe** because earlier local JSONL contains the tool result with the key. No share link was created or inspected in this audit. |

## F. Four reviewer criteria — evidence in repo/logs only

| Criterion | Current evidence | Thin/missing |
|---|---|---|
| Thinking | `RESEARCH.md` primary Thai clause ledger, conflicting GIS notes, effective-plan amendment chain, candidate sites, geometry choices, 29-case audit. | Incomplete amendment coverage; unverified FAR garage exclusions, exact mixed-unit parking assessment, legal ROW/title survey, corner and split-zone interpretation. No permit-level proof. |
| Working with AI | This conversation and code history show agent-assisted research, implementation and corrections; `MISSED.md` records what changed after challenges. | No safe, inspected session-share URL or raw first-session transcript in repo; no concise candidate-authored explanation of which AI tools did which work. Raw JSONL contains key. |
| Execution | Public site, real static map context, responsive client UI, worker, independent area totals, passing clean build/tests, measured 4× CPU run. | Building type fixed; two fitting designs not guaranteed; law rule effects cannot be toggled; most context heights guessed/unknown; no floor-by-floor plates or surveyed road. Offline fails and slow 3G is 23.2 s. |
| Decisions and writing | `DECISIONS.md`, `MISSED.md`, `RESEARCH.md`, `README.md`, `CONTRACT.md` document assumptions and corrections. | Candidate's own one-pager, setup answers, best-project account and about section are absent here. Some existing contract text still calls the obsolete stale-error behavior a current mismatch; checklist amending-clause labels are imprecise. |

## G. Seven submission parts

| Part | State |
|---|---|
| Live link | **Real** — public URL above; tested logged out. |
| Public repo | **Real** — GitHub main and clean clone/build tested. This local audit is not yet part of public main. |
| One-pager | **Empty in this repo**. Candidate must write it; this audit did not draft it. |
| Raw AI transcripts, starting with first session | **No safe supplied link**. Local JSONL exists but includes private key; read-only share semantics are documented, actual shared view not inspected. |
| My setup | **Empty in this repo**. Candidate-owned. |
| My best project | **Empty in this repo**. Candidate-owned. |
| About me | **Empty in this repo**. Candidate-owned. |

## Ranked repair list and decision recommendation

Estimate is hands-on time, not a promise. At this audit snapshot there were 33 h 32 m left; preserve the final 6 h for tests and breakage as previously planned.

| Rank | Broken or weak | Rough fix time | First five minutes? |
|---:|---|---:|---|
| 1 | “Two designs that fit” is false for narrow/large/split-zone inputs; generator emits known failures and does not search feasible floor/plate/deck alternatives. | 5–8 h for deterministic fit-first generation and explicit “infeasible” state; longer for true architecture. | **Yes** via saved narrow soi/corner or width change. |
| 2 | Building type cannot change, though brief explicitly says change it live. | 4–8 h for one extra legally supported type; **cannot** responsibly add another type with rules unresearched. A condo-only declaration is an honest scope miss. | **Yes**, control absent. |
| 3 | Rule effects not separable; FAR/OSR do not visibly constrain a proposed mass. | 3–5 h for setback/height layers and visible floor-budget/OSR markers, more for a true mass optimizer. | **Yes** on map buttons. |
| 4 | 6 m and high-rise access rules applied even below 23 m and 10,000 m²; exact classification thresholds absent. | 3–5 h including regression tests and source review. | Likely if reviewer draws small plot. |
| 5 | Outside/split-zone plots receive Ari designs; road continuity/corner widths and 80 m exception not modeled. | 2–4 h for honest hard stop and edge-specific widths; **survey/legal continuity cannot be solved from current static data**. | Split-zone saved plot is one click away. |
| 6 | Rule provenance/UNVERIFIED and modeled actual/limit are incomplete; UI “MR50 §4/§2” citations are imprecise. | 2–4 h for accurate visible sources/confidence; more if engine types change. | **Yes** after expanding a card. |
| 7 | Shape validation error ordering, non-finite width and >100-corner software cap. | 1–3 h, plus tests. | Maybe. |
| 8 | 477.5 kB gzip Tool chunk, 23.2 s slow-3G load; mobile map below controls. | 2–4 h for bundle split/layout tuning; no offline support currently. | Mobile yes; slow network maybe. |
| 9 | Candidate-owned submission artifacts and safe transcript share absent. | Candidate time; inspect share and redact raw export before use. | Not visible in site; decisive at submission. |

**If work resumes:** first fix classification + feasibility/hard-stop truth, then visibly separate rule effects and confidence, then retest all saved cases. Building-type coverage needs a deliberate legal scope call. Do not claim permits, surveyed road widths, split-zone law or two feasible designs for every plot. Likely honest “what's still wrong”: condo-only scope, unsurveyed plot/road, 387/390 non-source heights, parking/EIA/layout review, corner exceptions, no floor-by-floor architecture, no offline support. None of this audit work has been sent to the application server.

**What I may have missed:** another amendment affecting Ari, a local road-widening line or site deed detail, precise 3D roof clearance at odd acute/collinear polygons, and actual behavior on other hardware/networks. Thai wording translations and road-boundary placement deserve a Thai planning professional's review. I did not test holes, repeated nonadjacent vertices, all browser engines, a separate network, or a real public share URL. Those are open checks, not passes.

## Phase 1 update — local build, 5 December 2026 IST

This is a **before/after addendum**, not a replacement for the original audit above. Changes are in the local repo/build preview only; the public deployment was not updated. Classification, fit-first generation and layer toggles remain pending. [Thai lower-regime source check](RESEARCH.md#4-december-audit-check-below-both-high-rise-thresholds) precedes phase 2.

| Phase 1 item | Before | After |
|---|---|---|
| Split/outside zone | 50% or 0% Ari overlap still generated two Ari concepts with a review flag. | Worker returns plain `This plot is 50% inside ย.10-2. Move or resize it to fit this zone.` (0% for fully outside); no design or Ari area result. Area tolerance **0.001 m²** covers floating-point overlay noise, not a zoning exception. |
| Road width | Negative silently became 0; text made an empty numeric field and a no-concept state; non-finite input could enter worker. | UI shows `Enter a numeric road width from 0 to 80 m.`, sets `aria-invalid`, clears previous result. Worker rejects negative, text, non-finite and >80 m values with a finite-number error. A valid edit restores calculation. Width 0 remains valid input but yields no design. |
| Symmetric bow-tie | Zero signed area produced an area error before checking crossing. | Crossing check runs before area check; direct worker test returns `Plot edges cross. Move the affected vertex.` |
| Clause labels | UI shortened to `MR50 §4` and `MR50 §2`. | UI reads `MR50 clause 7 (amending MR33 clause 4)` and `MR50 clause 5 (amending MR33 clause 2)`. Source links still lead to `RESEARCH.md`; direct clause PDF linking remains future work. |
| Envelope wording | “Allowed volume” button and “Legal volume” legend. | Both say **“Allowed envelope (assumed road width)”**; loading status and social description also avoid legal-certificate wording. Internal Three.js layer ID `legal-volume` remains a code identifier. |

**Phase 1 verification.** `npm run build` and `npm test` pass. [29-case phase 1 worker output](audit-evidence/engine-results-phase1.jsonl): **32 produced designs, every independent GFA/FAR/OSR/open-ground delta zero**. Exactly six cases changed from the original file: zone straddle, outside zone, bow-tie, negative width, NaN width and width 100; all are intended refusals or clearer errors. All unaffected case outputs, including default GFA, are byte-for-byte unchanged. Local browser preview checked all six saved plots: Noble/corner/narrow/L each still show two cards, sliver still shows zero, zone straddle now shows the 50% refusal. Local browser also checked −1, text, non-finite input and recovery to 12 m; no console/page errors appeared. [60 m × 80 m hand calculation](audit-evidence/hand-rectangle.md) matches worker's 3,264 m² setback footprint, 20 m nearest roof plane and 29,376 m² concept A GFA.

**What got worse:** zone-straddle no longer shows area KPIs or concepts, deliberately; it now gives only the percentage and corrective message. Invalid width likewise hides prior cards while the field is invalid. The longer exact envelope label wraps the map controls on narrow screens; document width remains 390 px without horizontal overflow. No change to numeric results for accepted plots. The previous audit's claim of 38 output designs is the **before** count; 32 is now correct after phase 1 refusals. No public deployment or application submission occurred.

## Phase 2 update — local build, 5 December 2026 IST

This addendum compares the phase-1 local build with phase 2. The original audit and phase-1 rows above remain historical baselines. Public deployment is still unchanged.

| Audit item | Before phase 2 | After phase 2 |
|---|---|---|
| MR50 classification | Every candidate used the 6 m high-rise/extra-large inset and 10/18 m road + 12 m frontage test. | Each returned design now has `classification.highRise` for height ≥23.00 m and `classification.extraLarge` for counted GFA ≥10,000 m². Either triggers MR50's 6 m clearance and access check. Direct tests cover 22.99/23.00/23.01 m and 9,999.99/10,000/10,000.01 m². |
| 30,000 m² road split | Existing strict `>30000` branch was not directly tested at equality. | Direct tests require 10 m at exactly 30,000 and 18 m at 30,000.01. The statutory assessed-area interpretation and continuous-road survey remain UNVERIFIED. |
| Smaller condo geometry | The 1,050 m² test site used a 6 m inset and failed MR50 road access at 4.5 m. | Indicative BMA clause 50/side inset yields 5- and 6-floor designs below both thresholds. They have no MR50 check; `Lower-building clearances (UNVERIFIED)` is a visible review item. Their 4.5 m road still fails the separately applicable BMA clause 90 parking-road check in this modeled ≥15-space case. |
| Saved sliver | Zero footprint/designs under the blanket 6 m inset. | Two 19.2/22.4 m, sub-10,000 m² massing studies with a 444 m² indicative inset. **Neither is certified to fit**: front open space under BMA clauses 52(6)/53 may collapse the site. UI labels the map control, legend, inset KPI, banner and review checks as indicative or UNVERIFIED. |
| Default Noble | Two MR50 designs, 10 and 18 floors. | Same two heights, same area sums, same 6 m geometry. Both classify MR50. The candidate selector was corrected after an intermediate one-floor lower-class regression. |
| Envelope contract | One shared 6 m envelope. | Each design exposes `setbackEnvelope` and its class. The one envelope tab shows Concept A's class and says when Concept B differs. Lower-class envelope is explicitly UNVERIFIED. |

**Verification:** `npm test` and `npm run build` pass. [Phase-2 29-case worker output](audit-evidence/engine-results-phase2.jsonl) has **34 produced designs**, up from 32. Independent GFA, FAR, OSR and open-ground deltas are **zero for all 34**. The only summary-output case changes beyond the intentionally relabelled design names are the saved sliver, smaller low-rise fixture, tiny plot, no-road input and zero-width input. The latter two have no concepts and now show a more permissive indicative 2D lower-regime inset; they are not usable site approvals. The [60 × 80 m hand case](audit-evidence/hand-rectangle.md) remains 3,264 m² inset, 20 m nearest roof plane and 29,376 m² concept A GFA: it is **extra-large by counted area** despite height under 23 m, so MR50 still applies and the 4 m road fails. Browser preview confirms the saved sliver's visible UNVERIFIED banner and lower-regime checks, while saved narrow-soi still has two MR50-class concepts because its counted GFA exceeds 10,000 m².

**What got worse / remains wrong:** A saved sliver now displays two candidate cards despite incomplete front-space law; the visible UNVERIFIED warning is essential. The lower-regime 3 m side inset is conservative for some configurations but does not settle BMA clauses 52(6)/53. Candidate generation still returns failing designs; phase 3 is needed for fit-first results. The envelope tab cannot switch to Concept B's class yet. No application submission or public deployment occurred.

**Final browser check:** the built local `/tool` page shows two cards each for saved Noble, corner, narrow-soi, L-shape and sliver; zone-straddle shows zero cards and the 50% refusal. The sliver shows `Indicative envelope (UNVERIFIED)` on both the map control and legend, plus lower-regime review rows. The page has no horizontal overflow at the tested desktop viewport; browser error log was empty. [Screenshot](audit-evidence/phase2-sliver.png). This check was against localhost, not the public URL.

## Phase 3 update — local build, 5 December 2026 IST

The [Thai source reading](RESEARCH.md#5-december-bma-lower-building-front-and-side-reading-before-fit-first-generation) precedes these changes. It finds that BMA clause 52(6)'s 12 m front-space branch addresses buildings not beside a public road; clause 53 gives a roadside building-line condition (>1/8 of outer perimeter, within 20 m of road). The tool cannot verify which legally applies from a user-selected plot edge. It therefore uses a **conservative, UNVERIFIED 12 m road-edge / 3 m other-edge study inset** for lower-class candidates. This is a choice to avoid overclaiming, not a universal statutory front setback.

| Requested item | Before phase 3 | After phase 3 |
|---|---|---|
| Conservative lower envelope | Clause 50 road-width branch plus 3 m side could overstate a site with clause 52(6) front space. Saved sliver showed two studies. | Selected road edges use 12 m and other edges 3 m for a lower-class **study**. Saved sliver inset collapses and returns zero designs with the named UNVERIFIED front-space blocker. |
| Fit-first search | Two fixed archetype attempts could be returned with failing FAR, OSR, road or parking checks. | Search descends floors and tries ground insets `0,2,4,6,8,12` m; Concept B also tries tower insets `2,4,6` m. Failed candidates are not returned. One A and one B can be returned only when their implemented numeric checks have no `fail`. |
| Meaning of a fitting result | Any returned card might fail. | `fit` requires no implemented numeric failure and an MR50 **classification under the model**; it still has explicit survey/permit review items. A lower-class no-fail card is labelled **indicative study**, never counted in the fit headline. This is a modelled feasibility claim, not permit approval. |
| None or one available | Generic no-concept text; card position could make a lone B look like A. | `No fitting design on this plot` names one blocking rule and a change. If a concept is absent while another exists, `omitted` names its variant and reason. Map buttons use `Design.variant`, not array position. A synthetic 18 × 25 m fixture returns only indicative A and explains missing B. |
| Threshold explanation | Cards showed height/GFA without explaining the class switch. | Lower-class cards state they are below 23 m and 10,000 m², which MR50 checks that avoids, and the height one floor taller. A global note says counted area includes assumed garage decks, so parking can change the 10,000 m² classification. |
| Hand rectangle | The earlier 60 × 80 m, 4 m-road output showed 6/7-floor candidates failing MR50 road width. | With the same rectangle and **12 m assumed road**, the fit-first search chooses a 2,016 m² ground inset; A is 10 floors / 28,224 m² GFA, B is 18 floors / 27,072 m² GFA. Independently calculated roof limits are 48/60 m. All match the worker to the square metre; [full working](audit-evidence/hand-rectangle.md#phase-3-hand-check-same-60--80-m-rectangle-12-m-assumed-road). The 4 m road is no longer presented as a fitting case. |

**29-case audit:** [Current worker outputs](audit-evidence/engine-results-phase3.jsonl) contain **28 returned designs: 22 modelled fits, 6 indicative studies, zero returned numeric failures**, compared with 34 returned designs in phase 2. The independent script recomputed GFA, FAR, OSR and open ground from each returned footprint/floor/deck count; **all deltas are zero**. Nine intentionally invalid inputs returned plain worker errors. Saved Noble and corner each have two fits; narrow soi has two **indicative** studies and a no-fit headline; L-shape has two fits; sliver has zero concepts and a named front-space blocker; zone-straddle still refuses at 50% overlap. Browser checks on all six saved plots agree; no page errors appeared. [Narrow-soi map](audit-evidence/phase3-narrow.png), [sliver no-fit result](audit-evidence/phase3-sliver-result.png). `npm test` and `npm run build` pass. The build still warns about the large Tool chunk (~478 kB gzip).

**What got worse / still wrong:** The conservative 12 m study inset may reject a legally valid roadside layout under clause 53; sliver loses two previously shown studies, and narrow-soi massing shrinks to two/five floors. Search uses discrete metre steps and repeated uniform floor plates; it can miss a feasible shape between those options. A modelled `fit` still depends on an assumed road width, provisional parking capacity and unresolved review rows. The 3D envelope tab follows the first returned concept; it cannot display both classes separately. No public deployment or application submission occurred.

## Phase 4 update — local build, 5 December 2026 IST

Before UI work, primary Thai [BMA 2544 clauses 52(6) and 53](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=15) and [MR50 clause 7](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=3) were re-read. BMA 52(6)'s 12 m front space applies above three storeys **when the building is not beside a public road**; clause 53 supplies a roadside building-line test. Neither printed BMA clause exempts a building at 23 m or 10,000 m². MR50 replaces MR33 clause 4, not those local clauses. The existing engine's tall-building 6 m versus lower-building conservative 12 m branch is therefore legally incomplete and may favour tall concepts. Tall roadside clause-53 geometry is not checked. Engine remains unchanged; UI labels this **UNVERIFIED**. See [research reading](RESEARCH.md#5-december-2026-tall-buildings-and-bma-front-space) and [missed item](MISSED.md).

| Phase 4 piece | Before | After | Verification / what got worse |
|---|---|---|---|
| Setback and road-height layers | One inseparable envelope display. | Separate map buttons hide the filled/outlined setback footprint and the 3D road-height shell independently. [Both](audit-evidence/phase4-envelope-both.png), [no plane](audit-evidence/phase4-envelope-no-plane.png), [neither](audit-evidence/phase4-envelope-neither.png). | Build, `npm test` hand rectangle and [29 cases](audit-evidence/engine-results-phase4-toggles.jsonl) pass; parsed worker output identical to phase 3. No geometry change. |
| Area budget and rule table | GFA and open-space figures buried in cards/checks; no short rule/source/status view. | Two design budgets beside map show counted GFA against plot × 8, modelled open area against 4% of counted GFA, and ground open against 30% of plot. Nine-row table links primary clauses and distinguishes checked values, assumed ROW, and UNVERIFIED front-space applicability. [Desktop result](audit-evidence/phase4-budget-rules.png). | Build, hand rectangle and [29 cases](audit-evidence/engine-results-phase4-budget.jsonl) pass unchanged. Bars use existing engine outputs; the modelled OSR amount includes the engine's nonlegal vehicle reserve, stated under bars. Initial Tool chunk grew by about 1 kB gzip before splitting. |
| No-fit and header | Sliver stacked two amber notices; fixed header was 55% opaque, letting content read through it. | Sliver has one no-fit notice; fixed navigation has opaque background. [Sliver result](audit-evidence/phase4-sliver-no-fit.png). | Build, hand rectangle and [29 cases](audit-evidence/engine-results-phase4-no-fit.jsonl) pass unchanged. No lost alert content; detailed assumptions remain in collapsed source notes and rules table. |
| Bundles | Tool JavaScript 479.6 kB gzip, including MapLibre and Three. | Tool entry 59.4 kB gzip; MapLibre 285.0 and Three 131.8 kB gzip in separate chunks. Total those three: 476.2 kB gzip. | Build, hand rectangle and [29 cases](audit-evidence/engine-results-phase4-split.jsonl) pass unchanged. Cold local slow-3G probe (400 ms RTT, 50,000 B/s, cache off): full map + two-design ready **23.388 s before**, **23.348 s immediately after**, **23.441 s final**. First contentful paint 3.224 s before, 3.228 s final. No material first-visit speed gain; all chunks still load for the default 3D view. |
| Phone-width correction | First table build made a 390 px viewport scroll to 668 px. | Table scrolls inside 354 px panel; document width is 390 px. [Phone screenshot](audit-evidence/phase4-mobile-fixed.png). | Final build, hand rectangle and [29 cases](audit-evidence/engine-results-phase4-final.jsonl) pass; case objects match phase 3 exactly. Console and browser error log empty. |

Final worker audit: **29 cases, 28 returned designs, 0 m² maximum independent GFA delta**; FAR, OSR and ground-open deltas also match phase 3. Hand rectangle remains **2,016 m²** selected podium, **48/60 m** nearest road-height limits, **28,224/27,072 m²** A/B counted GFA as worked in [hand calculation](audit-evidence/hand-rectangle.md#phase-3-hand-check-same-60--80-m-rectangle-12-m-assumed-road). All six saved plots were opened in local browser: Noble/corner/L-shape each show two fitting cards, narrow soi shows two indicative cards with one no-fit message, sliver shows zero cards with one no-fit message, zone straddle is refused at 50% inside. No public deploy or application submission occurred.

## Clause 53 correction — local build, 5 December 2026 IST

[Official Thai BMA ordinance, clauses 52(6)/53](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=16) does not exempt tall buildings; [MR50 clause 7](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=3) amends MR33 clause 4, not the BMA frontage clauses. The phase-4 6 m-tall versus 12 m-low result was inconsistent. See [research calibration and chosen reading](RESEARCH.md#5-december-2026-clause-53-geometric-interpretation-and-noble-calibration). One continuous candidate exterior line must be strictly longer than one-eighth of the outer perimeter and within 20 m of one selected mapped road edge. If so, class setbacks stand; otherwise a 12 m front-space study overlays them. This uses a mapped plot edge as a public-road proxy, so application remains **UNVERIFIED**. The clause 52(6) one-sixth open-space continuity and 6 m internal-road connection remain untested.

**Calibration before candidate generation:** the two Noble Around Ari snapshot buildings with ONEP-sourced heights both pass the proxy against saved road edge 0. Building X: 149.85 m tall, perimeter 148.03254 m, required >18.50407 m, continuous measured line **21.08221 m**. Building Y: 22.9 m tall, perimeter 117.36163 m, required >14.67020 m, line **16.42807 m**. This does not prove the mapping or legal reading correct. Reproduce with `node scripts/audit-clause53.mjs`.

| Case | Phase 4 before | Clause 53 after | Consequence |
|---|---|---|---|
| Noble Around Ari | 2 fits; A/B 22,784.9 / 28,437.3 m² GFA | 2 fits; same GFA, 32 / 57.6 m heights. Candidate facade lines 58.39 >32.67 m and 53.79 >26.70 m. | Default demo survives; both rely on UNVERIFIED road-line proxy. |
| Corner | 2 fits; 25,200 / 18,432 m² GFA | 2 fits; same GFA/heights 32 / 57.6 m. | Two-road widths still share one assumption; separate-width corner model not done. |
| L-shape | 2 fits; 13,118.8 / 3,389.1 m² GFA | 2 fits; same GFA/heights 32 / 41.6 m. | Concave layout still selected from largest component. |
| Narrow soi | 2 indicative, zero fits; 1,296 / 1,532 m² GFA, envelope 432 m² | 2 indicative, zero fits; 1,110 / 1,315 m² GFA, envelope 370 m². | Road-access blocker remains; modelled studies shrink. |
| Sliver | 0 cards, zero fits, envelope 0 m² | 2 **indicative** cards, zero fits; 1,400 / 1,424 m² GFA, envelope 140 m². | Roadside proxy restores studies; legal frontage remains UNVERIFIED, so headline still says no fitting design. |
| Small lower-class fixture | 2 indicative; envelope 147 m²; GFA 1,323 / 1,464 m² at 19.2 / 22.4 m | 2 indicative; envelope 191 m²; GFA 1,147.5 / 1,085.3 m² at 12.8 m each. | Closer road frontage raises available footprint but the road-height plane lowers candidate floors. |
| Other 23 audit cases | Prior numeric results | No material numeric changes. | New roadside metadata and review text only. |

[29-case worker output](audit-evidence/engine-results-clause53-final.jsonl): **30 returned designs, 22 modelled fits, 8 indicative**, no returned numeric failures; nine intentionally invalid inputs return plain errors. Independent GFA, FAR, OSR and open-ground differences are exactly zero for every returned design. `npm test` covers both calibrated real footprints, strict one-eighth equality, 20 m distance, winding, a nonqualifying fallback, the six saved plots, and [the hand 60 × 80 m rectangle](audit-evidence/hand-rectangle.md#phase-3-hand-check-same-60--80-m-rectangle-12-m-assumed-road). Rectangle remains a 2,016 m² selected podium, roof limits 48/60 m and A/B GFA 28,224/27,072 m². Browser local preview showed Noble/corner/L-shape 2 fitting cards; narrow/sliver 2 indicative cards with no-fit headline; zone straddle refused at 50%. No local page errors were observed. The public site was **not deployed**.

**What got worse:** the sliver again displays two cards, though marked indicative; users may still mistake them for viable designs if they ignore the no-fit headline. Its 140 m² envelope is conditional on an unverified mapped-road frontage reading. The clause-53 proxy uses mapped edges, not a cadastral road line; its occlusion test uses interval midpoints on intricate concave facades. The fallback 12 m strip does not validate clause 52(6)'s continuity/internal-road duties.

### Cold slow-3G `/tool` resource ledger — read-only probe

Fresh local browser, cache off, 400 ms RTT, 50,000 B/s download/upload, all fonts loaded: **23,328 ms** from navigation to two-design tool-ready. Transfer sizes include browser-reported protocol overhead; request durations overlap. [Raw per-resource ledger](audit-evidence/slow3g-resource-ledger.json):

The first cold probe hit a transient WebGL context-creation failure and was discarded; the following clean session reached the complete tool and produced this ledger. Do not treat one successful throttled load as a reliability guarantee.

| Type | Transfer | Largest resources |
|---|---:|---|
| JavaScript, including worker | 594,713 B | MapLibre 285,342; Three 132,108; worker 62,948; Tool 60,008; entry 54,307 |
| Site data | 253,294 B | Buildings 152,826; roads 70,933; zones 25,092; plots 4,443 |
| Fonts | 83,060 B | Bricolage 41,644; JetBrains Mono 21,468; Noto Latin 10,520; Noto Thai 9,428 |
| Images | 111,235 B | Home hero image preloaded on `/tool` 110,760; favicon 475 |
| CSS | 16,301 B | MapLibre 10,354; app 5,947 |
| Document/other | 1,281 B | `/tool` HTML |
| **Total** | **1,059,884 B** | MapLibre alone took 12,714 ms; Three 9,654 ms; buildings 5,489 ms, overlapping. |

The workspace shell **could render before the map** without engine changes, but it currently cannot: `Tool.tsx` statically imports `ariMap.ts`, which statically imports MapLibre and Three, so the Tool component waits for those modules. A dynamic map import and lightweight separation of data/types would allow the controls/shell to appear while map code and data load. No loading change was made in this phase.

## Step 1 loading and indicative-study UI — local build, 5 December 2026 IST

The clause-53 Noble comparison was **not independent validation**: I changed the frontage method after the midpoint version failed both footprints. Their pass margins are just 2.58 m and 1.76 m. This is now explicit in [RESEARCH.md](RESEARCH.md#5-december-2026-clause-53-geometric-interpretation-and-noble-calibration) and [MISSED.md](MISSED.md).

The `/tool` page no longer preloads the home hero image; `/` keeps a route-specific preload. `Tool.tsx` dynamically imports `ariMap.ts` (which loads separate MapLibre and Three chunks) while static site snapshots load in parallel. The workspace controls, rules table and a short limits note render with a map loading overlay before 3D initialization. The complete Known limits panel is reserved for step 3. With zero fits, indicative cards sit behind a native `<details>` summary, closed by default; map buttons say “Indicative A/B,” and the budget shows no fitting design rather than two indicative budgets. No geometry engine or rule changed.

Same cold local Chrome slow-3G profile for both probes: 400 ms RTT, 50,000 B/s down/up, cache disabled. [Before ledger](audit-evidence/slow3g-before-step1.json), [after ledger](audit-evidence/slow3g-after-step1.json):

| Measure | Before | After | Change |
|---|---:|---:|---:|
| Workspace controls visible | 15.645 s | **3.037 s** | 12.608 s earlier |
| Rules table visible | 23.772 s | **3.037 s** | 20.735 s earlier |
| Map loading state visible | None | **3.037 s** | Explicit pending state |
| 3D map and two cards ready | 23.772 s | **21.683 s** | 2.089 s earlier |
| First contentful paint | 3.292 s | **2.132 s** | 1.160 s earlier |
| Image transfer | 111,235 B | **475 B** | Home hero image no longer requested on `/tool` |
| JavaScript transfer | 594,713 B | **595,144 B** | 431 B more; map/Three still required for complete tool |

Local browser showed a rendered 3D MapLibre/Three envelope, a 820 × 428 canvas and no page errors; [screenshot](audit-evidence/step1-map.png). All six saved plots retained their prior result counts: Noble, corner, L-shape each **two fits**; narrow soi and sliver each **two indicative studies, zero fits**; zone straddle refused with **zero cards**. On sliver, native summary was closed and `checkVisibility()` was false for both cards; opening showed both, and selecting narrow soi closed the new plot’s summary. [29-case worker output](audit-evidence/engine-results-step1.jsonl) is byte-for-byte identical to the clause-53 output. `npm test` and `npm run build` pass; the 60 × 80 m hand rectangle remains 2,016 m² podium, 48/60 m roof limits and 28,224/27,072 m² A/B GFA.

**What got worse / still limited:** complete tool still takes about 22 s on this throttle. JavaScript transfer grew 431 B. Controls render before site data and are disabled until it loads; the 3D map cannot be used during its loading overlay. The legal/model limits themselves are unchanged. No public push or deployment occurred.

## Public deployment and final regression — 5 December 2026

After the user's go, commit `55753317ab760d20461d8d167ef93342ab32c420` reached the public GitHub repository and Site source repository. Site version 9 deployed successfully at the [live tool](https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site/tool). A fresh isolated browser session with no saved login or cache state rendered the 3D map and seven Known limits. Six saved plots, a UI-drawn bow-tie and the Noble plot with a 4 m road behaved as recorded in [live QA](audit-evidence/live-qa.md); the browser console and page-error lists were empty. This is one browser/network check, not a cross-network guarantee.

| Final check | Result | Evidence |
|---|---|
| Fresh GitHub clone | Pass | Shallow clone at `5575331` into a new temp directory. |
| `npm ci` | Pass | 71 packages installed; npm reported 0 vulnerabilities. |
| `npm test` | Pass | Threshold equality, saved plots, invalid input and 60 × 80 m hand rectangle assertions. |
| `npm run build` | Pass | TypeScript and Vite build completed; Vite still warns about the large MapLibre chunk. |
| 29-case independent area audit | Pass | 29 output lines match the recorded Step 1 results line for line. |
| Public browser scenarios | Pass for observed outcomes | Eight screenshots in [live QA](audit-evidence/live-qa.md); no console/page errors. |

No application submission was made. Legal and site-data limits above still apply.
# Final public-build audit — 5 December 2026

**Scope.** The user authorized one final deploy. Site version 11, source commit `0cb933e3b7f68f78c8b7ed22a894de33436414d7`, deployed successfully at <https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site>. This section audits that public build; no application was submitted and no product fix was made during the audit. I called `time_left` first (14 h 43 m remaining at 12:24:10 UTC, deadline 6 December 03:07:43 UTC), then re-read the candidate-specific full brief via the General Machines MCP server. The server, not the earlier local copy, is the standard used below. A fresh isolated Chrome profile had no login, cookies or local storage.

**The server brief requires:** changeable plot/location or zone/road/building type; applicable FAR/open-space/setback/height rules; a 3D allowed space; at least two **fitting** designs with individual checks; arbitrary plot shape; visible effects of each rule and correct floor sums; real 3D surrounding buildings and roads; no-reload interaction; and a smooth, client-ready tool. The submission has seven candidate-owned parts, listed in G. “Modelled fit” below means the implemented numerical checks passed, **not** permit compliance; each such design still has review items.

## A. Brief against first audit

| Requirement | First audit | Final public build | Evidence and limit |
|---|---|---|---|
| Plot/location or zone/road/building type input | Partial | **Partial** | Six saved plots, free polygon drawing/dragging, selected road-facing **edge indices**, and one assumed width work live. Ari ย.10-2 and condominium are fixed; building type is **not changeable**, so this does not meet the full input request. Different corner-road widths cannot be entered. |
| Rules shown with sources | Partial | **Partial, improved** | Rules table now shows FAR 8, OSR 4%, ground open 30%, 2× road-height relation, 6 m MR50 clearance, road access, clause links and verified/assumed/UNVERIFIED labels. Budget and checks expose actual values. It is not a complete legal rules object; frontage, parking and floor-area interpretations remain provisional. |
| 3D allowed space follows plot | Partial | **Partial, improved** | Noble’s irregular 4,842 m² plot produces 2,271 m² split setback envelope. Setback footprint and road-height plane each have a visible 3D toggle. Both depend on assumed road/plot boundaries and an UNVERIFIED clause-53 frontage proxy. |
| Two fitting designs, each with checklist | Fail universally | **Partial, still not universal** | Noble, Corner and L each show two modelled fits with checklists. Narrow and Sliver show **zero fitting designs** and two indicative studies hidden behind a closed toggle; Straddle is refused. All “fits” retain review rows. Universal two legally fitting designs is **not met**. |
| Any plot shape | Partial | **Partial** | Public worker handled triangle, L, U, 48 corners, clockwise and counterclockwise. Drawn bow-tie gave clear crossing error; near-duplicate is rejected. Software rejects >100 corners; holes/parcel islands are unsupported. See B for worker-vs-browser distinctions. |
| Accurate, visible rule effects, floor sums | Partial | **Partial, improved** | Two geometric toggles work. FAR and OSR have visible area bars but do **not** trim the 3D volume; this is honestly explained in UI, yet “each rule visibly changes it” remains unmet if read literally. Independent sums across 30 returned studies have zero reported discrepancy; this verifies model arithmetic, not legal GFA exclusions. |
| Real 3D site | Partial | **Partial** | Frozen data: 390 OSM building footprints and 207 road ways; 2 heights from ONEP, 1 OSM tagged, 104 level-based estimates, 283 unknown 9 m placeholders. Legend distinguishes each class. Noble outline is approximate OSM, not a surveyed parcel. |
| Live, no reload | Partial | **Partial** | Saved plots, vertex drag, road selection and width update without reload. Bow-tie/error removes old fit cards; rapid updates use a revision guard and 70 ms debounce. Building type cannot change. Offline editing after first load works, offline **reload fails**. |
| Finished and smooth | Partial | **Partial, worse under throttle** | Normal CPU drag measured 59.1 fps / 53 ms release-to-KPIs; three 4× CPU runs measured **8.2, 7.3, 13.6 fps** and 684, 1,114, 308 ms respectively. First audit’s single 56.8 fps 4× result was not reliable. Slow-3G cold KPI readiness 21.1 s. Lighthouse layout shifts are large; see D. |

Browser screenshots from the actual public build: [Noble](audit-evidence/final-live-noble.png), [Corner](audit-evidence/final-live-corner.png), [Narrow](audit-evidence/final-live-narrow.png), [L](audit-evidence/final-live-lshape.png), [Sliver](audit-evidence/final-live-sliver.png), [Straddle](audit-evidence/final-live-straddle.png), [drawn bow-tie](audit-evidence/final-live-bowtie.png), [4 m road](audit-evidence/final-live-width4.png), [390 px phone portrait](audit-evidence/final-phone-390.png), [phone landscape](audit-evidence/final-phone-landscape.png).

## B. Break cases on the deployed build

The six saved plots, drawn bow-tie, road widths 0/−1/text/4/80 and no road were exercised through the **public UI**. The 29-case harness calls the **actual deployed worker and public GeoJSON** from a browser, but does not pretend every synthetic shape was drawn by a person. Worker and data SHA-256 hashes matched local `dist`. The `/tool` UI uses that same worker. “Clear” means the person gets a useful result/error; “limited” means material caveats remain.

| Case | Public result; person sees | Clarity |
|---|---|---|
| Noble saved | 4,842 m²; two modelled fits and checklists | Clear model result; review items remain |
| Corner saved, two road edges | 3,900 m²; two modelled fits; can select/deselect each edge | Limited: one width shared; real corner conditions unresolved |
| Narrow soi saved | 2,800 m²; no fit; two indicative studies collapsed | Clear failure; lower road/access and frontage remain UNVERIFIED |
| L saved | 2,907 m²; two modelled fits | Clear model result |
| Sliver saved | 880 m²; no fit; two indicative studies collapsed | Clear no-fit; clause-53 proxy unverified |
| Zone Straddle saved | “This plot is 50% inside ย.10-2. Move or resize it…”; no cards | Clear |
| Drawn bow-tie | “Plot edges cross. Move the affected vertex”; zero cards | Clear; old fit cards removed |
| Triangle; U; 48 corners | Worker: triangle and U two modelled fits; 48 corners two indicative studies | UI drawing of these exact shapes **NOT TESTED**; 48 corners does not guarantee fit |
| Clockwise / counterclockwise | Worker: same 4,800 m², two fits and identical totals | Clear worker result; UI winding test **NOT TESTED** |
| Near-duplicate (<30 cm); dragged duplicate | Worker: explicit duplicate/short-edge error, no cards | UI display of these exact drags **NOT TESTED** |
| 101 corners | Worker: explicit “over 100 corners” error | Software cap; “any plot shape” claim limited |
| Tiny 64 m² | Valid plot, zero designs; blocker names conservative front space | Clear no-fit, legal reading UNVERIFIED |
| Huge 40,000 m² plot | Valid plot, zero designs; road access blocker | Clear blocker, search not exhaustive |
| Outside zone / beyond data | Worker: “0% inside ย.10-2”; zero designs | Outside-zone result clear; freehand off-data browser draw **NOT TESTED** |
| No road | UI: no fit; asks to select public-road-facing edge | Clear |
| Road width 0 | UI: no fit; asks for positive surveyed width | Clear |
| Road width −1 or text | UI: visible numeric input error; worker rejects negative/NaN | Clear; browser numeric input empties text |
| Road width 4 | UI: no fit; studies hidden | Clear |
| Road width 80 | UI: two modelled fits | Model accepts boundary; 80 m is a software maximum, not proof of actual ROW |
| Road width 100 | Worker rejects >80; browser UI has max constraint | Clear worker error; browser entry **NOT TESTED** |
| Optional large-unit count 79, 80, 81 | Worker: two modelled fits in each; parking/EIA remain review | **80 is not a verified EIA cutoff**; this optional large-unit parameter is not total condo units |

**Exact numeric branches:** direct source unit tests pass 22.99 m below high-rise, **23.00 m included**, 23.01 m included; 9,999.99 m² below extra-large, **10,000 m² included**, 10,000.01 m² included. Road access uses **10 m at exactly 30,000 m² counted GFA, 18 m only above 30,000**. These exact heights/GFAs cannot be entered through UI; they were tested directly in `tests/geometry-check.mjs`, and the deployed worker bundle matched the tested build hash. The 4,000 m² EIA usable-area threshold and complete 80-unit EIA determination are **NOT IMPLEMENTED**, shown as review. No threshold value is claimed as legal approval.

## C. Numbers and Thai source

| Public arithmetic check | Result |
|---|---|
| 29 deployed-worker cases | **29/29 returned expected case category**; 30 studies: 22 modelled fits, 8 indicative. Compared with local baseline: zero differences in error, rounded plot area or design count. |
| Independent GFA, FAR, OSR, ground-open recalculation | Max discrepancy **0 m² GFA, 0 FAR, 0 percentage points OSR/open ground** in the stored full-precision worker results. [Public-worker audit script](scripts/audit-public-worker.mjs) and [29-case result](audit-evidence/public-worker-29.jsonl) document it. |
| Hand rectangle on live worker | 80×60 = 4,800 m²; selected 12 m inset gives (80−24)×(60−24)=**2,016 m²** podium. A: 2,016×(10 floors+4 garage decks)=**28,224 m²**, 32 m roof ≤48 m road plane. B: 1,056×18 + 2,016×4=**27,072 m²**, 57.6 m roof ≤60 m plane. Live worker exact to m². [Full working](audit-evidence/hand-rectangle.md#phase-3-hand-check-same-60--80-m-rectangle-12-m-assumed-road). |

Primary Thai texts were reopened for this final check; short source wording below is paraphrased where the printed PDF has broken glyph encoding. The UI’s **numbers and clause references match**, with these scope limits:

| UI number | Thai primary clause and meaning | Match / risk |
|---|---|---|
| 6 m | [MR50 clause 7, replacing MR33 clause 4](https://www.baanwan.go.th/www/file/law/file7.52.pdf#page=3): outermost high-rise/extra-large building part must be at least 6.00 m from others’ plot lines or public roads. | **Value and class match.** BMA 52(6)/53 may add front-space conditions; UI labels that reading UNVERIFIED. |
| 2× road distance | [BMA 2544 clause 49](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=14): height at any point ≤2× horizontal perpendicular distance to the opposite boundary of the nearest public road; includes an 80 m road exception. | **Ratio matches.** Worker uses selected mapped edge + entered assumed ROW as a proxy; not an exact surveyed legal line. UI says assumed ROW. |
| FAR 8:1 | [2013 Bangkok plan clause 17(1)](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf#page=37): ย.10 residential land total building floor area/site area ≤8:1. | **Value matches.** Garage inclusion/exclusions are UNVERIFIED; no FAR bonus modelled. |
| OSR ≥4% | [Plan clause 17(2)](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf#page=37): open area/total building area ≥4%; also at least half the open area permeable for trees. | **4% matches.** Permeability is a review item, not measured; 5% vehicle-area reserve is a software assumption. |
| Residential open ground ≥30% | [BMA 2544 clause 52(1)](https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf#page=15): residential building open space ≥30/100 of land. | **Value matches.** Calculated from model podium, not survey. |

Software choices displayed as assumptions or kept out of legal rule rows: 3.2 m conceptual floor height; 12 m/3 m conservative lower-class study insets; extra footprint inset search steps; 5% site-area vehicle reserve; 32 m² per indicative garage stall; 100-corner and <30 cm edge validity guards; minimum viable component/plate size; max 80 m entered width; 70 ms debounce; 9 m height placeholder for unknown neighbors. The 12 m figure can coincide with an ordinance front-space branch, but this particular study inset and its application are **UNVERIFIED**, not a settled law. Parking decks count in the model GFA. Detailed legal and software-choice ledger remains in `RESEARCH.md`.

## D. Speed and phones

One Lighthouse run per surface, with one home-mobile repeat because results varied. Scores are performance/accessibility/best practices/SEO, not a blanket usability score:

| Public page | Lighthouse scores | Measured top three problems |
|---|---|---|
| Landing mobile | **54 / 100 / 81 / 100** (repeat perf **57**) | Main-thread blocking varied wildly: TBT **10,350 ms**, repeat 740 ms; repeat CLS **0.821** from rolling text; Speed Index 9.4 s in first run. FCP 1.5 s, LCP 3.2 s first run. |
| Landing desktop | **75 / 100 / 81 / 100** | CLS **0.937**, including hero and rolling letters; 1,847 KiB transfer; best-practices 81 because the host-injected Cloudflare challenge script uses deprecated browser APIs. FCP/LCP 0.6 s, TBT 0. |
| Tool mobile | **58 / 100 / 81 / 100** | CLS **0.421** largely from content/footer moving after results; TBT **1,040 ms** with 497/317/163/128 ms MapLibre tasks; 266 KiB unused JS. FCP/LCP 1.0 s. |
| Tool desktop | **90 / 100 / 81 / 100** | CLS **0.191** from async content/footer; TBT 110 ms and MapLibre long tasks; 251 KiB unused JS. FCP/LCP 0.4 s. Best-practices failure also reports missing source map on large MapLibre JS. |

Cold `/tool` with cache disabled, 400 ms RTT and 50 kB/s download: KPIs ready **21.086 s**; map markers then visible. Largest transferred resources: MapLibre JS 282,927 B, buildings 152,526 B, Three JS 130,586 B, roads 70,633 B, worker 61,932 B, ariMap 52,224 B. Workspace shell appears earlier than the 3D map. Two source videos are native 720p; removing unpublished 1080p upscales reduced *the unpublished first polish pass* hero video+poster first-load bytes by 1,733,398 B. The prior public repo never held those 1080p files, so this was **not** a public-repo shrink.

Chrome 158 headless on Windows, ANGLE NVIDIA RTX 4060 Laptop GPU, reported 7 hardware threads: normal CPU marker drag **59.1 fps**, 53 ms release-to-number. At 4× slowdown three runs: **8.17 / 7.32 / 13.56 fps**, **684 / 1,114 / 308 ms**. This fails a strong “smooth on normal laptop under load” claim. The first audit’s single 56.8 fps throttled run was misleading.

Emulated phone viewports **360×800, 390×844, 430×932 portrait; 800×360, 844×390, 932×430 landscape**: map first, no sideways document scroll, map DPR ≤1.5, visible actionable controls ≥44 px. In CDP touch emulation at 390×844, finger drag changed Noble 4,842→4,642 m² with page scroll 0; pinch changed two-finger separation 90→156 px, so map zoom gesture remained active. A simulated WebGL failure showed “The 3D map could not start…” and Retry restored canvas and 17 plot markers. **All phone/touch tests used emulation; zero real devices tested.**

With the already loaded page forced offline, width editing still recalculated two fits. **Offline reload failed** with Chrome network error: no service-worker/offline shell.

## E. Deployment and robustness

| Check | Result |
|---|---|
| Live open without login | **Pass** — fresh isolated profile opened landing and `/tool`; public GitHub repo returned 200 without authentication. A second independent network was **NOT TESTED**. |
| Deep links | **Pass** — `/tool` and `/legal` return 200 and render correctly on direct open. |
| Typo URL custom 404 | **Fail** — host returns HTTP 404 with **zero-byte body**; app’s `NotFound` component is never served for an unknown path. |
| Fresh public clone | **Pass** — `git clone --depth 1`, `npm ci` (71 packages, zero reported vulnerabilities), `npm test`, `npm run build`, and 29-case audit completed. Vite reports expected >500 kB MapLibre/Three chunk warning; build is successful. |
| README for stranger | **Pass for commands/limits** — run, build, test, audit, source provenance and rights caveats are stated. Code has **no declared licence**. BMA data/ONEP record reuse rights remain UNVERIFIED. |
| Repo size/history | **Reasonable but not tiny** — 128 tracked files, 18.88 MiB total current blob content; all reachable history blobs 21.95 MiB, largest 2.02 MB, loose Git object store 15.30 MiB. No 1080p upscales in reachable history. |
| Console and outside runtime API | **Pass for this run** — clean tool session had no console/page errors. Lighthouse network log contained 19 same-origin requests and one non-network/internal record; no application request to an outside API. OSM attribution is a link, not an API fetch. |

## F. Secrets and transcript sharing

The redacted scanner checked **191 local worktree/build files, 193 reachable history blobs, commit messages and local Git config** with a fingerprint of the known access key plus token/credential patterns: **zero matches**. A separate fetch of **36 deployed public build files** found **zero** exact-key or token-pattern matches. Neither scan printed the key. This is a pattern scan, not proof that no novel secret format exists.

I created a Codex read-only snapshot and opened it in a **new logged-out browser profile**. The visible snapshot includes user/assistant text, reasoning-summary buttons and file-change entries. It did **not** show original tool calls, command text, tool inputs or outputs. Its rendered text had **no exact match** for the private 32-character key. [Official Codex share guidance](https://learn.chatgpt.com/docs/use-chatgpt) says those original tool items are excluded, but messages, images, paths and diffs may appear; it also says to inspect the shared view. I did **not** expand and inspect every historical file diff or test a separate raw transcript export. **A raw transcript/export may include the earlier key-bearing tool result; do not treat it as safe without inspection and redaction/rotation.** The read-only snapshot itself is an immutable public-link copy on this personal-account flow; do not use it as a substitute for the required raw first research sessions.

## G. Reviewer criteria and submission readiness

| Reviewer criterion | Evidence now | Thin/missing |
|---|---|---|
| Thinking | `RESEARCH.md` primary-source ledger, zone and site choice, projected geometry, 29 adversarial cases, calibration caveat. | Legal clause-53 and GFA/parking readings unverified; no survey; zoning/road edge proxy. |
| Working with AI | This chat’s iteration trail, code/decision history and corrected `MISSED.md`; logged-out read-only snapshot tested. | Raw **first research sessions** have not been packaged or key-reviewed; candidate must explain their own AI workflow. |
| Execution | Public 3D tool, static real-site snapshot, live controls, independent area check, fresh build. | Fixed condo type/zone, fits not universal, severe throttled drag/CLS, 21 s slow-3G readiness, offline reload/404 defects. |
| Decisions and writing | `DECISIONS.md`, `MISSED.md`, `RESEARCH.md`, `README.md`, this audit. | Candidate one-pager and personal answers are deliberately not written here. |

| Seven required doc parts | Readiness |
|---|---|
| 1. Live link | **Real** — public tool, clean-profile checked. |
| 2. Repo | **Real** — [public GitHub](https://github.com/BRGOVIND/ari-plot-intelligence-bangkok), fresh clone checked. Audit-doc changes after deployment may be a later docs-only commit. |
| 3. One-pager | **Candidate-owned; empty here.** |
| 4. Raw first research/AI transcripts | **Not packaged/verified.** Earlier tool result exposed private key; raw export needs inspection. Read-only snapshot does not show tool output and may not satisfy “raw.” |
| 5. Candidate setup | **Candidate-owned; empty here.** |
| 6. Candidate best project | **Candidate-owned; empty here.** |
| 7. Candidate about me | **Candidate-owned; empty here.** |

`check_submission` requires a receipt ID from an actual submission. No submission/receipt exists, so it was **not called**. `submit_application` was **never called**. When the candidate chooses to submit, the MCP call requires the candidate’s exact name/email, phone, current city, Bangalore/hybrid answer, public GitHub and LinkedIn URLs, résumé URL, single seven-part doc URL, live and repo URLs, plus optional personal links/note. The candidate must open the doc, résumé, repo and live tool in a private window first, inspect any shared transcript logged out, and ensure any raw export omits/rotates the exposed key. I did not write the candidate’s one-pager, setup, best-project or about text.

## Ranked remaining problems

| Rank | Problem | Rough fix time / dependency | First five minutes? |
|---|---|---|---|
| 1 | Clause 52(6)/53 frontage, actual road/plot survey, legal GFA and parking capacity remain unverified. “Modelled fit” is not a permit fit. | External domain/survey review, **days+**, not safely fixable by code alone | Reviewer sees UNVERIFIED labels immediately |
| 2 | Building type fixed to condo; two fitting designs not always possible; arbitrary legal plot claim limited. | Building-type architecture/rules **1–3 days+**; fit availability depends on parcel | Condo-only and no-fit saved cards obvious |
| 3 | 4× CPU drag **7–14 fps**, 21.1 s slow-3G ready, large Lighthouse CLS. | Performance trace/repair **3–8 h** for focused improvements, re-test needed | Jank on modest device and hero shifts likely visible |
| 4 | Only setback and height plane visibly alter 3D shape; FAR/OSR are budget bars. | Geometry visualization design **4–8 h**; law itself constrains area rather than a roof plane | Reviewer sees two toggles/bars |
| 5 | Unknown path serves blank host 404; offline reload fails. | 404 **15–45 min** with host route config; offline shell **1–3 h** | 404 only if probed |
| 6 | Most heights estimated/unknown; approximate OSM plot and one shared assumed ROW. | Better data/survey **days+** | Legend and Known limits visible |
| 7 | BMA/ONEP/media redistribution permissions and code licence unresolved. | Rights decision/licence **external review** | README exposes it |

**Facts for candidate’s own “what’s still wrong” text:** condo only; Ari ย.10-2 only; one assumed width across selected roads; no surveyed ROW or cadastral plot; clause-53 proxy calibrated to two Noble footprints with small margins and is not independent validation; counted GFA includes assumed garage decks; legal floor-area exclusions, parking layout and 52(6)/53 interpretation UNVERIFIED; 387/390 surrounding heights are estimated/placeholder; no individual floor plates or EIA/permit result; indicative studies are not fits; two fits not universal; high CPU slowdown makes drag janky; slow 3G cold ready about 21 s; offline reload and custom public 404 fail. This is a fact list, **not candidate prose**.

**Double-check myself:** Run a real low-spec phone, not just an emulator; have a Thai building-law specialist check the still-ambiguous ordinance/ROW interpretation and rights; inspect every diff and raw export before sharing; repeat Lighthouse/drag tracing on a second machine because home TBT and CLS readings varied. The public Site source is at the deployed product commit; any subsequent audit-only GitHub commit does not change the deployed Site.

**End-of-audit server check:** `time_left` returned **14 h 09 m** remaining at 2026-12-05 12:57:44 UTC; deadline remains 2026-12-06 03:07:43 UTC (**08:37:43 IST**). The server said **nothing submitted yet**.
