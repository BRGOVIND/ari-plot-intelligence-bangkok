# Submission facts

- Intended final live tool: https://ari-plot-intelligence-bangkok.vercel.app/tool (verify after this round's deployment)
- Earlier Sites link: https://ari-plot-intelligence-brgovind-2026.lifedesignkerala.chatgpt.site/tool
- Public repo: https://github.com/BRGOVIND/ari-plot-intelligence-bangkok
- Earlier Sites version 12 source commit: `698c3974cb7184524df654b5b31d5582cda23d31`. For the final Vercel source commit, use `git rev-parse HEAD` after checkout; this file cannot include its own commit hash.
- Landing CLS, local Lighthouse mobile/desktop: 0.769729/0.804670 before; 0/0 after step 2. The later slow-3G cold probe after step A measured 0.00156 once fonts loaded.
- Tool CLS, local Lighthouse mobile/desktop: 0.001944/0.190805 before; 0.001663/0.000969 after step 2. Earlier public mobile CLS was 0.421; no identical public Lighthouse repeat after this deployment.
- Four-times CPU drag, three local desktop runs: 5.6–5.7 fps before; 32.5–58.2 fps after. One extra instrumented run was 25.7 fps. Release-to-number times: 799–1,101 ms before; 272–786 ms after (extra instrumented run: 1,854 ms).
- Custom 404: previous public host returned a blank 404; Site version 12 returns HTTP 404 with visible “This plot is off the map” body.
- Final fresh clone: `npm ci`, `npm test`, `npm run build` passed. All 29 audit cases matched the pre-change baseline. Hand rectangle: 4,800 m² site, 2,016 m² inset, 28,224/27,072 m² counted GFA.
- Secret scans: 198 worktree files, 212 history blobs and 37 deployed files; no findings. Raw Codex transcript is separate and contains the private key in tool output.

## Not done / not claimed

- Condominium only; building type and Ari ย.10-2 zone are fixed.
- Two fitting designs are not guaranteed. Indicative studies do not count as fits.
- FAR and OSR constrain floor area; their bars do not reshape the 3D envelope.
- Road widths are assumed, shared across selected edges, with no surveyed right-of-way.
- BMA 52(6)/53 roadside reading is UNVERIFIED and was tuned on two Noble footprints with small margins; that calibration is not independent.
- Floor-area accounting and parking layout are unverified; assumed garage decks count in GFA.
- Most surrounding building heights are estimated or unknown.
- No permit, legal certificate, surveyed plot boundary, or surveyed 3D surrounding model is claimed.
- Reliable 30 fps at 4× CPU throttle is not established; no real-phone test was done in this final round.
