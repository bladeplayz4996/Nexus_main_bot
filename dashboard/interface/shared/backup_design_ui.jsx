import React,{useState,useEffect} from 'react';
import {OwnerDialog} from './owner_save_ui.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {displayLabel} from './dashboard_labels.js';

const keyOf=(kind,row)=>kind+':'+row.id;
const label=(v,field)=>field==='colors'&&v?Object.entries(v).filter(([,x])=>x!=null).map(([k,x])=>k.replace('Color','')+': #'+x.toString(16).padStart(6,'0')).join(' · '):v==null?'None':field==='color'&&typeof v==='number'?'#'+v.toString(16).padStart(6,'0'):typeof v==='boolean'?(v?'Enabled':'Disabled'):String(v);
const formatDate=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'Date unavailable':d.toLocaleString()};
function Metadata({row,type}){
 return <div className="nx-backup-meta">
  {type==='role'?<><span>Color: {row.colors?label(row.colors,'colors'):label(row.color,'color')}</span>{Object.hasOwn(row,'hoist')&&<span>Separate display: {label(row.hoist)}</span>}{Object.hasOwn(row,'mentionable')&&<span>Mentionable: {label(row.mentionable)}</span>}<span>Position: {row.position??'—'}</span><span>{row.managed?'Integration-managed role':'Server role'}</span><span>Permissions: {row.permissions??'Not recorded'}</span></>:<><span>Channel type: {({0:'Text',2:'Voice',4:'Category',5:'Announcement',13:'Stage',15:'Forum',16:'Media'})[row.type]??row.type??'—'}</span><span>Category ID: {row.parentId??'None'}</span><span>Position: {row.position??'—'}</span>{Object.hasOwn(row,'topic')&&<span>Topic: {row.topic??'None'}</span>}{Object.hasOwn(row,'rateLimitPerUser')&&<span>Slowmode: {row.rateLimitPerUser}s</span>}{Object.hasOwn(row,'nsfw')&&<span>Age restricted: {label(row.nsfw)}</span>}{Object.hasOwn(row,'bitrate')&&<span>Bitrate: {row.bitrate} bps</span>}{Object.hasOwn(row,'userLimit')&&<span>User limit: {row.userLimit}</span>}<span>Permission overrides: {row.overwrites?.length??0}</span></>}
  {type==='channel'&&row.overwrites?.length>0&&<details><summary>Recorded permission overrides</summary><ul>{row.overwrites.map((x,i)=><li key={i}>{x.id} · Allow: {x.allow} · Deny: {x.deny}</li>)}</ul></details>}
 </div>;
}
function SelectionGroup({title,icon,rows,kind,selected,onToggle,onGroup,restore=false,query}){
 const shown=rows.filter(row=>row.name.toLowerCase().includes(query.toLowerCase()));
 const eligible=shown.filter(r=>!restore||r.status==='ready').map(r=>keyOf(kind,r));
 const all=eligible.length>0&&eligible.every(k=>selected.includes(k));
 return <section className="nx-backup-group"><div className="spread"><h3><Lucide name={icon}/> {title} <span className="muted">({rows.length})</span></h3>{eligible.length>0&&<button type="button" className="secondary" onClick={()=>onGroup(eligible,all)}>{all?'Deselect shown':'Select shown'}</button>}</div>
 {!shown.length&&<p className="muted">No matching {title.toLowerCase()}.</p>}
 {shown.map(row=>{const key=keyOf(kind,row),disabled=restore&&row.status!=='ready',data=restore?row.snapshot:row;return <div className="nx-backup-choice" key={key}><label className="nx-backup-check"><input type="checkbox" checked={selected.includes(key)} disabled={disabled} onChange={e=>onToggle(key,e.target.checked)}/><span><b>{row.name}</b><small>{restore?({ready:'Ready to restore',unchanged:'Already matches',manual:'Manual review required',missing:'Missing — manual recreation',restricted:'Restricted — not restorable'}[row.status]):row.managed?'Managed role · metadata only':'Included when selected'}</small></span></label>
 {restore&&row.changes?.length>0&&<ul className="nx-backup-diff">{row.changes.map(c=><li key={c.field}><b>{displayLabel(c.field)}:</b> <span className="nx-audit-before">{label(c.current,c.field)}</span> → <span className="nx-audit-after">{label(c.saved,c.field)}</span></li>)}</ul>}
 {restore&&row.manualFields?.length>0&&<p className="muted">Manual review: {row.manualFields.map(displayLabel).join(', ')} (not automatically changed)</p>}
 <details className="nx-backup-info"><summary>Details</summary><Metadata row={data} type={kind}/></details></div>})}
 </section>;
}
export default function BackupDesignPage({api,createPage=false,onCreate,onBack}){
 const [items,setItems]=useState([]),[status,setStatus]=useState(''),[error,setError]=useState(''),[modal,setModal]=useState(createPage?'create':''),[busy,setBusy]=useState(false),[modalError,setModalError]=useState(''),[inventory,setInventory]=useState(null),[snapshot,setSnapshot]=useState(null),[preview,setPreview]=useState(null),[selected,setSelected]=useState([]),[name,setName]=useState(''),[query,setQuery]=useState('');
 const load=()=>api('/backups').then(x=>{setItems(x.items??[]);setError('')}).catch(e=>setError(e.message));
 usePageRefresh(()=>!modal&&load());useEffect(()=>{load()},[api]);
 const close=()=>{if(!busy){if(createPage&&onBack)return onBack();setModal('');setModalError('');}};
 const run=async(fn)=>{setBusy(true);setModalError('');try{await fn()}catch(e){setModalError(e.message)}finally{setBusy(false)}};
 const create=()=>{setModal('create');setInventory(null);setName('');setSelected([]);setQuery('');run(async()=>{const data=await api('/backups/resources');setInventory(data);setName((data.name+' snapshot').slice(0,80));setSelected([...data.roles.map(r=>keyOf('role',r)),...data.channels.map(r=>keyOf('channel',r))]);})};
 useEffect(()=>{if(createPage)create()},[createPage,api]);
 const openRestore=row=>{setSnapshot(row);setPreview(null);setSelected([]);setQuery('');setModal('restore');run(async()=>setPreview(await api('/backups/'+row.id+'/preview-design')))};
 const toggle=(key,checked)=>setSelected(old=>checked?[...new Set([...old,key])]:old.filter(k=>k!==key));
 const group=(keys,all)=>setSelected(old=>all?old.filter(k=>!keys.includes(k)):[...new Set([...old,...keys])]);
 const save=()=>run(async()=>{const result=await api('/backups',{method:'POST',body:{confirm:true,name,selected}});setStatus('Backup saved: '+result.name+' · '+result.roleCount+' roles, '+result.channelCount+' channels.');setModal('');if(createPage&&onBack){onBack();return}await load()});
 const restore=()=>run(async()=>{const result=await api('/backups/'+snapshot.id+'/restore-design',{method:'POST',body:{confirm:true,selected,previewToken:preview.previewToken}});setStatus(result.results.map(r=>r.name+': '+r.outcome).join(' · '));setModal('');await load()});
 const isCreate=modal==='create',rows=isCreate?inventory:preview?{roles:preview.rows.filter(r=>r.type==='role'),channels:preview.rows.filter(r=>r.type==='channel')}:null;
 const selectedRole=selected.filter(k=>k.startsWith('role:')).length,selectedChannel=selected.length-selectedRole;
 if(isCreate)return <div className="nx-backup-create-page"><div className="pageheading"><div><span className="eyebrow">SECURITY · BACKUP</span><h1>New backup</h1><p>Choose the server resources to capture in this snapshot.</p></div><button type="button" className="secondary" disabled={busy} onClick={close}>← Back to backups</button></div><section className="panel">
 {modalError&&<p className="error" role="alert">{modalError}</p>}
 <label className="field">Backup name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label>
 {rows?<><input aria-label="Search backup resources" placeholder="Search roles and channels…" value={query} onChange={e=>setQuery(e.target.value)}/><SelectionGroup title="Roles" icon="users" kind="role" rows={rows.roles} selected={selected} query={query} onToggle={toggle} onGroup={group}/><hr className="nx-section-divider"/><SelectionGroup title="Channels" icon="hash" kind="channel" rows={rows.channels} selected={selected} query={query} onToggle={toggle} onGroup={group}/><p className="muted">{selectedRole} roles · {selectedChannel} channels selected</p></>:!modalError&&<p role="status">Loading server resources…</p>}
 <div className="row nx-backup-dialog-actions"><button className="secondary" disabled={busy} onClick={close}>Cancel</button><button disabled={busy||!rows||!selected.length||!name.trim()} onClick={save}>{busy?'Saving…':'Save backup'}</button></div>
 </section></div>;
 return <section className="panel nx-unified-settings-card nx-backup-card">
 <div className="spread"><div className="nx-plain-heading"><Lucide name="archive" size={21}/><h2>Backup & Restore</h2></div><button type="button" onClick={onCreate??create}><Lucide name="plus" size={17}/> Create backup</button></div>
 <p>Capture selected roles and channels from your current server design. Restore supported properties of existing objects after reviewing changes. Permissions, role assignments, category moves and missing objects require manual review.</p>
 {error&&<p className="error" role="alert">{error}</p>}{status&&<p className="notice" role="status">{status}</p>}
 <hr className="nx-section-divider"/>
 <h3>Available backups</h3>
 {!items.length&&!error&&<p className="muted">No backups saved yet.</p>}
 {items.map(row=><details className="nx-activity-entry nx-backup-saved" key={row.id}><summary><Lucide name="archive"/><span className="nx-audit-heading"><b>{row.name||'Server backup'}</b><time>{formatDate(row.created_at)}</time></span><Lucide name="chevron-right" className="nx-audit-chevron"/></summary><div className="nx-audit-details"><div className="chips"><span className="chip">{row.roleCount??'—'} roles</span><span className="chip">{row.channelCount??'—'} channels</span><span className="chip">{row.format===2?'Selective snapshot':'Legacy snapshot'}</span></div><p className="muted">Backup ID: {row.id}</p><button type="button" className="secondary" onClick={()=>openRestore(row)}><Lucide name="history"/> Restore</button></div></details>)}
 {modal&&<OwnerDialog title={modal==='confirm'?'Confirm restore':isCreate?'Create server design backup':'Restore server design'} onClose={close}>
 {modalError&&<p className="error" role="alert">{modalError}</p>}
 {modal==='confirm'?<><p>Apply changes to {selected.length} selected existing objects in this server? Permission rules, membership and missing objects will not be modified.</p>
 <div className="nx-backup-confirm-list">{preview.rows.filter(r=>selected.includes(keyOf(r.type,r))).map(r=><div key={keyOf(r.type,r)}><b>{r.name}</b><small>{r.changes.map(c=>displayLabel(c.field)).join(', ')}</small></div>)}</div>
 <div className="row nx-backup-dialog-actions"><button className="secondary" disabled={busy} onClick={()=>setModal('restore')}>Back</button><button className="secondary" disabled={busy} onClick={close}>Cancel</button><button className="danger" disabled={busy} onClick={restore}>{busy?'Restoring…':'Confirm restore'}</button></div></>:<>
 {isCreate?<><p>Select the roles and channels to include. The snapshot will use the current server design when you save.</p><label className="field">Backup name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label></>:<><p>Review {snapshot?.name}. Select eligible objects to restore; unavailable and unchanged objects stay visible for review.</p><p className="muted">Up to 10 objects per confirmed restore. Permissions and hierarchy are recorded for manual review.</p></>}
 {rows?<><input aria-label="Search backup resources" placeholder="Search roles and channels…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="nx-backup-dialog-list"><SelectionGroup title="Roles" icon="users" kind="role" rows={rows.roles} selected={selected} query={query} restore={!isCreate} onToggle={toggle} onGroup={group}/><hr className="nx-section-divider"/><SelectionGroup title="Channels" icon="hash" kind="channel" rows={rows.channels} selected={selected} query={query} restore={!isCreate} onToggle={toggle} onGroup={group}/></div><p className="muted">{selectedRole} roles · {selectedChannel} channels selected{!isCreate&&selected.length>10?' — select at most 10':''}</p></>:!modalError&&<p role="status">Loading server resources…</p>}
 <div className="row nx-backup-dialog-actions"><button className="secondary" disabled={busy} onClick={close}>Cancel</button><button disabled={busy||!rows||!selected.length||(!isCreate&&selected.length>10)} onClick={isCreate?save:()=>setModal('confirm')}>{busy?'Working…':isCreate?'Save backup':'Continue to restore'}</button></div></>}
 </OwnerDialog>}
 </section>
}
