import {RollLanguage,T,type HomeLanguage} from './T';
import {thaiLabel} from './translations';
import {useEffect,useState,lazy,Suspense} from 'react'
import {Link,usePath} from './router'
import {Home} from './Home'
import {loadTool,loadLegal} from './pages'
const Tool=lazy(loadTool),Legal=lazy(loadLegal)
const GH='https://github.com/BRGOVIND'
type Theme='dark'|'light'
function initialTheme():Theme{
 try{const saved=localStorage.getItem('ari-theme');if(saved==='dark'||saved==='light')return saved}catch{/* Storage can be unavailable. */}
 return matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'
}
function ToolLoading(){return <main className="tool tool-preload"><aside className="panel"><h1>Plot workspace</h1><p>Pick or draw a plot</p><p>Road width assumption</p></aside><section className="stage"><div className="map-shell"><div className="map map-loading-shell" role="status">Loading 3D map and local site data…</div></div></section></main>}
function NotFound(){return <main className="nf"><div className="nf-n" aria-hidden>404</div>
 <h1><T en="This plot is off the map."/></h1>
 <p><T en="The page you asked for doesn’t exist or has moved."/></p><Link to="/" className="btn"><T en="Back to the start"/></Link></main>}
export function App(){
 const [theme,setTheme]=useState<Theme>(initialTheme)
 const [language,setLanguage]=useState<HomeLanguage>('intro')
 const nextTheme=theme==='dark'?'light':'dark'
 useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('ari-theme',theme)}catch{/* Keep the current choice for this visit. */}},[theme])
 useEffect(()=>{const copy=(event:ClipboardEvent)=>{
  const selection=getSelection();if(!selection?.rangeCount)return;
  const fragment=selection.getRangeAt(0).cloneContents();
  if(!fragment.querySelector('.roll-text'))return;
  fragment.querySelectorAll<HTMLElement>('.roll-text').forEach(el=>el.replaceWith(document.createTextNode(el.dataset.english||'')));
  event.preventDefault();event.clipboardData?.setData('text/plain',fragment.textContent||'');
 };document.addEventListener('copy',copy);return()=>document.removeEventListener('copy',copy)},[])
 const p=usePath()
 useEffect(()=>{let t=0;const bar=document.querySelector<HTMLElement>('.bar'),hv=document.querySelector<HTMLElement>('.hero-v')
  const f=()=>{t=0;const h=document.documentElement,m=h.scrollHeight-innerHeight
   if(bar)bar.style.transform=`scaleX(${m>0?scrollY/m:0})`
   if(hv&&scrollY<innerHeight*1.2)hv.style.transform=`translate3d(0,${scrollY*.2}px,0) scale(1.12)`}
  const s=()=>{t=t||requestAnimationFrame(f)};addEventListener('scroll',s,{passive:true});addEventListener('resize',s);f();return()=>{removeEventListener('scroll',s);removeEventListener('resize',s);cancelAnimationFrame(t)}},[p])
 useEffect(()=>{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.15})
  document.querySelectorAll('[data-r]').forEach(n=>io.observe(n));return()=>io.disconnect()},[p])
 const page=p==='/'?<Home/>:p==='/tool'?<Tool/>:p==='/legal'?<Legal/>:<NotFound/>
 return <RollLanguage.Provider value={p==='/'?language:null}><a className="skip" href="#main"><T en="Skip to content"/></a><div className="bar" aria-hidden/>
 <header className="nav"><Link to="/" className="logo"><svg width="26" height="26" viewBox="0 0 32 32"><path d="M6 26 16 6l10 20h-5l-5-10-5 10z" fill="currentColor"/></svg>Ari<span><T en="Plot Intelligence"/></span></Link>
  <nav aria-label="Main"><Link to="/tool" onIntent={loadTool}><T en="Tool"/></Link><a href="/#about"><T en="About"/></a><Link to="/legal" onIntent={loadLegal}><T en="Legal"/></Link>
    {p==='/'&&<button type="button" className="language-switch" onClick={()=>setLanguage(language==='th'?'en':'th')}
      aria-label={language==='th'?'Show homepage in English':'Show homepage in Thai'}>{language==='th'?'EN':<span lang="th">{thaiLabel}</span>}</button>}
    <button type="button" className="theme-switch" onClick={()=>setTheme(nextTheme)} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {theme==='dark'?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/></>:<path d="M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10Z"/>}
      </svg><span className="theme-switch-label">{theme==='dark'?'Light':'Dark'}</span>
    </button></nav></header>
 <Suspense fallback={p==='/tool'?<ToolLoading/>:<div className="load" role="status" aria-label="Loading"/>}>{page}
 <footer className="foot"><div><b><T en="Ari Plot Intelligence"/></b><p><T en="A General Machines assignment build by BRGOVIND. Not affiliated with General Machines, Silicon Bricks or the Bangkok Metropolitan Administration."/></p></div>
  <div><a href="/tool#known-limits"><T en="Known limits"/></a><Link to="/legal"><T en="Privacy, terms and sources"/></Link><a href={GH} target="_blank" rel="noopener noreferrer">github.com/BRGOVIND</a></div></footer></Suspense></RollLanguage.Provider>}
