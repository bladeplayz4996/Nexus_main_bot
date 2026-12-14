import DurationInput from './duration_input.jsx';
import NxSelect from './nx_select.jsx';
import React,{useState,useEffect} from 'react';
import {AuditActivity} from './audit_activity_ui.jsx';
export default function AuditPage({api,guild,access,cleanupOnly=false}){
 const [kind,setKind]=useState('audit_events'),[days,setDays]=useState(30),[count,setCount]=useState(null),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 const [retention,setRetention]=useState(30),[savedRetention,setSavedRetention]=useState(null);
 useEffect(()=>{if(access?.admin||access?.owner)api('/audit/retention').then(r=>{setRetention(r.days);setSavedRetention(r.days)}).catch(e=>setError(e.message));},[guild.id,access?.admin,access?.owner]);
 const saveDays=async()=>{setBusy(true);setError('');try{const r=await api('/audit/retention',{method:'PUT',body:{days:retention}});setSavedRetention(r.days);setStatus('Retention saved. Old records will be removed by the automatic cleanup.');}catch(e){setError(e.message)}finally{setBusy(false)}};
 const reset=()=>{setCount(null);setConfirmation('');setError('');setStatus('');};
 const run=async(del=false)=>{setBusy(true);setError('');try{
   if(del){const r=await api('/audit/cleanup',{method:'POST',body:{kind,days,confirmation}});reset();setStatus(r.deleted+' records removed. A cleanup audit entry has been retained.');setRefresh(n=>n+1);}
   else{const r=await api('/audit/cleanup?kind='+encodeURIComponent(kind)+'&days='+days);setCount(r.count);}
 }catch(e){setError(e.message);}finally{setBusy(false);}};
 return <><div className="pageheading"><div><span className="eyebrow">ADMINISTRATION / DATA MANAGEMENT</span><h1>Audit Logs</h1><p>Review changes made in this server and manage stored audit metadata.</p></div></div>
 {!cleanupOnly&&<AuditActivity key={refresh} api={api}/>}
 {(access?.owner||access?.admin)&&<section className="panel"><h2>Clear stored logs</h2><p>Only the actual Discord server owner or a Discord administrator can clear these Nexus database records. This does not delete messages in Discord, moderation cases, balances, backups, or another server's records.</p>
 <div className="inner"><h3>Automatic audit retention</h3><p>Always enabled. Dashboard audit history uses this setting. Event log metadata and message evidence always expire after 24 hours. Discord’s native audit log cannot be cleared by Nexus.</p><DurationInput label="Retention" value={retention} onChange={setRetention} disabled={busy||savedRetention===null} policy={{base:'d',units:['d'],min:3,max:30}}/><button disabled={busy||savedRetention===null||retention===savedRetention||!Number.isInteger(retention)||retention<3||retention>30} onClick={saveDays}>Save retention</button></div>
 <label className="field">Data to clear<NxSelect disabled={busy} value={kind} onChange={e=>{setKind(e.target.value);reset();}}><option value="audit_events">Dashboard audit history</option><option value="event_logs">Retained event metadata</option><option value="log_rule_status">Log route delivery status</option></NxSelect></label>
 <label className="field">Delete records older than (days)<small>0 includes all records of the selected type.</small><input type="number" min="0" max="3650" disabled={busy} value={days} onChange={e=>{setDays(Number(e.target.value));reset();}}/></label>
 <button className="secondary" disabled={busy||!Number.isInteger(days)||days<0||days>3650} onClick={()=>run()}>Review records</button>
 {count!==null&&<div className="inner"><p>{count} matching records. New records may arrive before confirmation. This operation cannot be undone.</p><label className="field">Type CLEAR {guild.id} to confirm<input autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label><button className="danger" disabled={busy||confirmation!=='CLEAR '+guild.id} onClick={()=>{if(confirm('Permanently clear the selected server records?'))run(true);}}>Clear selected records</button></div>}
 {error&&<p role="alert" className="error">{error}</p>}{status&&<p role="status" className="notice">{status}</p>}
 </section>}</>;
}
