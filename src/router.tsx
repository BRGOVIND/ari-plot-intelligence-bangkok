import {useEffect,useState,type ReactNode,type MouseEvent} from 'react'
const path=()=>location.pathname.replace(/\/+$/,'')||'/'
export const usePath=()=>{const[p,s]=useState(path);useEffect(()=>{const f=()=>s(path());addEventListener('popstate',f);return()=>removeEventListener('popstate',f)},[]);return p}
export function go(to:string){history.pushState({},'',to);dispatchEvent(new PopStateEvent('popstate'));scrollTo(0,0)}
export function Link({to,children,className,onIntent}:{to:string;children:ReactNode;className?:string;onIntent?:()=>void}){
 return <a href={to} className={className} onMouseEnter={onIntent} onFocus={onIntent} onTouchStart={onIntent} onClick={(e:MouseEvent)=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();go(to)}}>{children}</a>}
