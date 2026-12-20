import {createContext,useContext,useEffect,useRef} from 'react';
import {translations, glyphs} from './translations';

export type HomeLanguage='intro'|'en'|'th';
export const RollLanguage=createContext<HomeLanguage|null>(null);
const holdMs=550, flipMs=150, maxWaveMs=850;
type Job={el:HTMLElement;en:string;th:string;start:number;delay:number;slots?:HTMLElement[];letters?:string[];source?:string[]};
const waiting=new Map<Element,Job>(), running=new Set<Job>();
let frame=0;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function tick(now:number){
  for(const job of running){
    if(reduced()){job.el.textContent=job.en;job.el.lang='en';running.delete(job);continue;}
    const age=now-job.start-holdMs;
    if(age<0)continue;
    const stagger=Math.min(25,maxWaveMs/Math.max(1,job.en.length));
    if(age>=job.en.length*stagger+flipMs){
      // Restore browser text shaping, line wrapping and kerning after the flip.
      job.el.textContent=job.en;job.el.lang='en';running.delete(job);continue;
    }
    if(!job.slots){
      job.letters=Array.from(job.en);
      job.source=Array.from(new Intl.Segmenter('th',{granularity:'grapheme'}).segment(job.th),part=>part.segment);
      const measure=job.el.parentElement?.querySelector<HTMLElement>('.roll-measure:not([lang])');
      const text=measure?.firstChild,origin=job.el.getBoundingClientRect(),range=document.createRange();
      let offset=0;
      job.slots=job.letters.map(letter=>{
        const span=document.createElement('span');span.className='roll-letter';span.textContent=letter;
        if(text){range.setStart(text,offset);offset+=letter.length;range.setEnd(text,offset);
          const box=range.getBoundingClientRect();
          span.style.left=`${box.left-origin.left}px`;span.style.top=`${box.top-origin.top}px`;
          span.style.width=`${Math.max(1,box.width)}px`;span.style.lineHeight=`${box.height}px`;}
        return span;
      });
      job.el.lang='en';
      job.el.replaceChildren(...job.slots);
    }
    job.slots.forEach((slot,i)=>{
      const t=age-i*stagger;
      const lang=t<0?'th':'en';
      if(slot.lang!==lang)slot.lang=lang;
      const text=t<0?(job.source![i]||' '):t<flipMs?glyphs[(i+Math.floor(t/35))%glyphs.length]:job.letters![i];
      if(slot.textContent!==text)slot.textContent=text;
      const transform=t>=0&&t<flipMs?'rotateX('+Math.sin(t/flipMs*Math.PI)*75+'deg)':'none';
      if(slot.style.transform!==transform)slot.style.transform=transform;
    });
  }
  frame=running.size?requestAnimationFrame(tick):0;
}
const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
    const job=waiting.get(entry.target);if(!job)continue;
    observer.unobserve(entry.target);waiting.delete(entry.target);
    job.start=performance.now()+job.delay;running.add(job);if(!frame)frame=requestAnimationFrame(tick);
  }
},{threshold:0.1});

export function T({en,delay=0}:{en:string;delay?:number}){
  const language=useContext(RollLanguage);
  const ref=useRef<HTMLSpanElement>(null), th=translations[en]?.th || en;
  const animate=language==='intro'&&!reduced()&&th!==en;
  const showThai=animate||language==='th';
  useEffect(()=>{
    const el=ref.current;if(!animate||!el)return;
    const job:Job={el,en,th,start:0,delay};waiting.set(el,job);observer.observe(el);
    return()=>{observer.unobserve(el);waiting.delete(el);running.delete(job);};
  },[en,th,delay,animate]);
  if(!language)return en;
  return <span className="roll-text" data-english={en} onCopy={e=>{e.preventDefault();e.clipboardData.setData('text/plain',en);}}>
    <span className="sr-only">{en}</span>
    <span className="roll-measure" aria-hidden="true">{en}</span>
    <span className="roll-measure" aria-hidden="true" lang="th">{th}</span>
    <span key={language} ref={ref} className="roll-visible" aria-hidden="true" lang={showThai?'th':'en'}>{showThai?th:en}</span>
  </span>;
}
