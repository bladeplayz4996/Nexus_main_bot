import React,{useState,useEffect,useRef} from 'react';
import {PanelList,PanelToolbar} from './panel_list_ui.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import EmbedBuilder from './embed_builder_ui.jsx';
import NxSelect from './nx_select.jsx';
import {OwnerDialog} from './owner_save_ui.jsx';
import {feedDefaults,normalizeFeed,feedIntervals,feedVariables,artistProviders,youtubeIdentity} from '../../../shared/social_feed_settings.js';
import './social_release.css';
const labels={youtube:'YouTube',reddit:'Reddit',twitch:'Twitch',artist:'Artist Releases',rss:'RSS'},artistLabel={spotify:'Spotify',apple:'Apple Music',soundcloud:'SoundCloud',deezer:'Deezer'};
const titleOf=d=>d.name||d.creator||'New panel';
function Toggle({label,detail,value,onChange}){return <label className="nx-feed-toggle"><span><b>{label}</b>{detail&&<small>{detail}</small>}</span><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked)}/></label>}
function Section({title,detail,children}){return <section className="panel nx-feed-section"><h3>{title}</h3>{detail&&<p className="muted">{detail}</p>}{children}</section>}
function Selector({value,onChange,options,label}){return <NxSelect aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{options.map(([key,title])=><option key={key} value={key}>{title}</option>)}</NxSelect>}
function YouTubeDiagnosticResult({result}){
 if(!result)return null;
 return <div className="inner" role="status">
   <b>{result.state==='running'?'Testing Google API…':result.ok?'Google API reachable':'Google API check failed'}</b>
   <p className="muted">ENV: {result.configured?'Present':'Missing'} · Key format: {result.standardFormat?'Standard':'Check value'}{result.hasOuterWhitespace?' · Outer whitespace detected':''}</p>
   {result.message&&<p className={result.ok?'muted':'error'}>{result.message}</p>}
   {result.code&&<small>Code: {result.code}{Number.isFinite(result.ms)?' · '+result.ms+' ms':''}</small>}
   {(result.attempts??[]).map((a,i)=><div className="muted" key={a.host+i}>{a.host} · {a.code}{a.http?' · HTTP '+a.http:''} · {a.ms} ms</div>)}
 </div>;
}
function SourceSearch({api,platform,provider='apple',onSelect,initial=''}){
 const [query,setQuery]=useState(initial),[results,setResults]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[searched,setSearched]=useState(false),[diagnostic,setDiagnostic]=useState(null),[diagnosing,setDiagnosing]=useState(false);
 const guard=useRef(false),diagGuard=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{setResults([]);setSearched(false);setError('');setDiagnostic(null)},[provider]);
 const run=async()=>{
   if(guard.current||diagGuard.current)return;guard.current=true;setBusy(true);setSearched(false);setError('');setResults([]);setDiagnostic(null);
   try{
     const path='/social-feeds/'+platform+'/search?provider='+encodeURIComponent(provider)+'&q='+encodeURIComponent(query.trim());
     let x=await api(path);
     // YouTube returns immediately and completes provider work in the background.
     for(let i=0;x.state==='running'&&i<10;i++){
       await new Promise(resolve=>setTimeout(resolve,1700));
       if(!alive.current)return;
       x=await api(path);
     }
     if(x.state==='running'){setError('YouTube search is still running. Retry shortly.');return;}
     if(x.ok===false){setError(x.error??'YouTube search failed');setDiagnostic({...x.diagnostics,state:'complete',ok:false});return;}
     setResults(x.items??[]);setSearched(true);
   }catch(e){setError(e.message)}finally{guard.current=false;setBusy(false)}
 };
 const diagnose=async()=>{
   if(diagGuard.current||guard.current)return;diagGuard.current=true;setDiagnosing(true);setDiagnostic(null);setError('');
   try{
     for(let i=0;i<10;i++){
       if(!alive.current)return;
       const d=await api('/social-feeds/youtube/diagnostics');
       if(!alive.current)return;
       setDiagnostic(d);if(d.state==='complete')return;
       await new Promise(resolve=>setTimeout(resolve,1300));
     }
     if(alive.current)setError('Diagnostics is still running. Try again shortly.');
   }catch(e){if(alive.current)setError('Diagnostic request failed: '+e.message)}
   finally{diagGuard.current=false;if(alive.current)setDiagnosing(false)}
 };
 const youtube=platform==='youtube',directId=youtube?youtubeIdentity(query)?.id:null;
 return <div className="nx-source-search-box">
   <form onSubmit={e=>{e.preventDefault();if(!busy&&!diagnosing&&query.trim())run()}} className="nx-feed-search">
     <input aria-label="Search source" placeholder={youtube?'Channel name, @handle, URL or UC ID':platform==='reddit'?'Subreddit name':platform==='artist'?'Artist name':'Twitch channel name'} value={query} disabled={busy||diagnosing} maxLength={100} onChange={e=>setQuery(e.target.value)}/>
     <button disabled={busy||diagnosing||!query.trim()}>{busy?'Searching…':'Search'}</button>
   </form>
   {youtube&&<div className="row">
     <button type="button" className="secondary" disabled={diagnosing||busy} onClick={diagnose}>{diagnosing?'Testing API…':'Test YouTube API'}</button>
     {directId&&<button type="button" className="secondary" disabled={busy||diagnosing} onClick={()=>onSelect({id:directId,name:directId,url:'https://www.youtube.com/channel/'+directId,unverified:true})}>Use ID without lookup</button>}
   </div>}
   {error&&<p className="error" role="alert">{error}</p>}
   {youtube&&<YouTubeDiagnosticResult result={diagnostic}/>}
   {searched&&!results.length&&!busy&&<p className="muted">No matching results.</p>}
   <div className="nx-search-results">{results.map(x=><button key={x.id} type="button" className="secondary" onClick={()=>onSelect(x)}>{x.image&&<img src={x.image} alt="" onError={e=>e.currentTarget.hidden=true}/>}<span><b>{x.name}</b><small>{x.nsfw?'Age-restricted · ':''}{x.unverified?'Unverified channel ID · ':''}{x.id}</small></span><span>Choose →</span></button>)}</div>
 </div>
}

