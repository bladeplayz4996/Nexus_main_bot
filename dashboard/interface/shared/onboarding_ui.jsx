import OwnerSaveCard from './owner_save_ui.jsx';
import React,{useState,useEffect} from 'react';
import EmbedBuilder from './embed_builder_ui.jsx';
import {Card,PageHeader} from '../design/primitives.jsx';
const sample={'guild.name':'Example server','guild.id':'123456789012345678','inviter.name':'Alex','inviter.id':'123456789012345679','bot.name':'Nexus','bot.avatar':'https://cdn.discordapp.com/embed/avatars/0.png','links.dashboard':'https://example.com/guilds/123456789012345678','links.commands':'https://example.com/commands','links.support':'https://discord.gg/example'};
export default function Onboarding({request,onDirty}){
 const [data,setData]=useState(null),[value,setValue]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[history,setHistory]=useState([]);
 const dirty=!!data&&JSON.stringify(data.value)!==JSON.stringify(value);
 useEffect(()=>{onDirty?.(dirty);return()=>onDirty?.(false)},[dirty]);
 const run=async fn=>{setBusy(true);setError('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const load=()=>run(async()=>{const r=await request('/api/v1/owner-onboarding');setData(r);setValue(r.value);setHistory((await request('/api/v1/owner-onboarding/history')).items)});
 useEffect(()=>{load()},[]);
 return <Card><PageHeader title="Installation greeting" subtitle="Send a one-time DM to the verified inviter when Nexus joins. Editing or saving does not send a message."/>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 {!data?<button onClick={load} disabled={busy}>Retry</button>:<>
 {!data.linksConfigured&&<p className="notice">Configure PUBLIC_URL and SUPPORT_SERVER_URL before greetings can be delivered.</p>}
 <label className="switchline"><span>Enable inviter greeting</span><input type="checkbox" checked={value.enabled} onChange={e=>setValue({...value,enabled:e.target.checked})}/><span className="switchvisual"/></label>
 <EmbedBuilder global initialPreview value={value.message} variables={data.variables} previewContext={sample} onChange={message=>setValue({...value,message})}/>
 <p className="muted">Keep three link buttons using the dashboard, commands and support link variables. Preview uses fictional values.</p>
 <button className="secondary" disabled={busy||!data.defaults} onClick={()=>{if(!dirty||confirm('Replace draft with default?'))setValue(structuredClone(data.defaults))}}>Reset to default</button><OwnerSaveCard request={request} kind="onboarding" path="/api/v1/owner-onboarding" value={value} saved={data.value} revision={data.revision} onChange={setValue} onSaved={r=>{setData(old=>({...old,...r}));setValue(r.value)}} compact transfer={false} draftsEnabled={true}/>
 <details><summary>Saved history</summary>{history.map(n=><div className="row" key={n}><span>Saved snapshot</span><button className="secondary" onClick={()=>run(async()=>{if(!dirty||confirm('Replace draft?'))setValue((await request('/api/v1/owner-onboarding/history/'+n)).value)})}>Restore as draft</button></div>)}</details></>}
 </Card>
}
