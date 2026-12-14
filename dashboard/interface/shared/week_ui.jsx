import {usePageRefresh} from './page_refresh.jsx';
import React,{useState,useEffect} from 'react';
import {Card,PageHeader} from '../design/primitives.jsx';
import {NavIcon} from '../design/icons.jsx';
export default function UpcomingWeek({api,resources,onPage}){
 const [data,setData]=useState(null),[error,setError]=useState('');
 const load=()=>{setError('');return api('/week').then(setData).catch(e=>setError(e.message))};
  usePageRefresh(load);
 useEffect(()=>{load()},[api]);
 const groups=new Map();for(const event of data?.events??[]){const day=new Date(event.at).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});if(!groups.has(day))groups.set(day,[]);groups.get(day).push(event)}
 return <Card><PageHeader title="Next seven days" subtitle="Upcoming scheduled deliveries, giveaway deadlines and opt-in birthdays from enabled, accessible modules."/>{error?<p role="alert" className="error">{error}</p>:!data?<p role="status">Loading calendar…</p>:!groups.size?<p>No upcoming events in the available modules.</p>:<>{data.limited&&<p className="notice">Showing a bounded selection of planned events.</p>}{[...groups].map(([day,events])=><section key={day}><h3>{day}</h3>{events.map(e=><button key={e.kind+e.id} className="secondary nx-directory-row" onClick={()=>onPage(e.kind==='message'?'Message Builder':e.kind==='giveaway'?'Giveaways':'Birthdays')}><NavIcon name={e.kind==='message'?'Server Calendar':e.kind==='giveaway'?'Giveaway':'Birthday'}/><span>{e.title}<small>{e.kind==='birthday'?'UTC birthday · member '+e.member:new Date(e.at).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}{e.channel?' · #'+((resources.channels??[]).find(c=>c.id===e.channel)?.name??e.channel):''}</small></span></button>)}</section>)}</>}</Card>
}
