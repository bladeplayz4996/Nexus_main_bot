import {SectionDirectory,SectionHeading,SubsectionCards,useSectionRoute} from './section_navigation.jsx';
import React,{useEffect,useState} from 'react';
import {autoModFields,autoModSections,filterCards,whitelistCards,nativePresets,nativeDraft,nativeActionLabels} from '../../../shared/automod_next.js';
import {validateNativeRule} from '../../../shared/native_automod_validation.js';
import {nickDefaults,nickVariables} from '../../../shared/auto_nickname.js';
import {PanelList,PanelToolbar} from './panel_list_ui.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import NxSelect from './nx_select.jsx';
import DurationInput from './duration_input.jsx';
import {FloatingSaveBar,savedFeedback} from './save_feedback.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import './engagement_panels.css';
import './automod_next.css';
import {BlocklistControl} from './blocklist_library_ui.jsx';

const durationPolicy={base:'s',units:['d','h','m','s'],min:1,max:2419200};
const labels={report:'Report',warn:'Warn',timeout:'Timeout',delete:'Delete message',none:'No additional response',kick:'Kick',ban:'Ban',lock:'Lock'};
const Section=({title,children,help})=><section className="panel nx-engagement-section"><h2>{title}</h2>{help&&<p className="muted">{help}</p>}{children}</section>;
const Switch=({label,help,value,onChange,disabled=false})=><div className="nx-engagement-setting"><div><b>{label}</b>{help&&<small className="muted">{help}</small>}</div><button className="nx-engagement-switch" type="button" role="switch" aria-label={label} aria-checked={!!value} disabled={disabled} onClick={()=>onChange(!value)}><span/></button></div>;
const Select=({label,value,onChange,options})=><label className="field">{label}<NxSelect value={value} onChange={e=>onChange(e.target.value)}>{options.map(([k,v])=><option key={k} value={k}>{v}</option>)}</NxSelect></label>;
function TagEditor({label,value=[],onChange,normalize=x=>x,max=1000,placeholder='Add item',validate=x=>!!x}){
 const [input,setInput]=useState(''),[error,setError]=useState('');
 function add(){const x=normalize(input.trim());if(!validate(x)){setError('Enter a valid '+label.toLowerCase()+'.');return}if(value.includes(x)){setError('Already added.');return}if(value.length>=max){setError('Limit reached.');return}onChange([...value,x]);setInput('');setError('')}
 return <div className="field nx-auto-tags"><b>{label}</b><div className="nx-auto-chips">{value.map(x=><span key={x} className="resource-chip"><span>{x}</span><button type="button" className="remove-chip" aria-label={'Remove '+x} onClick={()=>onChange(value.filter(y=>y!==x))}>×</button></span>)}</div><div className="nx-auto-inputrow"><input aria-label={label} value={input} placeholder={placeholder} onChange={e=>{setInput(e.target.value);setError('')}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}}/><button className="secondary" type="button" onClick={add}>Add</button></div>{error&&<small className="error">{error}</small>}</div>;
}
const pickerType={members:'users',roles:'roles',channels:'channels',categories:'categories',webhooks:'webhooks'};
function SettingField({id,draft,set,resources,extra}){
 const f=autoModFields[id],v=draft[id],change=x=>set(id,x);
 if(id==='multiplier'&&!draft.multiply)return null;
 if(id.endsWith('Duration')&&!['regularDuration','capDuration'].includes(id)&&draft[id.replace(/Duration$/,'Action')]!=='timeout')return null;
 if(f.type==='boolean')return <Switch label={f.label} help={f.description} value={v} onChange={change}/>;
 if(f.type==='select')return <Select label={f.label} value={v} onChange={change} options={f.choices.map(x=>[x,labels[x]??x])}/>;
 if(f.base)return <DurationInput label={f.label} value={v} onChange={change} policy={{base:f.base,units:f.units,min:f.min,max:f.max}}/>;
 if(f.type==='number'||f.type==='decimal')return <label className="field">{f.label}<input type="number" min={f.min} max={f.max} step={f.type==='decimal'?0.01:1} value={v??''} onChange={e=>change(e.target.value===''?'':Number(e.target.value))}/></label>;
 if(f.type==='channel')return <div className="field">{f.label}<ResourcePicker type="channel" value={v} onChange={change} resources={resources} label={f.label} sendable/></div>;
 if(f.type==='automod_list'){
  if(f.kind==='words'||f.kind==='domains')return <TagEditor label={f.label} value={v} onChange={change} normalize={f.kind==='domains'?x=>{try{return new URL(x.includes('://')?x:'https://'+x).hostname.toLowerCase()}catch{return x}}:x=>x.toLowerCase()} validate={f.kind==='domains'?x=>/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(x):x=>x.length>0&&x.length<=100} placeholder={f.kind==='domains'?'example.com':'Add word'}/>;
  return <div className="field"><ResourcePicker label={f.label} type={pickerType[f.kind]} value={v} onChange={change} resources={resources}/>{f.kind==='webhooks'&&<><small className="muted">{extra.webhookError}</small><TagEditor label="Webhook IDs" value={v} onChange={change} max={100} validate={x=>/^\d{17,22}$/.test(x)} placeholder="Webhook ID"/></>}</div>;
 }
 return null;
}
function Tabs({items,value,onChange}){return <SubsectionCards items={items} active={value} onChange={onChange}/>}
export function AutoModWorkspace({api,resources,setDirty}){
 const [filter,setFilter]=useState('Text Spam'),[white,setWhite]=useState('Spam'),[draft,setDraft]=useState(null),[base,setBase]=useState(null),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[extra,setExtra]=useState({}),[nativeDirty,setNativeDirty]=useState(false);
 const dirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(base);
 useEffect(()=>{setDirty(dirty||nativeDirty);return()=>setDirty(false)},[dirty,nativeDirty,setDirty]);
 const load=async()=>{try{const r=await api('/config/automod_next');setDraft(r.value);setBase(r.value);setRevision(r.revision);setStatus('');}catch(e){setStatus(e.message)}};
 const resourcesLoad=()=>api('/automod-resources').then(setExtra).catch(e=>setExtra({webhookError:e.message}));
 useEffect(()=>{load();resourcesLoad()},[]);usePageRefresh(()=>{if(!dirty&&!nativeDirty&&!busy){load();resourcesLoad()}});
 const set=(id,v)=>setDraft(d=>({...d,[id]:v}));
 const save=async()=>{setBusy(true);try{const r=await api('/config/automod_next',{method:'PUT',body:{revision,value:{...draft,configured:true}},feedback:false});setDraft(r.value);setBase(r.value);setRevision(r.revision);setStatus('');savedFeedback('AutoMod settings saved')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const [section,switchSection]=useSectionRoute('automodSection',['General','Filters','Discord AutoMod','Whitelist'],null,()=>{if(nativeDirty&&!confirm('Discard unsaved Discord rule changes?'))return false;setNativeDirty(false);return true});
 const res={...resources,webhooks:extra.webhooks??[],searchMembers:q=>api('/automod-resources?memberQuery='+encodeURIComponent(q))};
 const cards=section==='General'?autoModSections.General:section==='Filters'?filterCards[filter]:whitelistCards[white];
 const invalid=draft&&Object.entries(autoModFields).some(([k,f])=>['number','decimal'].includes(f.type)&&(!Number.isFinite(draft[k])||draft[k]<f.min||draft[k]>f.max||f.type==='number'&&!Number.isInteger(draft[k])));
 const sections=[{id:'General',title:'General',description:'Activation, response behavior, heat and incident channel.',icon:'settings'},{id:'Filters',title:'Filters',description:'Spam, links, content and mention filters.',icon:'shield-check'},{id:'Discord AutoMod',title:'Discord AutoMod',description:'Manage Discord-native AutoMod rules.',icon:'shield'},{id:'Whitelist',title:'Whitelist',description:'Trusted roles, users, channels and webhook exceptions.',icon:'users'}];
 if(!section)return <><SectionDirectory category="MODERATION" title="AutoMod" description="Choose a protection workspace. Changes to Nexus filters share one saved configuration." items={sections} onOpen={switchSection} dirty={dirty}/>{status&&<p className="notice">{status}</p>}{dirty&&<FloatingSaveBar onSave={save} onReset={()=>setDraft(structuredClone(base))} disabled={invalid} saving={busy}/>}</>;
 return <div className="nx-auto-page"><SectionHeading parent="AutoMod" title={section} description={sections.find(x=>x.id===section)?.description} onBack={()=>switchSection(null)}/>
 {section==='Discord AutoMod'?<NativeEditor api={api} resources={res} setDirty={setNativeDirty}/>:<>
 {status&&<p className="notice" role="status">{status}</p>}
 {!draft?<p>Loading settings…</p>:<>
 {!draft.configured&&<p className="notice">Existing moderation settings remain active until you save this new configuration. Enable AutoMod in General to activate the heat engine.</p>}
 {section==='Filters'&&<Tabs items={Object.keys(filterCards)} value={filter} onChange={setFilter}/>}
 {section==='Whitelist'&&<><Tabs items={Object.keys(whitelistCards)} value={white} onChange={setWhite}/><p className="muted">Exempt selected senders and resources from this filter group. Discord's native rules have independent exemptions.</p></>}
 <div className="nx-auto-grid">{cards.map(card=><Section key={card.title} title={card.title}>
 {card.keys.map(id=><SettingField key={id} id={id} draft={draft} set={set} resources={res} extra={extra}/>)}
 {card.keys.includes('domainList')&&<BlocklistControl kind="domain" api={api} draft={draft} set={set}/>}
 {card.keys.includes('strictWords')&&<BlocklistControl kind="word" api={api} draft={draft} set={set}/>}
 {card.title==='Status'&&<label className="field">AutoMod mode<input readOnly value="Heat System"/></label>}
 {card.title==='Word Blocklist'&&<p className="muted">Nexus includes categorized word and phrase lists. Review exceptions and enable only the categories appropriate for this server.</p>}
 {card.title==='Heat Settings'&&<p className="muted">Heat accumulates as members trigger filters and cools over time. A configured action takes effect when the threshold is reached.</p>}
 {card.title==='Malicious Links'&&<small className="muted">Phishing Database · {extra.intel?.malicious?.domains?.toLocaleString()??0} cached domains. Domain coverage is not comprehensive.</small>}
 {card.title==='NSFW Links'&&<small className="muted">StevenBlack adult-domain list · {extra.intel?.nsfw?.domains?.toLocaleString()??0} cached domains. Supported shorteners are inspected without visiting destinations.</small>}
 </Section>)}</div>
 {dirty&&<FloatingSaveBar onSave={save} onReset={()=>setDraft(structuredClone(base))} disabled={invalid} saving={busy}/>}
 </>}</>}
 </div>
}

function NativeEditor({api,resources,setDirty}){
 const [items,setItems]=useState([]),[draft,setDraft]=useState(null),[base,setBase]=useState(null),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[loading,setLoading]=useState(true),[createType,setCreateType]=useState(1);
 const dirty=!!draft&&(!draft.id||JSON.stringify(draft)!==JSON.stringify(base));
 useEffect(()=>{setDirty(dirty);return()=>setDirty(false)},[dirty,setDirty]);
 const load=async()=>{setLoading(true);try{setItems((await api('/native-automod')).items??[]);setStatus('')}catch(e){setStatus(e.message)}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);usePageRefresh(()=>!dirty&&!busy&&load());
 const confirmDiscard=()=>!dirty||confirm('Discard the unsaved rule changes?');
 const open=r=>{if(!confirmDiscard())return;if(draft?.id&&draft.id===r.id){setDraft(null);setBase(null);return}setDraft(structuredClone(r));setBase(structuredClone(r));setStatus('')};
 const create=t=>{if(!confirmDiscard())return;const d=nativeDraft(t);setDraft(d);setBase(null);setStatus('')};
 const patch=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const save=async()=>{setBusy(true);try{validateNativeRule(draft);const r=await api('/native-automod'+(draft.id?'/'+draft.id:''),{method:draft.id?'PUT':'POST',body:{rule:draft},feedback:false});setDraft(r);setBase(structuredClone(r));setItems(old=>old.some(x=>x.id===r.id)?old.map(x=>x.id===r.id?r:x):[...old,r]);savedFeedback('Discord rule saved');setStatus('')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const remove=async()=>{if(!draft.id||!confirm('Delete this live Discord AutoMod rule?'))return;setBusy(true);try{await api('/native-automod/'+draft.id+'?confirm=true',{method:'DELETE',feedback:false});setItems(x=>x.filter(r=>r.id!==draft.id));setDraft(null);setBase(null);setStatus('Rule deleted.')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const deactivate=async()=>{if(!confirmDiscard()||!confirm('Disable every enabled Discord AutoMod rule in this server?'))return;setBusy(true);try{const r=await api('/native-automod/deactivate',{method:'POST',body:{confirm:true}});setDraft(null);setBase(null);await load();setStatus(r.results.filter(x=>!x.ok).length?'Some rules could not be disabled. Refresh and review.':'Discord rules disabled.')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const renderRule=(r,isDraft=false)=><section key={r.id??'new'} className="panel nx-native-rule"><div className="nx-native-rule-head"><button type="button" className="secondary nx-native-expand" onClick={()=>isDraft&&!r.id?(confirmDiscard()&&setDraft(null)):open(r)} aria-expanded={isDraft}><span><b>{r.name}</b><small>{r.actions.map(a=>nativeActionLabels[a.type]).join(' · ')||'No response'} · {r.enabled?'Enabled':'Disabled'}{!r.id?' · Draft':''}</small></span><Lucide name={isDraft?'chevron-up':'chevron-down'}/></button>{isDraft?<Switch label="Enabled" value={draft.enabled} onChange={v=>patch('enabled',v)}/>:<Switch label="Enabled" value={r.enabled} onChange={v=>{if(confirmDiscard()){setBase(structuredClone(r));setDraft({...structuredClone(r),enabled:v});setStatus('')}}}/>}</div>{isDraft&&<NativeFields draft={draft} patch={patch} resources={resources} onDelete={remove} busy={busy}/>}</section>;
 return <div className="nx-auto-page"><p className="muted">Manage real rules in Discord. Creating or saving a rule requires Manage Server; native blocking occurs even when Nexus is offline.</p>
 <div className="nx-engagement-actions"><button className="secondary" disabled={busy} onClick={()=>{if(confirmDiscard()){setDraft(null);setBase(null);load()}}}>Refresh</button><button className="secondary nx-danger-icon" disabled={busy||!items.some(x=>x.enabled)} onClick={deactivate}>Deactivate</button><button className="secondary" disabled={busy} onClick={()=>create(createType)}>Create</button><button disabled={busy||!dirty} onClick={save}>Save</button></div>
 {status&&<p className="notice" role="status">{status}</p>}
 {loading&&<p>Loading live rules…</p>}
 {items.map(r=>renderRule(draft?.id===r.id?draft:r,draft?.id===r.id))}
 {draft&&!draft.id&&renderRule(draft,true)}
 <Section title="Create new rule" help="Choose a preset. Review and save before it is created in Discord.">
 <div className="nx-auto-grid">{nativePresets.map(([t,n])=><button type="button" key={t} className="secondary" disabled={busy} onClick={()=>create(t)}>{n}</button>)}</div>
 <Select label="Rule type" value={String(createType)} onChange={v=>setCreateType(Number(v))} options={nativePresets.map(([t,n])=>[String(t),n])}/><button type="button" className="secondary nx-create-panel" onClick={()=>create(createType)} disabled={busy}>+ Create new rule</button></Section>
 {dirty&&<FloatingSaveBar onSave={save} onReset={()=>base?setDraft(structuredClone(base)):setDraft(null)} saving={busy}/>}
 </div>
}
function NativeFields({draft:d,patch,resources,onDelete,busy}){
 const t=d.trigger_type,m=d.trigger_metadata??{},n=d.nexus??{action:'none',duration:120,channel:''};
 const meta=(k,v)=>patch('trigger_metadata',{...m,[k]:v});
 const nx=(k,v)=>patch('nexus',{...n,[k]:v});
 const responseTypes=t===6?[4,2]:[1,2,...([1,5].includes(t)?[3]:[])];
 const actions=d.actions??[];
 const changeAction=(type,k,v)=>patch('actions',actions.map(a=>a.type===type?{...a,metadata:{...a.metadata,[k]:v}}:a));
 const toggleAction=(type,v)=>patch('actions',v?[...actions,{type,metadata:type===3?{duration_seconds:120}:{}}]:actions.filter(a=>a.type!==type));
 const categories=d.exempt_channels.filter(id=>resources.channels?.find(c=>c.id===id)?.type===4),channels=d.exempt_channels.filter(id=>!categories.includes(id));
 return <div className="nx-auto-page"><label className="field">Rule name<input value={d.name} maxLength={100} onChange={e=>patch('name',e.target.value)}/></label>
 {[1,6].includes(t)&&<Section title="Keywords"><TagEditor label="Keywords" value={m.keyword_filter??[]} onChange={v=>meta('keyword_filter',v)} validate={x=>!!x&&x.length<=60}/><TagEditor label="Regex patterns" value={m.regex_patterns??[]} onChange={v=>meta('regex_patterns',v)} max={10} validate={x=>!!x&&x.length<=260}/><details><summary>Need help?</summary><p>Use an asterisk before or after a keyword to match word endings, beginnings or substrings. Discord uses Rust-compatible regular expressions.</p></details></Section>}
 {t===5&&<Section title="Mention limits"><label className="field">Mentions limit<input type="number" min="1" max="50" value={m.mention_total_limit??3} onChange={e=>meta('mention_total_limit',Number(e.target.value))}/></label><Switch label="Discord mention scope" help="Enable automatic detection of mention raids in the server." value={m.mention_raid_protection_enabled} onChange={v=>meta('mention_raid_protection_enabled',v)}/><p className="muted">For custom Nexus mention detection, configure Filters → Mention Spam.</p></Section>}
 {t===4&&<Section title="Types">{[[1,'Profanity'],[2,'Sexual Content'],[3,'Slurs']].map(([id,label])=><Switch key={id} label={label} value={m.presets?.includes(id)} onChange={v=>meta('presets',v?[...(m.presets??[]),id]:(m.presets??[]).filter(x=>x!==id))}/>)}</Section>}
 {t===3&&<p className="muted">Discord detects suspected spam content using its built-in classifier.</p>}
 <Section title="Discord Response">{responseTypes.map(type=>{const a=actions.find(x=>x.type===type);return <div key={type} className="nx-auto-response"><Switch label={nativeActionLabels[type]} value={!!a} onChange={v=>toggleAction(type,v)}/>
 {a&&type===1&&<label className="field">Custom explanation<input value={a.metadata?.custom_message??''} maxLength={150} onChange={e=>changeAction(type,'custom_message',e.target.value)}/></label>}
 {a&&type===2&&<ResourcePicker label="Rule log channel" type="channel" resources={resources} value={a.metadata?.channel_id??''} onChange={v=>changeAction(type,'channel_id',v)} sendable/>}
 {a&&type===3&&<DurationInput label="Timeout duration" value={a.metadata?.duration_seconds??120} onChange={v=>changeAction(type,'duration_seconds',v)} policy={durationPolicy}/>}</div>})}</Section>
 <Section title="Nexus Response" help="Optional additional action. Requires the Discord block response; permissions are checked when saving and when executing."><Select label="Action" value={n.action} onChange={v=>nx('action',v)} options={['none','report','warn','timeout','kick','ban','lock'].map(x=>[x,labels[x]])}/>{n.action==='timeout'&&<DurationInput label="Timeout duration" value={n.duration} policy={durationPolicy} onChange={v=>nx('duration',v)}/>}
 {n.action==='report'&&<ResourcePicker label="Report channel" type="channel" resources={resources} value={n.channel} onChange={v=>nx('channel',v)} sendable/>}</Section>
 {[1,4,6].includes(t)&&<Section title={t===4?'Exceptions':'Allowed Keywords'}><TagEditor label="Allowed keywords" value={m.allow_list??[]} onChange={v=>meta('allow_list',v)} max={t===4?1000:100} validate={x=>!!x&&x.length<=60}/></Section>}
 <Section title="Whitelist"><div className="field">Whitelisted roles<ResourcePicker type="roles" label="Roles" resources={resources} value={d.exempt_roles} onChange={v=>patch('exempt_roles',v)}/></div><div className="field">Whitelisted categories<ResourcePicker type="categories" label="Categories" resources={resources} value={categories} onChange={v=>patch('exempt_channels',[...channels,...v])}/></div><div className="field">Whitelisted channels<ResourcePicker type="channels" label="Channels" resources={resources} value={channels} onChange={v=>patch('exempt_channels',[...categories,...v])}/></div></Section>
 {d.id&&<button type="button" className="secondary nx-danger-icon" disabled={busy} onClick={onDelete}>Delete rule</button>}</div>
}
export function AutoNickWorkspace({api,resources,setDirty}){
 const path='/collections/auto_nick_panels';
 const [items,setItems]=useState([]),[legacy,setLegacy]=useState(null),[row,setRow]=useState(null),[draft,setDraft]=useState(null),[base,setBase]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[status,setStatus]=useState('');
 const dirty=!!draft&&(!row?.id||JSON.stringify(draft)!==JSON.stringify(base));
 useEffect(()=>{setDirty(dirty);return()=>setDirty(false)},[dirty,setDirty]);
 const load=async()=>{try{const r=await api(path);setItems(r.items??[]);setLegacy(await api('/config/auto_nicks'));setStatus('');return r.items??[]}catch(e){setStatus(e.message);return []}finally{setLoading(false)}};
 useEffect(()=>{load()},[]);usePageRefresh(()=>!dirty&&!busy&&load());
 const open=(r,copy=false)=>{const d=r?{...r.data}:{...nickDefaults};setRow(copy?{}:r??{});setDraft(d);setBase(structuredClone(d));setStatus('')};
 const set=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const back=()=>{if(dirty&&!confirm('Discard unsaved panel changes?'))return;setDraft(null);setRow(null)};
 const disableLegacy=async()=>{if(legacy?.value.enabled){const r=await api('/config/auto_nicks',{method:'PUT',body:{value:{...legacy.value,enabled:false},revision:legacy.revision},feedback:false});setLegacy(r)}};
 const save=async()=>{setBusy(true);try{const r=await api(path+(row.id?'/'+row.id:''),{method:row.id?'PUT':'POST',body:{data:draft,...(row.id?{revision:row.revision}:{})},feedback:false});const saved=(await api(path)).items.find(x=>x.id===r.id);if(!saved)throw Error('Panel saved; refresh to reload.');setRow(saved);setBase(saved.data);setDraft(saved.data);await disableLegacy();await load();savedFeedback('Nickname panel saved');setStatus('Panel saved.')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const remove=async r=>{if(!confirm('Delete this nickname panel? Existing member nicknames are not changed.'))return;setBusy(true);try{await disableLegacy();await api(path+'/'+r.id+'?revision='+r.revision,{method:'DELETE',feedback:false});setRow(null);setDraft(null);await load();setStatus('Panel deleted.')}catch(e){setStatus(e.message)}finally{setBusy(false)}};
 const label=r=>'Rename to '+r.data.nickname;
 const trigger=r=>r.data.trigger==='join'?'When a member joins the server':'When a member receives '+(resources.roles?.find(x=>x.id===r.data.role)?.name??'a role');
 if(!draft)return <><PanelList title="Auto Nick" description="Create automatic nickname rules for members joining the server or receiving a selected role." createLabel="New panel" items={items} loading={loading} status={status} onCreate={()=>open()} onOpen={open} onDuplicate={r=>open(r,true)} onDelete={remove} itemLabel={label} itemDetail={trigger} itemStatus={r=>r.data.enabled?'Enabled':'Disabled'} filters={[{value:'Enabled',label:'Enabled'},{value:'Disabled',label:'Disabled'}]}/>{legacy?.value.enabled&&!items.length&&<p className="notice">Your previous nickname rule is active. <button className="secondary" onClick={()=>open({data:{...nickDefaults,nickname:legacy.value.format}},true)}>Convert existing rule</button></p>}</>;
 const valid=draft.nickname.trim()&&(draft.trigger!=='role'||draft.role);
 return <div className="nx-auto-page"><PanelToolbar title="Nickname panel" category="Auto Nick" enabled={draft.enabled} onToggle={()=>set('enabled',!draft.enabled)} onBack={back} onSave={save} onReset={()=>setDraft(structuredClone(base))} onDelete={row.id?()=>remove(row):undefined} dirty={dirty&&!!valid} busy={busy}/>{status&&<p className="notice">{status}</p>}<Section title="Nickname configuration"><label className="field">Nickname *<input value={draft.nickname} maxLength={200} placeholder="[NEXUS] {username}" onChange={e=>set('nickname',e.target.value)}/></label><details><summary>Available variables</summary><div className="nx-auto-chips">{nickVariables.map(v=><button key={v} type="button" className="secondary" onClick={()=>set('nickname',draft.nickname+'{'+v+'}')}>{'{'+v+'}'}</button>)}</div></details><Select label="Nickname format" value={draft.format} onChange={v=>set('format',v)} options={['none','lowercase','uppercase','titlecase'].map(v=>[v,v==='titlecase'?'Title case':v[0].toUpperCase()+v.slice(1)])}/><Select label="Type" value={draft.trigger} onChange={v=>set('trigger',v)} options={[[ 'join','When a member joins the server'],['role','When a member receives a role']]}/>{draft.trigger==='role'&&<ResourcePicker type="role" label="Trigger role" value={draft.role} resources={resources} onChange={v=>set('role',v)}/>}<small className="muted">Discord nicknames are limited to 32 characters. Nexus must have Manage Nicknames and a higher role than the member. If several rules match one event, one saved rule is applied.</small><div className="nx-engagement-actions"><button type="button" className="secondary" onClick={back}>Cancel</button><button type="button" disabled={busy||!valid||!dirty} onClick={save}>{row.id?'Save':'Create'}</button></div></Section></div>
}
