import React,{useEffect,useState,useCallback} from 'react';
const path='/api/v1/owner-whitelist';
export default function GuildWhitelist({request}){
 const [data,setData]=useState(null),[enabled,setEnabled]=useState(false),[allowed,setAllowed]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const load=useCallback(async()=>{setBusy(true);setError('');try{const r=await request(path);setData(r);setEnabled(r.enabled);setAllowed(r.allowed.join('\n'));}catch(e){setError(e.message);}finally{setBusy(false);}},[request]);
 useEffect(()=>{void load();},[]); // Initial fetch only; editing must not be overwritten by parent renders.
 const ids=[...new Set(allowed.split(/[\s,]+/).filter(Boolean))];
 const add=id=>setAllowed(prev=>[...new Set([...prev.split(/[\s,]+/).filter(Boolean),id])].join('\n'));
 const save=async()=>{
  if(!data||busy)return;
  if(ids.some(id=>!/^\d{17,20}$/.test(id))){setError('Enter valid Discord server IDs, one per line.');return;}
  const removing=enabled&&data.enabled&&data.guilds.filter(g=>data.allowed.includes(g.id)&&!ids.includes(g.id)).map(g=>g.name);
  if(enabled&&!data.enabled&&!confirm('Enable whitelist? All currently installed servers will be approved automatically. New installations must be approved.'))return;
  if(removing?.length&&!confirm('Remove access for '+removing.length+' installed server(s)? Nexus will leave them.'))return;
  setBusy(true);setError('');setMessage('');
  try{const r=await request(path,{method:'PUT',body:{revision:data.revision,enabled,allowed:ids,confirmRemoval:!!removing?.length}});setData(r);setEnabled(r.enabled);setAllowed(r.allowed.join('\n'));setMessage('Whitelist saved. Enforcement runs automatically.');}catch(e){setError(e.message);}finally{setBusy(false);}
 };
 return <section className="panel">
  <h2>Server whitelist</h2>
  <p>Restrict new server installations without changing the public bot setting or invite URLs.</p>
  {error&&<p className="error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {!data?<button disabled={busy} onClick={load}>{busy?'Loading…':'Retry'}</button>:<>
   <div className="inner spread"><b>{data.enabled?'Whitelist active':'Public access'}</b><small>{data.allowed.length} approved server(s)</small></div>
   <label className="row"><input type="checkbox" checked={enabled} disabled={busy} onChange={e=>setEnabled(e.target.checked)}/>Enable server whitelist</label>
   <p>Existing servers are automatically approved when enabling. If the database is unavailable, the bot will not leave any servers until access can be checked safely.</p>
   <label className="field"><span>Approved server IDs · one per line</span><textarea rows={6} value={allowed} disabled={busy} onChange={e=>setAllowed(e.target.value)} placeholder="123456789012345678"/></label>
   <div className="row"><button disabled={busy||enabled&&!data.enabled&&!data.ready} onClick={save}>Save whitelist</button><button className="secondary" disabled={busy} onClick={()=>{if(confirm('Discard unsaved whitelist changes and refresh?'))void load();}}>Refresh</button></div>
   {!data.ready&&<p>Discord gateway offline — enable after reconnecting.</p>}
   <h3>Installed servers</h3>
   {data.guilds.length?data.guilds.map(g=><div className="inner spread" key={g.id}><div><b>{g.name}</b><small style={{display:'block'}}>{g.id}</small></div>{ids.includes(g.id)?<small>Approved</small>:<button className="secondary" disabled={busy} onClick={()=>add(g.id)}>Approve</button>}</div>):<p>No connected servers.</p>}
  </>}
 </section>;
}
