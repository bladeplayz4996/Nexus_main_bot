import { PermissionFlagsBits as P } from 'discord.js';
import {privateLogDestination} from './log_rules.js';
const clip=(v,n=1000)=>String(v??'Unavailable').slice(0,n)||'—';
const escape=v=>clip(v,1000).replace(/[@`*_~|<>]/g,x=>'\\'+x);
export function securityEmbed({module,headline,member,user,reason,evidence=[],details={},channel,content,heat,caseId,level='warning'}){
 const u=user??member?.user;
 const icon=u?.displayAvatarURL?.({size:128});
 const fields=[
  {name:'Member',value:u?'<@'+u.id+'> · **'+escape(u.tag??u.username)+'**\nID: `'+u.id+'`':'Unavailable'},
  {name:'Reason / detection',value:clip(reason)},
  ...(channel?[{name:'Source channel',value:'<#'+channel+'>'}]:[]),
  ...(heat?[{name:'Heat',value:clip(heat)}]:[]),
  ...(content?[{name:'Message evidence',value:clip(escape(content),950)}]:[]),
  ...(evidence.length?[{name:'Event evidence',value:clip(evidence.map(x=>'• '+x).join('\n'))}]:[]),
  ...(Object.keys(details).length?[{name:'Execution status',value:clip(Object.entries(details).map(([k,v])=>'**'+k+'** · '+(v===true?'✅ Applied':v===false?'❌ Failed':v==null?'— Not attempted':String(v))).join('\n'))}]:[])
 ];
 return {color:({critical:0xED5465,warning:0xF1B75A,success:0x40C59B,info:0x6C9BFF})[level]??0xF1B75A,
 author:{name:'NEXUS SECURITY  /  '+module.toUpperCase()},title:clip(headline,256),fields, ...(icon?{thumbnail:{url:icon}}:{}),
 footer:{text:'Nexus incident report'+(caseId?' • Case #'+caseId:'')},timestamp:new Date().toISOString()};
}
export function safeReviewDestination(g,ch,s){
 const admission=[s.mainUserRole,s.mainBotRole,s.quarantineRole,...s.joinRoles,...s.botJoinRoles].filter(Boolean);
 return privateLogDestination(g,ch)&&admission.every(id=>{const r=g.roles.cache.get(id);return !r||ch.permissionsFor(r)?.has(P.ViewChannel)===false;});
}
export async function securityAlert(g,id,info,{roles=[],components=[],requirePrivate=false,admission=null}={}){
 if(!id)return null;
 const ch=await g.channels.fetch(id).catch(()=>null);
 if(!ch?.isSendable?.())return null;
 if((requirePrivate||components.length)&&!privateLogDestination(g,ch))return null;
 if(admission&&!safeReviewDestination(g,ch,admission))return null;
 // Never leak deleted/private content into a channel visible to everyone or to
 // audiences that cannot see the original channel. Keep it out by default.
 const source=info.channel&&g.channels.cache.get(info.channel);
 const allowedContent=privateLogDestination(g,ch)&&source&&(source.id===ch.id||(!privateLogDestination(g,source)&&![...source.permissionOverwrites?.cache?.values()??[]].some(o=>o.type===1||o.deny?.has(P.ViewChannel))));
 const r=roles.filter(id=>g.roles.cache.has(id)&&id!==g.id);
 return ch.send({content:r.map(id=>'<@&'+id+'>').join(' ')||undefined,embeds:[securityEmbed({...info,content:allowedContent?info.content:undefined})],components,allowedMentions:{parse:[],roles:r,users:[]}}).catch(()=>null);
}
