import NxSelect from './nx_select.jsx';
import {warnUnsaved} from './save_feedback.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import React,{useEffect,useState} from 'react';
import EmbedBuilder from './embed_builder_ui.jsx';
import DeliveryPicker from './delivery_picker.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import {TablePage} from './workspace.jsx';
import {PanelList,PanelToolbar} from './panel_list_ui.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
const zones=Intl.supportedValuesOf?.('timeZone')??['Asia/Kolkata','America/New_York','Europe/London'];
const messageDefaults=()=>({name:'',channel:'',delivery:'bot',webhookName:'',webhookAvatar:'',webhookUrl:'',sendMode:'now',replyTo:'',local:'',timezone:'UTC',repeat:'once',message:{content:'',embeds:[]}});
const templateDefaults=()=>({name:'',category:'General',message:{content:'',embeds:[]}});
export default function MessageBuilderPage({api,resources,variables,setDirty,templates=false}){
 const kind=templates?'templates':'builder_messages',label=templates?'Template':'Message',page=templates?'Templates':'Message Builder',path='/collections/'+kind;
 const defaults=templates?templateDefaults:messageDefaults;
 const [scheduler,setScheduler]=useState(null);
 const [items,setItems]=useState([]),[editing,setEditing]=useState(null),[draft,setDraft]=useState(null),[baseline,setBaseline]=useState(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[jobs,setJobs]=useState([]);
 const dirty=draft!==null&&JSON.stringify(draft)!==JSON.stringify(baseline);
 useEffect(()=>{setDirty(dirty);return()=>setDirty(false)},[dirty]);
 const load=async()=>{try{const r=await api(path);setItems(r.items??[]);if(!templates){try{const j=await api('/schedule/jobs');setJobs(j.items??[]);const c=await api('/config/calendar');setScheduler(c)}catch(e){setStatus(e.message)}}return r.items??[]}catch(e){setStatus(e.message);return null}finally{setLoading(false)}};
 usePageRefresh(()=>!dirty&&!busy&&load());useEffect(()=>{load()},[kind]);
 const open=(row,copy=false)=>{setEditing(copy?{}:row??{});const v={...defaults(),...(row?.data??{})};if(copy)v.name+=' (copy)';setDraft(structuredClone(v));setBaseline(copy?defaults():structuredClone(v));setStatus('')};
 const back=()=>{if(dirty){warnUnsaved();return;}setEditing(null);setDraft(null);setBaseline(null);setStatus('')};
 const patch=(key,value)=>setDraft(x=>({...x,[key]:value}));
 const remove=async row=>{if(!row?.id||!confirm('Delete this saved '+label.toLowerCase()+'? Published Discord messages are not deleted.'))return;setBusy(true);try{await api(path+'/'+row.id+'?revision='+row.revision,{method:'DELETE'});setEditing(null);setDraft(null);setBaseline(null);setStatus('Deleted');await load()}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const save=async()=>{if(!draft.name.trim())throw Error('Enter a '+label.toLowerCase()+' name');if(editing.id&&!dirty)return editing;
  const r=await api(path+(editing.id?'/'+editing.id:''),{method:editing.id?'PUT':'POST',body:{data:draft,...(editing.id?{revision:editing.revision}:{})}});
  const rows=await load();const record=rows?.find(x=>x.id===r.id);if(!record)throw Error('Saved, but reload failed. Refresh the list before publishing.');
  setEditing(record);const saved={...defaults(),...record.data};setDraft(structuredClone(saved));setBaseline(structuredClone(saved));return record;};
 const run=async publish=>{if(publish&&!confirm(draft.sendMode==='schedule'?'Save and schedule this message?':draft.sendMode==='reply'?'Send a reply to the selected message?':'Publish this message to the selected channel?'))return;setBusy(true);setStatus('');try{const row=await save();if(publish){const r=await api('/messages/'+row.id+'/publish',{method:'POST',body:{revision:row.revision,confirm:true}});setStatus(r.warning??(r.publication.status==='scheduled'?'Scheduled successfully':'Published successfully'));const fresh=await load();setEditing(fresh?.find(x=>x.id===row.id)??{...row,publication:r.publication})}else setStatus('Changes saved')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const channelName=id=>resources.channels?.find(c=>c.id===id)?.name??id;
 const state=row=>{if(!row.publication)return 'Draft';let p=row.publication;if(p.revision!==row.revision)return 'Updated draft';if(p.status==='scheduled'){let j=jobs.find(x=>x.id===p.scheduleId);if(['completed','done','sent'].includes(j?.status))return 'Published';if(j?.status)return j.status[0].toUpperCase()+j.status.slice(1)}return p.status==='published'?'Published':'Scheduled'};
 const categories=[...new Set(items.map(x=>x.data.category||'General'))];
 if(!editing)return <><PanelList title={page} description={templates?'Create and organize reusable Discord message templates.':'Design, save and deliver custom messages to your server.'} createLabel={'Create '+label} items={items} loading={loading} status={status} onCreate={()=>open()} onOpen={open} onDuplicate={row=>open(row,true)} onDelete={remove} itemDetail={row=>templates?row.data.category||'General':row.data.channel?'# '+channelName(row.data.channel):'No destination'} itemStatus={templates?()=> 'Template':state} filters={templates?categories.map(value=>({value,label:value})):[...new Set(items.map(state))].map(value=>({value,label:value}))} filterValue={templates?row=>row.data.category||'General':state} searchText={row=>row.data.name+' '+(templates?row.data.category||'General':channelName(row.data.channel)||'')}/>
 {!templates&&<details className="panel nx-delivery-history"><summary><Lucide name="calendar"/> Scheduled deliveries & history</summary>{scheduler&&<div className="spread nx-panel-setting"><span><b>Scheduled message delivery</b><small className="muted">Existing scheduled announcements use this independent delivery switch.</small></span><button type="button" className="secondary nx-panel-switch" role="switch" aria-checked={scheduler.value.enabled} onClick={async()=>{if(!confirm('Change scheduled announcement delivery?'))return;try{await api('/config/calendar',{method:'PUT',body:{revision:scheduler.revision,value:{...scheduler.value,enabled:!scheduler.value.enabled}}});await load()}catch(e){setStatus(e.message)}}}>{scheduler.value.enabled?'On':'Off'}</button></div>}{jobs.map(j=><div key={j.id} className="listrow"><span><b>{j.data.name}</b><small>{new Date(j.due_at).toLocaleString()} · {j.status}</small></span>{['pending','paused'].includes(j.status)&&[j.status==='pending'?'pause':'resume','cancel'].map(a=><button key={a} className="secondary" onClick={()=>{if(confirm(a+' this schedule?'))api('/schedule/'+j.id+'/'+a,{method:'POST'}).then(load).catch(e=>setStatus(e.message))}}>{a}</button>)}</div>)}<TablePage api={api} path="/schedule/history" title="Delivered message history"/></details>}</>;
 return <div className="nx-panel-editor">
 <PanelToolbar title={editing.id?draft.name||label:'Create '+label} category={page} onBack={back} onDelete={editing.id?()=>remove(editing):null} onReset={()=>{setDraft(structuredClone(baseline));setStatus('Changes reset')}} onSave={()=>run(false)} onPublish={templates?null:()=>run(true)} dirty={dirty||!editing.id} busy={busy} publishLabel={draft.sendMode==='schedule'?'Schedule message':draft.sendMode==='reply'?'Send reply':'Publish message'}/>
 {status&&<div className="notice" role="status">{status}</div>}
 <section className="panel settings-card"><div className="nx-plain-heading"><Lucide name={templates?'file-text':'settings'}/><h2>{label} settings</h2></div><label className="field">{label} name<input maxLength={100} value={draft.name} placeholder={'Enter '+label.toLowerCase()+' name'} onChange={e=>patch('name',e.target.value)}/></label>
 {templates?<label className="field">Category<input list="nx-template-categories" maxLength={80} value={draft.category} onChange={e=>patch('category',e.target.value)}/><datalist id="nx-template-categories">{['General',...categories.filter(x=>x!=='General')].map(c=><option key={c}>{c}</option>)}</datalist></label>:<>
 <label className="field">Destination channel<ResourcePicker type="channel" value={draft.channel} onChange={v=>patch('channel',v)} resources={resources} sendable/></label>
 <div className="field"><span>Send type</span><div className="nx-panel-delivery-options">{[['now','send','Send now'],['reply','reply','Reply to message'],['schedule','calendar','Schedule']].map(([value,icon,text])=><button type="button" key={value} className="secondary" aria-pressed={draft.sendMode===value} onClick={()=>setDraft(x=>({...x,sendMode:value,...(value==='reply'?{delivery:'bot'}:{})}))}><Lucide name={icon}/>{text}</button>)}</div></div>
 <DeliveryPicker value={draft} disabled={draft.sendMode==='reply'} onChange={setDraft}/>
 {draft.sendMode==='reply'&&<label className="field">Message ID to reply to<input inputMode="numeric" value={draft.replyTo} onChange={e=>patch('replyTo',e.target.value)}/></label>}
 {draft.sendMode==='schedule'&&<><label className="field">Date and time<input type="datetime-local" value={draft.local} onChange={e=>patch('local',e.target.value)}/></label><label className="field">Timezone<input list="nx-zones" value={draft.timezone} onChange={e=>patch('timezone',e.target.value)}/><datalist id="nx-zones">{['UTC',...zones].map(x=><option key={x}>{x}</option>)}</datalist></label><label className="field">Repeat<NxSelect value={draft.repeat} onChange={e=>patch('repeat',e.target.value)}>{['once','daily','weekly','monthly'].map(x=><option key={x}>{x}</option>)}</NxSelect></label><p className="muted">Enable scheduled message delivery under Scheduled deliveries & history.</p></>}
 </>}</section>
 <section className="panel settings-card"><div className="nx-plain-heading"><Lucide name="message-square"/><h2>Message</h2></div><EmbedBuilder value={draft.message} onChange={v=>patch('message',v)} variables={variables} resources={resources} mentionSettings/></section>
 
 </div>
}
