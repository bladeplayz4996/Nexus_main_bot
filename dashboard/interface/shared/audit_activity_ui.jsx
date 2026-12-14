import NxSelect from './nx_select.jsx';
import React,{useEffect,useState} from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {displayLabel,deploymentStatus} from './dashboard_labels.js';
const moduleNames={join:'Welcome announcement',leave:'Farewell announcement',ban:'Ban announcement',boost:'Boost announcement',role_reward:'Role greetings',welcome_dm:'Welcome direct message',welcome_image:'Welcome card',auto_roles:'Automatic roles',auto_nicks:'Automatic nicknames',server_tag:'Tag role',levels:'Levels',automod:'Auto moderation',statistics_channels:'Statistics channels',log_rules:'Log rules',templates:'Templates'};
const topicIcon={join:'megaphone',leave:'megaphone',ban:'megaphone',boost:'megaphone',role_reward:'hand',welcome_dm:'mail',welcome_image:'image',auto_roles:'users',auto_nicks:'user-round',server_tag:'tag',levels:'trophy',automod:'shield-alert',statistics_channels:'activity',templates:'message-square',log_rules:'scroll-text'};
const label=v=>moduleNames[v]??displayLabel(v);
function describe(row){
 const d=row.details??{},action=row.action??'',topic=d.module??d.kind??row.module??action.split('.')[0];
 const mode=action.endsWith('.delete')||action.endsWith('.remove')?'deleted':d.operation==='created'||action.endsWith('.create')?'created':action==='config.save'||action==='collection.save'||action.endsWith('.save')||action.endsWith('.update')?'updated':row.status==='applied'?'applied':'recorded';
 const name=row.actorIdentity?.name??(row.actor?'User '+String(row.actor):'Nexus');
 return {mode,name,topic:label(topic),icon:topicIcon[topic]??(action.startsWith('dashboard.')?'settings':'history'),action:action||'configuration.apply'};
}
function format(v){if(v===undefined||v===null)return '—';if(typeof v==='boolean')return v?'Enabled':'Disabled';if(typeof v==='object')return JSON.stringify(v);return String(v)}
function date(v){const d=new Date(v??'');return Number.isFinite(d.getTime())?d.toLocaleString():'Time unavailable'}
export function AuditEntry({row}){
 const {mode,name,topic,icon,action}=describe(row),d=row.details??{};
 const fields=Array.isArray(d.changes)?d.changes:[],extra=Object.entries(d).filter(([k])=>!['module','kind','changes','operation'].includes(k));
 return <details className="nx-activity-entry"><summary><span className="nx-audit-symbol"><Lucide name={icon} size={20}/><span className={'nx-audit-action '+mode}><Lucide name={mode==='deleted'?'minus':mode==='created'?'plus':mode==='updated'?'pencil':mode==='applied'?'check':'history'} size={10}/></span></span><span className="nx-audit-avatar">{row.actorIdentity?.avatar?<img src={row.actorIdentity.avatar} alt="" loading="lazy"/>:<Lucide name="user-round" size={17}/>}</span><span className="nx-audit-heading"><span><b>{name}</b> {mode} <b>{topic}</b></span><time>{date(row.created_at??row.updated_at)}</time></span><Lucide name="chevron-right" className="nx-audit-chevron"/></summary><div className="nx-audit-details">
 {fields.length>0&&<ol>{fields.map((f,i)=><li key={i}><b>{displayLabel(f.field)}:</b> {'before'in f||'after'in f?<><span className="nx-audit-before">{format(f.before)}</span> <span aria-hidden="true">→</span> <span className="nx-audit-after">{format(f.after)}</span></>:'Content changed'}</li>)}</ol>}
 {extra.length>0&&<dl>{extra.map(([k,v])=><React.Fragment key={k}><dt>{displayLabel(k)}</dt><dd>{format(v)}</dd></React.Fragment>)}</dl>}
 {row.status&&<p>{deploymentStatus(row.status)}</p>}{row.error&&<p className="error">{row.error}</p>}
 {!fields.length&&<p className="muted">Detailed field changes were not recorded for this entry.</p>}<small className="muted">{action}</small>
 </div></details>
}
export function ActivityList({items=[],searchable=false}){
 const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
 const shown=items.filter(r=>{const info=describe(r);return (filter==='all'||info.mode===filter)&&JSON.stringify(r).toLowerCase().includes(query.toLowerCase())});
 return <div className="nx-activity-list">{searchable&&<div className="nx-audit-toolbar row"><input aria-label="Search audit records" placeholder="Search changes…" value={query} onChange={e=>setQuery(e.target.value)}/><NxSelect aria-label="Filter audit action" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','created','updated','deleted','recorded','applied'].map(v=><option value={v} key={v}>{displayLabel(v)}</option>)}</NxSelect></div>}{!shown.length?<div className="empty">No matching changes.</div>:shown.map((row,i)=><AuditEntry key={row.id??i} row={row}/>)}</div>
}
export function AuditActivity({api}){
 const [items,setItems]=useState([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 const load=()=>{setBusy(true);return api('/audit').then(x=>{setItems(x.items??[]);setError('')}).catch(e=>setError(e.message)).finally(()=>setBusy(false))};
 usePageRefresh(load);useEffect(()=>{load()},[api]);
 return <section className="nx-audit-feed"><h2>Audit events</h2>{error&&<p className="error">{error}</p>}{busy&&!items.length?<p className="muted">Loading audit records…</p>:<ActivityList items={items} searchable/>}</section>
}
export function FoldCard({title,icon,children,subtitle}){
 return <details className="panel nx-overview-fold"><summary><Lucide name={icon} size={20}/><span><b>{title}</b>{subtitle&&<small>{subtitle}</small>}</span><Lucide name="chevron-right" className="nx-audit-chevron"/></summary><div className="nx-fold-body">{children}</div></details>
}
