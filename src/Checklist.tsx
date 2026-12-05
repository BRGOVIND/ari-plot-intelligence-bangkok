import type {Check,Design,GeometryResult} from './types';
const research='https://github.com/BRGOVIND/ari-plot-intelligence-bangkok/blob/main/RESEARCH.md';
// Presentation references from CONTRACT.md; no checks or thresholds are recalculated here.
const clauses:Record<string,string>={
 'Zone ย.10-2':'Plan §17','Boundary clearances':'MR50 clause 7 (amending MR33 clause 4)','Road height plane':'BMA §49',
 'Lower-building clearances (UNVERIFIED)':'BMA §§50, 52(6), 53–55',
 'BMA roadside line (UNVERIFIED)':'BMA §53 / §52(6)',
 'Base FAR ≤ 8':'Plan §17','Zoning OSR ≥ 4%':'Plan §§4,17','Residential ground open ≥ 30%':'BMA §52(1)',
 'Road width + 12 m frontage':'MR50 clause 5 (amending MR33 clause 2)','Garage count':'BMA §§83–85','Permeable ground':'Plan §17',
 'Lower-building road access':'BMA §§88, 90',
 'EIA threshold':'EIA Annex 4, row 31','Permits and source gaps':'Source notes',
};
export function Checklist({design:d,result:r}:{design:Design;result:GeometryResult}){
 const values:Record<string,[string,string]>={
  'Zone ย.10-2':[(r.zoneFraction*100).toFixed(1)+'%','>99.9%'],
  'Base FAR ≤ 8':[d.far.toFixed(2),'≤8'],
  'Zoning OSR ≥ 4%':[d.osrPercent.toFixed(1)+'%','≥4%'],
  'Residential ground open ≥ 30%':[d.openGroundPercent.toFixed(1)+'%','≥30%'],
  'Garage count':[String(d.parkingIndicative),String(d.parkingRequired)+' min'],
  'Road height plane':[d.heightM.toFixed(1)+' m','Not supplied'],
  'Road width + 12 m frontage':[r.roadWidthM+' m ROW','Not supplied'],
  'BMA roadside line (UNVERIFIED)':[d.roadside.frontageM.toFixed(1)+' m','>'+d.roadside.requiredM.toFixed(1)+' m'],
 };
 const actions:Record<string,string>={
  'Garage count':'Confirm unit sizes and draw a parking layout.',
  'Permeable ground':'Provide a planting and permeable-area plan.',
  'EIA threshold':'Confirm the unit total and usable floor area.',
  'Permits and source gaps':'Resolve the survey and permit items below.',
  'BMA roadside line (UNVERIFIED)':'Survey the public road line and confirm the frontage interpretation.',
 };
 const row=(c:Check)=><div className={'check-row '+c.status} key={c.label}>
  <span className="check-mark" aria-label={c.status}>{c.status==='pass'?'✓':c.status==='fail'?'×':'!'}</span>
  <div className="check-name">{c.label}<a href={research} target="_blank" rel="noreferrer" title="Reference from research notes">{clauses[c.label]||'Source notes'}</a></div>
  <div className="check-values"><span>{values[c.label]?.[0]||'Not supplied'}</span><span>{values[c.label]?.[1]||'—'}</span></div>
  {c.status!=='pass'&&<p className="check-action">{actions[c.label]||(c.status==='fail'?'Revise the proposal or verify the site input.':'Confirm this item with the relevant authority.')}</p>}
 </div>;
 const failed=d.checks.filter(c=>c.status==='fail'),review=d.checks.filter(c=>c.status==='review'),passed=d.checks.filter(c=>c.status==='pass');
 return <div className="checklist"><div className="check-columns"><span>Rule</span><span>Actual / limit</span></div>
  {!!failed.length&&<section><h4>{failed.length} failed</h4>{failed.map(row)}</section>}
  {!!review.length&&<section><h4>{review.length} need review</h4>{review.map(row)}</section>}
  <details className="passed"><summary>{passed.length} checks passed</summary>{passed.map(row)}</details>
  <details className="source-details"><summary>Assumptions and original engine details</summary>
   <p>Road widths and plot boundaries need survey. Parking counts are estimates. FAR accounting, access, planting and permits need professional review. Missing numeric fields are not inferred from prose.</p>
   {d.checks.map(c=><p key={c.label}><strong>{c.label}: </strong>{c.detail}</p>)}
  </details>
 </div>;
}

