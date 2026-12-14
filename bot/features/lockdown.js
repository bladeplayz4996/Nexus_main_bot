import {createHash} from 'node:crypto';
import {getDatabase,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {reply} from '../commands/common.js';
import {PermissionFlagsBits as P} from 'discord.js';
import {AppError} from '../global_addons/error_logger.js';
import {restoreBit} from '../../shared/security_response.js';
const legacy=()=>getDatabase().collection('lockdown_channels'),changes=()=>getDatabase().collection('lockdown_changes'),modes=()=>getDatabase().collection('lockdown_modes');
const locks=new Map();
function serial(g,fn){const prev=locks.get(g.id)??Promise.resolve(),next=prev.catch(()=>{}).then(fn);locks.set(g.id,next);return next.finally(()=>{if(locks.get(g.id)===next)locks.delete(g.id)})}
export const dangerousPermissions=Object.entries(P).filter(([k])=>/^(Administrator|Manage|Moderate|Kick|Ban|Mute|Deafen|Move|MentionEveryone)/.test(k)).reduce((a,[,b])=>a|b,0n);
const sendKeys=['SendMessages','SendMessagesInThreads','CreatePublicThreads','CreatePrivateThreads','AddReactions'];
const textTypes=[0,5,15,16];
const state=(o,k)=>o?.allow.has(P[k],false)?'allow':o?.deny.has(P[k],false)?'deny':'unset';
export function priorSend(o){return state(o,'SendMessages')}
const asValue=s=>s==='allow'?true:s==='deny'?false:null;
const rolesOf=s=>[s.mainUserRole,s.mainBotRole,...s.joinRoles,...s.botJoinRoles].filter(Boolean);
const ownerOnly=(g,actor)=>{if(actor!==g.ownerId)throw new AppError('Only the actual server owner can change lockdown modes',403)};
function roleManageable(g,r){return r&&!r.managed&&g.members.me?.permissions.has(P.ManageRoles)&&(r.id===g.id||g.members.me.roles.highest.comparePositionTo(r)>0)}
function channelPublic(g,ch,s){return [g.roles.everyone,...rolesOf(s).map(id=>g.roles.cache.get(id)).filter(Boolean)].some(r=>ch.permissionsFor(r)?.has(P.ViewChannel))}
function channelManageable(g,ch){return !!ch?.permissionOverwrites&&textTypes.includes(ch.type)&&ch.permissionsFor(g.members.me)?.has(P.ManageRoles)}
function channelSubjects(g,ch,s){
 const ids=new Set([g.id,...rolesOf(s)]);
 // Discord combines role allows after @everyone denies. Include explicit
 // ordinary-role allows, but preserve private/member and privileged exceptions.
 for(const o of ch.permissionOverwrites.cache.values()){
  if(o.type!==0||!sendKeys.some(k=>o.allow.has(P[k],false)))continue;
  const r=g.roles.cache.get(o.id);
  if(r&&!r.permissions.any(dangerousPermissions)&&!s.moderatorRoles.includes(r.id))ids.add(r.id);
 }
 return [...ids].filter(id=>id===g.id||roleManageable(g,g.roles.cache.get(id))&&!g.members.me.roles.cache.has(id)&&!s.moderatorRoles.includes(id));
}
async function writeSnapshot(g,r){
 await changes().insertOne({guild_id:g.id,...r,state:'pending',createdAt:new Date()});
}
async function lockChannel(g,ch,s){
 if(!channelManageable(g,ch))return 'unmanageable';
 if(!channelPublic(g,ch,s))return 'private — skipped';
 let failures=0,applied=0;
 for(const id of channelSubjects(g,ch,s)){
  const key={guild_id:g.id,mode:'channels',target:ch.id,subject:id};
  const old=await changes().findOne(key);if(old){if(old.state==='locked')applied++;else failures++;continue}
  const overwrite=ch.permissionOverwrites.cache.get(id),before=Object.fromEntries(sendKeys.map(k=>[k,state(overwrite,k)]));
  const delta=Object.fromEntries(sendKeys.filter(k=>before[k]!=='deny').map(k=>[k,false]));
  if(!Object.keys(delta).length)continue;
  try{await writeSnapshot(g,{mode:'channels',target:ch.id,subject:id,before,applied:Object.fromEntries(Object.keys(delta).map(k=>[k,'deny']))});
   await ch.permissionOverwrites.edit(id,delta,{reason:'Nexus emergency channel lockdown'});
   await changes().updateOne(key,{$set:{state:'locked'}});applied++;
  }catch{failures++}
 }
 return failures?'partial / '+failures+' pending or failed':applied?'locked':'already denied';
}
async function restoreChannel(g,ch,rows){
 let failures=0,restored=0;
 for(const r of rows){
  if(!channelManageable(g,ch)){failures++;continue}
  const key={guild_id:g.id,mode:'channels',target:r.target,subject:r.subject};
  const current=ch.permissionOverwrites.cache.get(r.subject),patch={};let conflict=false;
  for(const [k,applied] of Object.entries(r.applied)){
   const x=restoreBit(state(current,k),applied,r.before[k]);
   if(x.conflict)conflict=true;else if(x.restore)patch[k]=asValue(x.value);
  }
  try{
   // Do not overwrite unrelated changes, and retain conflicted snapshots.
   if(Object.keys(patch).length)await ch.permissionOverwrites.edit(r.subject,patch,{reason:'Nexus emergency channel unlock'});
   if(conflict){failures++;await changes().updateOne(key,{$set:{state:'conflict'}})}
   else {await changes().deleteOne(key);restored++}
  }catch{failures++}
 }
 return failures?'review required: '+failures+' unresolved':restored?'restored':'not tracked';
}
async function restoreLegacy(g,channelId){
 const rows=await legacy().find({guild_id:g.id,...(channelId?{channel:channelId}:{})}).toArray(),results=[];
 for(const r of rows){
  const ch=await g.channels.fetch(r.channel).catch(()=>null);
  if(!channelManageable(g,ch)){results.push(r.channel+': legacy unavailable');continue}
  const x=restoreBit(priorSend(ch.permissionOverwrites.cache.get(g.id)),'deny',r.prior);
  if(x.conflict){results.push(r.channel+': previous change needs review');continue}
  try{if(x.restore)await ch.permissionOverwrites.edit(g.id,{SendMessages:asValue(r.prior)},{reason:'Restore legacy Nexus lockdown'});await legacy().deleteOne({guild_id:g.id,channel:r.channel});results.push(r.channel+': legacy restored')}catch{results.push(r.channel+': legacy restore failed')}
 }return results;
}
async function setRole(g,r,mode,next){
 const key={guild_id:g.id,mode,target:r.id,subject:r.id};
 if(await changes().findOne(key))return 'already tracked';
 if(r.permissions.bitfield===next)return 'unchanged';
 try{await writeSnapshot(g,{mode,target:r.id,subject:r.id,before:String(r.permissions.bitfield),applied:String(next)});
  await r.setPermissions(next,'Nexus '+mode+' permission adjustment');
  await changes().updateOne(key,{$set:{state:'locked'}});return 'applied';
 }catch{return 'pending / failed'}
}
async function restoreRoles(g,mode){
 const rows=await changes().find({guild_id:g.id,mode}).toArray(),results=[];
 for(const x of rows){
  const r=g.roles.cache.get(x.target),key={guild_id:g.id,mode,target:x.target,subject:x.subject};
  if(!roleManageable(g,r)){results.push(x.target+': unavailable');continue}
  const test=restoreBit(String(r.permissions.bitfield),x.applied,x.before);
  if(test.conflict){results.push(r.name+': permissions changed; review required');continue}
  try{if(test.restore)await r.setPermissions(BigInt(test.value),'Restore Nexus '+mode+' snapshot');await changes().deleteOne(key);results.push(r.name+': restored')}catch{results.push(r.name+': restore failed')}
 }return results;
}
const modeNames=['channels','roles','kick','ban'];
export async function joinLockAction(g){
 const rows=await modes().find({guild_id:g.id,mode:{$in:['kick','ban']},active:true}).toArray();
 return rows.some(r=>r.mode==='ban')?'ban':rows.some(r=>r.mode==='kick')?'kick':null;
}
async function markMode(g,mode,on){await modes().updateOne({guild_id:g.id,mode},{$set:{active:on,updatedAt:new Date()}},{upsert:true})}
async function apply(g,actor,mode,op,channelId=null,legacySelection=null){
 const on=op==='lock',results=[];
 if(!modeNames.includes(mode)||!['lock','unlock'].includes(op)||channelId&&mode!=='channels')throw new AppError('Invalid lockdown mode');
 if(['kick','ban'].includes(mode)){
  if(on&&(!g.members.me?.permissions.has(mode==='kick'?P.KickMembers:P.BanMembers)))throw new AppError('Nexus is missing '+mode+' permission');
  if(on)await markMode(g,mode==='kick'?'ban':'kick',false);
  await markMode(g,mode,on);results.push(mode+(on?' new joiners while enabled':' new-member action disabled'));
 }else if(mode==='roles'){
  await g.roles.fetch();
  if(on){
   const ownPower=[...g.members.me.roles.cache.values()].filter(r=>r.id!==g.id).reduce((bits,r)=>bits|r.permissions.bitfield,0n);
   if(!(ownPower&(P.Administrator|P.ManageRoles)))throw new AppError('Nexus needs Manage Roles from its own role, not @everyone, to recover a role lockdown');
   if(await changes().findOne({guild_id:g.id,mode:'settle'}))throw new AppError('Undo or finalize the role settlement before role lockdown');
   for(const r of g.roles.cache.values()){
    if(!r.permissions.any(dangerousPermissions))continue;
    if(!roleManageable(g,r)){results.push(r.name+': unmanageable');continue}
    if(g.members.me.roles.cache.has(r.id)&&r.id!==g.id){results.push(r.name+': Nexus role preserved');continue}
    results.push(r.name+': '+await setRole(g,r,'roles',r.permissions.bitfield&~dangerousPermissions));
   }
   await markMode(g,mode,true);
  }else{results.push(...await restoreRoles(g,'roles'));await markMode(g,mode,!!(await changes().findOne({guild_id:g.id,mode:'roles'})))}
 }else {
  const s=await config(g.id,'security_general');await g.channels.fetch();
  if(on){
   const rows=channelId?[g.channels.cache.get(channelId)]:[...g.channels.cache.values()].filter(c=>textTypes.includes(c.type)&&(!legacySelection||legacySelection.includes(c.id)));
   if(channelId&&!rows[0])throw new AppError('Unknown channel',404);
   for(const ch of rows)results.push(ch.name+': '+await lockChannel(g,ch,s));
   if(!channelId)await markMode(g,'channels',true);
  }else{
   const rows=await changes().find({guild_id:g.id,mode:'channels',...(channelId?{target:channelId}:{})}).toArray();
   for(const id of new Set(rows.map(r=>r.target))){const ch=g.channels.cache.get(id);results.push((ch?.name??id)+': '+await restoreChannel(g,ch,rows.filter(r=>r.target===id)))}
   results.push(...await restoreLegacy(g,channelId));if(!channelId)await markMode(g,'channels',!!(await changes().findOne({guild_id:g.id,mode:'channels'})||await legacy().findOne({guild_id:g.id})));
  }
 }
 await audit(g.id,actor,'emergency.'+mode+'.'+op,{channel:channelId,results:results.slice(0,250)});
 return results;
}
export async function manageLockdown(g,actor,mode,op,channelId=null){
 ownerOnly(g,actor);return serial(g,()=>apply(g,actor,mode,op,channelId))
}
// Existing owner-only slash commands and native AutoMod policy retain their
// configured channel subset; a newly configured dashboard may use all channels.
export async function lockdown(g,actor,op){
 if(actor!==g.client.user.id)ownerOnly(g,actor);
 const c=await config(g.id,'emergency');
 return serial(g,()=>apply(g,actor,'channels',op,null,c.channels.length?c.channels:null));
}
export async function lockdownCommand(i,op){ownerOnly(i.guild,i.user.id);const results=await lockdown(i.guild,i.user.id,op);return reply(i,(results.join('\n')||'No tracked channels').slice(0,1900))}
export async function lockdownStatus(g){
 const s=await config(g.id,'security_general'),records=await changes().find({guild_id:g.id}).toArray(),old=await legacy().find({guild_id:g.id}).toArray(),flags=await modes().find({guild_id:g.id}).toArray();
 const cats=[...g.channels.cache.values()].filter(c=>c.type===4).sort((a,b)=>a.rawPosition-b.rawPosition);
 const channels=[...g.channels.cache.values()].filter(c=>textTypes.includes(c.type)).sort((a,b)=>a.rawPosition-b.rawPosition).map(ch=>{
  const tracked=records.filter(r=>r.mode==='channels'&&r.target===ch.id);
  const can=channelManageable(g,ch),pub=channelPublic(g,ch,s);
  const subjects=channelSubjects(g,ch,s);
  const locked=subjects.length>0&&subjects.every(id=>!ch.permissionsFor(g.roles.cache.get(id))?.has(P.ViewChannel|P.SendMessages));
  return {id:ch.id,name:ch.name,parentId:ch.parentId,status:tracked.length?tracked.some(r=>r.state!=='locked')?'Review required':locked?'Locked by Nexus':'Partially locked':old.some(r=>r.channel===ch.id)?'Legacy lockdown':!can?'Unmanageable':!pub?'Private':locked?'Locked manually':'Unlocked',canLock:can&&pub,canUnlock:tracked.length>0||old.some(r=>r.channel===ch.id)};
 });
 return {modes:Object.fromEntries(modeNames.map(k=>[k,!!flags.find(r=>r.mode===k&&r.active)||records.some(r=>r.mode===k)||k==='channels'&&old.length>0])),categories:cats.map(c=>({id:c.id,name:c.name})),channels,roleChanges:records.filter(r=>r.mode==='roles').length,settlementChanges:records.filter(r=>r.mode==='settle').length};
}
// Preview only base permissions. Channel overwrites and unrelated bits remain
// untouched; elevated staff/integration roles are never normalized.
async function settlementPlan(g){
 const s=await config(g.id,'security_general'),main=[s.mainUserRole,s.mainBotRole].filter(Boolean),base=P.ViewChannel|P.SendMessages;
 await g.roles.fetch();
 const rows=[];
 for(const r of g.roles.cache.values()){
  if(!roleManageable(g,r)||r.id!==g.id&&(g.members.me.roles.cache.has(r.id)||s.moderatorRoles.includes(r.id)||r.permissions.any(dangerousPermissions)))continue;
  // Never grant @everyone access to a server with an explicit admission role.
  const intended=main.length?main.includes(r.id):r.id===g.id;
  const before=r.permissions.bitfield,after=intended?before|base:before&~base;
  if(before!==after)rows.push({id:r.id,name:r.name,before:String(before),after:String(after),viewBefore:!!(before&P.ViewChannel),sendBefore:!!(before&P.SendMessages),viewAfter:!!(after&P.ViewChannel),sendAfter:!!(after&P.SendMessages)});
 }
 rows.sort((a,b)=>a.id.localeCompare(b.id));
 return {rows,token:createHash('sha256').update(JSON.stringify(rows)).digest('hex'),mainRoles:main};
}
export async function settleRoles(g,actor,op,token,selected){
 ownerOnly(g,actor);
 return serial(g,async()=>{
  if(op==='preview')return settlementPlan(g);
  if(op==='undo'){await g.roles.fetch();const results=await restoreRoles(g,'settle');await audit(g.id,actor,'emergency.settle.undo',{results});return {results}}
  if(op==='finalize'){await changes().deleteMany({guild_id:g.id,mode:'settle'});await audit(g.id,actor,'emergency.settle.finalize',{});return {results:['Settlement kept; undo snapshot cleared.']}}
  if(op!=='apply')throw new AppError('Invalid role settlement action');
  if(await changes().findOne({guild_id:g.id,mode:{$in:['roles','settle']}}))throw new AppError('Restore or finalize pending role changes first');
  const plan=await settlementPlan(g);
  if(plan.token!==token||!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(id=>!plan.rows.some(r=>r.id===id)))throw new AppError('Preview changed; review the current role plan again',409);
  const results=[];
  for(const x of plan.rows.filter(x=>selected.includes(x.id))){const r=g.roles.cache.get(x.id);if(!roleManageable(g,r)||String(r.permissions.bitfield)!==x.before){results.push(x.name+': changed — skipped');continue}results.push(x.name+': '+await setRole(g,r,'settle',BigInt(x.after)))}
  await audit(g.id,actor,'emergency.settle.apply',{results});return {results};
 });
}
