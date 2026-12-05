// Read-only CDP performance probe against the currently open audit browser tab.
const cdpUrl=process.env.ARI_CDP_URL;
if(!cdpUrl)throw Error('ARI_CDP_URL is required');
const tabs = await (await fetch(`http://127.0.0.1:${new URL(cdpUrl).port}/json/list`)).json();
const page = tabs.find(t => t.type === 'page' && t.url.endsWith('/tool'));
if (!page) throw Error('Audit page not open');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (!m.id) return; const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); };
function cdp(method, params = {}) { return new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params })); }); }
async function evalJs(expression) { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.text); return r.result.value; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hardware = await evalJs(`({userAgent:navigator.userAgent, cores:navigator.hardwareConcurrency, renderer:(()=>{let c=document.querySelector('.maplibregl-canvas');let g=c?.getContext('webgl2')||c?.getContext('webgl');let x=g?.getExtension('WEBGL_debug_renderer_info');return x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'unknown'})()})`);
const cpuRate=Number(process.env.ARI_CPU_RATE||4);
await cdp('Emulation.setCPUThrottlingRate', { rate: cpuRate });
try {
  await evalJs(`(()=>{window.__auditPerf={frames:[],released:0,changed:0,last:document.querySelector('.kpis')?.innerText};const a=window.__auditPerf;const go=t=>{a.frames.push(t);if(a.frames.length<1200)requestAnimationFrame(go)};requestAnimationFrame(go);new MutationObserver(()=>{if(a.released&&!a.changed&&document.querySelector('.kpis')?.innerText!==a.last)a.changed=performance.now()}).observe(document.querySelector('.kpis'),{subtree:true,childList:true,characterData:true});return true})()`);
  const box = await evalJs(`(()=>{let b=document.querySelector('.plot-handle').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  const start = Date.now();
  await cdp('Input.dispatchMouseEvent', { type:'mouseMoved', x:box.x, y:box.y });
  await cdp('Input.dispatchMouseEvent', { type:'mousePressed', x:box.x, y:box.y, button:'left', buttons:1, clickCount:1 });
  for (let i=1;i<=30;i++) { await cdp('Input.dispatchMouseEvent', { type:'mouseMoved', x:box.x+i*1.3, y:box.y+i*.6, button:'left', buttons:1 }); await sleep(17); }
  await cdp('Input.dispatchMouseEvent', { type:'mouseReleased', x:box.x+39, y:box.y+18, button:'left', buttons:0, clickCount:1 });
  await evalJs('window.__auditPerf.released=performance.now()');
  await sleep(1500);
  const result = await evalJs(`(()=>{const a=window.__auditPerf;const f=a.frames.filter(t=>t>=a.released-${Date.now()-start}&&t<=a.released);const gaps=f.slice(1).map((x,i)=>x-f[i]);return {frameCount:f.length,seconds:(f.at(-1)-f[0])/1000,fps:(f.length-1)/((f.at(-1)-f[0])/1000),medianGapMs:gaps.sort((a,b)=>a-b)[Math.floor(gaps.length/2)],maxGapMs:Math.max(...gaps),endToNumbersMs:a.changed?a.changed-a.released:null,nowKpis:document.querySelector('.kpis')?.innerText,error:document.querySelector('.alert')?.innerText}})()`);
  console.log(JSON.stringify({ hardware, cpuRate, result }));
} finally { await cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); ws.close(); }
