import React,{useEffect,useState} from 'react';
import ResourcePicker from './role_picker_ui.jsx';
import {panelDuration} from '../../../bot/features/temporary_role_rules.js';
const path='/collections/temporary_role_panels';
const blank=()=>({role:'',enabled:true,mode:'remove',duration:'24h',reassign:'reset'});
export default function TemporaryRolesPage({api,resources,setDirty}){
 const [rows,setRows]=useState([]),[edit,setEdit]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>setRows((await api(path)).items);
 useEffect(()=>{load().catch(e=>setError(e.message))},[api]);
 useEffect(()=>{setDirty(!!edit);return()=>setDirty(false)},[!!edit,setDirty]);
 const run=async f=>{setBusy(true);setError('');try{await f()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const d=edit?.data,change=v=>setEdit(x=>({...x,data:{...x.data,...v}}));
 const roleName=id=>resources.roles?.find(r=>r.id===id)?.name||'Unknown role';
 const choices=(key,values)=>values.map(([value,title,description])=><label key={value} className={'nx-role-choice '+(d[key]===value?'selected':'')}><input type="radio" name={key} checked={d[key]===value} onChange={()=>change({[key]:value})}/><span><b>{title}</b><small>{description}</small></span></label>);
 return <div className="panel"><div className="spread"><div><h2>Temporary Roles</h2><p>Automatically remove or restore roles after a configured period.</p></div><button disabled={!!edit||busy} onClick={()=>setEdit({data:blank()})}>+ New panel</button></div>
 {error&&<p role="alert" className="error">{error}</p>}
 {d&&<section className="inner"><div className="spread"><h3>{edit.id?'Edit role timer':'New role timer'}</h3><label><input type="checkbox" checked={d.enabled} onChange={e=>change({enabled:e.target.checked})}/> Enabled</label></div>
 <ResourcePicker type="role" label="Role" value={d.role} resources={{...resources,roles:(resources.roles??[]).filter(r=>r.id===d.role||(r.autoAssignable??r.assignable))}} onChange={role=>change({role})}/>
 <h3>Timer mode</h3>{choices('mode',[['remove','Remove after duration','Starts when a member receives this role.'],['restore','Restore after duration','Starts when this role is removed from a member.']])}
 <label className="field">Duration<input value={d.duration} placeholder="3d 4h" onChange={e=>change({duration:e.target.value})}/><small>Choose how long the role timer should run.</small></label>
 <h3>When the role changes again</h3>{choices('reassign',[['reset','Reset','Start a fresh timer.'],['ignore','Ignore','Keep the existing deadline.'],['extend','Extend','Add the configured duration to the deadline.']])}
 <div className="row"><button disabled={busy||!d.role||!panelDuration(d.duration)} onClick={()=>run(async()=>{await api(path+(edit.id?'/'+edit.id:''),{method:edit.id?'PUT':'POST',body:{data:d,revision:edit.revision}});setEdit(null);await load()})}>{edit.id?'Save changes':'Create panel'}</button><button className="secondary" onClick={()=>setEdit(null)}>Cancel</button></div></section>}
 {rows.map(r=><section key={r.id} className="inner spread"><div><b>@{roleName(r.data.role)}</b><small>{r.data.mode==='remove'?'Remove':'Restore'} after {r.data.duration} · {r.data.reassign} · {r.data.enabled?'Enabled':'Disabled'}</small></div><div className="row"><button className="secondary" disabled={!!edit||busy} onClick={()=>setEdit(r)}>Edit</button><button className="danger" disabled={!!edit||busy} onClick={()=>confirm('Delete this timer panel? Pending timers will stop. Existing roles will not change.')&&run(async()=>{await api(path+'/'+r.id+'?revision='+r.revision,{method:'DELETE'});await load()})}>Delete</button></div></section>)}
 {!rows.length&&!d&&<p className="muted">No automatic role timers have been configured.</p>}
 </div>
}
