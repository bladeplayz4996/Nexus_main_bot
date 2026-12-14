import {SubsectionCards,useSectionRoute} from './section_navigation.jsx';
import React,{useEffect,useState} from 'react';
import {ConfigPage,QuarantinePage} from './workspace.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {raidKeys,nukeGeneralKeys,nukeFilterKeys} from '../../../shared/security_response.js';
import './security_response.css';

const time=v=>v?new Date(v).toLocaleString():'—';
function Heading({title,description}){return <div className="pageheading"><div><span className="eyebrow">NEXUS · SECURITY</span><h1>{title}</h1>{description&&<p>{description}</p>}</div></div>}
function Tabs({items,active,onChange}){return <SubsectionCards label="Security subsections" items={items.map(x=>({id:x,title:x,icon:({General:'settings',Filters:'shield-check',Manage:'lock',Settings:'sliders-horizontal'})[x]}))} active={active} onChange={onChange}/>}
function useReport(api,path,delay=15000){
 const [data,setData]=useState(null),[error,setError]=useState('');
 const load=()=>api(path).then(x=>{setData(x);setError('')}).catch(e=>setError(e.message));
 useEffect(()=>{load();const id=setInterval(load,delay);return()=>clearInterval(id)},[api,path,delay]);usePageRefresh(load);
 return {data,error,setError,load};
}
function RaidIncidents({api,access}){
 const {data,error,setError,load}=useReport(api,'/raid-status');
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const action=async(r,op)=>{if(!confirm(op==='end'?'End this raid response and restore the invite pause owned by Nexus?':'Apply '+op+' to this raid response?'))return;setBusy(true);try{const x=await api('/raid-action',{method:'POST',body:{id:r.id,action:op,confirm:true}});setNotice(x.result);await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const active=data?.items?.find(x=>x.status==='active');
 return <>
 {active&&<section className="panel nx-raid-active"><div className="spread"><div><span className="eyebrow">ACTIVE INCIDENT</span><h2>Raid response engaged</h2><p>Until {time(active.endsAt)}</p></div><button className="danger" disabled={busy} onClick={()=>action(active,'end')}>End response</button></div>
 <div className="nx-raid-stats">{[['Joins',active.joins],['Young accounts',active.young],['Young ratio',Math.round(active.initialRatio)+'%']].map(([k,v])=><div key={k}><strong>{v}</strong><small>{k}</small></div>)}</div>
 <div className="chips">{[active.pauseInvites&&'Invites pause requested',active.forceVerification&&'Force verification',active.kickYoung&&'Kick young accounts',active.pauseCrediting&&'Invite crediting paused'].filter(Boolean).map(x=><span className="chip" key={x}>{x}</span>)}</div>
 <p className="muted">{active.inviteResult??'No Discord invite pause requested'}</p><div className="nx-response-actions">{[['pause','Pause invites'],['verify','Force verification'],['kick','Kick young'],['false','False alarm']].map(([op,label])=><button className="secondary" disabled={busy} key={op} onClick={()=>action(active,op)}>{label}</button>)}</div>
 </section>}
 <section className="panel"><div className="spread"><div><h2>Incident history</h2><p className="muted">Recent raids and response outcomes · 3 days of resolved history</p></div><button className="secondary" onClick={load}>Refresh</button></div>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice">{notice}</p>}
 {!data&&!error&&<p>Loading incident history…</p>}{data&&!data.items.length&&<p className="muted">No raid incidents recorded.</p>}
 {data?.items.map(r=><details className="nx-response-history" key={r.id}><summary><span><b>{r.status==='active'?'Active raid':r.status==='false_alarm'?'False alarm':'Resolved raid'}</b><small>{time(r.startedAt)}</small></span><span className="chip">{r.joins} joins · {r.young} young</span></summary>
 <p>Triggered at {r.initialJoins} joins / {Math.round(r.initialRatio)}% young. End time: {time(r.closedAt??r.endsAt)}</p>
 <p>{r.inviteResult??'No invite pause'} · {r.forceVerification?'Forced CAPTCHA':'Normal verification'} · {r.cleanup??'No cohort cleanup'}</p>
 {Object.entries(r.sources??{}).map(([code,n])=><div key={code} className="spread"><code>{code}</code><span>{n} joins</span></div>)}
 </details>)}
 </section></>;
}
export function RaidWorkspace({catalog,...props}){
 return <><ConfigPage {...props} moduleKey="anti_raid" spec={{...catalog.registry.anti_raid,description:'Detect join surges using a 60-second window and young-account ratio. Apply optional protective responses without changing your saved verification settings.'}} headingCategory="Security" headingTitle="Raid Protection" fieldKeys={raidKeys}/><RaidIncidents api={props.api} access={props.access}/></>;
}
export function AntiNukeWorkspace({catalog,...props}){
 const [dirty,setDirty]=useState(false);
 const [tab,switchTab]=useSectionRoute('nuke',['General','Filters'],'General',()=>{if(dirty&&!confirm('Discard unsaved settings in this subsection?'))return false;setDirty(false);props.setDirty(false);return true});
 return <><Heading title="Anti-Nuke" description="Monitor high-impact server changes and respond using shared quarantine settings."/><Tabs items={['General','Filters']} active={tab} onChange={switchTab}/>
 {tab==='General'?<><ConfigPage key="general" {...props} embedded moduleKey="anti_nuke" spec={{...catalog.registry.anti_nuke,description:'Configure strict permission checks and quarantine protection. Uses the role and staff log channel selected in Security General.'}} headingCategory="Anti-Nuke" headingTitle="General settings" fieldKeys={nukeGeneralKeys} setDirty={x=>{setDirty(x);props.setDirty(x)}}/><section className="panel"><details><summary><b>Quarantine records</b></summary><QuarantinePage api={props.api}/></details></section></>:<><p className="notice">Every enabled filter tracks its own rolling minute and hour totals. Heat accumulates across enabled filters during the last minute; 100% or either configured limit triggers a response.</p><div className="nx-nuke-filters"><ConfigPage key="filters" {...props} embedded moduleKey="anti_nuke" spec={{...catalog.registry.anti_nuke,description:'Individual thresholds for destructive events.'}} headingCategory="Anti-Nuke" headingTitle="Filters" fieldKeys={nukeFilterKeys} setDirty={x=>{setDirty(x);props.setDirty(x)}}/></div></>}
 </>;
}
const modeLabels=[['channels','Server channels','Lock public text and thread posting. Private channels are skipped.'],['roles','Server roles','Temporarily withdraw dangerous permissions from manageable roles.'],['kick','Kick new members','Kick accounts that join while this mode is active.'],['ban','Ban new members','Ban accounts that join while this mode is active.']];
function LockManage({api,access}){
 const {data,error,setError,load}=useReport(api,'/lockdown-state');
 const [expand,setExpand]=useState(false),[busy,setBusy]=useState(false),[results,setResults]=useState([]);
 const run=async(mode,action,channel)=>{const name=channel?data.channels.find(x=>x.id===channel)?.name:modeLabels.find(x=>x[0]===mode)?.[1];if(!confirm((action==='lock'?'Activate ':'Deactivate / restore ')+name+'?'))return;setBusy(true);try{const x=await api('/lockdown-action',{method:'POST',body:{mode,action,channel,confirm:true}});setResults(x.results);await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const groups=data?[{id:null,name:'Uncategorized'},...data.categories]:[];
 return <><p className="notice">Lockdown changes are immediate. Only the server owner can activate or restore modes. Nexus restores only recorded changes; independent Discord edits are preserved for review.</p>
 {error&&<p className="error">{error}</p>}{!data&&!error&&<p>Loading live server state…</p>}
 {data&&modeLabels.map(([id,label,desc])=><section key={id} className="panel nx-lock-mode">
 <div className="nx-lock-main"><div><h3>{label}</h3><p className="muted">{desc}</p></div><span className={'nx-lock-status '+(data.modes[id]?'locked':'')}>{data.modes[id]?'Active':'Inactive'}</span><div className="nx-response-actions">{id==='channels'&&<button className="secondary" aria-expanded={expand} onClick={()=>setExpand(!expand)}>{expand?'Collapse':'Expand'}</button>}<button className="danger" disabled={busy||!access?.owner||id!=='channels'&&data.modes[id]} onClick={()=>run(id,'lock')}>Lock</button><button className="secondary" disabled={busy||!access?.owner||id!=='channels'&&!data.modes[id]} onClick={()=>run(id,'unlock')}>Unlock</button></div></div>
 {id==='channels'&&expand&&<div className="nx-channel-lock-list">{groups.map(group=>{const rows=data.channels.filter(c=>(c.parentId??null)===group.id);return <details key={group.id??'none'} open><summary><b>{group.name}</b> <small>{rows.length}</small></summary>{rows.length?rows.map(ch=><div className="nx-channel-lock" key={ch.id}><span>#{ch.name}</span><span className={'nx-lock-status '+(ch.status.includes('Locked')?'locked':'')}>{ch.status}</span><div className="nx-response-actions"><button className="secondary" disabled={busy||!access?.owner||!ch.canLock||ch.canUnlock} onClick={()=>run('channels','lock',ch.id)}>Lock</button><button className="secondary" disabled={busy||!access?.owner||!ch.canUnlock} onClick={()=>run('channels','unlock',ch.id)}>Unlock</button></div></div>):<p className="muted">No supported text channels</p>}</details>})}</div>}
 {id==='roles'&&data.roleChanges>0&&<p className="muted">{data.roleChanges} recorded role permission change(s).</p>}
 </section>)}
 {!!results.length&&<section className="panel"><h3>Operation results</h3>{results.map((x,i)=><div className="nx-operation-result" key={i}>{x}</div>)}</section>}</>;
}
function RoleSettlement({api,access}){
 const {data,error,setError,load}=useReport(api,'/lockdown-state');
 const [plan,setPlan]=useState(null),[selected,setSelected]=useState([]),[busy,setBusy]=useState(false),[results,setResults]=useState([]);
 const run=async(action)=>{if(action!=='preview'&&!confirm(action==='apply'?'Apply the selected base-permission changes to Discord?':action==='undo'?'Restore the recorded permission changes?':'Keep the applied permissions and discard the undo snapshot?'))return;setBusy(true);try{const x=await api('/lockdown-settlement',{method:'POST',body:{action,token:plan?.token,selected,confirm:action!=='preview'}});if(action==='preview'){setPlan(x);setSelected(x.rows.map(r=>r.id))}else{setResults(x.results??[]);setPlan(null);setSelected([]);await load()}}catch(e){setError(e.message)}finally{setBusy(false)}};
 return <section className="panel"><h2>Lockdown permission setup</h2><p>Review and normalize base View Channel and Send Messages permissions. Main roles retain these permissions; regular roles do not duplicate them. If no main role is selected, the proposed baseline uses @everyone. Elevated staff and integration roles are excluded. Channel overrides remain unchanged.</p>
 <p className="notice">This changes real server permissions, including visibility. Review every proposed change before applying. Never use this to grant access around Join Gate.</p>
 {error&&<p className="error">{error}</p>}
 <div className="nx-response-actions"><button disabled={busy||!access?.owner} onClick={()=>run('preview')}>Preview role changes</button><button className="secondary" disabled={busy||!access?.owner||!data?.settlementChanges} onClick={()=>run('undo')}>Undo settlement</button><button className="secondary" disabled={busy||!access?.owner||!data?.settlementChanges} onClick={()=>run('finalize')}>Keep changes</button></div>
 {plan&&<><div className="spread"><h3>Proposed changes ({plan.rows.length})</h3><button className="secondary" onClick={()=>setSelected(selected.length?[]:plan.rows.map(r=>r.id))}>{selected.length?'Deselect all':'Select all'}</button></div>
 {plan.rows.map(r=><label key={r.id} className="nx-settle-row"><input type="checkbox" checked={selected.includes(r.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,r.id]:old.filter(id=>id!==r.id))}/><div><b>{r.name}</b><small>View channel: {r.viewBefore?'Allow':'Off'} → {r.viewAfter?'Allow':'Off'} · Send messages: {r.sendBefore?'Allow':'Off'} → {r.sendAfter?'Allow':'Off'}</small></div></label>)}
 {!plan.rows.length&&<p className="muted">No manageable roles need normalization.</p>}<button className="danger" disabled={busy||!access?.owner||!selected.length} onClick={()=>run('apply')}>Apply {selected.length} changes</button></>}
 {results.map((x,i)=><p key={i} className="nx-operation-result">{x}</p>)}
 </section>;
}
export function LockdownWorkspace(props){
 const [tab,setTab]=useSectionRoute('lockdown',['Manage','Settings'],'Manage');
 return <><Heading title="Lockdown" description="Manage emergency restrictions and prepare server role permissions."/><Tabs items={['Manage','Settings']} active={tab} onChange={setTab}/>{tab==='Manage'?<LockManage {...props}/>:<RoleSettlement {...props}/>}</>;
}
