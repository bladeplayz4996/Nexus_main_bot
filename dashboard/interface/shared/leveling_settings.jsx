import React,{useEffect,useState,useCallback} from 'react';
import {SectionDirectory,SectionHeading,useSectionRoute} from './section_navigation.jsx';
import {ConfigPage} from './workspace.jsx';
import ModuleHeading from './module_heading.jsx';
import NxSelect from './nx_select.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import EmbedBuilder from './embed_builder_ui.jsx';
import {FloatingSaveBar,savedFeedback} from './save_feedback.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {announcementDraft,effectiveProgression,newRewardRows,xpRates} from '../../../shared/leveling_settings.js';
import './leveling_settings.css';

export const LEVEL_SECTIONS=[
 {id:'announcements',title:'Announcements',description:'Choose where and how level-up messages appear.',icon:'message-square'},
 {id:'rewards',title:'Role rewards',description:'Configure roles earned at each level.',icon:'trophy'},
 {id:'behavior',title:'XP behavior',description:'Message XP, voice XP, eligibility and boost roles.',icon:'activity'},
 {id:'rank',title:'Rank card',description:'Customize the level card and preview.',icon:'image'}
];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const copy=x=>structuredClone(x);
function Stepper({label,value,onChange,min=0,max=1000}){
  const set=v=>onChange(Math.max(min,Math.min(max,Math.round(Number(v)||0))));
  return <div className="nx-level-stepper"><button type="button" className="secondary" aria-label={'Decrease '+label} disabled={value<=min} onClick={()=>set(value-1)}>−</button><input type="number" aria-label={label} min={min} max={max} value={value} onChange={e=>set(e.target.value)}/><button type="button" className="secondary" aria-label={'Increase '+label} disabled={value>=max} onClick={()=>set(value+1)}>+</button></div>;
}
const Switch=({label,description,value,onChange,disabled})=><label className="nx-level-switch switchline"><span><strong>{label}</strong>{description&&<small>{description}</small>}</span><input type="checkbox" role="switch" aria-label={label} checked={!!value} disabled={disabled} onChange={e=>onChange(e.target.checked)}/></label>;
function Choice({label,value,onChange,options}){
 return <fieldset className="nx-level-choice"><legend>{label}</legend><div>{options.map(([key,title,detail])=><label key={key} className={value===key?'selected':''}><input type="radio" name={label} checked={value===key} onChange={()=>onChange(key)}/><span><strong>{title}</strong><small>{detail}</small></span></label>)}</div></fieldset>;
}
const Section=({title,description,children,header})=><section className="panel settings-card nx-level-section"><div className="spread"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div>{header}</div>{children}</section>;
function ImportLevels({api,access}){
 const [mode,setMode]=useState('ignore'),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 if(!access?.owner)return null;
 const submit=async()=>{
  if(!file)return;
  try{
   if(file.size>500000)throw Error('Choose a JSON file under 500 KB.');
   const raw=JSON.parse(await file.text()),rows=Array.isArray(raw)?raw:raw.members??raw.players;
   if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('Use 1–500 records per file, with member ID and XP.');
   if(!confirm('Import raw XP for '+rows.length+' member(s)? Matching members’ message XP will be replaced. Other members and voice XP are preserved.'))return;
   setBusy(true);const r=await api('/xp-import',{method:'POST',body:{members:rows,guildId:raw.guildId,confirm:'IMPORT XP'}});setMessage('Imported '+r.imported+' members.');setMode('ignore');setFile(null);
  }catch(e){setMessage(e.message);}finally{setBusy(false);}
 };
 return <section className="panel nx-level-import"><div className="spread"><div><h3>Import levels</h3><p>Import XP from an exported JSON file. Other members’ experience stays unchanged.</p></div><NxSelect aria-label="Import levels" value={mode} onChange={e=>setMode(e.target.value)}><option value="ignore">Ignore</option><option value="json">Import JSON</option></NxSelect></div>{mode==='json'&&<div className="nx-level-import-form"><input type="file" accept=".json,application/json" aria-label="XP export file" onChange={e=>setFile(e.target.files?.[0])}/><small>Use a players or members array with Discord ID and numeric XP. Exported level formulas may differ.</small><button type="button" disabled={busy||!file} onClick={submit}>{busy?'Importing…':'Import experience'}</button></div>}{message&&<p role="status">{message}</p>}</section>;
}

