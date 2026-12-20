import { useEffect, useRef, type RefObject } from 'react';

const seenKey = 'ari.plot-guide.v1';

export function PlotGuide({dialog, loading, canDraw, startDrawing, firstPlot}: {
  dialog: RefObject<HTMLDialogElement>;
  loading: boolean;
  canDraw: boolean;
  startDrawing: () => void;
  firstPlot: boolean;
}) {
  const terms = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (location.hash) return;
    try { if (localStorage.getItem(seenKey)) return; } catch { /* Private storage unavailable. */ }
    dialog.current?.showModal();
  }, [dialog]);

  function closeGuide() {
    try { localStorage.setItem(seenKey, 'seen'); } catch { /* Help still works without storage. */ }
    if (terms.current) terms.current.open = false;
    dialog.current?.scrollTo(0, 0);
  }

  return <dialog ref={dialog} className="plot-guide" aria-labelledby="guide-title" onClose={closeGuide}>
    <header>
      <div><p className="workspace-eyebrow">Ari · Bangkok</p><h2 id="guide-title">What could fit here?</h2></div>
      <button type="button" aria-label="Close guide" onClick={() => dialog.current?.close()}>×</button>
    </header>
    <p>{firstPlot ? 'Start with Noble Around Ari.' : 'Test a condo on your plot.'} Drag a red dot to move a corner, or draw a new plot.</p>
    <ol>
      <li>
        <svg aria-hidden="true" viewBox="0 0 72 56">
          <path d="M11 43 17 12 58 8 62 39" stroke="#ed964c"/><path d="M62 39 11 43" strokeDasharray="3 4"/>
          <g fill="#ed964c"><circle cx="17" cy="12" r="3"/><circle cx="58" cy="8" r="3"/><circle cx="62" cy="39" r="3"/></g>
          <circle cx="11" cy="43" r="5" fill="currentColor"/>
        </svg>
        <div><strong>1. Outline the land</strong>Tap at least three corners in order. Close the shape with the green dot or <b>Finish plot</b>.</div>
      </li>
      <li>
        <svg aria-hidden="true" viewBox="0 0 72 56">
          <path d="M11 36 17 7 58 3 62 32Z" stroke="#ed964c"/>
          <path d="M1 49 71 43" stroke="var(--mute)" strokeWidth="12" opacity=".38"/>
          <path d="M1 49 71 43" strokeDasharray="6 5" stroke="var(--mute)"/>
          <path d="M11 36 62 32" stroke="#ef5944" strokeWidth="5"/>
        </svg>
        <div><strong>2. Show where the road is</strong>Tap the side along the road. It turns red. Check the road width in metres, then tap <b>See results</b>.</div>
      </li>
      <li>
        <svg aria-hidden="true" viewBox="0 0 72 56">
          <path d="M3 37 41 25 69 39 31 52Z" stroke="#ed964c"/>
          <path d="M15 15 42 6 57 13 30 23Z M15 15v21l15 8 27-10V13 M30 23v21" fill="currentColor" fillOpacity=".14"/>
          <path d="M15 26 30 34 57 24"/>
        </svg>
        <div><strong>3. Compare the shapes</strong><b>Envelope</b> shows the space left after distance and height limits. Choose a concept to see a possible building.</div>
      </li>
    </ol>
    <details ref={terms}>
      <summary>What do the map and numbers mean?</summary>
      <dl>
        <dt>Map controls</dt><dd>Drag the map to move around. Pinch or scroll to zoom. Fit plot brings your land back into view. Tap a street or building for details.</dd>
        <dt>Frontage and road width</dt><dd>Frontage is the length along the road. Width runs across the road, from boundary to boundary. All selected sides share one assumed width.</dd>
        <dt>Setback and height layers</dt><dd>A setback leaves a gap between the building and the plot edge. The footprint is the space left on the ground. The sloping height limit rises as you move away from the far side of the road.</dd>
        <dt>GFA · Gross floor area</dt><dd>The area of all counted floors added together. This study counts garage decks too.</dd>
        <dt>FAR · Floor area ratio</dt><dd>Counted floor area divided by land area. At FAR 8, a 1,000 m² plot has an 8,000 m² floor area budget. Other limits can reduce what fits.</dd>
        <dt>OSR · Open space ratio</dt><dd>Open space compared with counted floor area. At 4%, 1,000 m² of floors needs 40 m² of qualifying open space. The model reserves 5% of the site for vehicles.</dd>
        <dt>Open ground</dt><dd>The share of the land outside the building base. This percentage uses land area, while OSR uses floor area.</dd>
        <dt>Parking</dt><dd>The optional unit count tells the model how many homes are at least 60 m². Leave it blank if unknown. Parking spaces are estimates.</dd>
        <dt>Fit, study and review</dt><dd>A fit passes the checks modelled here. An indicative study shows a shape that still needs verification. Review and UNVERIFIED flag questions for a professional. No fit means the search found no passing design.</dd>
        <dt>Nearby buildings</dt><dd>Layers shows where heights came from. Some come from records or map tags, others from floor counts. Unknown heights use a 9 m placeholder.</dd>
      </dl>
    </details>
    <p className="guide-note">Early planning only. A passing result does not grant permission to build.</p>
    <footer>
      <button type="button" onClick={() => dialog.current?.close()}>{firstPlot ? 'Explore example' : 'Back to map'}</button>
      {(canDraw || loading) && <button type="button" disabled={!canDraw} onClick={() => { dialog.current?.close(); startDrawing(); }}>{loading ? 'Loading map…' : 'Start drawing'}</button>}
    </footer>
  </dialog>;
}
