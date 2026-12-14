import NxSelect from './nx_select.jsx';
import React,{useMemo,useState} from 'react';
import {displayLabel} from './dashboard_labels.js';
import {Card,PageHeader} from '../design/primitives.jsx';

function leaves(command,parts=[]){
 const path=[...parts,command.name],children=(command.options??[]).filter(x=>x.type===1||x.type===2);
 if(children.length)return children.flatMap(x=>leaves(x,path));
 const args=(command.options??[]).map(x=>x.required?'<'+x.name+'>':'['+x.name+']').join(' ');
 return [{name:path.join('.'),usage:'/'+path.join(' ')+(args?' '+args:''),description:command.description,options:command.options??[]}];
}
const PAGE_SIZE=24;
function CommandCard({command,prefix,format}){
 const [open,setOpen]=useState(false);
 const paths=command.paths.filter(p=>format!=='prefix'||prefix.has(p.name));
 return <Card padding="compact" className="nx-command-card">
  <button className="nx-command-disclosure" type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
   <div className="nx-command-text"><strong>/{command.name}</strong><p>{command.description}</p><small>{paths.length} {paths.length===1?'command path':'command paths'}{paths.some(p=>prefix.has(p.name))?' · Prefix supported':''}</small></div>
   <span aria-hidden="true" className="nx-disclosure-marker">{open?'⌃':'⌄'}</span>
  </button>
  {open&&<div className="nx-command-paths">{paths.map(p=><div className="inner" key={p.name}><code>{p.usage}</code><p>{p.description}</p>{prefix.has(p.name)&&<small>Also supports configured text prefix</small>}{p.options.map(o=><p key={o.name}><b>{o.name}</b> {o.required?'· Required':'· Optional'} — {o.description}{o.choices?.length?' · '+o.choices.map(x=>x.name).join(', '):''}</p>)}</div>)}</div>}
 </Card>;
}
export default function UtilityDirectory({commands=[],canManage,onManage,surface}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[format,setFormat]=useState('all'),[page,setPage]=useState(0);
 const rows=useMemo(()=>commands.map(c=>({...c,paths:leaves(c)})),[commands]);
 const prefix=useMemo(()=>new Set(surface?.prefixPaths??[]),[surface?.prefixPaths]);
 const categories=useMemo(()=>[...new Set(rows.map(c=>c.category).filter(Boolean))],[rows]);
 const matches=useMemo(()=>rows.filter(c=>(!category||c.category===category)&&(format!=='prefix'||c.paths.some(p=>prefix.has(p.name)))&&[c.name,c.description,...c.paths.flatMap(p=>[p.usage,p.description])].join(' ').toLowerCase().includes(query.trim().toLowerCase())),[rows,category,format,prefix,query]);
 const contexts=(surface?.contexts??[]).filter(c=>c.name.toLowerCase().includes(query.toLowerCase()));
 const maxPage=Math.max(0,Math.ceil(matches.length/PAGE_SIZE)-1),activePage=Math.min(page,maxPage);
 const current=matches.slice(activePage*PAGE_SIZE,(activePage+1)*PAGE_SIZE);
 const reset=(set,value)=>{set(value);setPage(0)};
 return <>
 <PageHeader title="Command catalog" subtitle="Explore Nexus command options and supported invocation methods." action={canManage&&<button className="secondary" onClick={onManage}>Manage commands</button>}/>
 <div className="nx-catalog-summary">{[['Slash commands',rows.length],['Command paths',rows.reduce((n,c)=>n+c.paths.length,0)],['Prefix paths',prefix.size],['Context menus',surface?.contexts?.length??0]].map(([name,n])=><div key={name} className="metric"><strong>{n}</strong><small>{name}</small></div>)}</div>
 <Card padding="compact"><label className="field">Search commands<input value={query} onChange={e=>reset(setQuery,e.target.value)} placeholder="Try /animal aww or /rank"/></label><div className="row nx-filter-chips" aria-label="Filter by category">{['',...categories].map(c=><button key={c} className={'secondary '+(category===c?'active':'')} aria-pressed={category===c} onClick={()=>reset(setCategory,c)}>{c?displayLabel(c):'All'}</button>)}</div><label className="field">Invocation method<NxSelect value={format} onChange={e=>reset(setFormat,e.target.value)}><option value="all">All methods</option><option value="prefix">Supports prefix text commands</option><option value="context">Context menus</option></NxSelect></label><p className="muted">{surface?.registered?'Slash registry verified by Nexus runtime.':'Slash registration has not been verified in the current runtime.'} Availability and cooldowns depend on saved settings.</p></Card>
 {format!=='context'&&current.length>0&&<><div className="spread nx-result-count"><span className="muted">{activePage*PAGE_SIZE+1}–{Math.min(matches.length,(activePage+1)*PAGE_SIZE)} of {matches.length} commands</span></div>{categories.concat(rows.some(c=>!c.category)?['']:[]).filter(cat=>current.some(c=>(c.category??'')===cat)).map(cat=><section key={cat} className="nx-command-group"><div className="nx-section-header"><h2>{displayLabel(cat||'Commands')}</h2></div><div className="nx-command-list">{current.filter(c=>(c.category??'')===cat).map(c=><CommandCard key={c.name+':'+format} command={c} prefix={prefix} format={format}/>)}</div></section>)}{maxPage>0&&<nav className="nx-catalog-pager" aria-label="Command pages"><button className="secondary" disabled={activePage===0} onClick={()=>setPage(activePage-1)}>← Previous</button><span>Page {activePage+1} of {maxPage+1}</span><button className="secondary" disabled={activePage===maxPage} onClick={()=>setPage(activePage+1)}>Next →</button></nav>}</>}
 {format!=='prefix'&&!category&&contexts.length>0&&<Card><h2>Context menu actions</h2>{contexts.map(c=><div className="inner" key={c.name}>{c.name}<small> · {c.type===2?'User context menu':'Message context menu'}</small></div>)}</Card>}
 {!(format==='context'?(!category&&contexts.length):matches.length||(!category&&format==='all'&&contexts.length))&&<div className="empty">No commands match this search.</div>}
 </>;
}
