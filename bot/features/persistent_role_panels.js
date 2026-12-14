import {q,getDatabase} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {autoRoleSafe,roleSafeForAssignment} from '../global_addons/permission_guard.js';

const records=()=>getDatabase().collection('records');
const key=(guild,panel,user)=>({guild_id:guild,kind:'persistent_role_grant',id:panel+':'+user});
const legacyKey=(guild,user,role)=>({guild_id:guild,kind:'persistent_role',id:user,'data.role':role});
const safe=async(g,role)=>autoRoleSafe(g,role)&&await roleSafeForAssignment(g,role);
const panels=async g=>(await q('record.list',[g.id,'persistent_role_panels'])).rows;
async function remember(g,p,m){
 await records().updateOne(key(g.id,p.id,m.id),{$set:{data:{role:p.data.role,user:m.id,panel:p.id},updated_at:new Date()},$setOnInsert:{created_at:new Date(),actor:m.client.user.id,revision:1}},{upsert:true});
}
const pending=new Map();
async function ordered(m,fn){
 const id=m.guild.id+':'+m.id;
 const next=(pending.get(id)??Promise.resolve()).catch(()=>{}).then(fn);
 pending.set(id,next);
 try{return await next;}finally{if(pending.get(id)===next)pending.delete(id);}
}
export function observePersistentRoles(old,m){return ordered(m,()=>observe(old,m));}
export function savePersistentOnLeave(m){return ordered(m,()=>saveOnLeave(m));}
export function restorePersistentOnJoin(m){return ordered(m,()=>restoreOnJoin(m));}
async function observe(old,m){
 if(old.partial||m.partial)return;const g=m.guild;
 if([...old.roles.cache.keys()].every(r=>m.roles.cache.has(r))&&[...m.roles.cache.keys()].every(r=>old.roles.cache.has(r)))return;
 const all=await panels(g);
 for(const p of all){
  const role=p.data.role,was=old.roles.cache.has(role),has=m.roles.cache.has(role);
  if(was===has)continue;
  if(!has&&p.data.onRemoval==='remove'){await records().deleteOne(key(g.id,p.id,m.id));await records().deleteOne(legacyKey(g.id,m.id,role));}
  else if(await safe(g,g.roles.cache.get(role)))await remember(g,p,m);
 }
}
async function saveOnLeave(m){
 const g=m.guild,all=await panels(g),ids=new Set(all.map(p=>p.data.role));
 for(const p of all)if(m.roles.cache.has(p.data.role)&&await safe(g,g.roles.cache.get(p.data.role)))await remember(g,p,m);
 const c=await config(g.id,'persistent_roles');
 if(c.enabled&&!ids.has(c.role)&&m.roles.cache.has(c.role)&&await safe(g,g.roles.cache.get(c.role)))await q('record.persistent_role.upsert',[g.id,m.id,JSON.stringify({role:c.role}),m.client.user.id]);
}
async function restoreOnJoin(m){
 const g=m.guild,all=await panels(g),ids=new Set(all.map(p=>p.data.role)),c=await config(g.id,'persistent_roles');
 for(const p of all){
  const role=g.roles.cache.get(p.data.role);if(!await safe(g,role))continue;
  const grant=await records().findOne(key(g.id,p.id,m.id));
  const legacy=c.enabled&&c.role===role.id&&await records().findOne(legacyKey(g.id,m.id,role.id));
  if((grant?.data.role===role.id||legacy)&&!m.roles.cache.has(role.id))await m.roles.add(role,'NEXUS persistent role');
  if(legacy){await remember(g,p,m);await records().deleteOne(legacyKey(g.id,m.id,role.id));}
 }
 if(c.enabled&&!ids.has(c.role)&&await safe(g,g.roles.cache.get(c.role))&&(await q('record.persistent_role.get',[g.id,m.id,c.role])).rowCount&&!m.roles.cache.has(c.role))await m.roles.add(c.role,'NEXUS persistent role');
}
