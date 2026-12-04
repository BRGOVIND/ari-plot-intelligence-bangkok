import {Checklist} from './Checklist';
import {T} from './T';
import { useEffect, useRef, useState } from 'react';
import { calculate } from './api';
import { AriMap, inputFromFeature, loadSiteData, type MapMode, type MapView, type SiteData } from './ariMap';
import type { GeometryResult, PlotInput } from './types';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const widths = [{ label: 'Phahonyothin Rd · assumed 30 m', value: 30 }, { label: 'Ari / Soi 7 · assumed 12 m', value: 12 }, { label: 'Narrow soi · assumed 4.5 m', value: 4.5 }];

export function Tool() {
  const root = useRef<HTMLDivElement>(null);
  const map = useRef<AriMap>();
  const data = useRef<SiteData>();
  const revision = useRef(0);
  const [input, setInput] = useState<PlotInput | null>(null);
  const [saved, setSaved] = useState('noble-around-ari');
  const [mode, setMode] = useState<MapMode>('normal');
  const [view, setView] = useState<MapView>(0);
  const [result, setResult] = useState<GeometryResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let disposed = false;
    loadSiteData().then(site => {
      if (disposed || !root.current) return;
      data.current = site;
      map.current = new AriMap(root.current, site, setInput);
      const first = inputFromFeature(site.plots.features.find(f => f.properties.id === 'noble-around-ari') || site.plots.features[0], site.zones);
      map.current.setInput(first, true);
      setInput(first);
      setLoading(false);
    }).catch(e => { if (!disposed) { setError(String(e?.message || e)); setLoading(false); } });
    return () => { disposed = true; map.current?.destroy(); map.current = undefined; };
  }, []);

  useEffect(() => {
    if (!input || mode === 'draw') { setWorking(false); return; }
    const n = ++revision.current;
    setWorking(true);
    const timer = window.setTimeout(() => calculate(input, n).then(next => {
      if (n !== revision.current) return;
      setResult(next); setError(''); setWorking(false); map.current?.setResult(next);
    }).catch(e => {
      if (n !== revision.current) return;
      setResult(null); setError(String(e?.message || e)); setWorking(false); map.current?.setResult(undefined);
    }), 70);
    return () => window.clearTimeout(timer);
  }, [input, mode]);

  function selectPlot(id: string) {
    const site = data.current;
    const feature = site?.plots.features.find(f => f.properties.id === id);
    if (!site || !feature) return;
    const next = inputFromFeature(feature, site.zones);
    ++revision.current;
    setSaved(id); setMode('normal'); setView(0); setResult(null); setError('');
    map.current?.setMode('normal'); map.current?.setView(0); map.current?.setResult(undefined);
    map.current?.setInput(next, true); setInput(next);
  }
  function update(patch: Partial<PlotInput>) {
    if (!input) return;
    const next = { ...input, ...patch };
    map.current?.updateInput(next); setInput(next);
  }
  function toggleDraw() {
    if (!input) return;
    if (mode === 'draw') {
      if (input.coordinates.length < 3) { setError('Add at least three corners before finishing the plot.'); return; }
      setMode('normal'); map.current?.setMode('normal'); setError(''); setInput({ ...input });
      return;
    }
    const next: PlotInput = { id: 'drawn', coordinates: [], roadEdges: [], roadWidthM: input.roadWidthM,
      largeUnitCount: input.largeUnitCount, sourceNote: 'User-drawn boundary and road width need survey.', zonePolygons: input.zonePolygons };
    ++revision.current;
    setSaved('drawn'); setMode('draw'); setView(0); setResult(null); setError(''); setWorking(false);
    map.current?.setMode('draw'); map.current?.setView(0); map.current?.setResult(undefined); map.current?.setInput(next);
    setInput(next);
  }
  function toggleEdges() {
    if (!input || mode === 'draw') return;
    const next = mode === 'edges' ? 'normal' : 'edges';
    setMode(next); map.current?.setMode(next);
  }
  function chooseView(next: MapView) { setView(next); map.current?.setView(next); }
  const plots = data.current?.plots.features || [];
  const counts = data.current?.buildings.features.reduce<Record<string, number>>((c, f) => {
    const key = String(f.properties.height_source); c[key] = (c[key] || 0) + 1; return c;
  }, {}) || {};
  const active = view > 0 ? result?.designs[view - 1] : undefined;
  const isSynthetic = plots.find(f => f.properties.id === saved)?.properties.source?.includes('synthetic');

  return <main id="main" className="tool"><aside className="panel"><h1><T en="Plot workspace"/></h1>
    <label><T en="Saved plot"/><select value={saved} onChange={e => selectPlot(e.target.value)} disabled={!plots.length}>
      {saved === 'drawn' && <option value="drawn">New drawn plot</option>}
      {plots.map(f => <option key={f.properties.id} value={f.properties.id}>{f.properties.label} · {f.properties.source?.includes('synthetic') ? 'test' : 'real'}</option>)}
    </select></label>
    <p className="context">{saved === 'drawn' ? 'User-drawn study site · boundary needs survey' : isSynthetic ? 'Synthetic geometry stress case · not a cadastral plot' : 'Real condo precedent · approximate mapped boundary'}</p>
    <div className="row"><button className="btn ghost" type="button" onClick={toggleDraw}>{mode === 'draw' ? 'Finish plot' : <T en="Draw plot"/>}</button>
      <button className={`btn ghost ${mode === 'edges' ? 'active' : ''}`} type="button" onClick={toggleEdges} disabled={mode === 'draw'}>{mode === 'edges' ? 'Done picking' : <T en="Pick road edges"/>}</button></div>
    <p className="mode-hint">{mode === 'draw' ? `${input?.coordinates.length || 0} corners placed. Click on the map to add corners, then finish.` : mode === 'edges' ? 'Click a plot boundary segment to toggle its road frontage role.' : 'Drag a plot vertex to edit it. Analysis updates as you move.'}</p>
    <label><T en="Road width assumption"/><select value={widths.some(x => x.value === input?.roadWidthM) ? input?.roadWidthM : 'custom'} onChange={e => e.target.value !== 'custom' && update({ roadWidthM: Number(e.target.value) })} disabled={!input}>
      {widths.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}<option value="custom" disabled>Custom width (edit below)</option>
    </select></label>
    <label><T en="Road width (m)"/><input type="number" min="0" max="80" step="0.5" value={input?.roadWidthM ?? 0} onChange={e => update({ roadWidthM: Number(e.target.value) })} disabled={!input}/></label>
    <label><T en="Condo units ≥ 60 m² (optional)"/><input type="number" min="0" value={input?.largeUnitCount ?? ''} onChange={e => update({ largeUnitCount: e.target.value === '' ? null : Number(e.target.value) })} disabled={!input}/></label>
    <p className="note"><T en="Select frontage by plot edge, not by road name. One assumed right-of-way width applies to all selected edges until survey."/></p>
    <p className="context">Ari zone ย.10-2 · FAR 8 · OSR 4% · geometry in EPSG:32647 metres.</p>
  </aside>
  <section className="stage"><div className="map-shell"><div id="map-root" className="map" ref={root} aria-label="3D Ari plot feasibility map"/>
    <div className="map-tools" role="group" aria-label="3D view">
      <button type="button" className={view === 0 ? 'active' : ''} onClick={() => chooseView(0)}><T en="Allowed volume"/></button>
      <button type="button" className={view === 1 ? 'active' : ''} onClick={() => chooseView(1)} disabled={!result?.designs[0]}><T en="Concept A"/></button>
      <button type="button" className={view === 2 ? 'active' : ''} onClick={() => chooseView(2)} disabled={!result?.designs[1]}><T en="Concept B"/></button>
      <button type="button" onClick={() => map.current?.fitPlot()} disabled={!input}><T en="Fit plot"/></button>
    </div>
    <div className="map-legend"><span><i className="swatch plot-swatch"/><T en="Plot"/></span><span><i className="swatch frontage-swatch"/><T en="Road edge"/></span><span><i className="swatch envelope-swatch"/><T en="Legal volume"/></span><span><i className="swatch official-swatch"/>ONEP height ({counts['onep-eia-height'] || 0})</span><span><i className="swatch tagged-swatch"/>OSM height ({counts['osm-height-tag'] || 0})</span><span><i className="swatch estimated-swatch"/>Estimated ({counts['estimated-from-osm-levels'] || 0})</span><span><i className="swatch unknown-swatch"/>Unknown · 9 m display only ({counts['unknown-9m-display-placeholder'] || 0})</span></div>
    <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
  </div>
  {loading && <p className="alert" role="status">Loading local Ari snapshots…</p>}
  {working && <p className="calc-status" role="status">Recomputing legal geometry…</p>}
  {error && <p className="alert" role="alert">{error}</p>}
  {result && <><div className="kpis"><div><b>{fmt(result.areaM2)} m²</b><T en="Plot area"/></div><div><b>{fmt(result.envelopeAreaM2)} m²</b><T en="Setback footprint"/></div><div><b>{(result.zoneFraction * 100).toFixed(1)}%</b><T en="Inside Ari zone"/></div><div><b>{result.roadEdges.length}</b><T en="Road-facing edges"/></div></div>
    <p className="explain"><T en="The 3D shell is the setback footprint cut by the road-height plane. FAR limits total floor area; OSR limits the open-space ratio. Neither is another roof plane."/></p>
    <details className="site-notes"><summary><T en="Site assumptions and source notes"/></summary>{result.issues.map((issue, i) => <p key={`${i}-${issue}`}>{issue}</p>)}</details>
    {!result.designs.length && <p className="alert">No viable concept produced. Check the selected road edges, road width, plot shape and zone coverage.</p>}
    <div className="designs">{result.designs.map((d, i) => <article key={d.name} className={view === i + 1 ? 'selected' : ''}>
      <button type="button" className="design-title" onClick={() => chooseView((i + 1) as MapView)}><h3>{d.name}</h3><span><T en="View in 3D"/></span></button>
      <p>{d.floorCount} floors + {d.basementCount} garage decks · {d.heightM.toFixed(1)} m · FAR {d.far.toFixed(2)} / 8</p>
      <p>{fmt(d.floorAreaM2)} m² counted GFA · OSR {d.osrPercent.toFixed(1)}% · ground open {d.openGroundPercent.toFixed(1)}%</p>
      <p>{d.parkingIndicative} estimated parking spaces / {d.parkingRequired} required.</p>
      <Checklist design={d} result={result}/>
    </article>)}</div>
    {active && <p className="context">3D view: {active.name}. Modelled checks {active.checks.some(c => c.status === 'fail') ? 'include failure' : 'have no failure'}; review items still need a professional.</p>}
  </>}
  </section></main>;
}
