import {q,getDatabase} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {validateTemplate} from '../global_addons/embed_renderer.js';
import {cooldown} from '../global_addons/cooldown_manager.js';
import {context,parse} from '../global_addons/variable_parser.js';
import {renderGuildMessage} from '../global_addons/template_service.js';
import {deliver,deliverPayload,validateDelivery} from './delivery.js';
import {ChannelType,PermissionFlagsBits as P} from 'discord.js';
import {randomInt} from 'node:crypto';
export const panelKinds=['auto_responder_panels','auto_thread_panels','sticky_panels'];
const empty={content:'',embeds:[]};
const base={name:'',enabled:true,channel:'',message:empty,delivery:'bot',webhookUrl:''};
export function panelDefaults(k){return {...base,...(k==='auto_responder_panels'?{trigger:'',match:'contains',caseSensitive:false,randomize:false,responses:[],deleteAfter:0,deleteTrigger:false,allowBots:false,allowSystem:false,reactions:[],allowedChannels:[],deniedChannels:[],allowedRoles:[],deniedRoles:[],guildCooldown:0,userCooldown:1}:k==='auto_thread_panels'?{trigger:'',threadName:'{user.username}',threadType:'public',archive:1440,slowmode:0,allowedRoles:[],deniedRoles:[],deleteOnSourceDelete:false,guildCooldown:0,userCooldown:0,reaction:''}:{interval:30})};}
export function validateMessagingPanel(g,k,input){
 const d={...panelDefaults(k),...input}, bad=msg=>{throw new AppError(msg)};
 const str=(v,max)=>typeof v==='string'&&v.length<=max;
 if(!str(d.name,100)||!d.name.trim()||typeof d.enabled!=='boolean')bad('Enter a panel name');
 if(d.channel&&![0,5].includes(g.channels.cache.get(d.channel)?.type)||k!=='auto_responder_panels'&&!d.channel)bad('Choose a valid channel');
 validateDelivery(d);
 if(d.delivery==='custom_webhook'&&!d.channel)bad('Select the channel belonging to the custom webhook');
 for(const key of ['allowedRoles','deniedRoles','allowedChannels','deniedChannels'])if(key in d&&(!Array.isArray(d[key])||d[key].length>25||new Set(d[key]).size!==d[key].length||d[key].some(id=>!(key.endsWith('Roles')?g.roles.cache.has(id)&&id!==g.id:g.channels.cache.has(id)))))bad('Invalid '+key);
 for(const key of ['guildCooldown','userCooldown','deleteAfter','interval','slowmode'])if(key in d&&(!Number.isInteger(d[key])||d[key]<(key==='interval'?5:0)||d[key]>(key==='interval'||key==='deleteAfter'?300:key==='slowmode'?21600:86400)))bad('Invalid '+key);
 for(const key of ['caseSensitive','randomize','deleteTrigger','allowBots','allowSystem','deleteOnSourceDelete'])if(key in d&&typeof d[key]!=='boolean')bad('Invalid '+key);
 if(k==='auto_responder_panels'){
   if(!str(d.trigger,1000)||!d.trigger.trim()||!['contains','exact','wildcard','attachment','starts','ends'].includes(d.match))bad('Enter valid trigger keywords');
   if(!Array.isArray(d.responses)||d.responses.length>10||!Array.isArray(d.reactions)||d.reactions.length>3||d.reactions.some(x=>!str(x,100)||!x))bad('Invalid responses or reactions');
   for(const r of d.responses)validateTemplate(r);
   if(d.randomize&&!d.responses.length)bad('Add at least one alternate response');
   validateTemplate(d.message);
 }else if(k==='auto_thread_panels'){
   if(!str(d.trigger,1000)||!str(d.threadName,100)||!d.threadName.trim()||!['public','private'].includes(d.threadType)||![60,1440,4320,10080].includes(d.archive)||!str(d.reaction,100))bad('Invalid thread settings');
   if(d.threadType==='private'&&g.channels.cache.get(d.channel)?.type!==0)bad('Private threads require a text channel');
   if(d.delivery!=='bot')bad('Thread starter messages require bot delivery');
   if(hasMessage(d.message))validateTemplate(d.message);
 }else validateTemplate(d.message);
 return d;
}
const terms=s=>String(s??'').split(/[\n,]/).map(x=>x.trim()).filter(Boolean);
const hasMessage=m=>!!(m?.content?.trim()||m?.embeds?.length||m?.components?.length||m?.actionRows?.length);
export function matchPanel(d,m){
 const norm=s=>d.caseSensitive?String(s):String(s).toLowerCase(),v=norm(m.content??'');
 return terms(d.trigger).some(raw=>{const k=norm(raw);switch(d.match){case'exact':return v===k;case'starts':return v.startsWith(k);case'ends':return v.endsWith(k);case'attachment':return m.attachments?.some(a=>k==='*'||norm(a.name??'').endsWith(k)||norm(a.contentType??'')===k);case'wildcard':{const p=k.split('*');let i=0;for(let n=0;n<p.length;n++){const s=p[n],at=v.indexOf(s,i);if(at<0||n===0&&at!==0)return false;i=at+s.length;}return k.endsWith('*')||v.endsWith(p.at(-1))&&i<=v.length;}default:return v.includes(k);}});
}
const restricted=(d,m)=> (!d.channel||d.channel===m.channelId)&&(!d.allowedChannels?.length||d.allowedChannels.includes(m.channelId))&&!d.deniedChannels?.includes(m.channelId)&&(!d.allowedRoles?.length||d.allowedRoles.some(x=>m.member?.roles.cache.has(x)))&&!d.deniedRoles?.some(x=>m.member?.roles.cache.has(x));
const gate=async(g,r,m)=>await cooldown(g.id,'panel:user:'+r.id,m.author.id,r.data.userCooldown??0)&&await cooldown(g.id,'panel:guild:'+r.id,'guild',r.data.guildCooldown??0);
const rows=async(g,k)=>(await q('record.list',[g.id,k])).rows.filter(r=>r.data.enabled!==false);
const jobs=()=>getDatabase().collection('jobs');
async function job(id,g,kind,data,seconds){await jobs().updateOne({id},{$setOnInsert:{id,guild_id:g.id,kind,data,due_at:new Date(Date.now()+seconds*1000),status:'pending',error:null}},{upsert:true});}
export async function deleteDeliveryLater(g,message,seconds){if(seconds&&message?.id)await job('delivery-delete:'+message.id,g,'delivery_delete',{channel:message.channelId,message:message.id},seconds);}
export async function runMessagingPanels(m,{respondOnly=false}={}){
 const g=m.guild;if(!g||!m.author||m.author.id===m.client.user.id||m.webhookId)return;
 for(const r of await rows(g,'auto_responder_panels')){
  const d=r.data;if(m.system&&!d.allowSystem||m.author.bot&&!d.allowBots||!restricted(d,m)||!matchPanel(d,m)||!await gate(g,r,m))continue;
  try{if(m.author.bot&&!await cooldown(g.id,'panel:bot-loop:'+r.id,'guild',5))continue;
   const message=d.randomize?[d.message,...d.responses][randomInt(d.responses.length+1)]:d.message;
   const actor=r.actor?await g.members.fetch(r.actor).catch(()=>null):null;if(!actor)throw new AppError('Panel creator no longer available');
   const sent=await deliver(g,{...d,channel:m.channelId,message},m.author,{trigger:d.trigger,keyword:d.trigger,'message.content':m.content},actor);
   await deleteDeliveryLater(g,sent,d.deleteAfter);for(const emoji of d.reactions)await m.react(emoji).catch(()=>{});if(d.deleteTrigger&&m.deletable&&!m.pinned)await m.delete();
  }catch(e){console.warn('Auto responder delivery failed:',e.code??e.name);}
 }
 if(respondOnly||m.author.bot||m.system)return;
 for(const r of await rows(g,'auto_thread_panels')){
  const d=r.data;if(!restricted(d,m)||m.hasThread||d.trigger&&!terms(d.trigger).some(x=>m.content.toLowerCase().includes(x.toLowerCase()))||!await gate(g,r,m))continue;
  try{const name=parse(d.threadName,context(g,m.author,m.channel)).slice(0,100)||'Discussion';
   const opts={name,autoArchiveDuration:d.archive,rateLimitPerUser:d.slowmode};
   const th=d.threadType==='private'?await m.channel.threads.create({...opts,type:ChannelType.PrivateThread,invitable:false}):await m.startThread(opts);
   if(d.threadType==='private')await th.members.add(m.author.id);
   if(d.deleteOnSourceDelete)await q('record.create',[g.id,'auto_thread_source',m.id,JSON.stringify({thread:th.id,rule:r.id}),m.client.user.id]);
   if(d.reaction)await m.react(d.reaction).catch(()=>{});
   if(hasMessage(d.message))await th.send(await renderGuildMessage(d.message,context(g,m.author,th)));
  }catch(e){console.warn('Auto thread failed:',e.code??e.name);}
 }
 for(const r of await rows(g,'sticky_panels')){
  const d=r.data;if(d.channel!==m.channelId)continue;
  const id='sticky-panel:'+g.id+':'+r.id;
  await jobs().updateOne({id},{$setOnInsert:{id,guild_id:g.id,kind:'sticky_panel'},$set:{data:{rule:r.id,channel:m.channelId,user:m.author.id},due_at:new Date(Date.now()+d.interval*1000),status:'pending',error:null}},{upsert:true});
 }
}
export async function onThreadSourceDelete(m){if(!m.guild)return;const row=(await q('record.get',[m.guild.id,'auto_thread_source',m.id])).rows[0];if(!row)return;const rule=(await q('record.get',[m.guild.id,'auto_thread_panels',row.data.rule])).rows[0];if(rule?.data.enabled!==false&&rule?.data.deleteOnSourceDelete){const th=await m.guild.channels.fetch(row.data.thread).catch(()=>null);if(th?.isThread()&&th.parentId===m.channelId&&th.manageable)await th.delete('Nexus configured source deletion');}await q('record.version_delete',[m.guild.id,'auto_thread_source',m.id,row.revision]);}
export async function runStickyPanel(g,j){const live=await jobs().findOne({id:j.id});if(live?.status!=='running'||new Date(live.due_at).getTime()!==new Date(j.due_at).getTime())return;const r=(await q('record.get',[g.id,'sticky_panels',j.data.rule])).rows[0];if(!r||!r.data.enabled||r.data.channel!==j.data.channel)return;const actor=r.actor?await g.members.fetch(r.actor).catch(()=>null):null;if(!actor)throw new AppError('Panel creator unavailable');const ch=await g.channels.fetch(j.data.channel);const old=(await q('record.sticky.get',[g.id,ch.id])).rows[0];const sent=await deliver(g,r.data,null,{},actor);await q('record.sticky.upsert',[g.id,ch.id,JSON.stringify({message:sent.id}),g.client.user.id]);if(old)await ch.messages.delete(old.data.message).catch(()=>{});}
export async function runDeliveryDelete(g,j){const ch=await g.channels.fetch(j.data.channel);const m=await ch.messages.fetch(j.data.message).catch(()=>null);if(m?.deletable&&!m.pinned)await m.delete();}
