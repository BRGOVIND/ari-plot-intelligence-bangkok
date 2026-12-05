// Read-only slow-network reload of the open audit page; restores CDP conditions.
const cdpUrl=process.env.ARI_CDP_URL;
if(!cdpUrl)throw Error('ARI_CDP_URL is required');
const tabs=await(await fetch(`http://127.0.0.1:${new URL(cdpUrl).port}/json/list`)).json();
const page=tabs.find(t=>t.type==='page'&&t.url.endsWith('/tool'));
if(!page)throw Error('Audit page not open');
const ws=new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
let id=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(!m.id)return;const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.no(Error(m.error.message)):p.ok(m.result)};
function cdp(method,params={}){return new Promise((ok,no)=>{const n=++id;pending.set(n,{ok,no});ws.send(JSON.stringify({id:n,method,params}))})}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await cdp('Network.enable');
await cdp('Network.setCacheDisabled',{cacheDisabled:true});
await cdp('Network.emulateNetworkConditions',{offline:false,latency:400,downloadThroughput:50000,uploadThroughput:20000});
try{
 const started=Date.now();await cdp('Page.reload',{ignoreCache:true});let visible=false,last='';
 while(Date.now()-started<30000){await sleep(300);try{const r=await cdp('Runtime.evaluate',{expression:"JSON.stringify({ready:!!document.querySelector('.kpis'),alert:document.querySelector('.alert')?.innerText||'',url:location.href})",returnByValue:true});last=r.result.value||'';const v=JSON.parse(last);if(v.ready){visible=true;break}}catch{}}
 console.log(JSON.stringify({ready:visible,elapsedMs:Date.now()-started,state:last}));
}finally{await cdp('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await cdp('Network.setCacheDisabled',{cacheDisabled:false});ws.close()}