export default function SocialFeedPage({platform,api,resources,variables,setDirty}){
 const path='/social-feeds/'+platform,title=labels[platform];const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[draft,setDraft]=useState(null),[base,setBase]=useState(null),[record,setRecord]=useState(null),[artistPopup,setArtistPopup]=useState(false),[provider,setProvider]=useState('spotify'),[busy,setBusy]=useState(false),[choosing,setChoosing]=useState(false),[keyword,setKeyword]=useState('');
 const dirty=!!draft&&JSON.stringify(base)!==JSON.stringify(draft);
 useEffect(()=>{setDirty(dirty);return()=>setDirty(false)},[dirty]);
 const load=async()=>{setLoading(true);try{setRows((await api(path)).items??[]);setError('')}catch(e){setError(e.message)}finally{setLoading(false)}};
 useEffect(()=>{load();setDraft(null);setArtistPopup(false)},[platform]);
 const update=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const open=(r)=>{const d={...normalizeFeed(r.data),version:2};setRecord(r);setDraft(d);setBase(structuredClone(d));setChoosing(false);setKeyword('');setError('');window.scrollTo(0,0)};
 const create=(result)=>{const d={...feedDefaults(platform),...(result?{creator:result.id,name:result.name,provider,artistImage:result.image||'',artistUrl:result.url||''}:{})};setRecord(null);setDraft(d);setBase(null);setKeyword('');setChoosing(!result);setArtistPopup(false);setError('');window.scrollTo(0,0)};
 const back=()=>{if(!busy&&(!dirty||confirm('Discard unsaved panel changes?'))){setDraft(null);setRecord(null);setError('');load();window.scrollTo(0,0)}};
 const save=async()=>{if(busy||!draft.creator||!draft.channel)return;setBusy(true);setError('');try{await api(path+(record?'/'+encodeURIComponent(record.id):''),{method:record?'PUT':'POST',body:{data:draft,revision:record?.revision}});setDraft(null);setRecord(null);await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const remove=async(r)=>{if(!r||busy||!confirm('Delete this feed panel? Existing Discord messages will remain.'))return;setBusy(true);try{await api(path+'/'+encodeURIComponent(r.id)+'?revision='+r.revision,{method:'DELETE'});setDraft(null);setRecord(null);await load()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const chosen=x=>{setDraft(d=>({...d,creator:x.id,name:x.name}));setChoosing(false)};
 const addKeywords=()=>{const words=keyword.split(',').map(s=>s.trim()).filter(Boolean);update('keywords',[...new Set([...draft.keywords,...words])].slice(0,30));setKeyword('')};
 if(!draft)return <>{error&&<p className="error">{error}</p>}<PanelList title={title} description="Track a source and send new updates to a Discord channel." createLabel={platform==='artist'?'Track an artist':'New '+title+' panel'} items={rows} onCreate={()=>platform==='artist'?setArtistPopup(true):create()} onOpen={open} onDelete={remove} itemLabel={r=>titleOf(r.data)} itemDetail={r=>((r.data.provider&&platform==='artist'?artistLabel[r.data.provider]+' · ':'')+(resources.channels?.find(c=>c.id===r.data.channel)?.name??'Destination unavailable')+(r.error?' · '+r.error:r.status?' · '+r.status:''))} itemStatus={r=>r.data.enabled?'Enabled':'Disabled'} loading={loading}/>{artistPopup&&<OwnerDialog title="Track an artist" onClose={()=>setArtistPopup(false)}><div className="nx-artist-providers">{artistProviders.map(p=><button key={p} disabled={false} className="secondary" aria-pressed={provider===p} onClick={()=>setProvider(p)}>{artistLabel[p]}</button>)}</div><SourceSearch key={provider} api={api} platform="artist" provider={provider} onSelect={create}/></OwnerDialog>}</>;
 const d=draft,selected=d.creator&&d.name;
 return <div className="nx-social-editor"><PanelToolbar category={title} title={titleOf(d)} onBack={back} onDelete={record?()=>remove(record):null} onSave={save} onReset={()=>{setDraft(base?structuredClone(base):{...feedDefaults(platform),...(platform==='artist'?{creator:d.creator,name:d.name,provider:d.provider,artistImage:d.artistImage,artistUrl:d.artistUrl}:{})});setChoosing(!base&&platform!=='artist');setKeyword('')}} enabled={d.enabled} onToggle={v=>update('enabled',v)} dirty={dirty} busy={busy}/>{error&&<p className="error" role="alert">{error}</p>}
 <Section title={platform==='artist'?'Selected artist':title+' source'} detail={platform==='artist'?artistLabel[d.provider]:'Choose the source you want Nexus to follow.'}>
 {selected&&<div className="nx-feed-identity">{platform==='artist'&&d.artistImage&&<img src={d.artistImage} alt="" onError={e=>e.currentTarget.hidden=true}/>}<div><b>{d.name}</b><small>{d.creator}</small></div>{platform!=='artist'&&<button className="secondary" onClick={()=>setChoosing(v=>!v)}>Change</button>}</div>}
 {platform==='rss'?<label className="field">RSS URL<input value={d.creator} onChange={e=>setDraft(v=>({...v,creator:e.target.value,name:e.target.value.slice(0,100)}))}/></label>:platform!=='artist'&&(!selected||choosing)&&<SourceSearch api={api} platform={platform} onSelect={chosen}/>}
 </Section><Section title="Channel" detail="Destination for notifications"><ResourcePicker type="channel" label="Discord channel" sendable value={d.channel} onChange={v=>update('channel',v)} resources={resources}/></Section>
 {platform!=='artist'&&platform!=='rss'&&<Section title="Feed type" detail={platform==='youtube'?'Polling interval; notifications depend on YouTube feed availability. Use Ultra for important channels.':'Polling frequency; delivery is subject to provider availability.'}><Selector label="Feed type" value={d.speed} onChange={v=>update('speed',v)} options={Object.entries(feedIntervals[platform]).map(([k,n])=>[k,({minute:'Ultra',quick:'Quick',fast:'Fast',slow:'Slow'}[k]??k)+' · '+(n>=60?n/60+' hour(s)':n+' minute'+(n===1?'':'s'))])}/></Section>}
 {platform==='youtube'&&<Section title="Categories" detail="Video category detection uses YouTube metadata. If the API is unavailable, all three categories must be selected for unclassified RSS notifications. Shorts detection is best effort.">{[['videos','Videos'],['shorts','Shorts'],['live','Live / scheduled']].map(([k,label])=><label className="nx-feed-check" key={k}><input type="checkbox" checked={d.categories.includes(k)} onChange={e=>update('categories',e.target.checked?[...d.categories,k]:d.categories.filter(x=>x!==k))}/>{label}</label>)}</Section>}
 {platform==='reddit'&&<Section title="Keyword filters" detail="If configured, at least one keyword must match the title or body."><form className="nx-feed-search" onSubmit={e=>{e.preventDefault();addKeywords()}}><input placeholder="Type keywords, separated by commas" value={keyword} onChange={e=>setKeyword(e.target.value)} maxLength={500}/><button>Add</button></form><div className="nx-feed-chips">{d.keywords.map(k=><button className="secondary" key={k} onClick={()=>update('keywords',d.keywords.filter(x=>x!==k))}>{k} ×</button>)}</div></Section>}
 <Section title="Notification roles" detail="Only selected roles can be pinged through the {ping.roles} variable."><ResourcePicker type="roles" label="Roles" value={d.roles} onChange={v=>update('roles',v)} resources={resources}/></Section>
 {platform!=='artist'&&<Section title="Message" detail="Use Nexus's global message editor for text, embeds or components."><EmbedBuilder value={d.message} onChange={v=>update('message',v)} resources={resources} variables={[...new Set([...feedVariables,...variables.filter(x=>x.startsWith('server.')||x.startsWith('bot.'))])]} /></Section>}
 {platform==='reddit'&&<Section title="Submission filters"><label className="field">Minimum score<input type="number" min="0" max="1000000" value={d.minScore} onChange={e=>update('minScore',Number(e.target.value))}/><small>Positive scores wait at least 15 minutes.</small></label><label className="field">Minimum post age (minutes)<input type="number" min="0" max="10080" value={d.minAge} onChange={e=>update('minAge',Number(e.target.value))}/><small>0 disables; maximum 7 days.</small></label><label className="field">NSFW filtering<Selector label="NSFW filtering" value={d.nsfw} onChange={v=>update('nsfw',v)} options={ [['exclude','Exclude NSFW'],['none','None (NSFW only in age-restricted channels)'],['only','Only NSFW']]}/></label><label className="field">Spoiler filtering<Selector label="Spoiler filtering" value={d.spoilers} onChange={v=>update('spoilers',v)} options={ [['none','None'],['exclude','Exclude spoilers'],['only','Only spoilers']]}/></label></Section>}
 {platform==='twitch'&&<><Section title="Live notification behavior"><Toggle label="Auto refresh" detail="Refresh the existing live message every five minutes." value={d.autoRefresh} onChange={v=>update('autoRefresh',v)}/><label className="field">End of stream<Selector label="End of stream" value={d.endAction} onChange={v=>update('endAction',v)} options={ [['none','Do nothing'],['edit','Mark message as ended'],['delete','Delete previous notification']]}/></label><Toggle label="Publish messages" detail="Crosspost to announcement followers when supported." value={d.publish} onChange={v=>update('publish',v)}/></Section><Section title={'Requirements · '+d.requirements.length+'/10'} detail="All requirements must be satisfied before posting.">{d.requirements.map((r,i)=><div className="nx-feed-requirement" key={i}><Selector label="Requirement" value={r.type} options={ [['viewers','Minimum viewers'],['category','Category name'],['language','Language code'],['title','Title contains']]} onChange={v=>update('requirements',d.requirements.map((x,j)=>j===i?{type:v,value:''}:x))}/><input aria-label="Requirement value" value={r.value} type={r.type==='viewers'?'number':'text'} min="0" onChange={e=>update('requirements',d.requirements.map((x,j)=>j===i?{...x,value:e.target.value}:x))}/><button className="secondary" onClick={()=>update('requirements',d.requirements.filter((_,j)=>j!==i))}>×</button></div>)}<button className="secondary" disabled={d.requirements.length>=10} onClick={()=>update('requirements',[...d.requirements,{type:'viewers',value:'1'}])}>+ Add requirement</button></Section></>}
 {platform==='artist'&&<Section title="Release schedule"><Toggle label="Fast lane" detail="Check every 10 minutes instead of every hour." value={d.fastLane} onChange={v=>update('fastLane',v)}/><Toggle label="Release timing" detail="Wait until the release date reaches your local time." value={d.releaseTiming} onChange={v=>update('releaseTiming',v)}/>{d.releaseTiming&&<><label className="field">Time zone (IANA)<input value={d.timezone} placeholder="Asia/Kolkata" onChange={e=>update('timezone',e.target.value)}/></label><label className="field">Release time<input type="time" value={d.releaseHour} onChange={e=>update('releaseHour',e.target.value)}/></label></>}</Section>}
 <div className="panel nx-feed-save"><small>{!d.creator?'Choose a source to continue.':!d.channel?'Choose a destination channel.':'Your panel is ready to save.'}</small><button className="secondary" disabled={busy} onClick={back}>Back</button><button disabled={busy||!d.creator||!d.channel||!dirty} onClick={save}>{busy?'Saving…':'Save changes'}</button></div></div>;
}
