import {usePageRefresh} from './page_refresh.jsx';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {NavIcon} from '../design/icons.jsx';
const stateLabel={operational:'Operational',unavailable:'Unavailable',unknown:'Unknown',ready:'Operational',connecting:'Connecting',offline:'Offline',disabled:'Disabled',unconfigured:'Not configured',verified:'Verified',pending:'Not verified'};
const tone={operational:'green',ready:'green',verified:'green',unavailable:'red',offline:'red',connecting:'amber',pending:'amber',unknown:'amber'};
const formatTime=seconds=>{if(!Number.isFinite(seconds))return 'Unavailable';const n=Math.max(0,Math.floor(seconds)),d=Math.floor(n/86400),h=Math.floor(n%86400/3600),m=Math.floor(n%3600/60);return [d?d+'d':null,h?h+'h':null,m+'m'].filter(Boolean).join(' ');};
export default function StatusPage({request}){
 const [data,setData]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const pending=useRef(false),alive=useRef(false);
 const load=useCallback(async()=>{if(pending.current)return;pending.current=true;setBusy(true);
  try{const response=await request('/api/v1/status');if(alive.current){setData(response);setError('');}}
  catch{if(alive.current)setError('Unable to refresh service status. Please try again.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 },[request]);
 useEffect(()=>{alive.current=true;void load();const timer=setInterval(()=>{if(!document.hidden)void load()},60000);return()=>{alive.current=false;clearInterval(timer)}},[load]);
 usePageRefresh(load);
 const rows=data?[
  ['Dashboard API','Main',data.dashboard,'Web dashboard is responding.'],
  ['Discord Gateway','Status',data.gateway?'operational':'offline','Connection to Discord events and interactions.'],
  ['Database','Servers',data.database,'Live storage connectivity check.'],
  ['Slash Commands','Commands',data.commands?'verified':'pending','Command registration verification result.'],
 ]:[];
 const degraded=data&&(!data.gateway||!data.commands||data.database!=='operational');
 const summary=error?'Unable to verify current status':!data?'Checking services…':degraded?'Some services need attention':'All required services operational';
 return <div className="nx-public-status">
  <div className="pageheading"><div><h1>System status</h1><p>Live service health and runtime information for Nexus.</p></div></div>
  <section className="panel nx-status-summary"><span className="nx-status-icon"><NavIcon name="Status"/></span><div><h2>{summary}</h2><p className="muted">{error?'Showing last available information, if any.':busy?'Updating service information.':'Automatically refreshes every minute while open.'}</p></div><span className={'badge '+(!data||error||degraded?'amber':'green')}>{error?(data?'Stale':'Unavailable'):!data?'Checking':degraded?'Degraded':'Operational'}</span></section>
  {error&&<p className="error" role="alert">{error}</p>}
  {data&&<>
   <div className="nx-status-metrics">{[['Process uptime',formatTime(data.uptimeSeconds),'Status'],['Gateway latency',data.gatewayPingMs==null?'Unavailable':data.gatewayPingMs+' ms','Stats'],['Connected servers',data.serverCount??'Unavailable','Servers'],['Command catalog',data.commandCount??'Unavailable','Commands']].map(([name,value,icon])=><article className="panel nx-status-metric" key={name}><NavIcon name={icon}/><small>{name}</small><strong>{value}</strong></article>)}</div>
   <section className="panel nx-status-services"><h2>Service health</h2>{rows.map(([name,icon,state,description])=><div className="nx-status-row" key={name}><NavIcon name={icon}/><div><b>{name}</b><p>{description}</p></div><span className={'badge '+(tone[state]??'')}>{stateLabel[state]??'Unknown'}</span></div>)}</section>
   <p className="muted nx-status-footnote">Last checked: {new Date(data.checkedAt).toLocaleString()} · Process uptime is for the current runtime. Database results may be cached for up to 30 seconds.</p>
  </>}
 </div>;
}
