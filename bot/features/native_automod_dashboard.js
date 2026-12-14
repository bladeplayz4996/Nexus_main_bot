import {getDatabase,audit} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {validateNativeRule,ruleLimits} from '../../shared/native_automod_validation.js';
import {nativeResponseId} from './automod_next_runtime.js';
import {intelStatus} from './automod_domain_intel.js';
const path=g=>'/guilds/'+g.id+'/auto-moderation/rules';
const settings=()=>getDatabase().collection('global_settings');
const permission=(req,p)=>{if(!req.member.permissions.has(p)||!req.guild.members.me?.permissions.has(p))throw new AppError(p+' permission is required for both you and Nexus.',403)};
const checkId=x=>{if(!/^\d{17,22}$/.test(x))throw new AppError('Invalid rule ID')};
async function validateResources(req,body,nexus){
 const g=req.guild;
 if(body.exempt_roles.some(id=>id===g.id||!g.roles.cache.has(id))||body.exempt_channels.some(id=>!g.channels.cache.has(id)))throw new AppError('Select resources from this server.');
 const channels=[...body.actions.filter(a=>a.type===2).map(a=>a.metadata.channel_id),nexus.channel].filter(Boolean);
 for(const id of channels){const ch=g.channels.cache.get(id);if(!ch||![0,5].includes(ch.type)||!ch.permissionsFor(req.member)?.has('ViewChannel')||!ch.permissionsFor(g.members.me)?.has(['ViewChannel','SendMessages']))throw new AppError('Select an accessible alert channel.')}
 if(body.actions.some(x=>x.type===3)||['warn','timeout'].includes(nexus.action))permission(req,'ModerateMembers');
 if(nexus.action==='kick')permission(req,'KickMembers');if(nexus.action==='ban')permission(req,'BanMembers');
 if(nexus.action==='lock'&&req.guild.ownerId!==req.member.id)throw new AppError('Only the server owner can configure automatic lockdown.',403);
}
const responseDefault={action:'none',duration:120,channel:''};
async function withResponse(g,rule){const row=await settings().findOne({_id:nativeResponseId(g.id,rule.id)});const {action='none',duration=120,channel=''}=row?.value??{};return {...rule,nexus:{action,duration,channel}}}
async function persist(g,id,nexus,actor){await settings().updateOne({_id:nativeResponseId(g.id,id)},{$set:{value:{...nexus,actor},updatedAt:new Date()}},{upsert:true})}
export function nativeAutoModRoutes(r){
 r.get('/:guildId/automod-resources',async(req,res)=>{
  const g=req.guild;
  if(req.query.memberQuery!==undefined){const query=String(req.query.memberQuery).trim().slice(0,80);if(query.length<2)return res.json({items:[]});const members=/^\d{17,22}$/.test(query)?[await g.members.fetch({user:query,force:true}).catch(()=>null)].filter(Boolean):[...(await g.members.search({query,limit:20})).values()];return res.json({items:members.map(m=>({id:m.id,name:m.displayName,username:m.user.username,avatar:m.displayAvatarURL({size:32})}))});}
  let webhooks=[],webhookError='';
  if(req.member.permissions.has('ManageWebhooks')&&g.members.me?.permissions.has('ManageWebhooks')){
   try{webhooks=[...(await g.fetchWebhooks()).values()].map(w=>({id:w.id,name:w.name??w.id,channelId:w.channelId}))}catch{webhookError='Unable to list webhooks; verify Discord permissions.'}
  }else webhookError='Manage Webhooks permission is required to list webhook names. Existing IDs remain editable.';
  res.json({webhooks,webhookError,intel:intelStatus()});
 });
 r.get('/:guildId/native-automod',async(req,res)=>{permission(req,'ManageGuild');const rules=await req.guild.client.rest.get(path(req.guild));res.json({items:await Promise.all(rules.map(rule=>withResponse(req.guild,rule)))})});
 r.post('/:guildId/native-automod',async(req,res)=>{
  permission(req,'ManageGuild');const g=req.guild;let validated;try{validated=validateNativeRule(req.body.rule)}catch(e){throw new AppError(e.message)}
  const {body,nexus}=validated;await validateResources(req,body,nexus);
  const rules=await g.client.rest.get(path(g));if(rules.filter(r=>r.trigger_type===body.trigger_type).length>=ruleLimits[body.trigger_type])throw new AppError('Discord rule limit reached for this trigger.');
  const rule=await g.client.rest.post(path(g),{body,reason:'Nexus dashboard: '+req.member.id});
  await persist(g,rule.id,nexus,req.member.id);
  await audit(g.id,req.member.id,'native_automod.create',{rule:rule.id});res.json(await withResponse(g,rule));
 });
 r.put('/:guildId/native-automod/:id',async(req,res)=>{
  permission(req,'ManageGuild');checkId(req.params.id);const g=req.guild,url=path(g)+'/'+req.params.id;
  const existing=await g.client.rest.get(url);let validated;try{validated=validateNativeRule(req.body.rule)}catch(e){throw new AppError(e.message)}
  const {body,nexus}=validated;if(body.trigger_type!==existing.trigger_type)throw new AppError('Create a new rule to change the trigger.');
  await validateResources(req,body,nexus);delete body.trigger_type;
  const rule=await g.client.rest.patch(url,{body,reason:'Nexus dashboard: '+req.member.id});await persist(g,rule.id,nexus,req.member.id);
  await audit(g.id,req.member.id,'native_automod.update',{rule:rule.id});res.json(await withResponse(g,rule));
 });
 r.delete('/:guildId/native-automod/:id',async(req,res)=>{
  permission(req,'ManageGuild');checkId(req.params.id);if(req.query.confirm!=='true')throw new AppError('Explicit confirmation required.');
  const g=req.guild;await g.client.rest.delete(path(g)+'/'+req.params.id,{reason:'Nexus dashboard: '+req.member.id});
  await settings().deleteOne({_id:nativeResponseId(g.id,req.params.id)});await audit(g.id,req.member.id,'native_automod.delete',{rule:req.params.id});res.json({ok:true});
 });
 r.post('/:guildId/native-automod/deactivate',async(req,res)=>{
  permission(req,'ManageGuild');if(req.body.confirm!==true)throw new AppError('Explicit confirmation required.');
  const g=req.guild,rules=await g.client.rest.get(path(g)),results=[];
  for(const rule of rules.filter(x=>x.enabled)){try{await g.client.rest.patch(path(g)+'/'+rule.id,{body:{enabled:false},reason:'Nexus dashboard: '+req.member.id});results.push({id:rule.id,ok:true})}catch(e){results.push({id:rule.id,ok:false,error:e.message})}}
  await audit(g.id,req.member.id,'native_automod.deactivate',{results});res.json({results});
 });
}
