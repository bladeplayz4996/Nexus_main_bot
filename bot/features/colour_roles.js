import {q} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {roleSafeForAssignment} from '../global_addons/permission_guard.js';
import {requireThat,reply,text} from '../commands/common.js';
import {colourGate} from '../../shared/social_game_settings.js';
import {PermissionFlagsBits as P} from 'discord.js';
const locks=new Map();
const list=async g=>(await q('record.list',[g.id,'colour_role_deployment'])).rows;
const locked=async(key,fn)=>{const prior=locks.get(key)??Promise.resolve(),next=prior.catch(()=>{}).then(fn);locks.set(key,next);try{return await next}finally{if(locks.get(key)===next)locks.delete(key)}};
const isSafe=async(g,role)=>role&&role.permissions.bitfield===0n&&!g.channels.cache.some(ch=>(ch.permissionOverwrites?.cache.get(role.id)?.allow.bitfield??0n)!==0n)&&await roleSafeForAssignment(g,role);
const roleConfig=x=>x.style==='holographic'?{primaryColor:11127295,secondaryColor:16759788,tertiaryColor:16761760}:x.style==='gradient'?{primaryColor:x.color,secondaryColor:x.secondary,tertiaryColor:null}:{primaryColor:x.color,secondaryColor:null,tertiaryColor:null};
export async function colourRoleStatus(g){return {items:(await list(g)).filter(r=>g.roles.cache.has(r.data.role)).map(r=>({id:r.id,role:r.data.role})),enhanced:g.features.includes('ENHANCED_ROLE_COLORS')}}
async function provision(g,c,x,actor){
 return locked(g.id,async()=>{
  requireThat(g.members.me.permissions.has(P.ManageRoles),'NEXUS requires Manage Roles.');
  const anchor=await g.roles.fetch(c.anchor).catch(()=>null);
  requireThat(anchor?.editable&&anchor.id!==g.id,'Choose a manageable role as the color placement anchor.');
  requireThat(x.style==='solid'||g.features.includes('ENHANCED_ROLE_COLORS'),'This server does not have Enhanced Role Styles.');
  const old=(await list(g)).find(r=>r.id===x.id);
  let role=old?await g.roles.fetch(old.data.role).catch(()=>null):null,created=false;
  if(role)requireThat(await isSafe(g,role),'A previously created color role was changed by staff. Contact an administrator.');
  if(!role){role=await g.roles.create({name:x.name,colors:roleConfig(x),permissions:0n,mentionable:false,hoist:false,reason:'NEXUS color palette'});created=true;}
  try{
   requireThat(await isSafe(g,role),'Color role is not safe to assign.');
   if(!created){
    const desired=roleConfig(x),number=v=>typeof v==='string'?parseInt(v.slice(1),16):v;
    if(role.name!==x.name||role.colors.primaryColor!==number(desired.primaryColor)||(role.colors.secondaryColor??null)!==(number(desired.secondaryColor)??null)||(role.colors.tertiaryColor??null)!==(number(desired.tertiaryColor)??null))role=await role.edit({name:x.name,colors:desired,reason:'NEXUS color palette'});
   }
   if(role.position>=anchor.position||created)role=await role.setPosition(Math.max(1,anchor.position-1),{reason:'NEXUS palette position'});
   requireThat(role.comparePositionTo(anchor)<0,'Color role must be below the anchor.');
   if(!old)await q('record.create',[g.id,'colour_role_deployment',x.id,JSON.stringify({role:role.id}),actor]);
   else if(old.data.role!==role.id)await q('record.version_update',[g.id,'colour_role_deployment',old.id,JSON.stringify({role:role.id}),actor,old.revision]);
   return role;
  }catch(e){if(created)await role.delete('Failed color provisioning').catch(()=>{});throw e}
 });
}
async function eligible(i,c){
 const roles=[...i.member.roles.cache.keys()],level=Math.floor(Math.sqrt(Number((await q('xp.get',[i.guildId,i.user.id])).rows[0]?.xp??0)/100));
 requireThat(c.enabled,'Color roles are disabled.');
 requireThat(colourGate(c,roles,level),'You do not meet the color role requirements.');
 return c.palette.filter(x=>x.enabled&&colourGate(x,roles,level));
}
export async function colourRoleCommand(i,action){
 const g=i.guild,c=await config(g.id,'colours');
 if(action==='remove')return locked(g.id+':'+i.user.id,async()=>{
  for(const row of await list(g)){const role=g.roles.cache.get(row.data.role);if(role&&i.member.roles.cache.has(role.id)&&await isSafe(g,role))await i.member.roles.remove(role,'NEXUS color removed');}
  return reply(i,'Your NEXUS color role has been removed.');
 });
 const available=await eligible(i,c);
 if(action==='list')return reply(i,{embeds:[{title:'Available color roles',description:available.map(x=>'**'+x.name+'** · `'+x.color+'`').join('\n')||'No colors are available for your account.',color:0x378bff}]});
 if(action==='pick'){
  const name=text(i,'color')?.trim().toLowerCase();
  if(i.nexusPrefix&&!name)return reply(i,'Use /colour role pick for the interactive palette, or provide a color name in this command.');
  if(!name)return reply(i,{content:'Select a color from the palette.',components:available.length?[{type:1,components:[{type:3,custom_id:'nx:colourrole:'+i.user.id,placeholder:'Choose a color role',options:available.map(x=>({label:x.name,value:x.id,description:x.color}))}]}]:[],allowedMentions:{parse:[]}});
  const x=available.find(x=>x.id===name||x.name.toLowerCase()===name||x.color.toLowerCase()===name);requireThat(x,'Choose a color available to you.');
  return assign(i,x.id);
 }
}
async function assign(i,id){
 const g=i.guild;
 return locked(g.id+':'+i.user.id,async()=>{
  const fresh=await config(g.id,'colours'),x=(await eligible(i,fresh)).find(x=>x.id===id);requireThat(x,'This color is no longer available to you.');
  const role=await provision(g,fresh,x,i.user.id);
  const old=[];for(const r of await list(g)){const prev=g.roles.cache.get(r.data.role);if(prev&&prev.id!==role.id&&i.member.roles.cache.has(prev.id)){requireThat(await isSafe(g,prev),'An existing color role was modified by staff.');old.push(prev.id);}}
  const had=i.member.roles.cache.has(role.id);await i.member.roles.add(role,'NEXUS color selected');
  try{if(old.length)await i.member.roles.remove(old,'NEXUS color replaced');}catch(e){if(!had)await i.member.roles.remove(role).catch(()=>{});throw e}
  return reply(i,{embeds:[{title:'Color role selected',description:'Your color is now **'+x.name+'**.',color:Number.parseInt(x.color.slice(1),16)}],components:[]});
 });
}
export async function colourRoleInteraction(i){
 if(!i.isStringSelectMenu()||i.customId.split(':')[2]!==i.user.id)return i.reply({content:'This picker belongs to another member.',flags:64});
 await i.deferReply({flags:64});return assign(i,i.values[0]);
}
// Deleted palette items are never reassigned, but their roles stay tracked so members can remove/replace them.
export async function syncColourRoles(g,actor,provisionNew=false){
 const c=await config(g.id,'colours');if(!c.enabled)return {updated:0,errors:[]};
 let updated=0;const errors=[];
 const existing=await list(g);
 for(const x of c.palette.filter(x=>existing.some(r=>r.id===x.id)||(provisionNew&&x.enabled)))try{await provision(g,c,x,actor);updated++}catch(e){errors.push(x.name+': '+(e.message??'Discord update failed'))}
 return {updated,errors};
}
