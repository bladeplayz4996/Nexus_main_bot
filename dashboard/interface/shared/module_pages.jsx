import LevelingSettings from './leveling_settings.jsx';
import {SubsectionCards,SectionDirectory,SectionHeading,useSectionRoute} from './section_navigation.jsx';
import LevelRewardsEditor from './level_rewards_editor.jsx';
import NxSelect from './nx_select.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import ResourcePicker from './role_picker_ui.jsx';
import {canAccessPage} from '../../../shared/dashboard_access.js';
import React, { useState, useEffect } from 'react';
import { useDirtySources } from './dirty_sources.js';
import { ConfigPage, CollectionPage, TablePage } from './workspace.jsx';

export function GroupedModule({ title, items, catalog, hideHeading=false, ...props }) {
  const {forSource}=useDirtySources(props.setDirty);
  const modules=new Map();
  for(const [,key,fields,preview] of items){
    if(key==='leaderboard'||key==='level_rewards'||key==='voice_level_rewards')continue;
    const before=modules.get(key);
    modules.set(key,{fields:fields===null||fields===undefined||before?.fields===null?null:[...new Set([...(before?.fields??[]),...fields])],preview:!!(preview||before?.preview)});
  }
  if(items.some(x=>x[1]==='level_rewards')&&modules.has('engagement_plus')){
    const entry=modules.get('engagement_plus');if(entry.fields)entry.fields=[...new Set([...entry.fields,'rewardRules','stackRewards'])];
  }
  return <>{!hideHeading&&<div className="pageheading"><div><span className="eyebrow">Server engagement</span><h1>{title}</h1><p>Manage the related settings and rewards in one workspace.</p></div></div>}
    {[...modules].filter(([key])=>key!=='rank_card').map(([key,{fields,preview}])=><ConfigPage key={key} {...props} moduleKey={key} spec={catalog.registry[key]} fieldKeys={fields} preview={preview} embedded setDirty={forSource(key)}/>)}
    {items.some(x=>x[1]==='level_rewards')&&<LevelRewardsEditor kind="level_rewards" {...props} setDirty={forSource('level_rewards')}/>}
    {items.some(x=>x[1]==='voice_level_rewards')&&<LevelRewardsEditor kind="voice_level_rewards" {...props} setDirty={forSource('voice_level_rewards')}/>}
    {modules.has('rank_card')&&<ConfigPage {...props} moduleKey="rank_card" spec={catalog.registry.rank_card} preview embedded setDirty={forSource('rank_card')}/>}
    {items.some(x=>x[1]==='leaderboard')&&<TablePage api={props.api} path="/leaderboard" title="Server leaderboard"/>}
  </>;
}

const announcements = [
  ['join','Join Announcement','user-round-plus','Welcome members as they arrive.'],
  ['leave','Leave Announcement','user-round-minus','Say goodbye when a member leaves.'],
  ['ban','Ban Announcement','gavel','Publish a message when a member is banned.'],
  ['boost','Boost Announcement','gem','Celebrate server boosts.'],
  ['role_reward','Role Reward Announcement','trophy','Celebrate earned level roles.']
];

