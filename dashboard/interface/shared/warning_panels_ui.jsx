import React,{useEffect,useState} from 'react';
import {parseDuration,formatDuration} from '../../../shared/durations.js';
const path='/collections/warning_thresholds';
const policy={base:'s',units:['d','h','m','s'],min:1,max:2419200};
const blank=()=>({metric:'count',action:'timeout',points:3,duration:'',enabled:true,role:''});
const caption=d=>d.action[0].toUpperCase()+d.action.slice(1)+' member'+(d.seconds?' for '+formatDuration(d.seconds,policy):'')+' after '+d.points+' '+(d.metric==='count'?'warning'+(d.points===1?'':'s'):'warning points (legacy)');
export default function WarningPanels({api,setDirty}){
 const [rows,setRows]=useState([]),[edit,setEdit]=useState(null),[query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>setRows((await api(path)).items);
 useEffect(()=>{load().catch(e=>setError(e.message))},[api]);
 useEffect(()=>{setDirty(!!edit);return()=>setDirty(false)},[!!edit,setDirty]);
 const run=async fn=>{setBusy(true);setError('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const d=edit?.data,change=v=>setEdit(x=>({...x,data:{...x.data,...v}}));
 const seconds=d?d.action==='kick'?0:!d.duration.trim()?d.action==='ban'?0:null:parseDuration(d.duration,policy):null;
 const editor=d&&<section className="inner"><h3>{edit.id?'Edit warning panel':'New warning panel'}</h3>
 <label className="field">Action<select value={d.action} onChange={e=>change({action:e.target.value})}><option value="timeout">Timeout</option><option value="ban">Ban</option><option value="kick">Kick</option></select></label>
 <label className="field">Number of warns<input type="number" min="1" max="1000" value={d.points} onChange={e=>change({points:Number(e.target.value)})}/></label>
 {d.action!=='kick'&&<label className="field">Duration<input value={d.duration} placeholder="1d 4h" onChange={e=>change({duration:e.target.value})}/></label>}
 <div className="row"><button className="secondary" onClick={()=>setEdit(null)}>Cancel</button><button disabled={busy||!Number.isInteger(d.points)||d.points<1||d.points>1000||seconds===null} onClick={()=>run(async()=>{const data={metric:'count',action:d.action,points:d.points,seconds,enabled:true,role:'',name:caption({...d,seconds}).slice(0,80)};await api(path+(edit.id?'/'+edit.id:''),{method:edit.id?'PUT':'POST',body:{data,revision:edit.revision}});setEdit(null);await load()})}>{edit.id?'Save':'Create'}</button></div></section>;
 return <><div className="pageheading"><div><span className="eyebrow">NEXUS · MODERATION</span><h1>Warnings</h1><p>Configure automatic sanctions when a member reaches a warning count.</p></div><button disabled={!!edit||busy||rows.filter(r=>r.data.metric==='count').length>=10} onClick={()=>setEdit({data:blank()})}>+ New panel</button></div>{error&&<p className="error">{error}</p>}
 <section className="panel"><input aria-label="Search warning panels" placeholder="Search" value={query} onChange={e=>setQuery(e.target.value)}/>{edit&&!edit.id&&editor}
 {rows.filter(r=>caption(r.data).toLowerCase().includes(query.toLowerCase())).map(r=><section key={r.id} className="inner"><div className="spread"><button className="secondary" disabled={busy} onClick={()=>setEdit(edit?.id===r.id?null:{...r,data:{...r.data,metric:'count',action:['kick','timeout','ban'].includes(r.data.action)?r.data.action:'timeout',duration:r.data.seconds?formatDuration(r.data.seconds,policy):''}})}>{caption(r.data)} {edit?.id===r.id?'⌃':'⌄'}</button><button className="secondary" disabled={busy} aria-label="Delete panel" onClick={()=>confirm('Delete this warning panel?')&&run(async()=>{await api(path+'/'+r.id+'?revision='+r.revision,{method:'DELETE'});setEdit(null);await load()})}>⋯ Delete</button></div>{edit?.id===r.id&&editor}</section>)}
 {!rows.length&&!edit&&<p className="muted">No warning panels configured.</p>}</section></>;
}
