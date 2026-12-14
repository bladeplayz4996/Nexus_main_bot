import {securityAlert} from './security_alerts.js';
import {config} from '../global_addons/config_service.js';
import {getDatabase} from '../global_addons/db.js';
import {reserveHeat} from './heat_system.js';
import {publishCase,recordCase,send} from './automod_logs_feature.js';
import {allowlisted,extractLinks,detectFactors,chooseAction} from '../../shared/automod_detection.js';
import {moderationLibrary} from './blocklist_library.js';
import {inspectLinks} from './automod_domain_intel.js';
import {lockdown} from './lockdown.js';
const history=new Map(),lastChannel=new Map(),strikes=new Map(),invites=new Map(),seenNative=new Map();
function bounded(map,key,value,max=10000){if(map.size>=max&&!map.has(key))map.delete(map.keys().next().value);map.set(key,value)}
const ignore=(m,c)=>m.member&&(m.member.id===m.guild.ownerId||m.member.permissions.has('Administrator')||m.member.permissions.has('ManageMessages')||c.enabled&&(c.immuneRoles.some(r=>m.member.roles.cache.has(r))||c.immuneUsers.split(/[ ,\n]+/).includes(m.author.id)||c.ignoredChannels.includes(m.channelId)));
async function externalInvite(m,links){
 for(const u of links.slice(0,5)){const host=u.hostname.toLowerCase(),code=host==='discord.gg'?u.pathname.split('/')[1]:['discord.com','discordapp.com'].includes(host)&&u.pathname.startsWith('/invite/')?u.pathname.split('/')[2]:null;if(!code||!/^[-\w]{1,100}$/.test(code))continue;
  let cached=invites.get(code);if(!cached||cached.until<Date.now()){const invite=await m.client.fetchInvite(code).catch(()=>null);cached={guild:invite?.guild?.id,until:Date.now()+300000};bounded(invites,code,cached,2000)}
  if(cached.guild&&cached.guild!==m.guildId)return true;
 }return false;
}
export async function nextAutoMod(m){
 const c=await config(m.guildId,'automod_next');if(!c.configured||!c.enabled||m.webhookId&&!c.webhookMonitor)return false;
 if(ignore(m,await config(m.guildId,'moderation_plus')))return false;
 if(!m.member&&!m.webhookId)return false;
 const now=Date.now(),key=m.guildId+':'+(m.webhookId??m.author.id),chKey=m.guildId+':'+m.channelId;
 const old=history.get(key)??{messages:[],pings:[]};old.messages=old.messages.filter(x=>x.at>now-60000);old.pings=old.pings.filter(x=>x.at>now-3600000);
 const previous=lastChannel.get(chKey);bounded(lastChannel,chKey,now);
 const links=extractLinks(m.content);
 const lib=!allowlisted(c,'spam',m)?await moderationLibrary(c,m.content):null;
 const signals={libraryWord:!!lib?.word,links,hourPings:old.pings.reduce((n,x)=>n+x.count,0),inactive:!!previous&&now-previous>=c.inactiveWindow*1000,
  ...(!allowlisted(c,'spam',m)&&links.length?await inspectLinks(links,c,lib):{}),
  externalInvite:c.inviteEnabled&&!allowlisted(c,'invite',m)&&links.length?await externalInvite(m,links):false};
 const hits=detectFactors(m,c,old.messages,signals,now);
 old.messages.push({at:now,text:String(m.content??'').slice(0,2000)});if(signals.pings)old.pings.push({at:now,count:signals.pings});old.messages=old.messages.slice(-40);old.pings=old.pings.slice(-10000);bounded(history,key,old);
 if(!hits.length)return false;
 const pick=chooseAction(hits),action=m.webhookId?(pick.action==='report'?'report':'delete'):pick.action;
 const h={...c,decay:c.decay*60,points:1,nextEngine:true,skipWarning:action!=='warn'};
 const result=await reserveHeat(m.guild,m.webhookId??m.author.id,m.client.user.id,m.id,h,hits,new Date(now));
 if(!result?.crossed)return false;
 const reason='AutoMod heat threshold: '+hits.map(x=>x.kind).join(', ');
 if(result.warning)await publishCase(m.guild,result.warning);
 let removed=false,applied=action==='warn'?!!result.warning:action==='report'?null:false,duration=null,caseId=result.warning?.id??null;
 if(action==='delete'||action==='timeout'&&c.autoTimeout){if(m.deletable){removed=await m.delete().then(()=>true).catch(()=>false)}}
 if(action==='timeout'&&c.autoTimeout&&m.member?.moderatable){
  const prior=strikes.get(key);const count=prior?.until>now?prior.count+1:1;bounded(strikes,key,{count,until:now+3600000});
  duration=Math.min(2419200,Math.round((pick.duration||(pick.cap?c.capDuration:c.regularDuration)||120)*(c.multiply?c.multiplier**Math.min(8,count-1):1)));
  applied=await m.member.timeout(Math.max(1,duration)*1000,reason).then(()=>true).catch(()=>false);
  if(applied)caseId=await recordCase(m.guild,m.author.id,m.client.user.id,'timeout',reason,{duration}).catch(()=>null);
 }
 if(action==='delete')applied=removed;
 const logs=await config(m.guildId,'logs');
 await securityAlert(m.guild,c.incidentChannel,{module:'AutoMod',headline:(applied===true?'Action applied':applied===false?'Action not applied':'Threshold reached')+' · '+m.author.username,
  member:m.member,user:m.author,reason,channel:m.channelId,content:logs.messageContent?m.content:undefined,heat:'+'+result.gain.toFixed(2)+'% • remaining '+result.heat.toFixed(1)+'%',
  evidence:hits.map(x=>x.kind+' · +'+x.weight+'%'),details:{'Requested action':action,'Action applied':applied,'Message removed':action==='delete'||action==='timeout'?removed:null,'Member DM':null,'Channel informed':null,'Timeout':duration?duration+' seconds':'—'},caseId});
 return removed;
}
export function nativeResponseId(g,id){return 'nexus-native-automod-'+g+'-'+id}
export async function nativeAutoModExecution(e){
 if(!e.guild||![1,4].includes(e.action?.type))return;
 const id=e.autoModerationRuleId??e.ruleId, g=e.guild;if(!id)return;
 const row=await getDatabase().collection('global_settings').findOne({_id:nativeResponseId(g.id,id)});
 const plan=row?.value;if(!plan||plan.action==='none')return;
 const key=g.id+':'+id+':'+e.userId+':'+(e.messageId??e.alertSystemMessageId??Math.floor(Date.now()/3000));
 if(seenNative.has(key))return;bounded(seenNative,key,Date.now(),3000);
 const member=await g.members.fetch(e.userId).catch(()=>null);if(!member||ignore({guild:g,member,author:member.user,channelId:e.channelId},await config(g.id,'moderation_plus')))return;
 const actor=await g.members.fetch(plan.actor).catch(()=>null);if(!actor||!actor.permissions.has('ManageGuild'))return;
 if(actor.id!==g.ownerId&&actor.roles.highest.comparePositionTo(member.roles.highest)<=0)return;
 const reason='Discord AutoMod rule '+id;
 let applied=null,caseId=null;
 try{
  if(plan.action==='warn'&&actor.permissions.has('ModerateMembers')&&member.moderatable){caseId=await recordCase(g,member.id,g.client.user.id,'warn',reason);applied=true}
  if(plan.action==='timeout'&&actor.permissions.has('ModerateMembers')&&member.moderatable){await member.timeout(plan.duration*1000,reason);applied=true;caseId=await recordCase(g,member.id,g.client.user.id,'timeout',reason,{duration:plan.duration})}
  if(plan.action==='kick'&&actor.permissions.has('KickMembers')&&member.kickable){await member.kick(reason);applied=true;caseId=await recordCase(g,member.id,g.client.user.id,'kick',reason)}
  if(plan.action==='ban'&&actor.permissions.has('BanMembers')&&member.bannable){await member.ban({reason});applied=true;caseId=await recordCase(g,member.id,g.client.user.id,'ban',reason)}
  if(plan.action==='lock'&&actor.id===g.ownerId){await lockdown(g,actor.id,'lock');applied=true}
 }catch{if(applied!==true)applied=false}
 if(plan.action!=='report'&&applied===null)applied=false;
 const settings=await config(g.id,'automod_next');
 await securityAlert(g,plan.channel||settings.incidentChannel,{module:'Discord AutoMod',headline:'Native rule triggered · '+member.user.username,member,reason,channel:e.channelId,caseId,details:{'Requested action':plan.action,'Action applied':applied,'Member DM':null,'Discord blocked content':true}});
}