export function AnnouncementPage({catalog,...props}){
  const [active,setActive]=useState(()=>{const value=new URLSearchParams(location.search).get('announcement');return announcements.some(x=>x[0]===value)?value:null}),[tab,setTab]=useState(()=>{const value=new URLSearchParams(location.search).get('tab');return ['join','welcome_dm','welcome_image'].includes(value)?value:'join'}),[records,setRecords]=useState({}),[busy,setBusy]=useState({}),[feedback,setFeedback]=useState(''),[statusLoading,setStatusLoading]=useState(false);
  const {dirty,forSource}=useDirtySources(props.setDirty);
  const visible=announcements.filter(([key])=>canAccessPage(props.access,({join:'Welcome',leave:'Leave',ban:'Ban announcements',boost:'Boost announcements',role_reward:'Role Reward Announcement'})[key]));
  const load=async()=>{
    setStatusLoading(true);
    try{
      const result=await props.api('/announcement-status');
      if(result.records){setRecords(result.records);if(result.unavailable?.length)setFeedback('Some statuses are temporarily unavailable. You can still open their settings.');}
      else { // compatibility with older API fixtures/partial deployments
        const rows=await Promise.allSettled(visible.map(async ([key])=>[key,await props.api('/config/'+key)]));
        setRecords(Object.fromEntries(rows.filter(x=>x.status==='fulfilled').map(x=>x.value)));
      }
    }catch(e){setFeedback(e.message+' — you can still open individual settings.');}
    finally{setStatusLoading(false);}
  };
  usePageRefresh(()=>!active&&!statusLoading&&load());
  useEffect(()=>{if(!active)void load();},[active,props.api]);
  const toggle=async key=>{
    const row=records[key];if(!row||busy[key])return;
    setBusy(x=>({...x,[key]:true}));setFeedback('');
    try{const result=await props.api('/config/'+key,{method:'PUT',body:{value:{...row.value,enabled:!row.value.enabled},revision:row.revision}});setRecords(x=>({...x,[key]:result}));setFeedback('Changes saved successfully');}
    catch(e){setFeedback(e.message);await load();}
    finally{setBusy(x=>({...x,[key]:false}));}
  };
  const detail=active&&visible.find(a=>a[0]===active);
  useEffect(()=>{if(active&&!detail)setActive(null)},[active,detail]);
  const urlFor=(key,nextTab)=>{const u=new URL(location.href);if(key){u.searchParams.set('announcement',key);if(key==='join'&&nextTab!=='join')u.searchParams.set('tab',nextTab);else u.searchParams.delete('tab')}else{u.searchParams.delete('announcement');u.searchParams.delete('tab')}return u.pathname+u.search;};
  useEffect(()=>{const back=()=>{const params=new URLSearchParams(location.search),next=params.get('announcement'),nextTab=params.get('tab')||'join';if(next===active&&nextTab===tab)return;if(dirty&&!confirm('Discard unsaved edits?')){history.pushState({nexusAnnouncement:true},'',urlFor(active,tab));return;}setActive(visible.some(x=>x[0]===next)?next:null);setTab(['join','welcome_dm','welcome_image'].includes(nextTab)?nextTab:'join');setFeedback('')};window.addEventListener('popstate',back);return()=>window.removeEventListener('popstate',back)},[active,tab,dirty,props.access]);
  const goBack=()=>{if(!dirty||confirm('Discard unsaved edits?')){history.pushState({...history.state,nexusAnnouncement:true},'',urlFor(null,'join'));setActive(null);setTab('join');setFeedback('');}};
  const choose=(key)=>{if(!dirty||confirm('Discard unsaved edits?')){history.replaceState({nexusAnnouncement:true},'',urlFor(active,key));setTab(key);setFeedback('');}};
  const openAnnouncement=key=>{history.pushState({nexusAnnouncement:true},'',urlFor(key,'join'));setFeedback('');setTab('join');setActive(key);};
  const editKey=active==='join'?tab:active;
  const tabs=active==='join'&&<SubsectionCards label="Welcome settings" active={tab==='welcome_dm'?'welcome_dm':'join'} onChange={choose} items={[{id:'join',title:'Welcome settings',icon:'user-round-plus'},{id:'welcome_dm',title:'DM message',icon:'mail'}]}/>;
  const actualKey=editKey==='welcome_image'?'join':editKey;
  return <>{!active&&<div className="pageheading"><div><h1>Announcements</h1><p>Configure member announcements and welcome messages.</p></div>{statusLoading&&<span className="muted">Checking status…</span>}</div>}
    {active?<section className="announcement-detail">
      <ConfigPage key={actualKey} {...props} moduleKey={actualKey} spec={catalog.registry[actualKey]} setDirty={forSource(actualKey)} embedded announcement headingCategory="Announcements" headingTitle={({'join':'Join Message','welcome_dm':'Direct welcome message','leave':'Leave Message','ban':'Ban Message','boost':'Nitro Boost Message','role_reward':'Role Reward Message'})[actualKey]||detail[1]} onCategory={goBack} headerChildren={tabs} related={actualKey==='join'?<ConfigPage {...props} moduleKey="welcome_image" spec={catalog.registry.welcome_image} setDirty={forSource('welcome_image')} imageOnly inlineSave embedded/>:null}/>
    </section>:<><div className="announcement-grid">{visible.map(([key,title,icon,description])=><section className="panel announcement-card" key={key} onClick={e=>{if(!e.target.closest('button,input,label,a'))openAnnouncement(key);}}>
      <div className="nx-announcement-icon" aria-hidden="true"><Lucide name={icon} size={24}/></div>
      <div className="nx-announcement-copy"><h3>{title}</h3><p>{description}</p></div>
      <label className="switchline nx-announcement-toggle" title={records[key]?records[key].value?.enabled?'Enabled':'Disabled':statusLoading?'Checking status':'Status unavailable'}>
        <input type="checkbox" role="switch" aria-label={'Enable '+title} disabled={!records[key]||busy[key]} checked={!!records[key]?.value?.enabled} onChange={()=>toggle(key)}/>
        {!records[key]&&<small className="nx-announcement-unknown">{statusLoading?'Checking':'Unknown'}</small>}
      </label>
      <button type="button" className="secondary nx-announcement-configure" aria-label={'Configure '+title} title={'Configure '+title} onClick={()=>openAnnouncement(key)}><Lucide name="chevron-right" size={20}/></button></section>)}</div>{feedback&&<div role="status" className="notice spread">{feedback}<button className="secondary" onClick={()=>setFeedback('')}>Dismiss</button></div>}</>}
  </>;
}

export function WelcomePage(props){return <AnnouncementPage {...props}/>;}

export function LevelingPage(props){return <LevelingSettings {...props}/>;}

export function MemberMessagePage({moduleKey, title, ...props}) {
  return <ConfigPage {...props} moduleKey={moduleKey} spec={props.catalog.registry[moduleKey]} announcement headingCategory={moduleKey==='server_tag'?'Roles':'Announcements'} headingTitle={title}/>;
}
