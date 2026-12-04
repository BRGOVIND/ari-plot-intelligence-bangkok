import {useEffect,lazy,Suspense} from 'react'
import {Link,usePath} from './router'
import {Home} from './Home'
import {loadTool,loadLegal} from './pages'
const Tool=lazy(loadTool),Legal=lazy(loadLegal)
const GH='https://github.com/BRGOVIND'
function NotFound(){return <main className="nf"><div className="nf-n" aria-hidden>404</div>
 <h1>This plot is off the map.</h1><p className="th">ไม่พบหน้านี้</p>
 <p>The page you asked for doesn’t exist or has moved.</p><Link to="/" className="btn">Back to the start</Link></main>}
export function App(){
 const p=usePath()
 useEffect(()=>{let t=0;const bar=document.querySelector<HTMLElement>('.bar'),hv=document.querySelector<HTMLElement>('.hero-v')
  const f=()=>{t=0;const h=document.documentElement,m=h.scrollHeight-innerHeight
   if(bar)bar.style.transform=`scaleX(${m>0?scrollY/m:0})`
   if(hv&&scrollY<innerHeight*1.2)hv.style.transform=`translate3d(0,${scrollY*.2}px,0) scale(1.12)`}
  const s=()=>{t=t||requestAnimationFrame(f)};addEventListener('scroll',s,{passive:true});addEventListener('resize',s);f();return()=>{removeEventListener('scroll',s);removeEventListener('resize',s);cancelAnimationFrame(t)}},[p])
 useEffect(()=>{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15})
  document.querySelectorAll('[data-r]').forEach(n=>io.observe(n));return()=>io.disconnect()},[p])
 const page=p==='/'?<Home/>:p==='/tool'?<Tool/>:p==='/legal'?<Legal/>:<NotFound/>
 return <><a className="skip" href="#main">Skip to content</a><div className="bar" aria-hidden/>
 <header className="nav"><Link to="/" className="logo"><svg width="26" height="26" viewBox="0 0 32 32"><path d="M6 26 16 6l10 20h-5l-5-10-5 10z" fill="currentColor"/></svg>Ari<span>Plot Intelligence</span></Link>
  <nav aria-label="Main"><Link to="/tool" onIntent={loadTool}>Tool</Link><a href="/#about">About</a><Link to="/legal" onIntent={loadLegal}>Legal</Link></nav></header>
 <Suspense fallback={<div className="load" role="status" aria-label="Loading"/>}>{page}</Suspense>
 <footer className="foot"><div><b>Ari Plot Intelligence</b><p>A General Machines assignment build by BRGOVIND. Not affiliated with General Machines, Silicon Bricks or the Bangkok Metropolitan Administration.</p></div>
  <div><Link to="/legal">Privacy, terms and sources</Link><a href={GH} target="_blank" rel="noopener noreferrer">github.com/BRGOVIND</a></div></footer></>}
