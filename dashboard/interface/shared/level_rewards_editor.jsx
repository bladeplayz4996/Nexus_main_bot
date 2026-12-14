import React,{useEffect,useState} from 'react';
import ResourcePicker from './role_picker_ui.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {savedFeedback,FloatingSaveBar} from './save_feedback.jsx';
export default function LevelRewardsEditor({kind,api,resources,setDirty}){
 const [rows,setRows]=useState([]),[selected,setSelected]=useState(''),[level,setLevel]=useState(1),[updates,setUpdates]=useState({}),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
 const dirty=Object.keys(updates).length>0;
 useEffect(()=>{setDirty?.(dirty);return()=>setDirty?.(false)},[dirty]);
 const path='/collections/'+kind,voice=kind==='voice_level_rewards';
 const load=async()=>{try{const r=await api(path);setRows(r.items??[]);setLoaded(true)}catch(e){setError(e.message)}};
 useEffect(()=>{load()},[kind]);usePageRefresh(()=>!busy&&!Object.keys(updates).length&&load());
 const roleName=id=>resources.roles?.find(r=>r.id===id)?.name??'Missing role '+id;
 const run=async fn=>{setBusy(true);setError('');try{await fn();savedFeedback()}catch(e){setError(e.message)}finally{await load();setBusy(false)}};
 const bound=v=>Math.max(1,Math.min(1000,Math.round(Number(v)||1)));
 const stepper=(v,set,aria)=><div className="nx-level-stepper"><button className="secondary" type="button" aria-label={'Decrease '+aria} disabled={busy||v<=1} onClick={()=>set(v-1)}>−</button><input type="number" min="1" max="1000" aria-label={aria} value={v} onChange={e=>set(bound(e.target.value))} disabled={busy}/><button className="secondary" type="button" aria-label={'Increase '+aria} disabled={busy||v>=1000} onClick={()=>set(v+1)}>+</button></div>;
 return <section className="panel settings-card nx-level-rewards"><div className="spread"><div><h3>{voice?'Voice role rewards':'Level role rewards'}</h3><p className="muted">{voice?'Roles earned through separate voice progression.':'Award members a role when they reach a configured level.'}</p></div><small>{rows.length} rewards</small></div>
 {error&&<p className="error" role="alert">{error}</p>}
 {!loaded?<p className="muted">Loading rewards…</p>:<><div className="nx-level-add"><ResourcePicker type="role" label="Choose reward role" value={selected} onChange={setSelected} resources={resources}/>{stepper(level,setLevel,'New reward level')}<button type="button" disabled={busy||!selected||rows.some(r=>r.data.role===selected)} onClick={()=>run(async()=>{await api(path,{method:'POST',body:{data:{name:roleName(selected),role:selected,level}}});setSelected('');setLevel(1)})}>Add reward</button></div>
 {!rows.length&&<p className="muted">No reward roles configured.</p>}<div className="nx-level-reward-list">{[...rows].sort((a,b)=>a.data.level-b.data.level).map(r=>{const v=updates[r.id]??r.data.level;return <div className="nx-level-reward-row" key={r.id}>{stepper(v,n=>setUpdates(old=>{const next={...old};if(n===r.data.level)delete next[r.id];else next[r.id]=n;return next}),'Level for '+roleName(r.data.role))}<span className="nx-level-role">@{roleName(r.data.role)}</span><button type="button" className="secondary" title="Delete reward" aria-label={'Delete '+roleName(r.data.role)} disabled={busy} onClick={()=>{if(confirm('Remove this level reward rule?'))run(async()=>{await api(path+'/'+r.id+'?revision='+r.revision,{method:'DELETE'});setUpdates(old=>{const next={...old};delete next[r.id];return next})})}}><Lucide name="trash-2" size={16}/></button></div>})}</div></>}
 {dirty&&<FloatingSaveBar label="Unsaved reward levels" saving={busy} onReset={()=>setUpdates({})} onSave={()=>run(async()=>{for(const r of rows){if(updates[r.id]===undefined)continue;await api(path+'/'+r.id,{method:'PUT',body:{data:{...r.data,level:updates[r.id]},revision:r.revision}});setUpdates(old=>{const next={...old};delete next[r.id];return next})}})}/>}
 </section>
}
