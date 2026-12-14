import { getDatabase } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { AppError } from '../global_addons/error_logger.js';
import {PermissionFlagsBits} from 'discord.js';
import {analyticsChannelAllowed} from './analytics.js';
import {statsCard} from './stats_card.js';
const labels={overview:'Overview',activity:'Daily activity',messages:'Messages',voice:'Voice','voice-breakdown':'Voice breakdown',growth:'Member growth',leaderboards:'Leaderboards',ranking:'Member ranking',channels:'My channels'};
const desc={overview:'24 hours, 7 days and 30 days',activity:'Messages and voice time by day',messages:'Recorded messages by day',voice:'Recorded voice time by day','voice-breakdown':'Top voice members and channels',growth:'Joins and departures',leaderboards:'Most active members and channels',ranking:'Your place among active members',channels:'Where this member is most active'};
const modes=['overview','activity','messages','voice','voice-breakdown','growth','leaderboards','ranking','channels'];
const kinds=['messages','voice_minutes','joins','leaves'];
const number=x=>Number(x||0).toLocaleString('en-US',{maximumFractionDigits:1});
const day=86400000;
// One scoped read; all periods, trends and rankings share the same snapshot.
export function summarizeStats(records,memberId='',now=Date.now(),period=14,timeZone='UTC'){
 const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
 const windows=[{},{},{}],daysByKind=new Map(),channelByKind=new Map(),memberByKind=new Map();
 const incr=(m,key,value)=>m.set(key,(m.get(key)??0)+value);
 for(const r of records){
  const at=+new Date(r.hour),n=Number(r.value),k=r.kind;
  if(!Number.isFinite(at)||at>now||!Number.isFinite(n)||n<0||!kinds.includes(k))continue;
  const age=now-at,selected=!memberId||r.user===memberId;
  if(selected){
   [1,7,30].forEach((span,j)=>{if(age<=span*day)windows[j][k]=(windows[j][k]??0)+n;});
   if(age<=period*day){
    incr(daysByKind,JSON.stringify([dateFormat.format(new Date(at)),k]),n);
    if(r.channel&&['messages','voice_minutes'].includes(k))incr(channelByKind,JSON.stringify([r.channel,k]),n);
   }
  }
  if(age<=period*day&&r.user&&['messages','voice_minutes'].includes(k))incr(memberByKind,JSON.stringify([r.user,k]),n);
 }
 const rows=(m,key)=>[...m].map(([id,value])=>{const [v,kind]=JSON.parse(id);return {_id:{[key]:v,kind},value};});
 return {windows,daily:rows(daysByKind,'date').sort((a,b)=>a._id.date.localeCompare(b._id.date)),channels:rows(channelByKind,'channel').sort((a,b)=>b.value-a.value),leaders:rows(memberByKind,'user').sort((a,b)=>b.value-a.value||a._id.user.localeCompare(b._id.user))};
}
const kindLabel=k=>({messages:'Messages',voice_minutes:'Voice hours',joins:'Joins',leaves:'Leaves'}[k]??k);
const val=(k,v)=>number(k==='voice_minutes'?Number(v||0)/60:v);
export async function statsPayload(i,memberId='',mode='overview',{getConfig=config,getCollection=()=>getDatabase().collection('activity_metrics'),render=statsCard,now=Date.now()}={}) {
 if(!modes.includes(mode)||memberId&&!/^\d{17,22}$/.test(memberId)||!memberId&&['ranking','channels'].includes(mode)||memberId&&['growth','voice-breakdown'].includes(mode))throw new AppError('Invalid statistics selection');
 const c=await getConfig(i.guildId,'analytics');if(!c.enabled)throw new AppError('Activity recording is disabled for this server.');
 const period=Number(c.defaultPeriod??14),span=[1,7,14,30,60,90].includes(period)?period:14;
 const col=getCollection(),base={guild_id:i.guildId};
 const globalRanking=['leaderboards','ranking','voice-breakdown'].includes(mode);
 const filter={...base,hour:{$gte:new Date(now-Math.max(30,span)*day)},...(memberId&&!globalRanking?{user:memberId}:{})};
 const matching=mode==='growth'?['joins','leaves']:['voice','voice-breakdown'].includes(mode)?['voice_minutes']:mode==='messages'?['messages']:kinds.slice(0,2);
 const records=await col.find(filter,{projection:{hour:1,kind:1,user:1,channel:1,value:1,_id:0}}).toArray();
 const {windows,daily,channels,leaders}=summarizeStats(records.filter(r=>analyticsChannelAllowed(c,i.guild,r.channel)),memberId,now,span,c.timeZone??'UTC');
 const channelName=id=>i.guild.channels?.cache?.get(id)?.name??('Channel '+String(id).slice(-6));
 const memberName=id=>i.guild.members?.cache?.get(id)?.displayName??('Member '+String(id).slice(-6));
 const fields=[],rows=[];
 if(mode==='overview'){
  fields.push(...windows.map((r,j)=>({name:['Last 24 hours','Last 7 days','Last 30 days'][j],value:number(r.messages)+' messages · '+val('voice_minutes',r.voice_minutes)+' voice hours'+(!memberId?'\n'+number(r.joins)+' joins · '+number(r.leaves)+' leaves':''),inline:true})));
 }
 if(globalRanking){
  for(const k of mode==='voice-breakdown'?['voice_minutes']:['messages','voice_minutes']){
   const list=leaders.filter(r=>r._id.kind===k),rank=list.findIndex(r=>r._id.user===memberId);
   fields.push({name:kindLabel(k)+' · top members',value:list.slice(0,5).map((r,j)=>(j+1)+'. <@'+r._id.user+'> — '+val(k,r.value)).join('\n')+(memberId?'\nMember placement: '+(rank>=0?'#'+(rank+1):'Not ranked in available records'):'')||'No recorded activity'});
   rows.push(...list.slice(0,3).map(r=>({label:memberName(r._id.user),value:val(k,r.value)})));
  }
 }
 if(['overview','leaderboards','channels','voice-breakdown'].includes(mode)){
  for(const k of mode==='voice-breakdown'?['voice_minutes']:['messages','voice_minutes']){
   const list=channels.filter(r=>r._id.kind===k&&i.guild.channels?.cache?.get(r._id.channel)?.permissionsFor?.(i.member)?.has(PermissionFlagsBits.ViewChannel)).slice(0,5);
   if(mode!=='overview')fields.push({name:kindLabel(k)+' · channels',value:list.map((r,j)=>(j+1)+'. <#'+r._id.channel+'> — '+val(k,r.value)).join('\n')||'No recorded activity'});
   if(mode!=='ranking')rows.push(...list.slice(0,3).map(r=>({label:channelName(r._id.channel),value:val(k,r.value)})));
  }
 }else if(!['ranking'].includes(mode)){
  for(const k of matching){const list=daily.filter(r=>r._id.kind===k);fields.push({name:kindLabel(k),value:list.slice(-14).map(r=>r._id.date.slice(5)+' · '+val(k,r.value)).join('\n')||'No recorded activity',inline:true});rows.push({label:kindLabel(k)+' · '+span+'d',value:val(k,list.reduce((n,r)=>n+Number(r.value),0))});}
 }
 const dates=Array.from({length:span},(_,j)=>new Intl.DateTimeFormat('en-CA',{timeZone:c.timeZone??'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now-(span-1-j)*day)));
 const series=matching.map(k=>({label:kindLabel(k),values:dates.map(date=>{const v=daily.find(r=>r._id.date===date&&r._id.kind===k)?.value??0;return k==='voice_minutes'?Number(v)/60:Number(v);})}));
 const name=memberId?memberName(memberId):i.guild.name;
 let image;try{image=await render({name,mode:labels[mode],windows,series,rows,retention:c.retentionDays,now:new Date(now)});}catch{} // accessible text fallback if image rendering is unavailable
 const key=memberId||'server',baseId='nx:stats:'+i.user.id+':';
 const views=memberId?['overview','activity','ranking','channels','messages','voice']:['overview','activity','messages','voice','voice-breakdown','growth','leaderboards'];
 return {embeds:[{title:memberId?'Member activity':'Server activity',description:(memberId?'<@'+memberId+'>':'**'+i.guild.name+'**')+' · '+labels[mode],color:0x378bff,fields, ...(image?{image:{url:'attachment://nexus-stats.png'}}:{}),footer:{text:'Recorded activity only · '+(c.timeZone??'UTC')+' · muted/deafened time is not separately tracked'}}],...(image?{files:[{attachment:image,name:'nexus-stats.png'}]}:{}),components:[{type:1,components:[{type:2,style:memberId===i.user.id?1:2,label:'Me',custom_id:baseId+i.user.id+':overview'},{type:2,style:memberId?2:1,label:'Server',custom_id:baseId+'server:overview'}]},{type:1,components:[{type:3,custom_id:baseId+key,placeholder:labels[mode],options:views.map(k=>({label:labels[k],description:desc[k],value:k,default:k===mode}))}]},{type:1,components:[{type:5,custom_id:baseId+'pick',placeholder:'See another member',min_values:1,max_values:1}]}],allowedMentions:{parse:[]}};
}
export async function statsInteraction(i,{payloadFor=statsPayload}={}){
 const [, ,owner,target,mode]=i.customId.split(':');
 if(owner!==i.user.id)throw new AppError('Open your own /stats to browse activity.');
 await i.deferUpdate();
 const member=target==='pick'?i.values?.[0]:target==='server'?'':target;
 if(target==='pick'){if(!member)throw new AppError('Choose a current server member.');if(!await i.guild.members.fetch(member).catch(()=>null))throw new AppError('Choose a current server member.');}
 const payload=await payloadFor(i,member,target==='pick'?'overview':mode??i.values?.[0]);
 return i.editReply({...payload,attachments:[]});
}
