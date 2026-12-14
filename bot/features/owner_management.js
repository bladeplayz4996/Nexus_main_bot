import {migrateManagement} from "../global_addons/command_path_migration.js";
import {applyOwnerControls,providerHosts,validateContentBank,deregisteredPath} from '../global_addons/owner_controls.js';
import {logGroups,activeLogEvents} from '../../shared/log_catalog.js';
import {auditDisplayOptions} from '../../shared/log_design.js';
import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {isOwner} from './presence.js';
import {registry} from '../global_addons/config_registry.js';
import {validateTemplate,renderMessage} from '../global_addons/embed_renderer.js';
import {advancedVariables,ownerContext,roleValues} from '../global_addons/owner_variables.js';
import {context,variables} from '../global_addons/variable_parser.js';
import {PermissionFlagsBits as P} from 'discord.js';
import {randomUUID,randomInt} from 'node:crypto';
import {cooldown} from '../global_addons/cooldown_manager.js';
import {guardTarget,roleSafeForAssignment} from '../global_addons/permission_guard.js';
import {protectedCommand} from '../global_addons/command_paths.js';
import {ignoredCommand} from '../global_addons/command_restrictions.js';

const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const own=(id)=>{if(!isOwner(id))throw new AppError('Bot owner required',403);};
const snow=x=>typeof x==='string'&&/^\d{17,22}$/.test(x);
const name=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]{0,31}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const text=(v,max)=>typeof v==='string'&&v.length<=max;
const fail=m=>{throw new AppError(m);};
const scopes=['all','selected'];
const defaults=()=>({defaults:{},logDefaults:{},policies:{},workflows:{},aliases:{},dashboard:{},mail:{},blacklist:{},deregistered:{},commandDescriptions:{},commandArgumentDescriptions:{},disabledModules:{},disabledVariables:{},contentBanks:{},providers:{}});
let state={revision:0,value:defaults()};
export const managementState=()=>structuredClone(state);
export const ownerAliases=()=>state.value.aliases;
export function applyManagement(row){state={revision:row?.revision??0,value:{...defaults(),...migrateManagement(row?.value)}};applyOwnerControls(state.value);return managementState();}
const col=()=>getDatabase().collection('global_settings');
export async function loadManagement(){applyManagement(await col().findOne({_id:'owner-management'}));}
export const variableCatalog=()=>[...new Set([...variables,...advancedVariables,...Object.keys(state.value.aliases)])].map(key=>({key,category:key.split('.')[0],description:key.replaceAll('.',' · ').replaceAll('_',' ')+' — available when supplied by the current runtime context.'}));
const safeFields=new Set(['boolean','number','select','text','message']);
export function configurableFields(){
 return Object.fromEntries(Object.entries(registry).filter(([k])=>!['security_permits','security_general','auto_roles'].includes(k)).map(([k,s])=>[k,{title:s.title,section:s.section,description:s.description,fields:Object.fromEntries(Object.entries(s.fields).filter(([f,d])=>safeFields.has(d.type)&&!(k==='engagement_plus'&&f==='prestigeLevel')&&!(k==='automod_next'&&f==='configured')&&!(f==='enabled'&&Object.values(s.fields).some(x=>['channel','role','voice','category'].includes(x.type)))&&!/messageContent|trusted|ignoredUsers|immuneUsers|secret|token|password|permit|key|url|webhook|nickname|prefix/i.test(f)))}]));
}
const scopeOK=v=>object(v)&&scopes.includes(v.scope)&&Array.isArray(v.guilds)&&v.guilds.every(snow)&&v.guilds.length<=500&&(v.scope!=='selected'||v.guilds.length>0);
const eligible=(v,g)=>v?.scope==='all'||v?.guilds?.includes(g);
const validTemplate=t=>{if(!object(t)||JSON.stringify(t).includes('library:')||JSON.stringify(t).includes('attachment://'))fail('Use a standalone template with public media.');validateTemplate(t,{mentions:false,owner:true});return t;};
function validateField(f,v){
 if(f.type==='boolean'&&typeof v==='boolean'||f.type==='number'&&Number.isSafeInteger(v)&&v>=f.min&&v<=f.max||f.type==='select'&&f.choices.includes(v)||f.type==='text'&&text(v,f.max))return;
 if(f.type==='message'){validTemplate(v);const raw=JSON.stringify(v);for(const token of raw.matchAll(/\{([a-zA-Z0-9_.]+)(?:\|[^{}]+)?\}/g))if(!variables.includes(token[1])||token[0].includes('|'))fail('Server default fields use server-safe variables only. Use the owner-only message studio for expanded variables.');return;}
 if(f.type==='card_paint')fail('Image paint defaults remain in the native server card editor.');
 fail('Invalid global field value');
}
export function validateManagement(v,commandNames=[],argumentNames=[]){
 if(!object(v)||Object.keys(v).some(k=>!Object.hasOwn(defaults(),k)))fail('Invalid management configuration');
 const out={...defaults(),...migrateManagement(structuredClone(v))}, fields=configurableFields();
 for(const k of Object.keys(out))if(!object(out[k]))fail('Invalid '+k);
 for(const [key,r] of Object.entries(out.defaults)){
  const [m,f,...rest]=key.split('.');if(['security_permits','security_general','auto_roles'].includes(m)&&Object.hasOwn(state.value.defaults,key)&&JSON.stringify(state.value.defaults[key])===JSON.stringify(r))continue;const d=fields[m]?.fields?.[f];if(rest.length||!d||!scopeOK(r)||typeof r.locked!=='boolean')fail('Invalid default: '+key);validateField(d,r.value);
 }
 for(const [key,r] of Object.entries(out.logDefaults)){
  if(!Object.values(logGroups).flat().includes(key)||!scopeOK(r)||typeof r.locked!=='boolean'||!object(r.value))fail('Invalid logging rule');
  const v=r.value;
  if(Object.keys(v).some(k=>!['mode','channel','color','title','description','timestamp',...Object.keys(auditDisplayOptions)].includes(k))||v.mode!==undefined&&!['inherit','on','off'].includes(v.mode)||v.channel&&(!snow(v.channel)||r.scope!=='selected'||r.guilds.length!==1)||v.color&&!/^#[0-9a-f]{6}$/i.test(v.color)||v.title!==undefined&&!text(v.title,256)||v.description!==undefined&&!text(v.description,1000)||['timestamp',...Object.keys(auditDisplayOptions)].some(k=>v[k]!==undefined&&typeof v[k]!=='boolean'))fail('Invalid log event default');
 }
 for(const [key,r] of Object.entries(out.policies)){
  if(!commandNames.includes(key)&&/^(?:(?:xp|addxp|removexp|resetxp|setlevel)(?:\.|$)|server\.sync$)/.test(key)&&Object.hasOwn(state.value.policies,key)&&JSON.stringify(state.value.policies[key])===JSON.stringify(r))continue;
  if(!commandNames.includes(key)||protectedCommand(key)||!scopeOK(r)||typeof r.enabled!=='boolean'||!Number.isSafeInteger(r.cooldown)||r.cooldown<0||r.cooldown>86400||!Array.isArray(r.roles)||!r.roles.every(snow)||!Array.isArray(r.channels)||!r.channels.every(snow)||!['none','ManageMessages','ManageRoles','ModerateMembers','Administrator'].includes(r.permission))fail('Invalid command policy: '+key);
 }
 for(const [key,v] of Object.entries(out.deregistered)){if(!commandNames.includes(key)||protectedCommand(key)||v!==true||commandNames.some(n=>n.startsWith(key+'.')&&protectedCommand(n)))fail('Invalid deregistration: '+key);}
 for(const [key,v] of Object.entries(out.commandArgumentDescriptions)){if(!argumentNames.includes(key)||!text(v,100)||!v.trim())fail('Invalid argument description: '+key);}
 for(const [key,v] of Object.entries(out.commandDescriptions)){if(!commandNames.includes(key)||!text(v,100)||!v.trim())fail('Invalid command description: '+key);}
 for(const [key,v] of Object.entries(out.disabledModules)){if(!registry[key]||registry[key].fields.enabled?.type!=='boolean'||v!==true)fail('Module has no global disable control: '+key);}
 for(const [key,v] of Object.entries(out.disabledVariables)){if(![...variables,...advancedVariables,...Object.keys(out.aliases),...['content','title','description','fields','footer','image','thumbnail','author','text'].map(x=>'response.'+x)].includes(key)||v!==true)fail('Unknown owner variable: '+key);}
 for(const [key,rows] of Object.entries(out.contentBanks)){try{validateContentBank(key,rows)}catch(e){fail(e.message)}}
 for(const [key,v] of Object.entries(out.providers)){if(!providerHosts.includes(key)||!object(v)||Object.keys(v).some(k=>!['enabled','timeoutMs'].includes(k))||typeof v.enabled!=='boolean'||!Number.isInteger(v.timeoutMs)||v.timeoutMs<1000||v.timeoutMs>10000)fail('Invalid provider: '+key);}
 for(const [key,r] of Object.entries(out.blacklist)){const [kind,id,...extra]=key.split(':');if(extra.length||!['user','guild'].includes(kind)||!snow(id)||kind==='user'&&isOwner(id)||!object(r)||Object.keys(r).some(k=>k!=='reason')||!text(r.reason,300)||!r.reason.trim())fail('Invalid restriction: '+key);}
 if(Object.keys(out.blacklist).length>500)fail('Maximum 500 global command restrictions');
 for(const [key,w] of Object.entries(out.workflows)){
  if(!name(key)||!scopeOK(w)||!text(w.description,100)||!w.description.trim()||typeof w.enabled!=='boolean'||!['command','join','message','role_added'].includes(w.trigger)||!text(w.match,200)||!Number.isSafeInteger(w.cooldown)||w.cooldown<5||w.cooldown>86400||!Array.isArray(w.actions)||!w.actions.length||w.actions.length>10||!['none','ManageMessages','ManageRoles','ModerateMembers','Administrator'].includes(w.permission)||!Array.isArray(w.roles)||!w.roles.every(snow)||!Array.isArray(w.channels)||!w.channels.every(snow)||!['any','contains','equals'].includes(w.condition)||!text(w.pattern,200))fail('Invalid workflow: '+key);
  if(w.serverEditable!==undefined&&typeof w.serverEditable!=='boolean')fail('Invalid server customization control');
  if(w.trigger!=='command'&&(!snow(w.channel)||w.scope!=='selected'))fail('Event workflows require selected servers and an explicit destination channel.');
  if(w.trigger==='message'&&!w.match.trim())fail('Message workflows require a keyword.');
  if(w.trigger==='role_added'&&!snow(w.match))fail('Role event requires role ID.');
  if(w.trigger==='command'&&([...commandNames,'help','ping','serverinfo'].includes(key)))fail('Custom command conflicts with a native command.');
  for(const a of w.actions){
   if(!object(a)||!['message','random','role_add','role_remove','timeout','choice','reward'].includes(a.type))fail('Unsupported action');
   if(a.type==='message')validTemplate(a.message);
   if(a.type==='reward'&&(w.trigger!=='command'||!Number.isInteger(a.amount)||a.amount<1||a.amount>100))fail('Rewards require a command and 1–100 coins. Server earning caps still apply.');
   if(a.type==='random'){if(!Array.isArray(a.messages)||!a.messages.length||a.messages.length>20)fail('Add random responses');a.messages.forEach(validTemplate);}
   if(a.type==='choice'){if(w.trigger!=='command'||!Array.isArray(a.options)||a.options.length<2||a.options.length>5||a.options.some(o=>!text(o.label,80)||!o.label||!object(o.message)))fail('Invalid choice action');a.options.forEach(o=>validTemplate(o.message));}
   if(['role_add','role_remove','timeout'].includes(a.type)){
    if(w.trigger!=='command'||w.scope!=='selected')fail('Moderation actions require a selected-server command and live invoking staff permission.');
    if(a.type==='timeout'?(!Number.isInteger(a.seconds)||a.seconds<10||a.seconds>86400):!snow(a.role))fail('Invalid moderation action');
   }
  }
 }
 for(const [k,v] of Object.entries(out.aliases))if(!/^custom\.[a-z0-9_]{1,40}$/.test(k)||![...variables,...advancedVariables].includes(v))fail('Invalid variable alias');
 for(const [k,v] of Object.entries(out.dashboard))if(!['banner','changelog','maintenance'].includes(k)||!text(v,2000))fail('Invalid dashboard text');
 for(const [id,m] of Object.entries(out.mail)){
  if(!name(id)||!scopeOK(m)||!text(m.subject,150)||!m.subject.trim()||!text(m.content,6000)||!m.content.trim()||!['normal','important','urgent'].includes(m.priority)||!['all','admin','owner'].includes(m.audience)||typeof m.pinned!=='boolean'||typeof m.retracted!=='boolean'||!Number.isFinite(Date.parse(m.publishAt))||(m.expiresAt&&(!Number.isFinite(Date.parse(m.expiresAt))||Date.parse(m.expiresAt)<=Date.parse(m.publishAt))))fail('Invalid mail: '+id);
  for(const f of ['image','link'])if(m[f]&&!/^https:\/\/[^\s]+$/i.test(m[f]))fail('Mail links must use HTTPS');
  if(!text(m.image??'',1000)||!text(m.link??'',1000)||!text(m.linkLabel??'',80))fail('Mail links too long');
 }
 if(Buffer.byteLength(JSON.stringify(out))>1_500_000)fail('Configuration exceeds storage budget');
 return out;
}
export async function publishManagement(actor,value,revision,names,argumentNames=[]){
 own(actor);const valid=validateManagement(value,names,argumentNames);
 const row=await sqlTx(async db=>{
  const c=db.collection('global_settings'),old=await c.findOne({_id:'owner-management'});
  if((old?.revision??0)!==revision)throw new AppError('Revision conflict; reload first',409);
  const next={revision:revision+1,value:valid,actor,updatedAt:new Date()};
  await c.updateOne({_id:'owner-management'},{$set:next},{upsert:true});
  await c.updateOne({_id:'owner-management-history-'+next.revision},{$set:next},{upsert:true});
  // Keep bounded history snapshots, separate from guild records.
  if(next.revision>30)await c.deleteOne({_id:'owner-management-history-'+(next.revision-30)});
  return next;
 });return applyManagement(row);
}
export async function managementHistory(actor,revision){own(actor);if(revision!==undefined){if(!Number.isSafeInteger(revision)||revision<1)fail('Invalid revision');return await col().findOne({_id:'owner-management-history-'+revision});}const items=[];for(let i=state.revision;i>=Math.max(1,state.revision-29);i--){const row=await col().findOne({_id:'owner-management-history-'+i});items.push({revision:i,updatedAt:row?.updatedAt});}return items;}
export async function saveDraft(actor,kind,value){own(actor);if(!['studio','management'].includes(kind)||!object(value)||Buffer.byteLength(JSON.stringify(value))>2_500_000)fail('Invalid draft');await col().updateOne({_id:'owner-draft-'+kind+'-'+actor},{$set:{value,updatedAt:new Date()}},{upsert:true});}
export async function readDraft(actor,kind){own(actor);if(!['studio','management'].includes(kind))fail('Invalid draft');return (await col().findOne({_id:'owner-draft-'+kind+'-'+actor}))?.value??null;}
export function globalDefaults(g,k){const out={};if(['security_permits','security_general','auto_roles'].includes(k))return out;for(const [key,r] of Object.entries(state.value.defaults)){if(key.startsWith(k+'.')&&!(k==='anti_nuke'&&key==='anti_nuke.trustedUsers')&&eligible(r,g))out[key.slice(k.length+1)]={value:structuredClone(r.value),locked:r.locked};}if(state.value.disabledModules?.[k])out.enabled={value:false,locked:true};return out;}
export function applyGlobalDefaults(g,k,factory,saved){const out={...factory,...saved};for(const [field,r] of Object.entries(globalDefaults(g,k)))if(r.locked||!Object.hasOwn(saved??{},field))out[field]=r.value;return out;}
export function globalLogDefaults(g,routing){const out=structuredClone(routing??{categories:{},events:{}});out.events??={};for(const [key,r] of Object.entries(state.value.logDefaults))if(eligible(r,g)&&activeLogEvents.includes(key)){const {mode,channel,...appearance}=r.value;const current=out.events[key]??{};out.events[key]=r.locked?{...current,...appearance}:{...appearance,...current};}return out;}
export function checkLogLocks(g,routing){for(const [key,r] of Object.entries(state.value.logDefaults))if(eligible(r,g)&&r.locked&&activeLogEvents.includes(key))for(const [k,v] of Object.entries(r.value))if(!['mode','channel'].includes(k)&&routing?.events?.[key]?.[k]!==undefined&&routing.events[key][k]!==v)fail('Bot owner locked log event '+key);}
export function preserveLockedLogValues(g,stored,raw){for(const [key,r] of Object.entries(state.value.logDefaults))if(eligible(r,g)&&r.locked&&activeLogEvents.includes(key)){for(const k of Object.keys(r.value).filter(k=>!['mode','channel'].includes(k))){const old=raw?.events?.[key];if(!stored.events[key])stored.events[key]={};if(Object.hasOwn(old??{},k))stored.events[key][k]=old[k];else delete stored.events[key][k];}}return stored;}
export function checkGlobalLocks(g,k,value){for(const [f,r] of Object.entries(globalDefaults(g,k)))if(r.locked&&Object.hasOwn(value,f)&&JSON.stringify(value[f])!==JSON.stringify(r.value))fail('Bot owner locked '+f);}
export function checkGlobalBlacklist(path,i){if(protectedCommand(path)||isOwner(i.user?.id))return;const rules=state.value.blacklist??{};if(rules['guild:'+i.guildId]||rules['user:'+i.user?.id])throw new AppError('Command access restricted by the bot owner',403);}
export function checkCommandPolicy(key,i){if(deregisteredPath(key))throw new AppError('Command unavailable',403);const r=state.value.policies[key];if(!eligible(r,i.guildId))return 0;if(!r.enabled||r.channels.length&&!r.channels.includes(i.channelId)||r.roles.length&&!r.roles.some(id=>i.member?.roles?.cache?.has(id))||r.permission!=='none'&&!i.memberPermissions?.has(P[r.permission]))throw new AppError('Command restricted by bot owner policy',403);return r.cooldown;}
export function workflowChoices(g){return Object.entries(state.value.workflows).filter(([,w])=>w.enabled&&w.trigger==='command'&&eligible(w,g));}
export function getWorkflow(key,g){return workflowChoices(g).find(([n])=>n===key)?.[1];}
const matches=(w,arg)=>w.condition==='any'||(w.condition==='contains'?arg.toLowerCase().includes(w.pattern.toLowerCase()):arg.toLowerCase()===w.pattern.toLowerCase());
function allowed(w,ctx){return (!w.roles.length||w.roles.some(id=>ctx.member?.roles?.cache?.has(id)))&&(!w.channels.length||w.channels.includes(ctx.channel?.id))&&(w.permission==='none'||ctx.member?.permissions?.has(P[w.permission]));}
const pending=new Map();
export async function executeWorkflow(key,w,ctx,send,{dry=false}={}){
 if(!w?.enabled||!eligible(w,ctx.guild?.id)||!allowed(w,ctx)||!matches(w,ctx.arg??''))return false;
 const g=ctx.guild;
 const override=!dry&&w.serverEditable?(await workflowPrefs(g.id))[key]:null;
 if(override?.enabled===false)return false;
 if(!dry&&!(await cooldown(g.id,'owner-workflow:'+key,ctx.user.id,Math.max(w.cooldown,override?.cooldown??0))))return false;
 const vars=ownerContext(context(g,ctx.user,ctx.channel,{'workflow.name':key,'argument.text':ctx.arg??'',args:ctx.arg??'',...ctx.extra}),state.value.aliases);
 for(const a of w.actions){
  if(a.type==='message'||a.type==='random'){const t=a.type==='message'?a.message:a.messages[randomInt(a.messages.length)];await send(renderMessage(t,vars,{mentions:false}));}
  else if(a.type==='choice'){
   if(dry){await send(renderMessage(a.options[0].message,vars,{mentions:false}));continue;}
   if(pending.size>=1000)pending.delete(pending.keys().next().value);
   const id=randomUUID();pending.set(id,{guild:g.id,user:ctx.user.id,key,options:a.options,vars,expires:Date.now()+300000});
   await send({content:'Choose an option:',components:[{type:1,components:[{type:3,custom_id:'nx:ownerflow:'+id,options:a.options.map((o,i)=>({label:o.label,value:String(i)}))}]}],allowedMentions:{parse:[]}});
  }else if(a.type==='reward'){
   if(dry)continue;
   const {config}=await import('../global_addons/config_service.js'),e=await config(g.id,'economy');
   if(!e.enabled||!e.commandCoinsEnabled||e.chatExcludedChannels.includes(ctx.channel?.id)||e.chatExcludedRoles.some(id=>ctx.member.roles.cache.has(id)))fail('Command activity rewards are disabled here.');
   const {activityCoins}=await import('./activity_rewards.js');
   await activityCoins(g.id,ctx.user.id,'command',ctx.interaction?.id??ctx.reference,Math.min(a.amount,e.commandCoins),Math.max(w.cooldown,e.commandCoinCooldown));
   await send({content:'Reward checked against server earning limits.',allowedMentions:{parse:[]}});
  }else{
   if(dry)continue;
   const i=ctx.interaction;if(!i)throw new AppError('This action requires a slash command');
   const targetId=(ctx.arg??'').match(/^(?:<@!?)?(\d{17,22})>?$/)?.[1];if(!targetId)fail('Enter a member ID or mention as input.');
   const member=await g.members.fetch({user:targetId,force:true});guardTarget(i,member);
   const {config}=await import('../global_addons/config_service.js');
   // Native moderation policy is mandatory; no automated privileged actions.
   const {enforceModeratorPolicy}=await import('./moderation_plus.js');
   await enforceModeratorPolicy(i,member);
   if(a.type==='timeout'){
    if(!i.memberPermissions.has(P.ModerateMembers)||!g.members.me.permissions.has(P.ModerateMembers)||!member.moderatable)fail('Timeout permission or hierarchy denied');
    await member.timeout(a.seconds*1000,'Nexus owner workflow: '+key);
    const {recordCase}=await import('./automod_logs_feature.js');await recordCase(g,member.id,i.user.id,'timeout','Owner workflow '+key);
   }else{
    const role=g.roles.cache.get(a.role);if(!i.memberPermissions.has(P.ManageRoles)||!g.members.me.permissions.has(P.ManageRoles)||!member.manageable||!await roleSafeForAssignment(g,role)||i.user.id!==g.ownerId&&i.member.roles.highest.comparePositionTo(role)<=0)fail('Role permission or hierarchy denied');
    await member.roles[a.type==='role_add'?'add':'remove'](role,'Nexus owner workflow: '+key);
   }
   await send({content:'Action completed.',allowedMentions:{parse:[]}});
  }
 }return true;
}
export async function workflowComponent(i){const id=i.customId.split(':').at(-1),p=pending.get(id);if(!p||p.expires<Date.now()||p.guild!==i.guildId||p.user!==i.user.id||!getWorkflow(p.key,i.guildId))throw new AppError('This choice is expired or belongs to another member.',403);const o=p.options[Number(i.values?.[0])];if(!o)fail('Invalid choice');const w=getWorkflow(p.key,i.guildId);if(!allowed(w,{member:i.member,channel:i.channel})||w.serverEditable&&(await workflowPrefs(i.guildId))[p.key]?.enabled===false)throw new AppError('Workflow access changed',403);pending.delete(id);const payload=renderMessage(o.message,ownerContext({...p.vars,'workflow.choice':o.label}),{mentions:false});await i.reply({...payload,flags:Number(payload.flags??0)|64});}
export async function workflowEvent(trigger,g,user,member,channel,extra={},arg=''){
 const {config}=await import('../global_addons/config_service.js');
 for(const [key,w] of Object.entries(state.value.workflows)){
  if(!w.enabled||w.trigger!==trigger||!eligible(w,g.id)||trigger==='message'&&!arg.toLowerCase().includes(w.match.toLowerCase())||trigger==='role_added'&&w.match!==extra['role.id'])continue;
  const dest=g.channels.cache.get(w.channel);
  if(trigger==='message'&&dest?.id!==channel?.id)continue; // Never forward private message data across channels.
  if(!dest?.isTextBased()||!dest.permissionsFor(g.members.me)?.has(P.SendMessages)||ignoredCommand(await config(g.id,'settings'),member,channel?.id??dest.id))continue;
  await executeWorkflow(key,w,{guild:g,user,member,channel:channel??dest,extra,arg},payload=>dest.send(payload));
 }
}
export async function inbox(g,user,access){
 const receipt=await col().findOne({_id:'owner-mail-receipt-'+g+'-'+user});
 return visibleMail(state.value.mail,g,access,receipt?.statuses);
}
export function visibleMail(mail,g,access,statuses={},now=Date.now()){
 return Object.entries(mail).filter(([,m])=>eligible(m,g)&&!m.retracted&&Date.parse(m.publishAt)<=now&&(!m.expiresAt||Date.parse(m.expiresAt)>now)&&(m.audience==='all'||m.audience==='owner'&&access.owner||m.audience==='admin'&&access.admin)).map(([id,m])=>({id,subject:m.subject,content:m.content,image:m.image,link:m.link,linkLabel:m.linkLabel,priority:m.priority,pinned:m.pinned,publishAt:m.publishAt,expiresAt:m.expiresAt,status:statuses?.[id]??'unread'}));
}
export async function markMail(g,user,access,id,status){if(!['read','unread','archived'].includes(status)||!(await inbox(g,user,access)).some(m=>m.id===id))fail('Mail is unavailable');await sqlTx(async db=>{const c=db.collection('global_settings'),key='owner-mail-receipt-'+g+'-'+user,old=await c.findOne({_id:key});await c.updateOne({_id:key},{$set:{statuses:{...old?.statuses,[id]:status},guild:g,user}},{upsert:true});});}
const prefsCache=new Map();
async function workflowPrefs(g){const hit=prefsCache.get(g);if(hit&&hit.expires>Date.now())return hit.value;const row=await col().findOne({_id:'owner-workflow-guild-'+g});const value=row?.value??{};if(prefsCache.size>=1000)prefsCache.delete(prefsCache.keys().next().value);prefsCache.set(g,{value,expires:Date.now()+15000});return value;}
export async function guildWorkflowSettings(g){const prefs=await workflowPrefs(g);return Object.entries(state.value.workflows).filter(([,w])=>w.enabled&&w.serverEditable&&eligible(w,g)).map(([key,w])=>({key,description:w.description,trigger:w.trigger,minimumCooldown:w.cooldown,enabled:prefs[key]?.enabled!==false,cooldown:Math.max(w.cooldown,prefs[key]?.cooldown??0)}));}
export async function saveGuildWorkflow(g,key,value){const item=(await guildWorkflowSettings(g)).find(x=>x.key===key);if(!item||typeof value?.enabled!=='boolean'||!Number.isInteger(value.cooldown)||value.cooldown<item.minimumCooldown||value.cooldown>86400)fail('Invalid or locked workflow configuration');await sqlTx(async db=>{const c=db.collection('global_settings'),id='owner-workflow-guild-'+g,old=await c.findOne({_id:id});await c.updateOne({_id:id},{$set:{value:{...old?.value,[key]:{enabled:value.enabled,cooldown:value.cooldown}}}},{upsert:true});});prefsCache.delete(g);}
export function dashboardMessages(){return structuredClone(state.value.dashboard);}
