import {getDatabase,q,sqlTx} from '../global_addons/db.js';
import {autoRoleSafe,roleSafeForAssignment} from '../global_addons/permission_guard.js';
import {durationSeconds,nextRoleDeadline} from './temporary_role_rules.js';
import {randomUUID} from 'node:crypto';
const pending=new Map();
async function serial(key,fn){
 const p=(pending.get(key)||Promise.resolve()).catch(()=>{}).then(fn);
 pending.set(key,p);try{return await p}finally{if(pending.get(key)===p)pending.delete(key)}
}
export async function observeTemporaryRoles(old,member){
 if(old.partial||member.partial)return;
 const g=member.guild;
 if(![...old.roles.cache.keys()].some(r=>!member.roles.cache.has(r))&&![...member.roles.cache.keys()].some(r=>!old.roles.cache.has(r)))return;
 for(const panel of (await q('record.list',[g.id,'temporary_role_panels'])).rows){
  const d=panel.data, was=old.roles.cache.has(d.role), has=member.roles.cache.has(d.role);
  if(!d.enabled||was===has||(d.mode==='remove'?!has:has))continue;
  const role=g.roles.cache.get(d.role);
  if(!autoRoleSafe(g,role)||!await roleSafeForAssignment(g,role))continue;
  const seconds=durationSeconds(d.duration);if(!seconds)continue;
  const key='temprolepanel:'+g.id+':'+panel.id+':'+member.id;
  await serial(key,()=>sqlTx(async db=>{
   const records=db.collection('records'),jobs=db.collection('jobs');
   const filter={guild_id:g.id,kind:'temporary_role_timer',id:key};
   const prior=await records.findOne(filter);
   const now=Date.now(),due=nextRoleDeadline(now,prior?.data?.joined===member.joinedTimestamp&&prior?.data?.mode===d.mode?prior.data.due:0,seconds,d.reassign);
   if(prior?.data?.joined===member.joinedTimestamp&&prior?.data?.due===due&&d.reassign==='ignore')return;
   const generation=randomUUID(),data={key,panel:panel.id,role:d.role,user:member.id,joined:member.joinedTimestamp,mode:d.mode,due,generation};
   await jobs.insertOne({id:key+':'+generation,guild_id:g.id,kind:'temporary_role_panel',data,status:'pending',due_at:new Date(due),error:null});
   await records.updateOne(filter,{$set:{data,updated_at:new Date()},$setOnInsert:{...filter,revision:1,actor:member.id,created_at:new Date()}},{upsert:true});
  }));
 }
}
export async function applyTemporaryRoleTimer(g,d){
 await serial(d.key,async()=>{
  const records=getDatabase().collection('records'),filter={guild_id:g.id,kind:'temporary_role_timer',id:d.key,'data.generation':d.generation};
  if(!await records.findOne(filter))return;
  const panel=(await q('record.get',[g.id,'temporary_role_panels',d.panel])).rows[0];
  const role=g.roles.cache.get(d.role);
  if(panel?.data.enabled&&panel.data.mode===d.mode&&panel.data.role===d.role&&autoRoleSafe(g,role)&&await roleSafeForAssignment(g,role)){
   const m=await g.members.fetch({user:d.user,force:true}).catch(e=>{if(e.code===10007)return null;throw e});
   if(m&&m.joinedTimestamp===d.joined){
    if(d.mode==='remove'&&m.roles.cache.has(d.role))await m.roles.remove(role,'Nexus temporary role expired');
    if(d.mode==='restore'&&!m.roles.cache.has(d.role))await m.roles.add(role,'Nexus temporary role restored');
   }
  }
  await records.deleteOne(filter);
 });
}
