import DurationInput from './duration_input.jsx';
import NxSelect from './nx_select.jsx';
import React from 'react';
import EmbedBuilder from './embed_builder_ui.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import DeliveryPicker from './delivery_picker.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
export const actionEvents=['join','leave','ban','unban','warn','timeout','timeout_removed','role_added','role_removed','level_up','message','message_deleted','ticket_open','ticket_close','giveaway_start','giveaway_end','boost'];
const types={send:'Send Message',send_channel:'Send to Channel',edit_message:'Edit Message',delete_message:'Delete Message',dm:'DM User',add_role:'Add Role',remove_role:'Remove Role',toggle_role:'Toggle Role',timeout:'Timeout Member',delay:'Delay'};
const fresh=type=>({type,...(['send','send_channel','dm','edit_message'].includes(type)?{message:{content:'',embeds:[]}}:{}),...(['send','send_channel'].includes(type)?{channel:'',delivery:'bot',deleteAfter:0}:{}),...(['add_role','remove_role','toggle_role'].includes(type)?{role:''}:{}),...(['timeout','delay'].includes(type)?{seconds:60}:{}),...(['edit_message','delete_message'].includes(type)?{target:'previous'}:{})});
export default function ActionEditor({value,onChange,resources,variables}){
 const steps=value??[],set=(i,v)=>onChange(steps.map((s,j)=>j===i?{...s,...v}:s)),move=(i,dir)=>{const a=[...steps];[a[i],a[i+dir]]=[a[i+dir],a[i]];onChange(a)};
 return <div className="field"><div className="spread"><h3>Action steps</h3><span className="badge">{steps.length}/8</span></div><p className="muted">Steps execute in order when the selected event occurs.</p>
 {steps.map((s,i)=><details key={i} className="inner nx-action-step" open><summary><span><Lucide name="chevron-down"/> {i+1}. {types[s.type]}</span></summary><div className="nx-action-controls"><button className="secondary" disabled={!i} onClick={()=>move(i,-1)} aria-label="Move step up"><Lucide name="chevron-up"/></button><button className="secondary" disabled={i===steps.length-1} onClick={()=>move(i,1)} aria-label="Move step down"><Lucide name="chevron-down"/></button><button className="secondary nx-danger-icon" onClick={()=>onChange(steps.filter((_,j)=>j!==i))} aria-label="Delete step"><Lucide name="trash-2"/></button></div>
 <label className="field">Action type<NxSelect value={s.type} onChange={e=>onChange(steps.map((x,j)=>j===i?fresh(e.target.value):x))}>{Object.entries(types).map(([v,t])=><option key={v} value={v}>{t}</option>)}<option disabled>Show Modal (requires live interaction)</option></NxSelect></label>
 {['send','send_channel'].includes(s.type)&&<><ResourcePicker type="channel" label={s.type==='send'?'Destination (empty = triggering channel)':'Destination'} resources={resources} value={s.channel??''} onChange={v=>set(i,{channel:v})}/><DeliveryPicker value={s} onChange={v=>set(i,v)}/></>}
 {['edit_message','delete_message'].includes(s.type)&&<label className="field">Target<NxSelect value={s.target??'previous'} onChange={e=>set(i,{target:e.target.value})}><option value="previous">Previous message sent by this action</option>{s.type==='delete_message'&&<option value="source">Triggering message</option>}</NxSelect></label>}
 {['send','send_channel','dm','edit_message'].includes(s.type)&&<EmbedBuilder value={s.message??{content:'',embeds:[]}} onChange={v=>set(i,{message:v})} resources={resources} variables={variables} mentionSettings/>}
 {['send','send_channel'].includes(s.type)&&<><DurationInput label="Delete after" value={s.deleteAfter??0} onChange={v=>set(i,{deleteAfter:v})} policy={{base:'s',units:['m','s'],min:0,max:300}} description="Set zero to keep the message."/><small className="muted">Ephemeral only works in live Discord interactions. Use DM User for a private event response.</small></>}
 {['add_role','remove_role','toggle_role'].includes(s.type)&&<ResourcePicker type="role" label="Role" assignable resources={resources} value={s.role??''} onChange={v=>set(i,{role:v})}/>}
 {s.type==='add_role'&&<DurationInput label="Temporary role duration" value={s.temporaryMinutes??0} onChange={v=>set(i,{temporaryMinutes:v})} policy={{base:'m',units:['d','h'],min:0,max:525600}} allowEmpty description="Set zero or leave blank for a permanent role."/>}
 {['timeout','delay'].includes(s.type)&&<DurationInput label="Duration" value={s.seconds??60} onChange={v=>set(i,{seconds:v})} policy={{base:'s',units:['d','h','m','s'],min:1,max:s.type==='delay'?86400:2419200}}/>}
 </details>)}<button className="secondary nx-create-panel" disabled={steps.length>=8} onClick={()=>onChange([...steps,fresh('send')])}><Lucide name="plus"/> Add step</button></div>
}
