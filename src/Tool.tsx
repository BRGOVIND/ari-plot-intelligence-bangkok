import {Checklist} from './Checklist';
import { PlotGuide } from './PlotGuide';
import {T} from './T';
import { useEffect, useRef, useState } from 'react';
import { AnalysisError, calculate } from './api';
import type { AriMap, MapMode, MapView } from './ariMap';
import { inputFromFeature, loadSiteData, type Feature, type SiteData } from './siteData';
import type { Design, GeometryResult, PlotInput } from './types';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const phoneLayout = () => matchMedia('(max-width: 820px), (max-height: 500px) and (orientation: landscape)').matches;
function PlotPreview({feature}: {feature: Feature}) {
  const ring = (feature.geometry.coordinates[0] as number[][]).slice(0, -1);
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const dx = maxX - minX || 1, dy = maxY - minY || 1;
  const scale = Math.min(52 / dx, 32 / dy);
  const points = ring.map(([x, y]) => `${(32 + (x - (minX + maxX) / 2) * scale).toFixed(1)},${(20 - (y - (minY + maxY) / 2) * scale).toFixed(1)}`).join(' ');
  return <svg viewBox="0 0 64 40" aria-hidden="true"><polygon points={points}/></svg>;
}
function BudgetLine({label, used, allowed, reverse = false}: {label: string; used: number; allowed: number; reverse?: boolean}) {
  const percent = allowed > 0 ? Math.min(100, 100 * used / allowed) : 0;
  const bad = reverse ? used < allowed : used > allowed;
  return <div className="budget-line"><div><span>{label}</span><strong>{fmt(used)} / {fmt(allowed)} m²</strong></div>
    <div className="budget-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.max(1, allowed, used)} aria-valuenow={Math.max(0, used)} aria-valuetext={`${fmt(used)} of ${fmt(allowed)} square metres`}><i className={bad ? 'over' : ''} style={{width: `${percent}%`}}/></div></div>;
}
function DesignBudget({design, siteArea}: {design: Design; siteArea: number}) {
  return <article className="budget-design"><h3>Concept {design.variant} <small>{design.verdict === 'fit' ? 'modelled fit' : 'indicative'}</small></h3>
    <BudgetLine label="Counted GFA · FAR 8 cap" used={design.floorAreaM2} allowed={8 * siteArea}/>
    <BudgetLine label="Modelled open space · OSR 4%" used={design.osrPercent * design.floorAreaM2 / 100} allowed={.04 * design.floorAreaM2} reverse/>
    <BudgetLine label="Ground open · 30% minimum" used={design.openGroundPercent * siteArea / 100} allowed={.3 * siteArea} reverse/>
  </article>;
}
const widths = [{ label: 'Phahonyothin Rd · assumed 30 m', value: 30 }, { label: 'Ari / Soi 7 · assumed 12 m', value: 12 }, { label: 'Narrow soi · assumed 4.5 m', value: 4.5 }];
const source = {
  plan: 'https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk10.pdf',
  bma: 'https://webportal.bangkok.go.th/public/user_files_editor/76/law/tk24.pdf',
  mr50: 'https://www.baanwan.go.th/www/file/law/file7.52.pdf',
};

