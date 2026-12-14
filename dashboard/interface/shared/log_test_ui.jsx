import NxSelect from './nx_select.jsx';
import React,{useState} from 'react';
import {logSections,eventLabel} from '../../../shared/log_catalog.js';
import ResourcePicker from './role_picker_ui.jsx';
export function LogTest({api,resources}){
 const [event,setEvent]=useState('message_edit'),[channel,setChannel]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 return <section className="panel"><h2>Test audit delivery</h2><p>Test the saved delivery mode and route, or choose a destination. No actual moderation action is performed.</p>
 <label className="field">Event<NxSelect value={event} onChange={e=>setEvent(e.target.value)}>{Object.entries(logSections).map(([group,{title,events}])=><optgroup key={group} label={title}>{events.map(x=><option key={x} value={x}>{eventLabel(x)}</option>)}</optgroup>)}</NxSelect></label>
 <ResourcePicker type="channel" label="Destination override (optional)" value={channel} onChange={setChannel} resources={resources}/>
 <button disabled={busy} onClick={async()=>{setBusy(true);setStatus('');try{await api('/log-test',{method:'POST',body:{event,channel}});setStatus('Test log sent.');}catch(e){setStatus(e.message);}finally{setBusy(false);}}}>{busy?'Sending…':'Send Test Log'}</button>
 {status&&<p role="status">{status}</p>}</section>;
}
