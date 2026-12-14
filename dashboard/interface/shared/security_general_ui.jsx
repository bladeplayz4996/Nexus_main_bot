import React,{useEffect,useState} from 'react';
import {ConfigPage} from './workspace.jsx';
import {useDirtySources} from './dirty_sources.js';
import {usePageRefresh} from './page_refresh.jsx';
import './security_general.css';

function SecurityOverview({api}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 const load=()=>api('/security-overview').then(x=>{setData(x);setError('')}).catch(e=>setError(e.message));
 useEffect(()=>{load()},[api]);usePageRefresh(load);
 return <><section className="panel nx-security-overview">
   <div className="spread"><div><span className="eyebrow">LIVE SECURITY AUDIT</span><h2>{data?.name??'Server overview'}</h2><p className="muted">Actual Discord configuration and protection readiness</p></div><button className="secondary" onClick={load}>Refresh</button></div>
   {error&&<p className="error">{error}</p>}
   {data?<><div className="nx-security-summary">
     <div className="nx-security-meta">{[['Server name',data.name],['Server ID',data.id],['Shard',data.shard],['Server type',data.type],['Members',data.members]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value??'—'}</strong>{label==='Server ID'&&<button className="secondary nx-copy-id" onClick={()=>navigator.clipboard?.writeText(String(value))}>Copy</button>}</div>)}</div>
     <div className="nx-security-score"><div className="nx-security-ring" style={{'--score':data.score+'%','--score-color':data.score>=85?'#49d5a2':data.score>=60?'#f1b75a':'#ef6575'}}><div><strong>{data.score}%</strong><small>Readiness</small></div></div><b>{data.score>=85?'Strong coverage':data.score>=60?'Needs attention':'At risk'}</b><small>{data.checks.filter(x=>x.ok).length} / {data.checks.length} checks passed</small></div>
   </div><details className="nx-security-notes"><summary>Security notes · {data.checks.filter(x=>!x.ok).length} issues</summary><p className="muted">Nexus readiness score = weighted passed checks. This is a configuration audit, not a guarantee against attacks.</p>{data.checks.map(x=><div key={x.label} className="nx-security-check"><span className={x.ok?'nx-ok':'nx-warn'}>{x.ok?'✓':'!'}</span><div><strong>{x.label}</strong><small>{x.ok?'Passed':x.note}</small></div><span>{x.ok?'+'+x.weight:'0 / '+x.weight}</span></div>)}</details></>:!error&&<p>Loading live server configuration…</p>}
 </section>{data&&<section className="panel"><h2>Quick systems overview</h2><div className="nx-security-systems">{data.systems.map(([label,on])=><div key={label}><span>{label}</span><span className={'nx-security-state '+(on?'nx-ok':'nx-warn')}>{on?'Enabled':'Disabled'}</span></div>)}</div></section>}</>;
}
export default function SecurityGeneral({catalog,...props}){
 const {forSource}=useDirtySources(props.setDirty);
 return <div className="nx-security-general">
   <div className="pageheading"><div><span className="eyebrow">NEXUS · SECURITY</span><h1>General</h1><p>Review your server's security, configure admission roles and delegate security access.</p></div></div>
   <SecurityOverview api={props.api}/>
   <p className="notice">Main and additional join roles are granted only after Join Gate and verification pass. Discord membership screening is respected automatically. Configure channel permissions so @everyone and Quarantine cannot access restricted areas.</p>
   <ConfigPage {...props} resources={{...props.resources,roles:(props.resources.roles??[]).map(r=>({...r,assignable:r.securityAssignable??r.assignable}))}} embedded headingCategory="Security" headingTitle="Roles & automatic assignment" moduleKey="security_general" spec={catalog.registry.security_general} setDirty={forSource('general')}/>
   {props.access?.owner?<ConfigPage {...props} embedded moduleKey="security_permits" spec={catalog.registry.security_permits} setDirty={forSource('permits')}/>:<section className="panel"><h3>Security permits</h3><p className="muted">Only the actual server owner can grant or revoke security access.</p></section>}
 </div>;
}