function RulesPanel() {
  return <section className="rules-panel" aria-label="Applied rules"><h2><T en="Rules used here"/></h2><table><thead><tr><th><T en="Rule"/></th><th><T en="Value"/></th><th><T en="Clause"/></th><th><T en="Status"/></th></tr></thead><tbody>
    <tr><td>Zone</td><td>ย.10-2</td><td><a href={`${source.plan}#page=37`}>Bangkok plan §17</a></td><td>verified</td></tr>
    <tr><td>Base FAR</td><td>8:1</td><td><a href={`${source.plan}#page=37`}>Bangkok plan §17</a></td><td>verified</td></tr>
    <tr><td>OSR</td><td>≥ 4%</td><td><a href={`${source.plan}#page=37`}>Bangkok plan §§4, 17</a></td><td>verified</td></tr>
    <tr><td>Residential ground open</td><td>≥ 30%</td><td><a href={`${source.bma}#page=15`}>BMA 2544 §52(1)</a></td><td>verified</td></tr>
    <tr><td>Road-height relation</td><td>2× road distance</td><td><a href={`${source.bma}#page=15`}>BMA 2544 §49</a></td><td className="assumed">assumed ROW</td></tr>
    <tr><td>High-rise boundary clearance</td><td>6 m</td><td><a href={`${source.mr50}#page=3`}>MR50 clause 7, amending MR33 clause 4</a></td><td>verified</td></tr>
    <tr><td>Lower-class clearance study</td><td>Clause 50 road / 3 m sides</td><td><a href={`${source.bma}#page=15`}>BMA 2544 §§50, 54–55</a></td><td className="unverified">UNVERIFIED</td></tr>
    <tr><td>Roadside alternative</td><td>&gt;⅛ outer line, within 20 m</td><td><a href={`${source.bma}#page=16`}>BMA 2544 §53</a></td><td className="unverified">UNVERIFIED</td></tr>
    <tr><td>Front-space fallback</td><td>12 m above 3 storeys</td><td><a href={`${source.bma}#page=15`}>BMA 2544 §52(6)</a></td><td className="unverified">UNVERIFIED</td></tr>
    <tr><td>High-rise road access</td><td>10 m; 18 m above 30,000 m²</td><td><a href={`${source.mr50}#page=2`}>MR50 clause 5, amending MR33 clause 2</a></td><td className="assumed">assumed ROW</td></tr>
  </tbody></table><p>Verified means clause value checked, not site approval. Clause 53 geometry is modelled for both classes, but its road boundary and interpretation are UNVERIFIED. Clause 52(6)'s other front-space conditions remain untested.</p></section>;
}

