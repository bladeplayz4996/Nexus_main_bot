import DurationInput from './duration_input.jsx';
import NxSelect from './nx_select.jsx';
import React,{useEffect,useState} from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
import {EmojiText} from './emoji_picker.jsx';
export function useOwnerInbox(api){
 const [state,setState]=useState({api:null,items:[],dashboard:{},error:'',loading:true});
 const active=React.useRef(api);active.current=api;
 const load=React.useCallback(async()=>{
  if(!api)return;
  try{const x=await api('/inbox');if(active.current===api)setState({api,items:Array.isArray(x.items)?x.items:[],dashboard:x.dashboard??{},error:'',loading:false});}
  catch(e){if(active.current===api)setState(old=>({...old,api,items:old.api===api?old.items:[],dashboard:old.api===api?old.dashboard:{},error:e.message,loading:false}));}
 },[api]);
 useEffect(()=>{if(!api)return;load();const t=setInterval(()=>{if(!document.hidden)load()},60000);return()=>clearInterval(t)},[load]);
 const mark=async(m,status)=>{try{await api('/inbox/'+m.id,{method:'PUT',body:{status}});await load();}catch(e){if(active.current===api)setState(old=>({...old,error:e.message}));}};
 const data=state.api===api?state:{items:[],dashboard:{},error:'',loading:true};
 return {...data,mark,load,unread:data.items.filter(m=>m.status==='unread').length};
}
export default function NotificationsPage({inbox}){
 const {items,dashboard,error,mark,loading}=inbox;
 const [filter,setFilter]=useState('inbox'),[query,setQuery]=useState('');
 const visible=items.filter(m=>(filter==='archived'?m.status==='archived':filter==='unread'?m.status==='unread':m.status!=='archived')&&(m.subject+' '+m.content).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||Date.parse(b.publishAt)-Date.parse(a.publishAt));
 return <section className="owner-inbox nx-notifications-page"><div className="pageheading"><div><h1>Notifications</h1><p>View updates and announcements for your server.</p></div>{inbox.unread>0&&<span className="badge">{inbox.unread} unread</span>}</div>{['banner','maintenance','changelog'].map(k=>dashboard[k]&&<div key={k} className="notice"><b>{k==='banner'?'Nexus announcement':k==='maintenance'?'Maintenance':'Changelog'}:</b> <EmojiText value={dashboard[k]}/></div>)}{error&&<small className="error">{error}</small>}<div className="nx-inbox-list">{items.length>0&&<div className="row nx-notification-filters"><NxSelect aria-label="Notification filter" value={filter} onChange={e=>setFilter(e.target.value)}><option value="inbox">All notifications</option><option value="unread">Unread</option><option value="archived">Archived</option></NxSelect><input aria-label="Search notifications" placeholder="Search notices…" value={query} onChange={e=>setQuery(e.target.value)}/></div>}{!visible.length&&!error&&<div className="nx-notification-empty"><Lucide name="mail-open" size={28}/><p>{loading?'Checking notifications…':'No notifications'}</p></div>}{visible.map(m=><article className="panel nx-notification-item" key={m.id}><div className="spread"><h3>{m.subject}</h3><span className="badge">{m.pinned?'Pinned · ':''}{m.priority} · {m.status}</span></div><p className="muted">{new Date(m.publishAt).toLocaleString()}</p><p style={{whiteSpace:'pre-wrap'}}><EmojiText value={m.content}/></p>{m.image&&<img className="owner-mail-image" src={m.image} alt="Notice illustration" loading="lazy"/>}{m.link&&<a className="button secondary" href={m.link} target="_blank" rel="noopener noreferrer">{m.linkLabel||'Open link'}</a>}<div className="row"><button className="secondary" onClick={()=>mark(m,m.status==='unread'?'read':'unread')}>{m.status==='unread'?'Mark read':'Mark unread'}</button><button className="secondary" onClick={()=>mark(m,m.status==='archived'?'read':'archived')}>{m.status==='archived'?'Restore':'Archive'}</button></div></article>)}</div></section>
}

export function OwnerWorkflowSettings({api}){
 const [items,setItems]=useState([]),[error,setError]=useState(''),[saving,setSaving]=useState('');
 const load=()=>api('/owner-workflows').then(x=>setItems(Array.isArray(x.items)?x.items:[])).catch(e=>setError(e.message));
 useEffect(()=>{load()},[api]);
 if(!items.length&&!error)return null;
 return <details className="panel"><summary>Custom global modules</summary>{error&&<p className="error">{error}</p>}{items.map(w=><section className="inner" key={w.key}><h3>{w.key}</h3><p>{w.description} · {w.trigger}</p><label className="row"><input type="checkbox" checked={w.enabled} onChange={e=>setItems(old=>old.map(x=>x.key===w.key?{...x,enabled:e.target.checked}:x))}/> Enabled in this server</label><DurationInput label="Cooldown" value={w.cooldown} onChange={v=>setItems(old=>old.map(x=>x.key===w.key?{...x,cooldown:v}:x))} policy={{base:'s',units:['h','m','s'],min:w.minimumCooldown,max:86400}}/><button className="secondary" disabled={saving===w.key} onClick={async()=>{setSaving(w.key);setError('');try{await api('/owner-workflows/'+w.key,{method:'PUT',body:{enabled:w.enabled,cooldown:w.cooldown}});await load();}catch(e){setError(e.message)}finally{setSaving('')}}}>{saving===w.key?'Saving…':'Save module settings'}</button></section>)}</details>
}
