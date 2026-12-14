import {config,getConfig,save} from '../global_addons/config_service.js';
import {q,getDatabase} from '../global_addons/db.js';
import {autoRoleSafe,assertUnreservedRoles} from '../global_addons/permission_guard.js';
import {AppError} from '../global_addons/error_logger.js';
import {PermissionFlagsBits as P} from 'discord.js';
export async function prepareMuteRole(i,policy){
 if(!policy.configured)return null;
 const g=i.guild;
 if(!g.members.me.permissions.has(P.ManageRoles))throw new AppError('Nexus needs Manage Roles to assign its muted role.');
 let r=g.roles.cache.get(policy.mutedRole);
 if(!r){
   if(policy.mutedRole)throw new AppError('Configured muted role no longer exists. Update Moderation settings.');
   const fresh=await getConfig(g.id,'moderation_plus');
   if(fresh.value.mutedRole)r=g.roles.cache.get(fresh.value.mutedRole);
   else{
     r=await g.roles.create({name:'Nexus Muted',permissions:[],reason:'Nexus mute role marker'});
     try{await save(g,'moderation_plus',{...fresh.value,mutedRole:r.id},fresh.revision,i.user.id)}catch(e){await r.delete('Could not save new muted role').catch(()=>{});throw e;}
   }
 }
 if(!autoRoleSafe(g,r)||i.user.id!==g.ownerId&&i.member.roles.highest.comparePositionTo(r)<=0)throw new AppError('Muted role is unsafe or above your role hierarchy.');
 await assertUnreservedRoles(g,[r.id]);return r;
}
export async function applyMuteRole(i,m,r,seconds){
 if(!r)return;
 const id='mute:'+i.guildId+':'+m.id+':'+r.id,previous=(await q('job.get',[i.guildId,id])).rows[0];
 if(m.roles.cache.has(r.id)&&previous?.status!=='pending')return; // already held; do not claim ownership
 const added=!m.roles.cache.has(r.id);
 if(added)await m.roles.add(r,'Nexus mute marker');
 try{const res=await q('job.mute_role.upsert',[id,i.guildId,JSON.stringify({user:m.id,role:r.id}),seconds/60]);if(!res.rowCount)throw new AppError('Mute timer is executing; retry shortly.');}
 catch(e){if(added)await m.roles.remove(r,'Mute marker timer failed').catch(()=>{});throw e;}
}
export async function removeMuteRoles(i,m){
 const jobs=await getDatabase().collection('jobs').find({guild_id:i.guildId,kind:'expire_role',status:'pending','data.user':m.id}).toArray();
 for(const j of jobs.filter(x=>x.id.startsWith('mute:'+i.guildId+':'+m.id+':'))){
   const r=m.guild.roles.cache.get(j.data.role);
   if(r&&m.roles.cache.has(r.id)){await assertUnreservedRoles(m.guild,[r.id]);if(!autoRoleSafe(m.guild,r))continue;await m.roles.remove(r,'Nexus mute cleared');}
   await q('job.delete',[j.id]);
 }
}
