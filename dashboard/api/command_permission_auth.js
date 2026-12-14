import {PermissionFlagsBits as P} from 'discord.js';
import {AppError} from '../../bot/global_addons/error_logger.js';
import {nativePermissions} from '../../bot/features/command_policy.js';
export const permissionScope='applications.commands.permissions.update';
const grants=new Map();
export function recordCommandGrant(sid,uid,token){
 for(const [key,v] of grants)if(v.expires<=Date.now())grants.delete(key);
 if(token.scope?.split(' ').includes(permissionScope)&&typeof token.access_token==='string')grants.set(sid,{uid,token:token.access_token,expires:Date.now()+Math.min(28800,Number(token.expires_in)||0)*1000});
}
export const clearCommandGrant=sid=>grants.delete(sid);
export function canManageNative(req){return req.member.permissions.has(P.ManageGuild)&&req.member.permissions.has(P.ManageRoles);}
export function commandGrant(req){const v=grants.get(req.sid);return v&&v.uid===req.member.id&&v.expires>Date.now()&&canManageNative(req)?v:null;}
export async function syncCommandPermissions(req,client,scope,target,policy){
 const grant=commandGrant(req);if(!grant)throw new AppError('Authorize Discord command permissions first',403);
 const app=client.application.id;let id=app;
 if(scope==='command'){
  if(target.includes('.'))throw new AppError('Discord integration permissions apply to root commands only');
  const global=await client.application.commands.fetch(),local=await client.application.commands.fetch({guildId:req.guild.id}).catch(()=>null);
  const command=local?.find(c=>c.name===target&&c.type===1)??global.find(c=>c.name===target&&c.type===1);
  if(!command)throw new AppError('Command is not registered with Discord',404);id=command.id;
 }else if(scope!=='global')throw new AppError('Discord does not support category-level overrides');
 const response=await fetch('https://discord.com/api/v10/applications/'+app+'/guilds/'+req.guild.id+'/commands/'+id+'/permissions',{method:'PUT',headers:{Authorization:'Bearer '+grant.token,'Content-Type':'application/json'},body:JSON.stringify({permissions:nativePermissions(req.guild,policy)}),signal:AbortSignal.timeout(10000)});
 if(response.status===401){clearCommandGrant(req.sid);throw new AppError('Discord grant expired; authorize again',401)}
 if(!response.ok)throw new AppError('Discord refused the permissions update ('+response.status+'). Check your server and command permissions.',403);
}
