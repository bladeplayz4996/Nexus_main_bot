import React,{useEffect,useState} from 'react';
import ResourcePicker from './role_picker_ui.jsx';
const path='/collections/persistent_role_panels';
export default function PersistentRolesPage({api,resources,setDirty}){
 const [rows,setRows]=useState([]),[legacy,setLegacy]=useState(null),[edit,setEdit]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{const [r,c]=await Promise.all([api(path),api('/config/persistent_roles')]);setRows(r.items);setLegacy(c.value)};
 useEffect(()=>{load().catch(e=>setError(e.message))},[api]);
 useEffect(()=>{setDirty(!!edit);return()=>setDirty(false)},[!!edit,setDirty]);
 const run=async f=>{setBusy(true);setError('');try{await f()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const d=edit?.data,change=v=>setEdit(x=>({...x,data:{...x.data,...v}})),roleName=id=>resources.roles?.find(r=>r.id===id)?.name||'Unknown role';
 return <section className="panel"><div className="spread"><div><h2>Persistent Roles</h2><p>Save members’ roles and restore them when they return to the server.</p></div><button disabled={!!edit||busy} onClick={()=>setEdit({data:{role:'',onRemoval:'keep'}})}>+ New panel</button></div>
 {error&&<p className="error" role="alert">{error}</p>}
 {d&&<section className="inner"><h3>{edit.id?'Edit persistent role':'New persistent role'}</h3>{edit.id?<p>Role: @{roleName(d.role)}</p>:<ResourcePicker type="role" label="Role" value={d.role} resources={{...resources,roles:(resources.roles??[]).filter(r=>(r.autoAssignable??r.assignable)&&!rows.some(p=>p.data.role===r.id))}} onChange={role=>change({role})}/>}
 <h3>When a role is manually removed</h3>{[['keep','Keep persistent','Remember the role and restore it next time the member joins.'],['remove','Remove persistent','Forget the role so it is not restored when the member returns.']].map(([value,title,desc])=><label key={value} className={'nx-role-choice '+(d.onRemoval===value?'selected':'')}><input type="radio" name="persistent-removal" checked={d.onRemoval===value} onChange={()=>change({onRemoval:value})}/><span><b>{title}</b><small>{desc}</small></span></label>)}
 <div className="row"><button disabled={busy||!d.role} onClick={()=>run(async()=>{await api(path+(edit.id?'/'+edit.id:''),{method:edit.id?'PUT':'POST',body:{data:d,revision:edit.revision}});setEdit(null);await load()})}>{edit.id?'Save changes':'Create panel'}</button><button className="secondary" onClick={()=>setEdit(null)}>Cancel</button></div></section>}
 {rows.map(r=><section key={r.id} className="inner spread"><div><b>@{roleName(r.data.role)}</b><small>Manual removal: {r.data.onRemoval==='keep'?'Keep persistent':'Remove persistent'}</small></div><div className="row"><button className="secondary" disabled={!!edit||busy} onClick={()=>setEdit(r)}>Edit</button><button className="danger" disabled={!!edit||busy} onClick={()=>confirm('Delete this panel? Existing Discord roles are retained.')&&run(async()=>{await api(path+'/'+r.id+'?revision='+r.revision,{method:'DELETE'});await load()})}>Delete</button></div></section>)}
 {legacy?.enabled&&legacy.role&&!rows.some(r=>r.data.role===legacy.role)&&<section className="inner spread"><div><b>@{roleName(legacy.role)}</b><small>Previous configuration · existing saved roles remain active.</small></div><button className="secondary" disabled={!!edit||busy} onClick={()=>setEdit({data:{role:legacy.role,onRemoval:'keep'}})}>Create panel from rule</button></section>}
 {!rows.length&&!d&&!legacy?.enabled&&<p className="muted">No persistent roles configured.</p>}</section>
}
