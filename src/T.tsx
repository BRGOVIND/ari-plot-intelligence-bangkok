import {createContext,useContext,useEffect,useRef} from 'react';
import {translations, glyphs} from './translations';

export const RollEnabled=createContext(false);
type Job={el:HTMLElement;en:string;th:string;start:number;delay:number;markPlayed:()=>void;slots?:HTMLElement[];letters?:string[];source?:string[]};
const waiting=new Map<Element,Job>(), running=new Set<Job>();
let frame=0;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function tick(now:number){
  for(const job of running){
    if(reduced()){job.el.textContent=job.en;job.el.lang='en';running.delete(job);continue;}
    const age=now-job.start-1000;
    if(age<0)continue;
    if(!job.slots){
      job.letters=Array.from(job.en);
      job.source=Array.from(new Intl.Segmenter('th',{granularity:'grapheme'}).segment(job.th),part=>part.segment);
      const measure=job.el.parentElement?.querySelector<HTMLElement>('.roll-measure:not([lang])');
      const text=measure?.firstChild,origin=job.el.getBoundingClientRect(),range=document.createRange();
      let offset=0;
      job.el.replaceChildren();
      job.slots=job.letters.map(letter=>{
        const span=document.createElement('span');span.className='roll-letter';span.textContent=letter;
        if(text){range.setStart(text,offset);offset+=letter.length;range.setEnd(text,offset);
          const box=range.getBoundingClientRect();
          span.style.left=`${box.left-origin.left}px`;span.style.top=`${box.top-origin.top}px`;
          span.style.width=`${Math.max(1,box.width)}px`;span.style.height=`${box.height}px`;}
        job.el.append(span);return span;
      });
    }
    job.slots.forEach((slot,i)=>{
      const t=age-i*30;
      const text=t<0?(job.source![i]||' '):t<180?glyphs[(i+Math.floor(t/35))%glyphs.length]:job.letters![i];
      if(slot.textContent!==text)slot.textContent=text;
      const transform=t>=0&&t<180?'rotateX('+Math.sin(t/180*Math.PI)*75+'deg)':'none';
      if(slot.style.transform!==transform)slot.style.transform=transform;
    });
    if(age>job.slots.length*30+180){job.slots.forEach((slot,i)=>{slot.textContent=job.letters![i];slot.lang='en';});
      job.el.lang='en';running.delete(job);}
  }
  frame=running.size?requestAnimationFrame(tick):0;
}
const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
    const job=waiting.get(entry.target);if(!job)continue;
    observer.unobserve(entry.target);waiting.delete(entry.target);job.markPlayed();
    job.start=performance.now()+job.delay;running.add(job);if(!frame)frame=requestAnimationFrame(tick);
  }
},{threshold:0.1});

export function T({en,delay=0}:{en:string;delay?:number}){
  const enabled=useContext(RollEnabled);
  const ref=useRef<HTMLSpanElement>(null), th=translations[en]?.th || en;
  const played=useRef(false), skip=reduced()||th===en;
  useEffect(()=>{
    const el=ref.current;if(!enabled||!el)return;
    if(skip){el.textContent=en;el.lang='en';return;}
    if(played.current)return;
    const job:Job={el,en,th,start:0,delay,markPlayed:()=>{played.current=true}};waiting.set(el,job);observer.observe(el);
    return()=>{observer.unobserve(el);waiting.delete(el);running.delete(job);};
  },[en,th,delay,enabled]);
  if(!enabled)return en;
  return <span className="roll-text" data-english={en} onCopy={e=>{e.preventDefault();e.clipboardData.setData('text/plain',en);}}>
    <span className="sr-only">{en}</span>
    <span className="roll-measure" aria-hidden="true">{en}</span>
    <span className="roll-measure" aria-hidden="true" lang="th">{th}</span>
    <span ref={ref} className="roll-visible" aria-hidden="true" lang={skip?'en':'th'}>{skip?en:th}</span>
  </span>;
}
