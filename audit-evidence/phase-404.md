# Phase 1: custom 404 (local, 5 December 2026)

The currently public Site still returns an empty 404 body for a typo URL. **No deployment was made in this phase.** Live proof is pending the user's deploy go.

The Sites build helper accepts `static.not_found_handling: "404-page"`. The build now emits root `dist/404.html`, containing the existing NotFound copy plus a static fallback if JavaScript fails. `/tool` and `/legal` keep explicit HTML entry points. The packaged static output included the setting, `404.html`, `tool/index.html` and `legal/index.html`. Cloudflare's [static asset routing documentation](https://developers.cloudflare.com/workers/static-assets/) describes the `404-page` mode; this host's actual public result still needs deployment verification.

| Check | Result |
|---|---|
| Local `/404.html` | NotFound page and return link rendered; [screenshot](404-local.png). |
| Local `/tool`, `/legal` | Both direct links rendered in browser. |
| `npm test` | Passed, including hand rectangle. |
| `npm run build` | Passed; pre-existing MapLibre/Three chunk-size warning remains. |
| 29-case audit | 29 cases; byte-identical to pre-phase baseline. |
| Hand rectangle | Plot 4,800 m²; setback 2,016 m²; GFA 28,224/27,072 m²; each delta 0. |
| Regression | None observed in the worker or direct routes. |

After authorization to deploy once, request an unknown URL in a clean browser and verify HTTP 404 **with visible page body**; then recheck `/tool` and `/legal` on the public host. If the host still returns a blank response, the setting is not honored by this publication path and the phase remains incomplete.
