# Missed items and corrections

Append errors or omissions when discovered. Identify whether the user caught them or research caught them. Preserve the original mistake and its correction. This is a factual log for the candidate to interpret.

## User-caught items from this chat

- Initial connection attempt used a generic Python HTTP request. After its Cloudflare rejection I suggested another client, despite Codex's MCP client being available. The user challenged this and asked me to connect Codex. Codex connected successfully. Correction is to test the actual configured MCP client before concluding access is blocked.
- I previously implied reading the assignment would reveal the specific build problem. The server actually provides only a preview until the candidate explicitly starts. I corrected that before starting the timer.

## Research-caught items

- A municipal MR33 PDF initially looked like usable current wording. MR50 replaces its road-access and area-definition provisions. Correction is to pair the original with the amending instrument.
- The official zoning GIS contains conflicting FAR/OSR values under identical code labels. Correction is to verify legal clause values and preserve the source discrepancies.
- The Ari GIS overlay flagged historical restrictions with UPDATE_YEAR 2564. The 2566 repeal ordinance expressly repeals the relevant instruments. Correction is to track effective/repealed dates independently of map presence.
- A station-radius FAR assumption would have missed the named-station, use and additional-public-parking conditions in the 2556 plan. Correction is base FAR only in the proposal.
- OSM building footprint availability could have been mistaken for height coverage. Direct sample counts found height-or-level tags on only 17.9% of Ari objects, 15.0% of On Nut and 3.7% of Thong Lo.
- The first text extraction of the official EIA notification was corrupt. Correction was to download and visually read Annex 4 row 31 on PDF page 24.
- The private-key retrieval in this research turn printed the key into a local tool result. It was not put in the research files or an external submission. Future retrieval must keep it inside the tool orchestration and avoid printing it. The local encrypted key remains the persistence mechanism.
- The first proposal left zoning FAR exclusions and mixed-unit parking unresolved while allocating only two hours for legal/data freeze. User caught that these definitions drive every floor sum. Correction is to settle or visibly label them before application code.
- The first proposal did not make estimated neighbouring heights visibly distinguishable from observed ones. User caught the risk of a client reading an assumed height as surveyed data. Correction is separate rendering and a legend.
- The first proposal named finite edge strips without spelling out what happens when inward offsets split or disappear, and did not commit explicitly to a projected metric CRS. User required both before code. Correction is the explicit algorithm and failure handling in the phase-one handoff.
- The first proposal cited an existing Ari condo but did not establish a legal, buildable parcel for a passing demo or save adversarial plot fixtures. User caught the missing test evidence. Correction is parcel verification and six saved plots before implementation claims success.
- Local Codex raw JSONL was checked after the user asked: it contains the access key from the earlier tool result. The documented read-only share snapshot excludes tool calls and shell I/O. An unedited raw JSONL must not be published; any submitted session link requires inspection of the actual share surface.

## Outstanding omissions

- Exhaustive amendment search and planning continuation chain remain incomplete.
- Zoning FAR exclusions, parking exceptions/mixed-unit interpretation and surveyed road rights-of-way remain unresolved. The 2568 EIA amendment was subsequently read: it replaces Annex 4 rows 20 and 27, not condominium row 31; exact EIA usable-area accounting remains unresolved.
- The initial description of the 2556 plan missed a legally effective 2569 partial amendment. It does not change the Ari FAR/OSR figures, but the legal baseline is 2556 as amended, not untouched 2556.
- The initial passing-site idea could have mistaken Noble Around Ari's approved FAR 8.34 for permission under the base FAR 8. ONEP says its approval used a water-retention bonus. New base-only concepts must stay at or below 8.
- An initial single open-space ledger would have hidden that BMA planning guidance excludes surface parking and driveways from zoning OSR while the building-control open-space definition allows outdoor parking. The calculations need separate ledgers and visible interpretation status.
- A primary developer annual report was subsequently checked for Noble Reform in Ari and confirms 22 storeys. The default plot, surveyed road width and most surrounding heights remain unresolved.
- Overture Bangkok height/null coverage and BMA building-data redistribution rights remain unmeasured.
- These are explicitly UNVERIFIED in RESEARCH.md. They must not quietly become implementation facts.

## Contract audit: documented gaps in the existing build

- The current implementation has no exported rules object or rule-level source/confidence fields. Rules are hard-coded in the worker and source clauses are only in `RESEARCH.md`; a UI cannot read them from a worker reply.
- The road selector's displayed road name does not bind to an OSM road ID. The engine takes plot-edge indices and one assumed ROW width for all selected edges. Corner plots with different actual road widths cannot be represented faithfully.
- The returned `envelope` is a 2D setback footprint. Its road-height roof is built privately in `EnvelopeLayer`, so the UI cannot toggle or inspect per-road height planes or per-edge setback geometry. FAR and OSR are scalar checks, not separate geometry layers.
- A `Design` has a repeated footprint, total storey count and total area but no per-level floor plates, heights, above/below-ground area split or actual garage layout. The earlier planning language about clipped individual plates exceeds what is implemented.
- A `Check` only exposes `label`, `status` and prose `detail`; no machine-readable actual value, limit, units, legal clause or confidence is returned. A rebuild must not assume those fields exist.
- Existing site-data `Feature`/`Collection` types in `src/main.ts` are local and loose (`any` coordinates/properties). `contract.ts` can re-export the worker/geometry types exactly but cannot re-export a precise site-data type without changing existing source.
- Worker validation errors update only the result-panel text in `src/main.ts`. Previous geometry, area stats and stored result remain. The old scene can therefore contradict the visible error after an invalid drag.
- No road selection returns a successful result with no designs and a 2D setback footprint, not an error or a usable 3D height envelope. The UI must treat it as incomplete input.
- The TypeScript `WorkerResponse` makes both `result` and `error` optional, although runtime returns one. UI code must guard both; type checking does not enforce mutual exclusion.
- The site has no current `npm run deploy` command. GitHub source push and Sites production deployment are separate operations.
- The first contract draft said Vite preview used the dev server's loopback address, without distinguishing its default port. Corrected to dev port 5173 and preview port 4173 (both may change if occupied).

## Supplied UI integration findings

- The ZIP's calculator and plot coordinates were mocks, and its duplicate `src/types.ts` omitted required engine fields. The integration kept the engine types and replaced the mock call.
- The ZIP's copy said both generated designs fit and called source-documented heights surveyed. Both statements were inaccurate; the integrated UI shows failures and uses the four provenance classes.
- The ZIP's privacy text named Vercel as host, while this build deploys through Sites. Hosting text was made provider-neutral.
- The first map adapter tried clearing the Three.js envelope by sending an empty plot to `EnvelopeLayer.setGeometry`, which assumes at least one vertex. Browser plot switching exposed the throw; clearing now hides the layer and clears GeoJSON overlays without touching the engine.
- The first React deployment worked at the root URL but returned 404 when /tool or /legal was loaded directly. Vercel's rewrite file did not apply to Sites; the build now emits static entry copies for both routes.
- The ZIP's Legal page attributed media to Pexels contributors and referred to a file-credit list, but the ZIP contains no such list. The site now labels media provenance as unverified instead of publishing an unsupported licence claim.

- User caught the homepage image area remaining blank, a cluttered pass-badge checklist, oversized identical control buttons and an unwanted hero subheading. Images now render without depending on reveal state; the subheading was removed and the checklist and controls restyled.
- Check objects still lack structured actual/limit/clause fields. Presentation uses only existing numeric result fields and documented static references; missing measured clearances, road-plane limits, frontage and required ROW are explicitly unavailable.
