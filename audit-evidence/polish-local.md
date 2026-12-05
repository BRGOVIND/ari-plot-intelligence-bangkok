# Local polish check — 2026-12-05

This is local-only evidence. The public site still runs the older build. No real phone was used; mobile checks used Chromium device emulation and CDP touch events on a Windows desktop.

## 720p media

The supplied sources are 1280 × 720. The two upscaled 1080p files from the first polish pass are removed from public assets; the new posters are also 1280 × 720. Browser inspection confirmed the desktop hero loads `clip1-720.mp4` and `clip1.jpg`, while the second video has no source or poster before its section approaches view.

| Comparison | Before | After | Change |
|---|---:|---:|---:|
| Pending polish video files, four variants to two | 8,379,100 B | 2,907,790 B | −5,471,310 B |
| Pending polish posters | 420,550 B | 297,450 B | −123,100 B |
| Pending public media set total | 8,799,650 B | 3,205,240 B | −5,594,410 B |
| Hero video + poster on first landing load vs first polish pass | 3,173,495 B | 1,440,097 B | −1,733,398 B |
| Hero video + poster vs **currently deployed** v10 | 1,406,137 B | 1,440,097 B | **+33,960 B** |
| Both videos + posters vs **currently deployed** v10 | 2,589,035 B | 3,205,240 B | **+616,205 B** |

The old public repository never contained the discarded 1080p files. The final commit would add about 0.62 MB of media versus the current public commit; calling that a repository shrink would be false. The 1.73 MB first-load saving is relative to the *unpublished first polish pass*, not the current live site.

## Phone emulation

| Emulated viewport | Map first | Page width | Canvas pixel ratio | Targets under 44 px |
|---|---|---:|---:|---:|
| 360 × 800 portrait | yes | 360 px | 1.5× | 0 |
| 390 × 844 portrait | yes | 390 px | 1.5× | 0 |
| 430 × 932 portrait | yes | 430 px | 1.5× | 0 |
| 800 × 360 landscape | yes | 800 px | 1.5× | 0 |
| 844 × 390 landscape | yes | 844 px | 1.5× | 0 |
| 932 × 430 landscape | yes | 932 px | 1.5× | 0 |

The targets check measured all rendered buttons, links, inputs, selects and summaries after expanding the controls. Rules table and plot cards scroll inside their panels. The browser page itself never exceeded viewport width. Controls start collapsed beneath the map, with results below them. Screenshots: `outputs/polish-qa/phone390portrait.png`, `outputs/polish-qa/phone430landscape-v2.png`, `outputs/polish-qa/phone390controls.png` (ignored local artifacts).

At 390 × 844, CDP touch input moved a plot vertex and changed displayed area from 4,842 to 4,642 m²; page scroll remained 0 px. A two-touch outward pinch changed the separation between two map markers from 90.3 to 153.8 px, while area stayed 4,642 m². This is an emulator test, not a physical finger/device test. Forced WebGL context denial showed the failure message and Retry button; restoring WebGL and pressing Retry produced 17 plot markers. No browser console errors were reported in the normal local sessions.

## Plot and drawing UI

All six cards were selectable in the desktop browser, including those reached by scrolling the card strip: Noble 4,842 m², Corner 3,900 m², Narrow Soi 2,800 m², L Shape 2,907 m², Sliver 880 m², and Zone Straddle's 50% zone refusal. Selecting Corner refit the map without a reload. Drawing four corners, then Undo, showed three corners; Cancel restored Corner and its 3,900 m² result. Tapping the first corner closed a four-corner draw, advanced to road-side selection and showed the expected missing-road message. Double-click also finished a draw. The worker API, geometry engine and rules were not changed.

Not completed from the optional drawing wish list: animated outline draw-in on plot selection, nearest-handle picking when 44 px touch areas overlap, and a physical-device run. Overlapping handles remain a real usability risk on dense Noble corners.

## Regression

`npm test` passed, including the hand-worked 60 × 80 m rectangle. `npm run build` passed. The 29 lines from `node scripts/audit-geometry.mjs` were byte-identical to `audit-evidence/engine-results-step1.jsonl`; independent area sums did not change. A redacted worktree/build/git-history sweep found zero exact-key or token-shaped findings across 180 files and 178 reachable history blobs. The key was exposed in an earlier MCP tool result in this chat, so transcript sharing still requires separate inspection and likely key rotation.
