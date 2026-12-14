import {randomUUID,createHash} from 'node:crypto';
import {PermissionFlagsBits as P} from 'discord.js';
import {getDatabase,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {AppError} from '../global_addons/error_logger.js';
import {raidWindow} from '../../shared/security_response.js';
import {securityAlert,safeReviewDestination} from './security_alerts.js';
import {recordCase} from './automod_logs_feature.js';
const incident=()=>getDatabase().collection('raid_incidents'),obs=()=>getDatabase().collection('raid_observations');
const queues=new Map(),ticks=new Map(),purges=new Map(),DAY=86400000;
function serial(id,fn){const prev=queues.get(id)??Promise.resolve(),next=prev.catch(()=>{}).then(fn);queues.set(id,next);return next.finally(()=>{if(queues.get(id)===next)queues.delete(id)})}
const key=m=>({guild_id:m.guild.id,user_id:m.id,joined:m.joinedTimestamp});
const active=g=>incident().findOne({guild_id:g.id,status:'active'});
const filter=(g,r)=>({guild_id:g.id,id:r.id});
async function update(g,r,fields){await incident().updateOne(filter(g,r),{$set:fields});Object.assign(r,fields)}
const until=x=>Number(x?.invitesDisabledUntilTimestamp??(x?.invitesDisabledUntil?+new Date(x.invitesDisabledUntil):0))||0;
async function invitePause(g,r,enable){
 // Never shorten an existing Discord safety lock or overwrite a manually changed pause.
 try{
  const live=await g.fetch(),current=until(live.incidentsData);
  if(enable){
   if(r.pauseApplied&&current>Date.now()&&Math.abs(current-r.pauseApplied)>2000)return 'Existing pause changed by staff';
   const target=Math.max(+new Date(r.endsAt),current);
   if(current>=target-1000&&!r.pauseApplied)return 'Already paused by another action';
   const before=r.pauseApplied?r.pauseBefore:current;
   await update(g,r,{pauseBefore:before,pausePending:target});
   await g.setIncidentActions({invitesDisabledUntil:new Date(target)});
   await update(g,r,{pauseApplied:target,pausePending:null});
   return 'Paused until '+new Date(target).toISOString();
  }
  const applied=r.pauseApplied??r.pausePending;
  if(!applied)return 'Not changed by Nexus';
  if(current<=Date.now()||Math.abs(current-applied)>2000)return 'Expired or changed externally; preserved';
  await g.setIncidentActions({invitesDisabledUntil:r.pauseBefore>Date.now()?new Date(r.pauseBefore):null});
  await update(g,r,{pauseApplied:null,pausePending:null});
  return 'Restored previous invite setting';
 }catch{return 'Failed — check Manage Server and Discord API availability'}
}
async function markCredit(g,r){
 const rows=await obs().find({guild_id:g.id,incident:r.id}).toArray();
 for(const row of rows){
  await obs().updateOne({guild_id:g.id,user_id:row.user_id,joined:row.joined},{$set:{raidExcluded:true}});
  await getDatabase().collection('invite_joins').updateOne({guild_id:g.id,user_id:row.user_id,joinedAt:new Date(row.joined)},{$set:{excluded:true,raidExcluded:true}});
 }
}
export async function raidCreditPaused(m){const row=await obs().findOne(key(m));return !!row?.raidExcluded}
function controls(r){return [{type:1,components:[['pause','Pause invites',2],['verify','Force verification',2],['kick','Kick young',4],['ban','Ban cohort',4],['false','False alarm',2]].map(([op,label,style])=>({type:2,style,label,custom_id:'nx:raid:'+r.id+':'+op}))}]}
async function report(g,r,{summary=false}={}){
 const c=await config(g.id,'security_general'),channel=await g.channels.fetch(r.channel).catch(()=>null);
 if(!safeReviewDestination(g,channel,c))return;
 const rows=await obs().find({guild_id:g.id,incident:r.id}).toArray();
 const counts=new Map();for(const x of rows){if(!x.code)continue;const k=x.code,old=counts.get(k)??{n:0,inviter:x.inviter};old.n++;counts.set(k,old)}
 const sources=[...counts.entries()].sort((a,b)=>b[1].n-a[1].n).slice(0,5).map(([code,x])=>'Code `'+String(code).replace(/[^\w-]/g,'')+'` · '+x.n+' joins'+(x.inviter?' · inviter '+x.inviter:''));
 const evidence=[...sources,rows.filter(x=>!x.code).length+' join(s) with unknown/no invite attribution'];
 const info={module:'Raid protection',headline:summary?'Raid '+r.status:'Join surge detected',reason:r.initialJoins+' joins in 60 seconds, '+r.initialYoung+' young ('+Math.round(r.initialRatio)+'%)',evidence,level:summary?'info':'critical',details:{'Incident':r.id,'Cohort':rows.length,'Young':rows.filter(x=>x.young).length,'Response':r.status,'Expires':new Date(r.endsAt).toISOString(),'Invite pause':r.inviteResult??'Not requested','Forced CAPTCHA':r.forceVerification?'Enabled for subsequent joins':'Off','Kick young':r.kickYoung?'Enabled':'Off','Invite crediting':r.pauseCrediting?'Paused for cohort':'Normal','Cleanup':r.cleanup??'Not requested'}};
 const signature=createHash('sha256').update(JSON.stringify([info.reason,evidence,info.details])).digest('hex');
 if(!summary&&r.messageId&&r.reportSignature===signature)return;
 if(!summary&&r.messageId){const msg=await channel.messages.fetch(r.messageId).catch(()=>null);if(msg){const {securityEmbed}=await import('./security_alerts.js');if(await msg.edit({embeds:[securityEmbed(info)],components:controls(r),allowedMentions:{parse:[]}}).then(()=>true).catch(()=>false))await update(g,r,{reportSignature:signature});return}}
 const msg=await securityAlert(g,r.channel,info,{roles:c.moderatorRoles,components:summary?[]:controls(r),requirePrivate:true,admission:c});
 if(msg&&!summary)await update(g,r,{messageId:msg.id,reportSignature:signature});
}
async function cleanup(g,r,op,actor,skip){
 const rows=await obs().find({guild_id:g.id,incident:r.id}).toArray();
 let applied=0,failed=0,skipped=0;
 for(const x of rows){
  if(x.user_id===skip||op==='kick'&&!x.young||x.removed){skipped++;continue}
  const m=await g.members.fetch({user:x.user_id,force:true}).catch(()=>null);
  if(!m||m.joinedTimestamp!==x.joined||m.id===g.ownerId||m.id===g.client.user.id||actor&&actor.id!==g.ownerId&&actor.roles.highest.comparePositionTo(m.roles.highest)<=0){skipped++;continue}
  try{
   if(op==='kick'&&m.kickable)await m.kick('Nexus raid response');
   else if(op==='ban'&&m.bannable)await m.ban({reason:'Nexus confirmed raid cohort'});
   else {failed++;continue;}
   applied++;await obs().updateOne({guild_id:g.id,user_id:x.user_id,joined:x.joined},{$set:{removed:op}});
   await recordCase(g,m.id,actor?.id??g.client.user.id,op,'Nexus raid incident '+r.id).catch(()=>{});
  }catch{failed++}
 }
 await update(g,r,{cleanup:op+': '+applied+' applied, '+failed+' failed, '+skipped+' skipped'});
 return r.cleanup;
}
async function finish(g,r,status){
 if(r.status!=='active')return;
 const inviteResult=await invitePause(g,r,false);
 const cohort=await obs().find({guild_id:g.id,incident:r.id}).toArray(),sources=Object.create(null);
 for(const x of cohort)if(x.code)sources[x.code]=(sources[x.code]??0)+1;
 await update(g,r,{status,closedAt:new Date(),inviteResult,finalCounts:{joins:cohort.length,young:cohort.filter(x=>x.young).length,sources}});
 await report(g,r,{summary:true}).catch(()=>{});
 const channel=await g.channels.fetch(r.channel).catch(()=>null),msg=r.messageId&&channel?.messages?await channel.messages.fetch(r.messageId).catch(()=>null):null;
 if(msg)await msg.edit({components:[]}).catch(()=>{});
}
export async function raidObserve(m){
 if(m.user.bot||m.id===m.guild.ownerId||m.id===m.client.user.id)return null;
 const g=m.guild;
 return serial(g.id,async()=>{
  const c=await config(g.id,'anti_raid'),now=Date.now();
  let r=await active(g);
  if(r&&(!c.enabled||+new Date(r.endsAt)<=now)){await finish(g,r,'resolved');r=null}
  if(!c.enabled)return null;
  const existing=await obs().findOne(key(m));
  if(existing)return r&&existing.incident===r.id?{forceVerification:r.forceVerification,kickYoung:r.kickYoung&&existing.young}:null;
  const row={...key(m),at:m.joinedTimestamp??now,young:(m.joinedTimestamp??now)-m.user.createdTimestamp<c.youngAgeDays*DAY,expires:new Date(now+3*DAY),incident:r?.id??null,raidExcluded:!!r?.pauseCrediting};
  await obs().insertOne(row);
  const window=raidWindow(await obs().find({guild_id:g.id,at:{$gt:now-60000}}).toArray(),c,now);
  let started=false;
  if(!r&&window.trigger){
   started=true;
   r={guild_id:g.id,id:randomUUID(),status:'active',startedAt:new Date(now),endsAt:new Date(now+c.responseMinutes*60000),channel:c.channel,initialJoins:window.joins,initialYoung:window.young,initialRatio:window.ratio,forceVerification:!!(c.respondAutomatically&&c.forceVerification),kickYoung:!!(c.respondAutomatically&&c.kickYoung),pauseCrediting:!!(c.respondAutomatically&&c.pauseCrediting),pauseInvites:!!(c.respondAutomatically&&c.pauseInvites)};
   const general=await config(g.id,'security_general');
   if(r.forceVerification&&(!general.mainUserRole||!general.quarantineRole)){r.forceVerification=false;r.cleanup='Forced CAPTCHA skipped: admission roles missing'}
   await incident().insertOne(r);
   for(const item of window.recent)await obs().updateOne({guild_id:g.id,user_id:item.user_id,joined:item.joined},{$set:{incident:r.id}});
   if(r.pauseCrediting)await markCredit(g,r);
  }
  if(!r)return null;
  if(!started&&window.trigger&&now-(r.lastExtended??+new Date(r.startedAt))>=10000)await update(g,r,{endsAt:new Date(now+c.responseMinutes*60000),lastExtended:now});
  if(r.pauseInvites&&(started||now-(r.lastPauseAttempt??0)>15000&&(!r.pauseApplied||+new Date(r.endsAt)>r.pauseApplied+5000)))await update(g,r,{inviteResult:await invitePause(g,r,true),lastPauseAttempt:now});
  // Kick the earlier members of the triggering window; the current member goes
  // through joinGate, preserving evidence and normal moderation cases.
  if(started&&r.kickYoung)await cleanup(g,r,'kick',null,m.id).catch(()=>{});
  if(started)await report(g,r).catch(()=>{});
  return {forceVerification:r.forceVerification,kickYoung:r.kickYoung&&row.young};
 });
}
// Attribution is updated after invite tracking. Missing or ambiguous invite data is never guessed.
export async function raidAttribution(m,record){
 const x=await obs().findOne(key(m));if(!x)return;
 await obs().updateOne(key(m),{$set:{code:record?.code??null,inviter:record?.inviter??null}});
 if(x.raidExcluded)await getDatabase().collection('invite_joins').updateOne({guild_id:m.guild.id,user_id:m.id,joinedAt:new Date(m.joinedTimestamp)},{$set:{excluded:true,raidExcluded:true}});
}
export async function raidStatus(g){
 return serial(g.id,async()=>{
 const rows=await incident().find({guild_id:g.id}).sort({startedAt:-1}).limit(20).toArray();
 return {items:await Promise.all(rows.map(async r=>{const cohort=await obs().find({guild_id:g.id,incident:r.id}).toArray();const sources=Object.create(null);for(const x of cohort)if(x.code)sources[x.code]=(sources[x.code]??0)+1;return {...r,...(r.status!=='active'&&r.finalCounts?r.finalCounts:{joins:cohort.length,young:cohort.filter(x=>x.young).length,sources})}}))};
 });
}
async function authorize(g,id,op){
 const actor=await g.members.fetch({user:id,force:true}).catch(()=>null);
 if(!actor||actor.user.bot||!actor.permissions.has(P.ManageGuild)||op==='kick'&&!actor.permissions.has(P.KickMembers)||op==='ban'&&!actor.permissions.has(P.BanMembers))throw new AppError('Manage Server and matching moderation permission required',403);
 return actor;
}
const cohortSignature=rows=>createHash('sha256').update(rows.map(x=>x.user_id+':'+x.joined).sort().join('|')).digest('hex');
export async function raidAction(g,id,actorId,op,confirmed=false,messageId=null){
 return serial(g.id,async()=>{
 const actor=await authorize(g,actorId,op);
 const r=await incident().findOne({guild_id:g.id,id});
 if(!r||r.status!=='active'||+new Date(r.endsAt)<=Date.now()||messageId&&r.messageId!==messageId)throw new AppError('This raid response is no longer active',409);
 if(op==='false'||op==='end'){await finish(g,r,op==='false'?'false_alarm':'resolved');await audit(g.id,actor.id,'security.raid.action',{incident:id,op});return 'Response ended; invite pause restored when owned by Nexus.'}
 if(op==='pause'){await update(g,r,{pauseInvites:true,inviteResult:await invitePause(g,r,true)})}
 else if(op==='verify'){const s=await config(g.id,'security_general');if(!s.mainUserRole||!s.quarantineRole)throw new AppError('Set admission roles in Security General first');await update(g,r,{forceVerification:true})}
 else if(op==='kick'){await update(g,r,{kickYoung:true});await cleanup(g,r,'kick',actor)}
 else if(op==='ban'){if(!confirmed||confirmed!==cohortSignature(await obs().find({guild_id:g.id,incident:id}).toArray()))throw new AppError('Cohort changed or confirmation missing. Review and confirm again.');await cleanup(g,r,'ban',actor)}
 else throw new AppError('Unknown response action');
 await audit(g.id,actor.id,'security.raid.action',{incident:id,op});
 await report(g,r);return r.cleanup??r.inviteResult??'Response updated';
 });
}
export async function raidInteraction(i){
 if(!i.guild)return i.reply({content:'Server only',flags:64});
 const [, ,id,op,owner]=i.customId.split(':');
 if(op==='confirm'){
  if(owner!==i.user.id)return i.reply({content:'This confirmation belongs to another moderator.',flags:64});
  await i.deferReply({flags:64});
  const pending=confirmations.get(i.user.id+':'+id);
  confirmations.delete(i.user.id+':'+id);
  if(!pending||pending.until<Date.now()||pending.guild!==i.guild.id)return i.editReply('Confirmation expired.');
  try{return i.editReply(await raidAction(i.guild,id,i.user.id,'ban',pending.signature,pending.message))}catch(e){return i.editReply(e.message)}
 }
 if(op==='ban'){
  try{
   await authorize(i.guild,i.user.id,'ban');
   const r=await incident().findOne({guild_id:i.guild.id,id,status:'active'});
   if(!r||r.messageId!==i.message.id||+new Date(r.endsAt)<=Date.now())throw new AppError('Incident is no longer active');
   const rows=await obs().find({guild_id:i.guild.id,incident:id}).toArray();
   confirmations.set(i.user.id+':'+id,{until:Date.now()+60000,guild:i.guild.id,message:i.message.id,signature:cohortSignature(rows)});if(confirmations.size>500)confirmations.delete(confirmations.keys().next().value);
   return i.reply({content:'Ban the observed raid cohort? '+rows.length+' members ('+rows.filter(r=>r.young).length+' young); older accounts may be legitimate. Confirm within 60 seconds.',flags:64,components:[{type:1,components:[{type:2,style:4,label:'Confirm cohort ban',custom_id:'nx:raid:'+id+':confirm:'+i.user.id}]}]});
  }catch(e){return i.reply({content:e.message,flags:64})}
 }
 await i.deferReply({flags:64});try{return i.editReply(await raidAction(i.guild,id,i.user.id,op,false,i.message.id))}catch(e){return i.editReply(e.message)}
}
const confirmations=new Map();
export async function raidTick(g){
 if((ticks.get(g.id)??0)>Date.now()-15000)return;ticks.set(g.id,Date.now());if(ticks.size>2000)ticks.delete(ticks.keys().next().value);
 return serial(g.id,async()=>{
 const r=await active(g);if(r){const c=await config(g.id,'anti_raid');if(!c.enabled||+new Date(r.endsAt)<=Date.now())await finish(g,r,'resolved');else await report(g,r)}
 if((purges.get(g.id)??0)<Date.now()-3600000){await incident().deleteMany({guild_id:g.id,status:{$ne:'active'},closedAt:{$lt:new Date(Date.now()-3*DAY)}});purges.set(g.id,Date.now());if(purges.size>2000)purges.delete(purges.keys().next().value)}
 });
}