function AnnouncementFields({levels,set,resources,variables}){
 const mode=levels.announcementMode;
 return <Section title="Announcements" description="The message members get when they level up.">
  <label className="field">Level-up announcement<NxSelect value={mode} onChange={e=>set('announcementMode',e.target.value)}><option value="off">Disabled</option><option value="source">Current channel</option><option value="custom">Custom channel</option><option value="dm">Direct message</option></NxSelect></label>
  {mode==='custom'&&<ResourcePicker label="Announcement channel" type="channel" resources={resources} value={levels.announce} onChange={v=>set('announce',v)}/>}
  {mode!=='off'&&<>
   <div className="nx-level-row"><span><strong>Minimum level for announcements</strong><small>Members below this level will not receive announcements.</small></span><Stepper label="Minimum announcement level" value={levels.announcementMinimum} onChange={v=>set('announcementMinimum',v)}/></div>
   <Switch label="Show role rewards" description="Display the roles received in the level-up message." value={levels.announcementShowRewards} onChange={v=>set('announcementShowRewards',v)}/>
   <Switch label="Only announce role rewards" description="Send an announcement only when a member receives a reward role." value={levels.announcementOnlyRewards} onChange={v=>set('announcementOnlyRewards',v)}/>
   <div className="nx-level-message"><h3>Level-up message</h3><EmbedBuilder value={levels.announcementMessage} onChange={v=>set('announcementMessage',v)} resources={resources} variables={[...new Set([...variables,'level','xp','role.name','role.mention'])]}/></div>
  </>}
 </Section>;
}

function BehaviorFields({levels,progression,setLevel,setProgression,resources}){
 const p=progression;
 const rate=Math.max(0,xpRates.indexOf(String(levels.xpRate)));
 return <>
  <Section title="XP behavior" description="How members earn experience from messages.">
   <div className="nx-level-rate"><strong>XP rate</strong><small>Configure the multiplier for message experience.</small><div className="nx-level-rate-labels">{xpRates.map((v,i)=><button type="button" className={i===rate?'active':''} key={v} onClick={()=>setLevel('xpRate',v)}>×{v}</button>)}</div><input type="range" aria-label="Message XP rate" min="0" max={xpRates.length-1} step="1" value={rate} onChange={e=>setLevel('xpRate',xpRates[Number(e.target.value)])}/></div>
   <div className="nx-level-filter"><strong>Roles</strong><small>Which roles earn XP</small><div className="nx-level-filter-grid"><NxSelect aria-label="Role eligibility" value={p.roleMode} onChange={e=>setProgression('roleMode',e.target.value)}><option value="except">Every role except</option><option value="only">Only selected roles</option></NxSelect><ResourcePicker type="roles" label="Select roles" resources={resources} value={p.excludedRoles} onChange={v=>setProgression('excludedRoles',v)}/></div></div>
   <div className="nx-level-filter"><strong>Channels</strong><small>Which channels earn XP</small><div className="nx-level-filter-grid"><NxSelect aria-label="Channel eligibility" value={p.channelMode} onChange={e=>setProgression('channelMode',e.target.value)}><option value="except">Every channel except</option><option value="only">Only selected channels</option></NxSelect><ResourcePicker type="channels" label="Select channels" resources={resources} value={p.excludedChannels} onChange={v=>setProgression('excludedChannels',v)}/></div></div>
   <Switch label="Reset on leave" description="Reset a member’s experience when they leave the server." value={levels.resetOnLeave} onChange={v=>setLevel('resetOnLeave',v)}/>
   <div className="nx-level-filter"><strong>Boost roles</strong><small>Members with these roles earn bonus XP.</small><ResourcePicker type="roles" label="Boost roles" resources={resources} value={p.bonusRoles} onChange={v=>setProgression('bonusRoles',v)}/><div className="nx-level-row"><span>XP multiplier (%)</span><Stepper label="Boost XP percent" min={100} max={500} value={p.multiplier} onChange={v=>setProgression('multiplier',v)}/></div></div>
  </Section>
  <Section title="Voice XP" description="Members earn XP for time spent in eligible voice channels." header={<Switch label="Enable voice XP" value={p.voiceEnabled} onChange={v=>setProgression('voiceEnabled',v)}/>}>
    {p.voiceEnabled&&<>
     <Choice label="Mode" value={p.voiceMode} onChange={v=>setProgression('voiceMode',v)} options={[['combined','Combined','Voice XP contributes to the same level as messages.'],['separate','Separate','Voice XP has its own levels and rewards.']]}/>
     <div className="nx-level-row"><span><strong>XP per minute</strong><small>Each eligible minute grants a random amount between these bounds.</small></span><div className="nx-level-between"><Stepper label="Minimum voice XP" value={p.voiceMin} max={100} onChange={v=>setProgression('voiceMin',v)}/><span>to</span><Stepper label="Maximum voice XP" value={p.voiceMax} max={100} onChange={v=>setProgression('voiceMax',v)}/></div></div>
     <small className="muted">The role and channel XP filters also apply to voice. AFK, deafened and lone members do not earn XP.</small>
    </>}
  </Section>
 </>;
}

