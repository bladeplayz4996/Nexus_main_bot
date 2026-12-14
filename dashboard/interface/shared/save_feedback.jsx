import React,{useEffect,useLayoutEffect,useState,useRef} from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
export function warnUnsaved(){
 const targets=[...document.querySelectorAll('.nx-save-dock .nx-floating-save,.nx-panel-editor-heading .nx-panel-toolbar')];
 for(const el of targets){el.classList.remove('nx-save-shake');void el.offsetWidth;el.classList.add('nx-save-shake');el.scrollIntoView?.({block:'nearest',behavior:'smooth'});}
 if(!targets.length){const fallback=document.querySelector('.nx-access-actions,.nx-owner-save-card,.design-collection-editor,.savebar');if(fallback){fallback.classList.remove('nx-save-shake');void fallback.offsetWidth;fallback.classList.add('nx-save-shake');fallback.scrollIntoView({block:'nearest',behavior:'smooth'});}}
 try{navigator.vibrate?.(35)}catch{};
 return false;
}
export function savedFeedback(text='Changes saved'){window.dispatchEvent(new CustomEvent('nexus-save-feedback',{detail:text}));}
const entries=new Map(),listeners=new Set();
const emit=()=>listeners.forEach(fn=>fn());
function SaveBar({onReset,onSave,disabled,saving,label}){
 return <div className="nx-floating-save" role="status"><div className="nx-save-copy"><Lucide name="circle-alert"/><span><b>{label}</b><small>Save or reset before leaving.</small></span></div><div className="nx-save-buttons"><button className="secondary" type="button" disabled={saving} onClick={onReset}>Reset</button><button className="nx-save-primary" type="button" disabled={disabled||saving} onClick={onSave}>{saving?'Saving…':'Save changes'}</button></div></div>;
}
export function FloatingSaveBar({onReset,onSave,disabled=false,saving=false,label='Unsaved changes'}){
 const id=useRef(Symbol()),latest=useRef(null);
 latest.current={onReset,onSave,disabled,saving,label};
 const [registered,setRegistered]=useState(false);
 useLayoutEffect(()=>{if(!document.getElementById('nx-save-actions'))return;entries.set(id.current,latest);setRegistered(true);emit();return()=>{entries.delete(id.current);emit()}},[]);
 useEffect(()=>{emit()},[disabled,saving,label]);
 return registered?null:<SaveBar {...latest.current}/>;
}
export function SaveDock(){
 const [notice,setNotice]=useState(null),dock=useRef(null),[version,setVersion]=useState(0),[working,setWorking]=useState(false);
 useEffect(()=>{const fn=()=>setVersion(v=>v+1);listeners.add(fn);fn();return()=>listeners.delete(fn)},[]);
 const rows=[...entries.values()].map(r=>r.current),dirty=rows.length>0;
 useEffect(()=>{const show=e=>{if(!document.querySelector('.nx-panel-editor-heading'))setNotice({text:e.detail,at:Date.now()});};window.addEventListener('nexus-save-feedback',show);return()=>window.removeEventListener('nexus-save-feedback',show)},[]);
 useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(null),3500);return()=>clearTimeout(id)},[notice]);
 useEffect(()=>{const el=dock.current;if(!el)return;const update=()=>document.documentElement.style.setProperty('--nx-save-reserve',el.offsetHeight?el.offsetHeight+16+'px':'0px');const observer=new ResizeObserver(update);observer.observe(el);update();return()=>{observer.disconnect();document.documentElement.style.removeProperty('--nx-save-reserve')}},[]);
 const save=async()=>{setWorking(true);try{for(const ref of [...entries.values()]){if(!ref.current.disabled&&!ref.current.saving)await ref.current.onSave()}}finally{setWorking(false)}};
 return <div ref={dock} className="nx-save-dock"><div id="nx-save-actions">{dirty&&<SaveBar label={rows.length===1?rows[0].label:'Unsaved changes · '+rows.length+' sections'} disabled={rows.some(r=>r.disabled)} saving={working||rows.some(r=>r.saving)} onReset={()=>{setNotice(null);[...entries.values()].forEach(r=>r.current.onReset())}} onSave={save}/>}</div>{notice&&!dirty&&<div className="nx-floating-success" role="status"><span className="nx-save-check"><Lucide name="check" size={23}/></span><b>{notice.text}</b><button type="button" className="secondary" aria-label="Dismiss notification" onClick={()=>setNotice(null)}>×</button></div>}</div>
}
