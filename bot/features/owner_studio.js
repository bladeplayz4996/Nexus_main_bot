import {migrateStudio} from "../global_addons/command_path_migration.js";
import {ownerDescriptions} from '../global_addons/owner_controls.js';
import {advancedVariables,ownerContext} from '../global_addons/owner_variables.js';
import {ownerAliases,workflowChoices,getWorkflow,executeWorkflow} from './owner_management.js';
import {MessageFlagsBitField} from 'discord.js';
import { getDatabase, sqlTx } from '../global_addons/db.js';
import { AppError } from '../global_addons/error_logger.js';
import { isOwner } from './presence.js';
import { commandPaths } from '../global_addons/command_paths.js';
import { context, variables } from '../global_addons/variable_parser.js';
import { renderMessage, validateTemplate } from '../global_addons/embed_renderer.js';
import { emojiRegistry, setApplicationEmojis, setEmojiAliases, validEmojiChoice, explicitEmoji } from '../../shared/emoji_registry.js';
import { registry } from '../global_addons/config_registry.js';
import { activeLogEvents,logEvents } from '../../shared/log_catalog.js';

const empty=()=>({templates:{},descriptions:{},modules:{},emojiAliases:{},targeting:{}});
let state={revision:0,value:empty()},historyRevisions=[];
export const studioState=()=>structuredClone(state);
export function applyStudioState(row){historyRevisions=row?.historyRevisions??[];state={revision:row?.revision??0,value:{...empty(),...migrateStudio(row?.value)}};setEmojiAliases(state.value.emojiAliases);return studioState();}
export async function loadStudio(){return applyStudioState(await getDatabase().collection('global_settings').findOne({_id:'owner-studio'}));}
export const assertBotOwner=id=>{if(!isOwner(id))throw new AppError('Bot owner required',403);};
export const componentFamilies=['colour','stats','help','shop','ticketclose','ticketpanel','ticketanswer','arc','lg','lganswer','rolepanel','c4','ttt','giveaway','community'];
export function studioComponentKey(id){const family=String(id??'').split(':')[1];return 'component:'+(componentFamilies.includes(family)?family:'community');}
export const responseVariables=['response.content','response.title','response.description','response.fields','response.footer','response.image','response.thumbnail','response.author','response.text'];
export function studioCatalog(commands){
 const paths=commandPaths(commands).filter(c=>!(c.options??[]).some(o=>o.type===1||o.type===2));
 const entries=paths.flatMap(c=>[{key:'command:'+c.name,label:'/'+c.name.replaceAll('.',' '),category:'Command · '+c.category},{key:'error:'+c.name,label:'/'+c.name.replaceAll('.',' ')+' · error',category:'Command errors'}]);
 for(const family of componentFamilies)entries.push({key:'component:'+family,label:family+' interaction',category:'Interactive responses'});
 for(const c of paths)entries.push({key:'followup:'+c.name,label:'/'+c.name.replaceAll('.',' ')+' · follow-up',category:'Command follow-ups'});
 for(const name of ['NEXUS User Profile','NEXUS Save Bookmark'])entries.push({key:'context:'+name,label:name,category:'Context menus'});
 for(const name of ['help','ping','serverinfo'])entries.push({key:'prefix:'+name,label:name,category:'Prefix replies'});
 for(const event of activeLogEvents)entries.push({key:'log:'+event,label:event.replaceAll('_',' '),category:'Default logs'});
 for(const [module,spec] of Object.entries(registry))for(const [field,def] of Object.entries(spec.fields))if(def.type==='message')entries.push({key:'default:'+module+':'+field,label:module+' / '+field,category:'Module defaults',default:structuredClone(def.default)});
 entries.push({key:'event:casual_welcome',label:'Casual welcome',category:'Event messages'});
 const descriptions=[];const visit=(options,path)=>{for(const o of options){const key=path+'.'+o.name;descriptions.push({key,description:o.description});if(o.options)visit(o.options,key);}};
 for(const c of commands){descriptions.push({key:c.name,description:c.description});visit(c.options??[],c.name);}
 return {entries,descriptions,publicVariables:variables,variables:[...new Set([...variables,...advancedVariables,...responseVariables,...Object.keys(ownerAliases())])],emojiSlots:Object.keys(emojiRegistry)};
}
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
function checkTemplate(t,owner=true){
 if(!object(t)||Object.keys(t).some(k=>!['content','embeds','buttons','layout'].includes(k)))throw new AppError('Studio templates must use standalone text, embeds and public links');
 if(JSON.stringify(t).includes('library:')||JSON.stringify(t).includes('attachment://'))throw new AppError('Global templates cannot use guild library or local attachment references');
 validateTemplate(t,{mentions:false,owner,aliases:Object.keys(ownerAliases())});
 if(!owner)for(const match of JSON.stringify(t).matchAll(/\{([a-zA-Z0-9_.]+)(?:\|[^{}]+)?\}/g))if(!variables.includes(match[1])||match[0].includes("|"))throw new AppError("Server module defaults support server-safe variables only");
 if(!t.content&&!t.embeds?.length&&!t.buttons?.length)throw new AppError('Template cannot be empty');
 return t;
}
export function validateStudio(value,catalog){
 if(!object(value)||Object.keys(value).some(k=>!Object.hasOwn(empty(),k)))throw new AppError('Invalid studio configuration');
 value=migrateStudio(value);
 const unchangedRetired=(group,k,v)=>/^(?:(?:command|error|followup):)?(?:xp|addxp|removexp|resetxp|setlevel)(?:\.|$)/.test(k)&&Object.hasOwn(state.value[group]??{},k)&&JSON.stringify(state.value[group][k])===JSON.stringify(v);
 const out=empty(), keys=new Set([...catalog.entries.map(x=>x.key),...logEvents.map(e=>'log:'+e)]), desc=new Set(catalog.descriptions.map(x=>x.key));
 for(const k of Object.keys(out))if(k!=='targeting'&&!object(value[k]))throw new AppError('Invalid '+k);
 for(const [k,v] of Object.entries(value.templates)){if(!keys.has(k)){if(unchangedRetired('templates',k,v)){out.templates[k]=v;continue;}throw new AppError('Unknown template');}out.templates[k]=checkTemplate(v,!k.startsWith("default:"));}
 for(const [k,v] of Object.entries(value.descriptions)){if(unchangedRetired('descriptions',k,v)){out.descriptions[k]=v;continue;}if(!desc.has(k)||typeof v!=='string'||!v.trim()||v.length>100)throw new AppError('Command descriptions require 1–100 characters');out.descriptions[k]=v.trim();}
 for(const [k,v] of Object.entries(value.modules)){
  if(['__proto__','constructor','prototype'].includes(k)||!/^[a-z0-9][a-z0-9_-]{0,31}$/.test(k)||!object(v)||Object.keys(v).some(x=>!['description','enabled','message'].includes(x))||typeof v.description!=='string'||!v.description.trim()||v.description.length>100||typeof v.enabled!=='boolean')throw new AppError('Invalid message module');
  out.modules[k]={description:v.description.trim(),enabled:v.enabled,message:checkTemplate(v.message)};
 }
 if(value.targeting!==undefined&&!object(value.targeting))throw new AppError("Invalid targeting");
 for(const [k,v] of Object.entries(value.targeting??{})){if(unchangedRetired('targeting',k,v)){out.targeting[k]=v;continue;}if(!keys.has(k)||!object(v)||!['all','selected'].includes(v.scope)||!Array.isArray(v.guilds)||v.guilds.length>500||v.guilds.some(x=>typeof x!=='string'||!/^\d{17,22}$/.test(x))||v.scope==='selected'&&!v.guilds.length)throw new AppError('Invalid template targeting');out.targeting[k]={scope:v.scope,guilds:v.guilds};}
 if(value.targeting===undefined)delete out.targeting;
 for(const [k,v] of Object.entries(value.emojiAliases)){if((!Object.hasOwn(emojiRegistry,k)&&!keys.has(k))||!validEmojiChoice(v))throw new AppError('Invalid emoji mapping');out.emojiAliases[k]=v;}
 if(Object.keys(out.modules).length>250||Buffer.byteLength(JSON.stringify(out))>2_000_000)throw new AppError('Studio configuration exceeds its safe storage budget');
 return out;
}
export async function saveStudio(actor,value,revision,catalog){
 assertBotOwner(actor);
 const valid=validateStudio(value,catalog);
 if(!Number.isSafeInteger(revision)||revision<0)throw new AppError('Invalid revision');
 const row=await sqlTx(async db=>{
  const col=db.collection('global_settings'),old=await col.findOne({_id:'owner-studio'});
  if((old?.revision??0)!==revision)throw new AppError('Studio changed in another session; reload before saving',409);
  const next={revision:revision+1,value:valid,actor,updatedAt:new Date(),historyRevisions:[revision+1,...(old?.historyRevisions??[])].slice(0,30)};
  await col.updateOne({_id:'owner-studio'},{$set:next},{upsert:true});await col.updateOne({_id:'owner-studio-history-'+next.revision},{$set:next},{upsert:true});if(next.revision>30)await col.deleteOne({_id:'owner-studio-history-'+(next.revision-30)});return next;
 });
 return applyStudioState(row);
}
export async function fetchApplicationEmojiCatalog(client){
 const list=await client.application.emojis.fetch();const items=[...list.values()].map(e=>({id:e.id,name:e.name,animated:!!e.animated}));
 setApplicationEmojis(items);return items;
}
export function applyDescriptions(commands, descriptions={...state.value.descriptions,...ownerDescriptions()}){
 // Imported legacy records must never invalidate the entire Discord registry.
 const valid=(value,fallback)=>typeof value==='string'&&value.trim()&&value.length<=100?value:fallback;
 const walk=(options,path)=>options.map(o=>{const key=path+'.'+o.name;return {...o,description:valid(descriptions?.[key],o.description),...(o.options?{options:walk(o.options,key)}:{})};});
 return commands.map(c=>{const description=valid(descriptions?.[c.name],c.description),options=walk(c.options??[],c.name);return {...c,description,options,manifest:{...c.manifest,description,options}};});
}
function templateEligible(key,g){const t=state.value.targeting?.[key];return !t||t.scope==='all'||t.guilds.includes(g);}
export function defaultMessageOverride(module,field,guild){const key='default:'+module+':'+field;if(!templateEligible(key,guild))return;const t=state.value.templates[key]??(explicitEmoji(key)?registry[module]?.fields?.[field]?.default:undefined);return t?withPresentationEmoji(key,t):undefined;}
export function studioVariables(input,extra={}){
 const p=typeof input==='string'?{content:input}:input??{}, embeds=(p.embeds??[]).map(x=>x.toJSON?.()??x), first=embeds[0]??{};
 const fields=embeds.flatMap(e=>e.fields??[]).map(f=>f.name+': '+f.value).join('\n');
 return {...extra,'response.content':p.content??'','response.title':first.title??'','response.description':first.description??'','response.fields':fields,'response.footer':first.footer?.text??'','response.author':first.author?.name??'','response.image':first.image?.url??'','response.thumbnail':first.thumbnail?.url??'','response.text':[p.content,...embeds.flatMap(e=>[e.title,e.description,...(e.fields??[]).map(f=>f.name+': '+f.value),e.footer?.text])].filter(Boolean).join('\n')};
}
// Presentation-only: don't replace interactive payloads, data attachments, or an existing V2 message.
// Original flags/visibility and allowed mentions are never expanded by a template.
export function withPresentationEmoji(key,input){
 const selected=explicitEmoji(key);if(!selected||!input||typeof input!=='object'||!input.embeds?.length||input.flags&&Number(input.flags)&32768)return input;
 const first=input.embeds[0]?.toJSON?.()??input.embeds[0];if(!first||typeof first.title!=='string'||!first.title)return input;
 // Replace only the leading decorative token; keep the title, other embeds and controls.
 const title=first.title.replace(/^(?:<a?:[\w]+:\d{17,22}>|[◈✓✕◆✦#]|[\p{Extended_Pictographic}\p{Emoji_Presentation}](?:[\ufe0f\u200d\p{Extended_Pictographic}\p{Emoji_Modifier}])*)\s+/u,'');
 if(first.title.startsWith(selected+' '))return input;
 // Avoid violating Discord's aggregate 6000-character embed limit.
 const total=(input.embeds??[]).reduce((n,b)=>{const e=b.toJSON?.()??b;return n+String(e.title??'').length+String(e.description??'').length+String(e.author?.name??'').length+String(e.footer?.text??'').length+(e.fields??[]).reduce((m,f)=>m+String(f.name??'').length+String(f.value??'').length,0)},0);
 if(selected.length+1+title.length>256||total-first.title.length+selected.length+1+title.length>6000)return input;
 return {...input,embeds:[{...first,title:(selected+' '+title).slice(0,256)},...input.embeds.slice(1)]};
}
export function styleOutput(key,input,ctx={},overrides=state.value.templates){
 const apply=p=>key.startsWith('log:')&&p===input?p:withPresentationEmoji(key,p);
 const template=overrides[key];if(!template||overrides===state.value.templates&&!templateEligible(key,ctx['server.id']))return apply(input);
 const p=typeof input==='string'?{content:input}:input;
 if(!p)return input;
 let flags;try{flags=MessageFlagsBitField.resolve(p.flags??0);}catch{return input;}
 if(p.files?.length||p.attachments?.length||p.poll||p.stickers?.length||(flags&32768))return input;
 const controls=p.components?.length>0;
 // Interactive responses keep their Discord action rows, IDs, state, and original layout.
 // Require a dynamic text token for these responses so game state is not inadvertently hidden.
 if(controls&&(template.layout==='components'||template.buttons?.length||!JSON.stringify(template).includes('{response.text}')))return input;
 try{
  const result=renderMessage(template,ownerContext(studioVariables(p,ctx),ownerAliases()),{mentions:false});
  if(result.embeds)for(const e of result.embeds){for(const k of ['title','description'])if(e[k]==='')delete e[k];if(e.author&&!e.author.name)delete e.author;if(e.footer&&!e.footer.text)delete e.footer;}
  if(!result.content&&!result.embeds?.length&&!result.components?.length)return input;
  const allowedMentions={parse:[],repliedUser:false};
  // Only retain explicit original mention targets. Global templates may not widen mention permissions.
  if(p.allowedMentions?.users?.length)allowedMentions.users=p.allowedMentions.users;
  if(p.allowedMentions?.roles?.length)allowedMentions.roles=p.allowedMentions.roles;
  const keep={...p};delete keep.content;delete keep.embeds;delete keep.components;
  if(p.content&&!result.flags&&(key==='event:casual_welcome'||p.allowedMentions?.users?.length||p.allowedMentions?.roles?.length)&&!result.content?.includes(p.content)){const next=[p.content,result.content].filter(Boolean).join('\n');if(next.length>2000)return input;result.content=next;}
  if(controls&&(result.components?.length||result.flags))return input;
  if(controls)result.components=p.components;
  else if(!result.components&&Array.isArray(p.components))result.components=[];
  if(result.flags)return {...keep,...result,flags:flags|result.flags,allowedMentions};
  return withPresentationEmoji(key,{...keep,...result,allowedMentions});
 }catch{return input;}
}
export function wrapStudioInteraction(i,key,{component=false,prefix}={}){
 const target=i.options?.getUser?(()=>{try{return i.options.getUser('user')??i.options.getUser('member')??i.targetUser;}catch{return i.targetUser;}})():i.targetUser;
 const started=Date.now();
 const command=i.client?.nexusCommands?.get(i.commandName);
 const ctx=context(i.guild,i.user,i.channel,{'command.name':key.split(':').at(-1),prefix,'command.id':i.commandId,'command.description':command?.description,'command.category':command?.category,'command.arguments':i.options?.data?.map(o=>o.name+': '+(o.value??'')).join(', '),'command.executor':i.user?.id,'command.target':target?.id,'actor.username':i.user?.username,...(target?{'target.id':target.id,'target.name':target.globalName??target.username,'target.username':target.username,'target.display_name':target.globalName??target.username,'target.mention':'<@'+target.id+'>','target.avatar':target.displayAvatarURL?.()}:{}),'actor.id':i.user?.id,'actor.name':i.user?.globalName??i.user?.username,'actor.mention':i.user?.id?'<@'+i.user.id+'>':'','actor.avatar':i.user?.displayAvatarURL?.()});
 let enabled=true, first=true;
 for(const method of ['reply','editReply','followUp',...(component?['update']:[])]){
  if(typeof i[method]!=='function')continue;
  const original=i[method].bind(i);
  i[method]=payload=>{
   if(!enabled)return original(payload);ctx['command.response_time']=Date.now()-started;
   if(method==='followUp'&&key.startsWith('command:'))return original(styleOutput('followup:'+key.slice(8),payload,ctx));
   // Only initial output. Later edits/updates can be game state or pagination.
   if(!first)return original(payload);first=false;
   const styled=styleOutput(key,payload,ctx);
   // Never convert edits of existing messages to V2; only a fresh deferred reply may change format.
   if(component&&Number(styled?.flags)&32768)return original(payload);
   return original(styled);
  };
 }
 return ()=>{enabled=false;};
}
export function availableModules(){return Object.entries(state.value.modules).filter(([,m])=>m.enabled);}
export function modulePayload(name,i){
 const m=state.value.modules[name];if(!m?.enabled)throw new AppError('This message module is unavailable',404);
 return renderMessage(m.message,ownerContext(context(i.guild,i.user,i.channel,{'command.name':'studio '+name}),ownerAliases()),{mentions:false});
}

export async function studioHistory(actor,revision){assertBotOwner(actor);if(revision!==undefined){if(!Number.isSafeInteger(revision)||revision<1)throw new AppError('Invalid revision');return await getDatabase().collection('global_settings').findOne({_id:'owner-studio-history-'+revision});}return Promise.all(historyRevisions.map(async revision=>({revision,updatedAt:(await getDatabase().collection('global_settings').findOne({_id:'owner-studio-history-'+revision}))?.updatedAt})));}
export async function runStudioModule(i){
 const name=i.options.getString('module'),w=getWorkflow(name,i.guildId);
 if(!w)return i.editReply(modulePayload(name,i));
 let first=true;
 const result=await executeWorkflow(name,w,{guild:i.guild,user:i.user,member:i.member,channel:i.channel,arg:i.options.getString('input')??'',interaction:i},async payload=>{if(first){first=false;return i.editReply(payload);}return i.followUp(payload);});
 if(!result)throw new AppError('Workflow unavailable, restricted, condition unmet or on cooldown.');
 if(first)await i.editReply({content:'Workflow completed.',allowedMentions:{parse:[]}});
}