export function Tool() {
  const root = useRef<HTMLDivElement>(null);
  const mapShell = useRef<HTMLDivElement>(null);
  const guide = useRef<HTMLDialogElement>(null);
  const map = useRef<AriMap>();
  const data = useRef<SiteData>();
  const revision = useRef(0);
  const [input, setInput] = useState<PlotInput | null>(null);
  const [saved, setSaved] = useState('noble-around-ari');
  const [mode, setMode] = useState<MapMode>('normal');
  const [view, setView] = useState<MapView>(0);
  const [showSetback, setShowSetback] = useState(true);
  const [showHeightPlane, setShowHeightPlane] = useState(true);
  const [result, setResult] = useState<GeometryResult | null>(null);
  const [error, setError] = useState<string | AnalysisError>('');
  const [attempt, setAttempt] = useState(0);
  const analysisFailed = error instanceof AnalysisError;
  const errorText = analysisFailed ? 'Analysis stopped. Your plot is unchanged. Try again.' : error;
  const retry = analysisFailed && <button type="button" className="primary" onClick={() => {
    setError('');
    setAttempt(n => n + 1);
  }}>Retry analysis</button>;
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [roadWidthDraft, setRoadWidthDraft] = useState('30');
  const [roadWidthError, setRoadWidthError] = useState('');
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [flat, setFlat] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [namesVisible, setNamesVisible] = useState(true);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [mapFailure, setMapFailure] = useState(false);
  const mapReady = !!input && !loading && !mapFailure;
  const drawBackup = useRef<{input: PlotInput; saved: string} | null>(null);
  const corners = input?.coordinates.length ?? 0;
  const sides = input?.roadEdges.length ?? 0;

  useEffect(() => {
    if (!expanded && !layersOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || guide.current?.open) return;
      if (layersOpen) setLayersOpen(false);
      else setExpanded(false);
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [expanded, layersOpen]);

  useEffect(() => {
    if (location.hash === '#known-limits') requestAnimationFrame(() => document.getElementById('known-limits')?.scrollIntoView());
  }, []);

  useEffect(() => {
    let disposed = false;
    setLoading(true); setMapFailure(false);
    Promise.all([loadSiteData(), import('./ariMap')]).then(([site, { AriMap }]) => {
      if (disposed || !root.current) return;
      data.current = site;
      root.current.replaceChildren();
      map.current = new AriMap(root.current, site, (next, phase) => {
        if (phase === 'start') {
          ++revision.current; setResult(null); setWorking(true); map.current?.setResult(undefined);
        } else if (phase === 'move') {
          ++revision.current;
        } else {
          setInput(next);
        }
      },
        () => {
          if (disposed) return;
          if (mapAttempt) {
            map.current?.setMode(mode);
            map.current?.setNames(namesVisible);
            map.current?.setEnvelopeLayers(showSetback, showHeightPlane);
            map.current?.setView(view);
            map.current?.setResult(result ?? undefined);
          }
          setLoading(false);
          setMapFailure(false);
        },
        () => { if (!disposed) { setLoading(false); setMapFailure(true); } },
        next => { if (!disposed) { setInput(next); setMode('edges'); setError(''); } }, setFlat);
      const first = input || inputFromFeature(site.plots.features.find(f => f.properties.id === 'noble-around-ari') || site.plots.features[0], site.zones);
      map.current.setInput(first, true);
      setInput(first);
      if (!input) setRoadWidthDraft(String(first.roadWidthM));
    }).catch(() => { if (!disposed) { setLoading(false); setMapFailure(true); } });
    return () => { disposed = true; map.current?.destroy(); map.current = undefined; };
  }, [mapAttempt]);

  useEffect(() => {
    if (!input || mode === 'draw' || roadWidthError) { setWorking(false); return; }
    const n = ++revision.current;
    setWorking(true);
    const timer = window.setTimeout(() => calculate(input, n).then(next => {
      if (n !== revision.current) return;
      setResult(next); setError(''); setWorking(false); map.current?.setResult(next);
    }).catch(e => {
      if (n !== revision.current) return;
      setResult(null); setError(e instanceof AnalysisError ? e : String(e?.message || e)); setWorking(false); map.current?.setResult(undefined);
    }), 70);
    return () => window.clearTimeout(timer);
  }, [input, mode, roadWidthError, attempt]);

  useEffect(() => {
    if (result && view > 0 && !result.designs.some(d => d.variant === (view === 1 ? 'A' : 'B'))) {
      setView(0); map.current?.setView(0);
    }
  }, [result, view]);

  function selectPlot(id: string) {
    const site = data.current;
    const feature = site?.plots.features.find(f => f.properties.id === id);
    if (!site || !feature) return;
    drawBackup.current = null;
    const next = inputFromFeature(feature, site.zones);
    ++revision.current;
    setRoadWidthDraft(String(next.roadWidthM)); setRoadWidthError('');
    setSaved(id); setMode('normal'); setView(0); setResult(null); setError('');
    map.current?.setMode('normal'); map.current?.setView(0); map.current?.setResult(undefined);
    map.current?.setInput(next, true); setInput(next);
    setLayersOpen(false);
    focusMap();
  }
  function focusMap() {
    if (expanded) return;
    if (phoneLayout()) setMobileControlsOpen(false);
    mapShell.current?.scrollIntoView({ block: 'nearest' });
  }
  function update(patch: Partial<PlotInput>) {
    if (!input) return;
    if (patch.roadWidthM !== undefined) { setRoadWidthDraft(String(patch.roadWidthM)); setRoadWidthError(''); setError(''); }
    const next = { ...input, ...patch };
    map.current?.updateInput(next); setInput(next);
  }
  function editRoadWidth(raw: string) {
    setRoadWidthDraft(raw);
    const width = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(width) || width < 0 || width > 80) {
      const message = 'Enter a numeric road width from 0 to 80 m.';
      ++revision.current; setRoadWidthError(message); setResult(null); setError(message); setWorking(false);
      map.current?.setResult(undefined);
      return;
    }
    setRoadWidthError(''); setError(''); update({ roadWidthM: width });
  }
  function toggleDraw() {
    if (!input) return;
    if (mode === 'draw') {
      if (input.coordinates.length < 3) { setError('Add at least three corners before finishing the plot.'); return; }
      map.current?.finishDrawing();
      return;
    }
    drawBackup.current = { input, saved };
    const next: PlotInput = { id: 'drawn', coordinates: [], roadEdges: [], roadWidthM: input.roadWidthM,
      largeUnitCount: input.largeUnitCount, sourceNote: 'User-drawn boundary and road width need survey.', zonePolygons: input.zonePolygons };
    ++revision.current;
    setRoadWidthError(''); setRoadWidthDraft(String(input.roadWidthM));
    setSaved('drawn'); setMode('draw'); setView(0); setResult(null); setError(''); setWorking(false);
    setLayersOpen(false);
    map.current?.setMode('draw'); map.current?.setView(0); map.current?.setResult(undefined); map.current?.setInput(next);
    setInput(next);
    focusMap();
  }
  function undoDraw() {
    if (mode !== 'draw' || !input?.coordinates.length) return;
    const next = { ...input, coordinates: input.coordinates.slice(0, -1) };
    map.current?.updateInput(next); setInput(next); setError('');
  }
  function cancelDraw() {
    const backup = drawBackup.current;
    if (!backup) return;
    drawBackup.current = null;
    ++revision.current;
    setRoadWidthDraft(String(backup.input.roadWidthM));
    setRoadWidthError('');
    setResult(null);
    map.current?.setResult(undefined);
    setSaved(backup.saved); setInput(backup.input); setMode('normal'); setError('');
    map.current?.setMode('normal'); map.current?.setInput(backup.input, true);
  }
  function toggleEdges() {
    if (!input || mode === 'draw') return;
    if (mode === 'edges') {
      if ((!sides && !error) || roadWidthError) return;
      drawBackup.current = null;
      setExpanded(false);
      setMode('normal');
      map.current?.setMode('normal');
    } else {
      drawBackup.current = { input, saved };
      setMode('edges');
      map.current?.setMode('edges');
    }
    setLayersOpen(false);
    focusMap();
  }
  function chooseView(next: MapView) {
    setView(next);
    map.current?.setView(next);
  }
  function showDesign(variant: Design['variant']) {
    chooseView(variant === 'A' ? 1 : 2);
    if (flat) map.current?.togglePitch();
    focusMap();
  }
  function toggleEnvelope(part: 'setback' | 'height') {
    const setback = part === 'setback' ? !showSetback : showSetback;
    const height = part === 'height' ? !showHeightPlane : showHeightPlane;
    setShowSetback(setback); setShowHeightPlane(height);
    chooseView(0); map.current?.setEnvelopeLayers(setback, height);
  }
  const plots = data.current?.plots.features || [];
  const counts = data.current?.buildings.features.reduce<Record<string, number>>((c, f) => {
    const key = String(f.properties.height_source); c[key] = (c[key] || 0) + 1; return c;
  }, {}) || {};
  const active = view > 0 ? result?.designs.find(d => d.variant === (view === 1 ? 'A' : 'B')) : undefined;
  const fitCount = result?.designs.filter(d => d.verdict === 'fit').length || 0;
  const fittingDesigns = result?.designs.filter(d => d.verdict === 'fit') || [];
  const isSynthetic = plots.find(f => f.properties.id === saved)?.properties.source?.includes('synthetic');
  const designCards = result?.designs.map(d => <article key={d.variant} className={`${view === (d.variant === 'A' ? 1 : 2) ? 'selected ' : ''}${d.verdict === 'indicative' ? 'indicative' : ''}`}>
    <button type="button" className="design-title" onClick={() => showDesign(d.variant)}><h3>{d.name}</h3><span><T en="View in 3D"/></span></button>
    <p className={`design-verdict ${d.verdict}`}>{d.verdict === 'fit' ? 'Fits modelled checks' : 'Indicative study · conservative, UNVERIFIED'}</p>
    <p>Frontage study (UNVERIFIED): {d.roadside.alternativeApplied ? 'clause 53 roadside proxy' : '12 m front-space fallback'} · {d.roadside.frontageM.toFixed(1)} m facing line / &gt;{d.roadside.requiredM.toFixed(1)} m required within 20 m of mapped road.</p>
    <p>{d.floorCount} floors + {d.basementCount} garage decks · {d.heightM.toFixed(1)} m · FAR {d.far.toFixed(2)} / 8 · {d.classification.subjectToMR50 ? 'MR50 high-rise / extra-large class' : 'Lower-building study (UNVERIFIED)'}</p>
    {!d.classification.subjectToMR50 && <p>Below 23 m and 10,000 m² counted area: MR50 high-rise/extra-large clearance and access checks do not apply. One more floor would reach {(d.heightM + 3.2).toFixed(1)} m{d.heightM + 3.2 >= 23 ? ' and trigger the high-rise class.' : '; the counted area, including garage decks, could still trigger the extra-large class.'}</p>}
    <p>{fmt(d.floorAreaM2)} m² counted GFA · OSR {d.osrPercent.toFixed(1)}% · ground open {d.openGroundPercent.toFixed(1)}%</p>
    <p>{d.parkingIndicative} estimated parking spaces / {d.parkingRequired} required.</p>
    <Checklist design={d} result={result}/>
  </article>);

  return <main id="main" className="tool"><aside className={`panel ${mobileControlsOpen ? 'mobile-open' : ''}`} aria-label="Plot controls" tabIndex={0}>
    <button type="button" className="mobile-panel-toggle" aria-expanded={mobileControlsOpen} aria-controls="plot-controls" onClick={() => setMobileControlsOpen(open => !open)}>Plot controls <span>{plots.find(f => f.properties.id === saved)?.properties.label || 'New plot'}</span></button>
    <div id="plot-controls" className="panel-inner"><div className="workspace-intro"><p className="workspace-eyebrow">Bangkok · Ari</p><h1>Study a plot</h1><p>Use a saved plot or draw your own boundary on the map.</p></div>
    {mode === 'normal' && <div className="row workspace-actions">
      <button className="btn" type="button" onClick={toggleDraw} disabled={!mapReady}>Draw my plot</button>
      <button className="btn ghost" type="button" onClick={toggleEdges} disabled={!mapReady}>Mark road side</button>
    </div>}
    <ol className="workspace-steps" aria-label="How to use the tool"><li className={mode === 'draw' ? 'current' : ''}>Draw boundary</li><li className={mode === 'edges' || (input && !input.roadEdges.length && mode !== 'draw') ? 'current' : ''}>Mark road side</li><li className={mode === 'normal' && !!input?.roadEdges.length ? 'current' : ''}>Read results</li></ol>
    <p className="section-label">Example plots</p>
    <div className="plot-picker" role="group" aria-label="Saved plots">{plots.map(f => <button key={f.properties.id} type="button" className={`plot-card ${saved === f.properties.id ? 'active' : ''}`} aria-pressed={saved === f.properties.id} onClick={() => selectPlot(f.properties.id)}><PlotPreview feature={f}/><span><b>{f.properties.label}</b><small>{f.properties.source?.includes('synthetic') ? 'Sample plot' : 'Mapped site'}</small></span></button>)}</div>
    <p className="context">{saved === 'drawn' ? 'Your drawing is an approximate boundary.' : isSynthetic ? 'This example uses an invented boundary.' : 'Noble Around Ari uses an approximate mapped boundary.'}</p>
    <label>Building type<select value="condominium" onChange={() => {}}><option value="condominium">Condominium</option><option value="office" disabled>Office</option><option value="hotel" disabled>Hotel</option></select></label><p className="context">Other types: rules not researched yet.</p>
    <label><T en="Road width assumption"/><select value={widths.some(x => x.value === input?.roadWidthM) ? input?.roadWidthM : 'custom'} onChange={e => e.target.value !== 'custom' && update({ roadWidthM: Number(e.target.value) })} disabled={!input}>
      {widths.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}<option value="custom" disabled>Custom width (edit below)</option>
    </select></label>
    <label><T en="Road width (m)"/><input type="number" min="0" max="80" step="0.5" value={roadWidthDraft} onChange={e => editRoadWidth(e.target.value)} aria-invalid={!!roadWidthError} disabled={!input}/></label>
    <label><T en="Condo units ≥ 60 m² (optional)"/><input type="number" min="0" value={input?.largeUnitCount ?? ''} onChange={e => update({ largeUnitCount: e.target.value === '' ? null : Number(e.target.value) })} disabled={!input}/></label>
    <p className="context">Leave the unit count blank if unsure. It helps estimate parking.</p>
    <p className="context">Road width is an estimate shared by all selected sides. Check the full width between road boundaries.</p>
  </div></aside>
  <section className="stage">
  <PlotGuide dialog={guide} loading={loading} canDraw={mapReady && mode === 'normal'} startDrawing={toggleDraw} firstPlot={saved === 'noble-around-ari' && mode === 'normal'}/>
  <div ref={mapShell} className={`map-shell mode-${mode}${expanded ? ' expanded' : ''}`} aria-label="Plot map" role="region">
    <div className="map-toolbar">
      {mode === 'normal' ? <div className="map-views" role="group" aria-label="Show on map">
        <button type="button" aria-pressed={view === 0} onClick={() => chooseView(0)} disabled={!result}
          title={result?.envelopeBasis === 'lower-unverified' ? 'Conservative envelope (UNVERIFIED)' : 'Allowed envelope (assumed road width)'}>Envelope</button>
        {(['A', 'B'] as const).map((variant, i) => {
          const design = result?.designs.find(d => d.variant === variant);
          const label = design?.verdict === 'indicative' ? 'Study' : 'Concept';
          return <button type="button" key={variant} aria-pressed={view === i + 1}
            onClick={() => chooseView(variant === 'A' ? 1 : 2)} disabled={!design}>{label} {variant}</button>;
        })}
      </div> : <strong>{mode === 'draw' ? 'Draw the boundary' : 'Mark the road side'}</strong>}
      <button type="button" className="expand-map" aria-pressed={expanded}
        onClick={() => setExpanded(!expanded)}>{expanded ? 'Exit' : 'Expand'}</button>
    </div>
    <div className="map-viewport">
      <div id="map-root" className="map" ref={root} aria-label="3D Ari plot feasibility map"/>
      {loading && <div className="map-loading" role="status">Loading 3D map and local site data…</div>}
      {mapFailure && <div className="map-failure" role="alert"><p>The 3D map could not start on this device.</p><button type="button" onClick={() => setMapAttempt(n => n + 1)}>Retry map</button></div>}
      {layersOpen && <button type="button" className="close-layers" aria-label="Close layers" onClick={() => setLayersOpen(false)}/>}
      <div className="map-options">
        <button type="button" aria-expanded={layersOpen} aria-controls="map-layers" disabled={!mapReady}
          onClick={() => setLayersOpen(!layersOpen)}>Layers {layersOpen ? '−' : '+'}</button>
        {mode === 'normal' && <button type="button" disabled={!mapReady}
          onClick={() => map.current?.togglePitch()}>{flat ? '3D view' : 'Top view'}</button>}
        <button type="button" disabled={!mapReady || corners < 3} onClick={() => map.current?.fitPlot()}>Fit plot</button>
        <div id="map-layers" hidden={!layersOpen}>
          <label><input type="checkbox" checked={namesVisible} onChange={e => {
            setNamesVisible(e.target.checked);
            map.current?.setNames(e.target.checked);
          }}/>Street and place names</label>
          {mode === 'normal' && <>
            <label><input type="checkbox" checked={showSetback} onChange={() => toggleEnvelope('setback')} disabled={!result}/>Setback footprint</label>
            <label><input type="checkbox" checked={showHeightPlane} onChange={() => toggleEnvelope('height')} disabled={!result}/>Road-height plane</label>
          </>}
          <div className="map-legend">
            <span><i className="swatch plot-swatch"/><T en="Plot"/></span>
            <span><i className="swatch frontage-swatch"/><T en="Road edge"/></span>
            <span><i className="swatch envelope-swatch"/>{result?.envelopeBasis === 'lower-unverified' ? 'Conservative envelope (UNVERIFIED)' : <T en="Allowed envelope (assumed road width)"/>}</span>
            <span><i className="swatch official-swatch"/>ONEP height ({counts['onep-eia-height'] || 0})</span>
            <span><i className="swatch tagged-swatch"/>OSM height ({counts['osm-height-tag'] || 0})</span>
            <span><i className="swatch estimated-swatch"/>Estimated ({counts['estimated-from-osm-levels'] || 0})</span>
            <span><i className="swatch unknown-swatch"/>Unknown · 9 m display only ({counts['unknown-9m-display-placeholder'] || 0})</span>
          </div>
        </div>
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    </div>
    <div className="map-dock" aria-label="Plot drawing guide" role="region">
      {mode === 'draw' ? <>
        <p aria-live="polite">{corners === 0 ? 'Tap the map to place your first corner. You need at least 3.' :
          corners < 3 ? `${corners} of 3 corners. Tap the next corner.` :
          `${corners} corners. Add more or tap the green dot to close.`}</p>
        <div>
          <button type="button" className="primary" onClick={toggleDraw} disabled={corners < 3}>Finish plot</button>
          <button type="button" onClick={undoDraw} disabled={!corners}>Undo</button>
          <button type="button" onClick={cancelDraw}>Cancel</button>
        </div>
      </> : mode === 'edges' ? <>
        <p aria-live="polite">{sides ? `${sides} road ${sides === 1 ? 'side' : 'sides'} in red. Check the width across the road. Tap a red side to remove it.` : 'Tap the orange line where the plot meets a road.'}</p>
        <div>
          <label>Width (m)<input type="number" min="0" max="80" step="0.5" aria-label="Assumed road width in metres" value={roadWidthDraft} aria-invalid={!!roadWidthError} onChange={e => editRoadWidth(e.target.value)}/></label>
          {retry || <button type="button" className="primary" onClick={toggleEdges} disabled={(!sides && !error) || !!roadWidthError}>{error && !roadWidthError ? 'Edit corners' : 'See results'}</button>}
          <button type="button" onClick={cancelDraw}>Cancel</button>
        </div>
        {error && <p role="alert">{errorText}</p>}
      </> : <>
        <p>{expanded && error ? errorText : active ? `${active.name} · ${active.heightM.toFixed(1)} m` :
          result?.envelopeBasis === 'lower-unverified' ? 'Conservative envelope · UNVERIFIED' :
          'Tap buildings or streets for details. Drag red dots to edit.'}</p>
        <div className="compact-actions">
          {expanded && retry}
          <button type="button" className="primary" onClick={toggleDraw} disabled={!mapReady}>Draw my plot</button>
          <button type="button" onClick={toggleEdges} disabled={!mapReady}>Mark road side</button>
        </div>
      </>}
      <button className="guide-link" type="button" aria-haspopup="dialog" onClick={() => guide.current?.showModal()}>How to use</button>
    </div>
  </div>
  {mode === 'normal' && (result || error) && <div className={`quick-result ${error ? 'quick-result-error' : ''}`} role={error ? 'alert' : 'status'}>
    <div><strong>{analysisFailed ? 'Results unavailable' : roadWidthError ? 'Check the road width' : error ? 'This plot needs a change' : fitCount ? `${fitCount} ${fitCount === 1 ? 'design passes' : 'designs pass'} the modelled checks` : 'No fitting design on this plot'}</strong>
      <p>{errorText || (result ? `${fmt(result.areaM2)} m² plot · Ari ย.10-2 · ${fitCount ? 'Review the designs and remaining assumptions below.' : `${result.blocker?.rule}: ${result.blocker?.change}`}` : '')}</p></div>
    {!expanded && retry}
    {result && <a href="#study-results">Read full results <span aria-hidden="true">↓</span></a>}
  </div>}
  <section id="known-limits" className="known-limits" aria-labelledby="known-limits-title"><h2 id="known-limits-title"><T en="Known limits"/></h2><ul>
    <li><T en="Condominiums only, in one zone: Ari ย.10-2."/></li>
    <li><T en="Road widths are assumed. No surveyed right-of-way; one width is shared by all selected edges."/></li>
    <li><T en="BMA 52(6)/53 roadside reading is UNVERIFIED. It was tuned on two Noble buildings with small margins, so that comparison is not independent."/></li>
    <li><T en="Floor-area accounting and parking layout are unverified. Garage decks are counted in GFA."/></li>
    <li><T en="Most surrounding building heights are estimated or unknown."/></li>
    <li><T en="Indicative studies are not fitting designs."/></li>
    <li><T en="This is a massing study, not a permit check."/></li>
  </ul></section>
  <section className="area-budget" aria-label="Floor-area and open-space budget"><div className="budget-heading"><h2><T en="Area budget"/></h2><p>FAR and open space limit floor area and site coverage. They do not cut the 3D envelope.</p></div>
    {result ? <><div className="budget-designs">{fittingDesigns.length ? fittingDesigns.map(d => <DesignBudget key={d.variant} design={d} siteArea={result.areaM2}/>) : <p>No fitting design to budget on this plot. FAR 8 allows up to {fmt(8 * result.areaM2)} m² counted GFA.</p>}</div><p className="budget-note">Counted GFA includes assumed garage decks. Modelled OSR deducts a software vehicle-area reserve; final floor accounting and landscape area need review.</p></> : <div className="budget-skeleton" aria-hidden="true"><i/><i/><i/></div>}</section>
  <p className="context">Study limits: condominium only; road widths and public road lines need survey; legal frontage and counted floor area remain UNVERIFIED.</p>
  {working && <p className="calc-status" role="status">Recomputing allowed envelope…</p>}
  <RulesPanel/>
  <div id="study-results" className={`result-region ${fitCount || (!result && !error) ? 'reserved' : ''}`}>
  {result ? <><div className="kpis"><div><b>{fmt(result.areaM2)} m²</b><T en="Plot area"/></div><div><b>{fmt(result.envelopeAreaM2)} m²</b>{result.envelopeBasis === 'lower-unverified' ? 'Indicative inset area' : <T en="Setback footprint"/>}</div><div><b>{(result.zoneFraction * 100).toFixed(1)}%</b><T en="Inside Ari zone"/></div><div><b>{result.roadEdges.length}</b><T en="Road-facing edges"/></div></div>
    {result.designs.length > 0 && <p className="context">Clause 53 frontage is an UNVERIFIED mapped-road proxy for both building classes. {result.designs[0].roadside.alternativeApplied ? 'The shown envelope uses the roadside alternative.' : 'The shown envelope uses a 12 m front-space study.'}</p>}
    {result.designs.some(d => d.classification.subjectToMR50 !== result.designs[0].classification.subjectToMR50) && <p className="context">Envelope view follows Concept {result.designs[0].variant}. The concepts use different setback classes.</p>}
    <p className="explain">The envelope shows where a building could stand and how tall it could be. Floor area and open space can limit how much of it you can use. <button type="button" className="terms-link" aria-haspopup="dialog" onClick={() => {
      guide.current?.showModal();
      const terms = guide.current?.querySelector('details');
      if (terms) { terms.open = true; terms.querySelector('summary')?.focus(); terms.scrollIntoView({block: 'start'}); }
    }}>Explain FAR, OSR and other terms</button></p>
    <details className="site-notes"><summary><T en="Site assumptions and source notes"/></summary>{result.issues.map((issue, i) => <p key={`${i}-${issue}`}>{issue}</p>)}</details>
    <p className="context"><T en="Building class uses counted floor area, including assumed garage decks. Another deck can trigger the 10,000 m² extra-large threshold."/></p>
    {fitCount ? <p className="fit-headline">{fitCount} {fitCount === 1 ? 'design fits' : 'designs fit'} the modelled checks. Clause 53 frontage remains UNVERIFIED; site survey and review items remain.</p>
      : <p className="alert" role="status"><strong>No fitting design on this plot.</strong> {result.blocker?.rule}: {result.blocker?.change}</p>}
    {!!result.designs.length && result.omitted.map(item => <p className="context" key={item.variant}>Concept {item.variant} not shown — {item.rule}. {item.change}</p>)}
    {fitCount === 0 && result.designs.length > 0 ? <details className="indicative-studies" key={result.plotId}><summary>Show indicative studies (not fitting designs)</summary><div className="designs">{designCards}</div></details>
      : <div className="designs">{designCards}</div>}
    {active && <p className="context">3D view: {active.name}. {active.verdict === 'fit' ? 'Modelled checks pass' : 'Indicative study only'}; review items still need a professional.</p>}
  </> : !error && <div className="result-skeleton" aria-hidden="true"><div/><div/><div/></div>}
  </div>
  </section></main>;
}
