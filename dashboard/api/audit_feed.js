import {canAccess,configScope,collectionScopes} from '../../shared/dashboard_access.js';
function actorIdentity(guild,id){
 const user=guild.members?.cache?.get(String(id))?.user;
 return user?{name:user.globalName||user.username,avatar:user.displayAvatarURL?.({size:64})??null}:null;
}
export function auditFeed(rows,guild){
 return rows.map(row=>({...row,actorIdentity:actorIdentity(guild,row.actor)}));
}
export function recentChanges(rows,guild,access){
 return auditFeed(rows.filter(row=>{
  const d=row.details??{};
  if(row.action==='config.save')return !!d.module&&canAccess(access,configScope(d.module));
  if(['collection.save','collection.delete'].includes(row.action))return !!d.kind&&Object.hasOwn(collectionScopes,d.kind)&&canAccess(access,collectionScopes[d.kind]);
  if(row.action==='dashboard.access.save')return canAccess(access,'Dashboard Access');
  return false;
 }).slice(0,15).map(row=>({id:row.id,actor:row.actor,action:row.action,created_at:row.created_at,details:Object.fromEntries(Object.entries(row.details??{}).filter(([key])=>['module','kind','id','revision','operation','changes'].includes(key)))})),guild);
}