function RewardFields({draft,setProgression,rows,setRows,resources={}}){
 const [kind,setKind]=useState('level_rewards');
 const separate=draft.progression.enabled&&draft.progression.voiceMode==='separate';
 const active=separate?kind:'level_rewards',data=rows[active]||[];
 const role=id=>resources.roles?.find(r=>r.id===id);
 const add=id=>{
  if(!id||data.length>=10||data.some(row=>row.data.role===id))return;
  setRows(prev=>({...prev,[active]:[...prev[active],{id:'new:'+id,data:{role:id,name:role(id)?.name||'Role',level:1}}]}));
 };
 const change=(id,v)=>setRows(prev=>({...prev,[active]:prev[active].map(r=>r.id===id?{...r,data:{...r.data,level:v}}:r)}));
 const remove=id=>setRows(prev=>({...prev,[active]:prev[active].filter(r=>r.id!==id)}));
 return <Section title="Role rewards" description="Roles members earn as they level up.">
  <Choice label="Role reward type" value={draft.progression.stackRewards?'stack':'highest'} onChange={v=>setProgression('stackRewards',v==='stack')} options={[['stack','Stack roles','Keep previously earned reward roles.'],['highest','Highest role only','Keep the highest eligible reward role.']]}/>
  <Switch label="Remove role on level down" description="Remove bot-granted reward roles when a member no longer meets the required level." value={draft.progression.removeRewardsOnLevelDown} onChange={v=>setProgression('removeRewardsOnLevelDown',v)}/>
  {separate&&<div className="nx-level-reward-tabs"><button type="button" className="secondary" aria-pressed={active==='level_rewards'} onClick={()=>setKind('level_rewards')}>Message rewards</button><button type="button" className="secondary" aria-pressed={active==='voice_level_rewards'} onClick={()=>setKind('voice_level_rewards')}>Voice rewards</button></div>}
  <div className="nx-level-filter"><div className="spread"><strong>Role rewards</strong><small>{data.length}/10</small></div><ResourcePicker type="role" assignable label="Select reward role" value="" resources={resources} onChange={add}/>{data.length>=10&&<small className="muted">Remove a reward to add another.</small>}</div>
  <div className="nx-level-reward-list">{[...data].sort((a,b)=>a.data.level-b.data.level).map(r=><div className="nx-level-reward-row" key={r.id}><Stepper label={'Level for '+(role(r.data.role)?.name||r.data.role)} min={1} value={r.data.level} onChange={v=>change(r.id,v)}/><span className="nx-level-role" title={role(r.data.role)?.name}><i style={{background:role(r.data.role)?.color||'var(--accent)'}}/>{role(r.data.role)?.name||'Missing role'}</span><button type="button" className="secondary" aria-label={'Delete '+(role(r.data.role)?.name||'reward')} onClick={()=>remove(r.id)}><Lucide name="trash-2" size={16}/></button></div>)}</div>
 </Section>;
}
export default function LevelingSettings(props){
 const {api,resources={},variables=[],access,catalog,setDirty}=props;
 const [area,setArea]=useSectionRoute('levelSection',['announcements','rewards','behavior','rank','settings'],null,()=>!dirty||confirm('Discard unsaved leveling changes?'));
 const section=area==='settings'?'behavior':area;
 const [records,setRecords]=useState(null),[draft,setDraft]=useState(null),[rows,setRows]=useState(null),[baseRows,setBaseRows]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[rankDirty,setRankDirty]=useState(false);
 const initial=records&&{levels:section==='announcements'?announcementDraft(records.levels.value,records.progression.value):records.levels.value,progression:section==='behavior'?effectiveProgression(records.progression.value):records.progression.value};
 const dirty=!!draft&&!!initial&&(!equal(draft,initial)||!equal(rows,baseRows))||rankDirty;
 useEffect(()=>{setDirty?.(dirty);return()=>setDirty?.(false)},[dirty,setDirty]);
 const markRank=useCallback(v=>setRankDirty(v),[]);
 useEffect(()=>{
  let alive=true;setRecords(null);setDraft(null);setRows(null);setBaseRows(null);setError('');setRankDirty(false);
  Promise.all([api('/config/levels'),api('/config/engagement_plus'),...(section==='rewards'?[api('/collections/level_rewards'),api('/collections/voice_level_rewards')]:[])]).then(([levels,progression,standard,voice])=>{
   if(!alive)return;
   setRecords({levels,progression});
   setDraft({levels:section==='announcements'?announcementDraft(levels.value,progression.value):copy(levels.value),progression:section==='behavior'?effectiveProgression(progression.value):copy(progression.value)});
   const rewardRows=section==='rewards'?{level_rewards:newRewardRows(standard.items||[],levels.value),voice_level_rewards:voice.items||[]}:null;
   setRows(rewardRows);setBaseRows(copy(rewardRows));
  }).catch(e=>{if(alive)setError(e.message)});
  return()=>{alive=false};
 },[section,api]);
 const setLevel=(key,value)=>setDraft(d=>({...d,levels:{...d.levels,[key]:value}}));
 const setProgression=(key,value)=>setDraft(d=>({...d,progression:{...d.progression,[key]:value}}));
 const toggle=async value=>{
  if(!records||busy)return;
  setBusy(true);setError('');
  try{const result=await api('/config/levels',{method:'PUT',body:{value:{...records.levels.value,enabled:value},revision:records.levels.revision}});setRecords(r=>({...r,levels:result}));setDraft(d=>({...d,levels:{...d.levels,enabled:value}}));savedFeedback();}
  catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const reset=()=>{setDraft(copy(initial));setRows(copy(baseRows));};
 const save=async()=>{
  setBusy(true);setError('');
  let nextLevels=copy(draft.levels),nextProgression=copy(draft.progression),r=records;
  try{
   if(section==='behavior'){
    if(nextProgression.voiceMin>nextProgression.voiceMax)throw Error('Voice XP minimum cannot exceed maximum.');
    nextProgression.enabled=true;
    nextProgression.voiceSkipDeaf=true;nextProgression.voiceSkipAfk=true;nextProgression.voiceMinimum=2;
    // An old disabled progression setting must not re-activate dormant reward rules.
    if(!records.progression.value.enabled&&!records.levels.value.rewardPolicyConfigured)nextProgression.rewardRules=false;
   }
   if(section==='rewards'){
    nextLevels.rewardPolicyConfigured=true;nextProgression.rewardRules=true;
    const virtual=rows.level_rewards.find(x=>x.legacy);
    if(virtual){nextLevels.rewardRole=virtual.data.role;nextLevels.rewardLevel=virtual.data.level;}
    else if(baseRows.level_rewards.some(x=>x.legacy)||nextLevels.rewardRole&&!rows.level_rewards.some(x=>x.data.role===nextLevels.rewardRole))nextLevels.rewardRole='';
    // Use existing revision-checked collection APIs. Keep already applied edits on retry.
    for(const kind of ['level_rewards','voice_level_rewards']){
     const path='/collections/'+kind,old=baseRows[kind];
     for(const deleted of old.filter(x=>!x.legacy&&!rows[kind].some(v=>v.id===x.id)))await api(path+'/'+deleted.id+'?revision='+deleted.revision,{method:'DELETE'});
     for(const item of rows[kind]){
      if(item.legacy)continue;
      const before=old.find(x=>x.id===item.id);
      if(!before)await api(path,{method:'POST',body:{data:item.data}});
      else if(!equal(before.data,item.data))await api(path+'/'+item.id,{method:'PUT',body:{data:item.data,revision:before.revision}});
     }
    }
   }
   // Config saves are independent and revision-checked.
   if(!equal(nextLevels,r.levels.value)){const levels=await api('/config/levels',{method:'PUT',body:{value:nextLevels,revision:r.levels.revision}});r={...r,levels};setRecords(r);}
   if(!equal(nextProgression,r.progression.value)){const progression=await api('/config/engagement_plus',{method:'PUT',body:{value:nextProgression,revision:r.progression.revision}});r={...r,progression};setRecords(r);}
   setDraft({levels:r.levels.value,progression:r.progression.value});
   if(section==='rewards'){
    const [standard,voice]=await Promise.all([api('/collections/level_rewards'),api('/collections/voice_level_rewards')]);
    const fresh={level_rewards:newRewardRows(standard.items||[],r.levels.value),voice_level_rewards:voice.items||[]};setRows(fresh);setBaseRows(copy(fresh));
   }
   savedFeedback();
  }catch(e){
   setError(e.message+' — some changes may have been saved. Reload saved settings before retrying.');
   // Re-read actual revisions rather than silently overwriting concurrent changes.
   try{const [levels,progression]=await Promise.all([api('/config/levels'),api('/config/engagement_plus')]);setRecords({levels,progression});setDraft({levels:section==='announcements'?announcementDraft(levels.value,progression.value):levels.value,progression:section==='behavior'?effectiveProgression(progression.value):progression.value});if(section==='rewards'){const [a,b]=await Promise.all([api('/collections/level_rewards'),api('/collections/voice_level_rewards')]);const fresh={level_rewards:newRewardRows(a.items||[],levels.value),voice_level_rewards:b.items||[]};setRows(fresh);setBaseRows(copy(fresh));}}catch{}
  }finally{setBusy(false);}
 };
 if(!section)return <><ModuleHeading title="Leveling" description="Configure experience and rewards for server members." enabled={records?records.levels.value.enabled:undefined} disabled={busy} onToggle={toggle}/>{error&&<p className="error">{error}</p>}<SectionDirectory hideHeading title="Leveling" description="" items={LEVEL_SECTIONS} onOpen={setArea}/></>;
 return <><SectionHeading parent="Leveling" title={LEVEL_SECTIONS.find(s=>s.id===section)?.title} description={LEVEL_SECTIONS.find(s=>s.id===section)?.description} onBack={()=>setArea(null)}/>{error&&<p role="alert" className="error">{error}</p>}
 {section==='rank'?<ConfigPage {...props} moduleKey="rank_card" spec={catalog.registry.rank_card} preview embedded hideModuleHeading setDirty={markRank}/>:
 !draft?<p className="muted">{error?'Unable to load leveling settings.':'Loading settings…'}</p>:<>
  {section==='announcements'&&<><ImportLevels api={api} access={access}/><AnnouncementFields levels={draft.levels} set={setLevel} resources={resources} variables={variables}/></>}
  {section==='behavior'&&<BehaviorFields levels={draft.levels} progression={draft.progression} setLevel={setLevel} setProgression={setProgression} resources={resources}/>}
  {section==='rewards'&&rows&&<RewardFields draft={draft} setProgression={setProgression} rows={rows} setRows={setRows} resources={resources}/>}
  {dirty&&<FloatingSaveBar label="Unsaved leveling changes" saving={busy} disabled={section==='behavior'&&draft.progression.voiceMin>draft.progression.voiceMax||section==='announcements'&&draft.levels.announcementMode==='custom'&&!draft.levels.announce} onSave={save} onReset={reset}/>}
 </>}
 </>;
}
