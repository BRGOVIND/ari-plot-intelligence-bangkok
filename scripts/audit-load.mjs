// Cold local tool load under the same DevTools slow-3G profile before and after chunking.
const port = process.argv[2];
if (!/^\d+$/.test(port || '')) throw Error('Pass agent-browser CDP port');
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = pages.find(p => p.type === 'page' && p.url.includes('127.0.0.1:4173/tool'));
if (!page) throw Error('Local /tool audit page is not open');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
ws.onmessage = event => {
  const message = JSON.parse(event.data);
  const waiter = pending.get(message.id);
  if (!waiter) return;
  pending.delete(message.id);
  message.error ? waiter.reject(Error(message.error.message)) : waiter.resolve(message.result);
};
function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, {resolve, reject});
    ws.send(JSON.stringify({id, method, params}));
  });
}
async function inspect() {
  const reply = await call('Runtime.evaluate', {expression: `({
    age: performance.now(),
    ready: !!document.querySelector('.kpis') && document.querySelectorAll('.designs article').length >= 2,
    map: !!document.querySelector('.maplibregl-canvas'),
    shell: !!document.querySelector('.panel'),
    rules: !!document.querySelector('.rules-panel'),
    mapLoading: !!document.querySelector('.map-loading'),
    fontsReady: document.fonts.status === 'loaded',
    error: document.querySelector('.alert[role=alert]')?.textContent || null,
    paints: performance.getEntriesByType('paint').map(x => ({name:x.name,ms:x.startTime})),
    resources: [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].map(x => ({
      name: new URL(x.name).pathname, transferBytes: x.transferSize, encodedBodyBytes: x.encodedBodySize,
      decodedBodyBytes: x.decodedBodySize, durationMs: Math.round(x.duration)
    }))
  })`, returnByValue: true});
  return reply.result.value;
}
await call('Network.enable');
await call('Page.enable');
await call('Network.setCacheDisabled', {cacheDisabled: true});
await call('Network.clearBrowserCache');
await call('Network.emulateNetworkConditions', {offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000, connectionType: 'cellular3g'});
try {
  await call('Page.reload', {ignoreCache: true});
  const start = Date.now();
  let state,readyMs,shellMs=null,rulesMs=null,mapLoadingMs=null;
  while (Date.now() - start < 90000) {
    try {
      state = await inspect();
      if(state.shell&&shellMs===null)shellMs=Math.round(state.age);
      if(state.rules&&rulesMs===null)rulesMs=Math.round(state.age);
      if(state.mapLoading&&mapLoadingMs===null)mapLoadingMs=Math.round(state.age);
      if (state.error) throw Error(state.error);
      if (state.ready && state.map) { readyMs=Math.round(state.age); break; }
    } catch (error) { if (state?.error) throw error; /* navigation changes the JS context */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!state?.ready) throw Error('Tool not ready within 90 s on slow 3G');
  for(let i=0;i<20&&!state.fontsReady;i++){await new Promise(resolve=>setTimeout(resolve,500));state=await inspect();}
  const category = name => name.includes('/data/') ? 'data' : /\.(woff2?|ttf)$/.test(name) ? 'fonts' :
    /\.(png|jpe?g|webp|svg|gif|avif)$/.test(name) ? 'images' : /\.css$/.test(name) ? 'css' : /\.js$/.test(name) ? 'js' : 'document/other';
  const totals = {};
  for (const resource of state.resources) totals[category(resource.name)] = (totals[category(resource.name)] || 0) + resource.transferBytes;
  console.log(JSON.stringify({profile:'400 ms RTT, 50,000 B/s down/up, cold cache',shellMs,rulesMs,mapLoadingMs,readyMs,capturedMs:Math.round(state.age),fontsReady:state.fontsReady,paints:state.paints,totals,resources:state.resources}));
} finally {
  await call('Network.emulateNetworkConditions', {offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  await call('Network.setCacheDisabled', {cacheDisabled: false});
  ws.close();
}
