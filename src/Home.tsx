import {T} from './T';
import {Fragment,useEffect,useRef,useState,type CSSProperties}from 'react'
import {Link}from './router'
import {loadTool}from './pages'
const GH='https://github.com/BRGOVIND'
const words=['What','can','this','plot','become?']
function Vid({n,cls}:{n:number;cls?:string}){const r=useRef<HTMLVideoElement>(null),visible=useRef(false),[near,setNear]=useState(false)
 const allowed=!matchMedia('(prefers-reduced-motion: reduce)').matches&&!(navigator as Navigator & {connection?:{saveData?:boolean}}).connection?.saveData
 useEffect(()=>{const v=r.current!;if(!allowed){v.pause();return}
  const load=new IntersectionObserver(([e])=>{if(e.isIntersecting){setNear(true);load.disconnect()}},{rootMargin:n===1?'0px':'500px'});
  const play=new IntersectionObserver(([e])=>{visible.current=e.isIntersecting;if(e.isIntersecting&&v.src)v.play().catch(()=>{});else v.pause()},{threshold:.1});
  load.observe(v);play.observe(v);return()=>{load.disconnect();play.disconnect();v.pause()}
 },[allowed,n]);
 useEffect(()=>{if(near&&allowed&&visible.current)r.current?.play().catch(()=>{})},[near,allowed]);
 return <video ref={r} width={1280} height={720} aria-hidden="true" tabIndex={-1} className={cls} muted loop playsInline preload={near&&allowed?'metadata':'none'} poster={n===1||!allowed||near?`/media/clip${n}.jpg`:undefined} src={near&&allowed?`/media/clip${n}-720.mp4`:undefined}/>}
function Count({to,suffix=''}:{to:number;suffix?:string}){const r=useRef<HTMLSpanElement>(null)
 useEffect(()=>{const el=r.current!;const io=new IntersectionObserver(([e])=>{if(!e.isIntersecting)return;io.disconnect();const t0=performance.now()
  const f=(t:number)=>{const k=Math.min(1,(t-t0)/1400);el.textContent=Math.round(to*(1-Math.pow(1-k,3))).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')+suffix;if(k<1)requestAnimationFrame(f)};requestAnimationFrame(f)});io.observe(el);return()=>io.disconnect()},[to,suffix])
 return <span ref={r}>0{suffix}</span>}
const d=(i:number)=>({'--d':`${i*90}ms`}) as CSSProperties
export function Home(){return <main id="main">
 <section className="hero"><Vid n={1} cls="hero-v"/><div className="hero-shade"/>
  <div className="hero-in">
   <h1>{words.map((w,i)=><Fragment key={w}><span className="w"><i style={d(i)} className={i===4?'g':''}><T en={w} delay={words.slice(0,i).join(" ").length*30}/></i></span>{' '}</Fragment>)}</h1>
   <p className="lede"><T en="Draw a plot. Get the planning rules, the volume you’re allowed to fill and two condo concepts, live in 3D."/></p>
   <div className="cta"><Link to="/tool" className="btn" onIntent={loadTool}><T en="Open the tool"/></Link><a href="#how" className="btn ghost"><T en="How it works"/></a></div></div>
  <div className="scrollcue" aria-hidden><i/></div></section>
 <section className="quote"><p className="big"><T en="Good work takes time."/></p>
  <p className="tr"><T en="Slowly, slowly, you get a fine knife. Good work takes the time to measure first."/></p></section>
 <div className="marq" aria-hidden><div>{Array.from({length:2}).map((_,k)=><span key={k}>FAR 8 · OSR 4% · 6 m clearance · 2× road rule · 23 m high-rise · 10,000 m² · EIA 80 units · ย.10-2 · </span>)}</div></div>
 <section id="how" className="sec"><h2 data-r><T en="Four rules shape the building. You see each one move."/></h2>
  <div className="steps">{[['Draw the plot','Any shape, on the real streets and buildings of Ari. Drag a corner and everything follows.'],
  ['Pick the road','The road you face sets the height limit: twice the distance to the far side.'],
  ['See the envelope','Setbacks cut the footprint. The road slope cuts the roof. FAR and open space set the floor-area budget.'],
  ['Compare concepts','Two concepts, each with a pass, fail or needs-review checklist.']].map(([t,s],i)=>
  <article data-r key={t} style={d(i)}><b><T en={t}/></b><p><T en={s}/></p></article>)}</div></section>
 <section className="split"><div className="ph" data-r><img src="/media/neon.jpg" width={1600} height={1066} alt="A Bangkok street at night lit by neon signs" loading="lazy" decoding="async"/></div>
  <div data-r><h2><T en="Rules written in Thai, made readable."/></h2><p><T en="Every number traces to a clause in the Bangkok plan, the building control ordinance or a ministerial regulation. Where a clause is unclear, the tool says so instead of guessing."/></p>
  <p className="note"><T en="Estimated building heights are drawn differently from source-documented ones. You always know which is which."/></p></div></section>
 <section className="stats"><div><b><Count to={4842} suffix=" m²"/></b><span><T en="Noble Around Ari plot, mapped"/></span></div><div><b><Count to={8}/></b><span><T en="Base FAR in the zone"/></span></div><div><b><Count to={390}/></b><span><T en="Surrounding buildings, frozen offline"/></span></div><div><b><Count to={100} suffix=" ms"/></b><span><T en="Target for a live recompute"/></span></div></section>
 <section className="reel"><Vid n={2} cls="reel-v"/><div className="reel-t" data-r><h2><T en="Built to be pulled apart."/></h2><p><T en="Concave plots, slivers, corner lots and zone borders. Each one has a saved test."/></p><Link to="/tool" className="btn" onIntent={loadTool}><T en="Try a hard plot"/></Link></div></section>
 <section className="split rev"><div data-r><h2><T en="Bangkok keeps growing upward."/></h2><p><T en="Before an architect is paid, a developer needs to know how big, how tall and what it might look like. This answers that in seconds."/></p></div><div className="ph tall" data-r><img src="/media/skyline.jpg" width={1600} height={2134} alt="Aerial view of the Bangkok skyline with towers and the river" loading="lazy" decoding="async"/></div></section>
 <section id="about" className="about"><div data-r><h2><T en="About"/></h2>
  <h3><T en="General Machines"/></h3><p><T en="General Machines is an applied AI research lab building open datasets, evals and small models for AI agents, for frontier labs and applied teams. Its first release, CartTrace-100k, holds 101,416 journeys of an AI shopping agent through checkout and payment. It works with Silicon Bricks, which makes real estate software from plot to building."/></p></div>
  <div data-r><h3><T en="This build"/></h3><p><T en="Made for the General Machines Founding Team Engineer assignment: a Bangkok plot feasibility tool for one zone, ย.10-2 in Ari."/></p>
  <h3><T en="BRGOVIND"/></h3><p><T en="Engineer and builder. Code, research notes and decisions are public."/></p><a className="btn ghost" href={GH} target="_blank" rel="noopener noreferrer">github.com/BRGOVIND</a></div></section></main>}
