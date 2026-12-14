// Adapted from Testify inviterGreeting.util.ts (MIT). Strict audit attribution
// and a persistent at-most-once delivery claim replace donor's owner fallback.
import {AuditLogEvent,PermissionFlagsBits as P,escapeMarkdown} from 'discord.js';
import {isIP} from 'node:net';
import {setTimeout as sleep} from 'node:timers/promises';
import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError,logError} from '../global_addons/error_logger.js';
import {renderMessage} from '../global_addons/embed_renderer.js';
import {ownerContext,advancedContext} from '../global_addons/owner_variables.js';
import {assertBotOwner} from './owner_studio.js';
import {context} from '../global_addons/variable_parser.js';
import {httpsLink} from '../../dashboard/api/public_config.js';

export const onboardingVariables=['guild.name','guild.id','inviter.name','inviter.id','bot.name','bot.avatar','links.dashboard','links.commands','links.support'];
export const defaultOnboarding=()=>({enabled:true,message:{layout:'classic',content:'',embeds:[{title:'Nexus is ready in {guild.name}',description:'Hi {inviter.name}! Here are three ways to get started:\n\n**Explore commands** — try `/help` to see slash commands and text commands.\n**Configure Nexus** — choose your welcome channels, moderation tools and community modules in the dashboard.\n**Need a hand?** — join the Nexus support community.\n\nYou received this message because you added Nexus to this server.',color:'#378BFF',footer:{text:'Nexus V6 · Setup guide'},timestamp:true}],buttons:[{label:'Open Dashboard',url:'{links.dashboard}'},{label:'View Commands',url:'{links.commands}'},{label:'Join Support Server',url:'{links.support}'}]}});
const KEY='inviter-onboarding-v1';
export function onboardingLinks(guildId,env=process.env){
 const base=httpsLink(env.PUBLIC_URL),support=httpsLink(env.SUPPORT_SERVER_URL);
 if(!base||!support||!/^https:\/\/(discord\.gg\/[^/?#]+|(?:www\.)?discord(?:app)?\.com\/invite\/[^/?#]+)\/?$/i.test(support))return null;
 const origin=new URL(base);if(isIP(origin.hostname.replace(/^\[|\]$/g,''))||!origin.hostname.includes('.')||/\.(local|internal|localhost)$/i.test(origin.hostname))return null;
 return {dashboard:new URL('/guilds/'+guildId,origin).href,commands:new URL('/commands',origin).href,support};
}
export function pickBotAdd(entries,botId,now=Date.now()){
 return entries.filter(e=>e.targetId===botId&&e.executorId&&e.id&&now-e.createdTimestamp>=-5000&&now-e.createdTimestamp<=10*60*1000).sort((a,b)=>b.createdTimestamp-a.createdTimestamp)[0]??null;
}
export async function findInviter(guild,botId,{wait=sleep,now=Date.now}={}){
 if(!guild.members.me?.permissions.has(P.ViewAuditLog))return null;
 for(const delay of [0,3000,3000]){
  if(delay)await wait(delay);
  const logs=await guild.fetchAuditLogs({type:AuditLogEvent.BotAdd,limit:5}).catch(()=>null);
  const entry=pickBotAdd([...(logs?.entries?.values()??[])],botId,now());
  if(entry){const user=await guild.client.users.fetch(entry.executorId).catch(()=>null);if(user&&!user.bot)return {eventId:entry.id,user};}
 }
 return null;
}
export function validateOnboarding(value){
 if(!value||typeof value.enabled!=='boolean'||!value.message||Object.keys(value).some(k=>!['enabled','message'].includes(k)))throw new AppError('Invalid onboarding configuration');
 const msg=value.message;
 if(Buffer.byteLength(JSON.stringify(msg))>50000)throw new AppError('Greeting exceeds template size limit');
 for(const m of JSON.stringify(msg).matchAll(/\{([a-zA-Z0-9_.]+)(?:\|[^{}]+)?\}/g))if(!onboardingVariables.includes(m[1])||m[0].includes('|'))throw new AppError('Unsupported greeting variable: '+m[1]);
 if(msg.imageId||msg.templateId||JSON.stringify(msg).includes('library:')||JSON.stringify(msg).includes('attachment://'))throw new AppError('Use a standalone message and public assets.');
 if(msg.embeds?.some(e=>e.sections?.some(s=>s.button)))throw new AppError('Use only the three onboarding buttons.');
 if(msg.buttons?.length!==3||new Set(msg.buttons.map(b=>b.url)).size!==3||msg.buttons.some(b=>!['{links.dashboard}','{links.commands}','{links.support}'].includes(b.url)))throw new AppError('Include the three configured onboarding link buttons, using their link variables.');
 const sample=ownerContext({'guild.name':'Example server','guild.id':'123456789012345678','inviter.name':'Alex','inviter.id':'123456789012345679','bot.name':'Nexus','bot.avatar':'https://cdn.discordapp.com/embed/avatars/0.png','links.dashboard':'https://example.com/guilds/123456789012345678','links.commands':'https://example.com/commands','links.support':'https://discord.gg/example'});
 const payload=renderMessage(msg,sample,{mentions:false});
 if(!payload.content&&!payload.embeds?.length&&!payload.components?.some(c=>c.type===10||c.type===17))throw new AppError('Write a welcome message.');
 return structuredClone(value);
}
export async function readOnboarding(){const row=await getDatabase().collection('global_settings').findOne({_id:KEY});return {revision:row?.revision??0,value:row?.value??defaultOnboarding()};}
export async function saveOnboarding(actor,value,revision){
 assertBotOwner(actor);if(!Number.isSafeInteger(revision)||revision<0)throw new AppError('Invalid revision');const valid=validateOnboarding(value);
 return sqlTx(async db=>{const c=db.collection('global_settings'),old=await c.findOne({_id:KEY});if((old?.revision??0)!==revision)throw new AppError('Settings changed; reload before publishing',409);
 const row={value:valid,revision:revision+1,actor,updatedAt:new Date()};
 await c.updateOne({_id:KEY},{$set:row},{upsert:true});
 await c.updateOne({_id:KEY+'-history-'+row.revision},{$setOnInsert:row},{upsert:true});return {revision:row.revision,value:row.value};
 });
}
export async function readOnboardingHistory(actor,revision){assertBotOwner(actor);const col=getDatabase().collection('global_settings');if(revision!==undefined){if(!Number.isSafeInteger(revision)||revision<1)throw new AppError('Invalid revision');return await col.findOne({_id:KEY+'-history-'+revision});}const current=await readOnboarding();return Array.from({length:Math.min(current.revision,30)},(_,i)=>current.revision-i);}
async function claim(guild,eventId){return sqlTx(async db=>{const c=db.collection('global_settings'),_id='onboarding-delivery-'+guild+'-'+eventId;if(await c.findOne({_id}))return false;await c.insertOne({_id,guild,eventId,createdAt:new Date(),status:'claimed'});return true;});}
async function mark(guild,eventId,status){await getDatabase().collection('global_settings').updateOne({_id:'onboarding-delivery-'+guild+'-'+eventId},{$set:{status}});}
export async function greetInviter(guild,{read=readOnboarding,find=findInviter,claimOnce=claim,record=mark,env=process.env}={}){
 const settings=await read();if(!settings.value.enabled)return 'disabled';
 const links=onboardingLinks(guild.id,env);if(!links)return 'links-unconfigured';
 const bot=guild.client.user;if(!bot?.id)return 'bot-unavailable';
 const found=await find(guild,bot.id);if(!found||found.user.bot)return 'unverified-inviter';
 const msg=renderMessage(settings.value.message,ownerContext({...context(guild,found.user,null),...advancedContext(guild,found.user,null),'guild.name':escapeMarkdown(guild.name),'inviter.name':escapeMarkdown(found.user.globalName??found.user.username),'inviter.id':found.user.id,'bot.name':bot.username,'bot.avatar':bot.displayAvatarURL?.(),'links.dashboard':links.dashboard,'links.commands':links.commands,'links.support':links.support}),{mentions:false});
 if(!await claimOnce(guild.id,found.eventId))return 'duplicate';
 try{await found.user.send(msg);}catch(e){await record(guild.id,found.eventId,'failed').catch(()=>{});return 'delivery-failed';}
 try{await record(guild.id,found.eventId,'sent');return 'sent';}catch(e){logError('inviter.onboarding.record',e);return 'sent-unrecorded';}
}
