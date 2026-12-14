import {randomInt,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import sharp from 'sharp';
import { AuditLogEvent, PermissionFlagsBits as P, UserFlagsBitField } from 'discord.js';
import {getDatabase,q,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {securityRoleSafe,reservedDashboardRoles,autoRoleSafe} from '../global_addons/permission_guard.js';
import {raidObserve} from './raid_response.js';
import {joinLockAction} from './lockdown.js';
import {recordCase,send} from './automod_logs_feature.js';
import {securityAlert} from './security_alerts.js';
import {gateMatches,strongestAction,requiresVerification} from '../../shared/security_settings.js';
import {command,reply,integer} from '../commands/common.js';

const runs=new Set(),lastTick=new Map();
const col=()=>getDatabase().collection('security_admissions');
const key=m=>({guild_id:m.guild.id,user_id:m.id});
const token=()=>randomBytes(12).toString('hex');
const freeze=(m,row)=>({...key(m),token:row.token,joined:row.joined});
const current=async m=>col().findOne({...key(m),joined:m.joinedTimestamp});
const update=async(m,row,from,fields)=>(await col().updateOne({...freeze(m,row),status:from},{$set:{...fields,updatedAt:new Date()}})).matchedCount>0;
const status=(m,row,from,to,extra={})=>update(m,row,from,{status:to,...extra});
const validRole=async(g,id)=>id&&await securityRoleSafe(g,g.roles.cache.get(id));
let admittedEffects=async()=>{};
export function setAdmissionEffects(handler){admittedEffects=handler}
const formatDuration=s=>[ [86400,'day'],[3600,'hour'],[60,'minute'],[1,'second'] ].map(([unit,label])=>{const n=Math.floor(s/unit);s%=unit;return n?n+' '+label+(n===1?'':'s'):''}).filter(Boolean).join(' ');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const codes='ABCDEFGHJKLMNPQRSTUVWXYZ';
const hash=(salt,answer)=>createHash('sha256').update(salt+':'+answer).digest('hex');
function makeCode(c){const pool=c.alphabet==='AZ09'?codes+'23456789':codes;return Array.from({length:c.answerLength},()=>pool[randomInt(pool.length)]).join('')}
async function captcha(c,answer){
 const w=c.captchaWidth,h=c.captchaHeight,fs=Math.min(c.fontSize,Math.floor(w/(answer.length+1)),Math.floor(h*.56));
 const fg=c.fontColor,bg='#141E2B',decoy=c.decoyColor;
 const letters=[...answer].map((x,i)=>{const cx=(i+1)*w/(answer.length+1),cy=h*.53+randomInt(-5,6);return '<text x="'+cx+'" y="'+cy+'" transform="rotate('+randomInt(-15,16)+' '+cx+' '+cy+')" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="'+fs+'" fill="'+fg+'">'+x+'</text>'+(c.characterDecoy?'<text x="'+cx+'" y="'+(h*.88)+'" font-size="'+Math.max(9,fs/3)+'" fill="'+decoy+'">'+codes[randomInt(codes.length)]+'</text>':'')}).join('');
 const scattered=c.scatterDecoy?Array.from({length:22},()=>'<text x="'+randomInt(w)+'" y="'+randomInt(h)+'" fill="'+decoy+'" opacity=".45" font-size="9">'+codes[randomInt(codes.length)]+'</text>').join(''):'';
 const trace=c.traceDecoy?'<path d="M0 '+h*.6+' Q'+w*.27+' '+h*.13+' '+w*.5+' '+h*.6+' T'+w+' '+h*.4+'" stroke="'+decoy+'" stroke-width="2" fill="none"/>':'';
 return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" rx="10" fill="'+bg+'"/>'+scattered+trace+letters+'</svg>')).png().toBuffer();
}
export function isAdmitted(m){return current(m).then(row=>!row||row.status==='admitted')}
async function actorAuthorized(g,id){
 if(id===g.ownerId||id===g.client.user.id)return true;
 if(!id)return false;
 const p=await config(g.id,'security_permits');
 if(!p.trustedUsers.split(',').includes(id))return false;
 const m=await g.members.fetch({user:id,force:true}).catch(()=>null);
 return !!m&&!m.user.bot&&m.permissions.has(P.ManageRoles);
}
async function botAdder(m){
 if(!m.guild.members.me?.permissions.has(P.ViewAuditLog))return {id:null,authorized:null};
 // Audit entries can arrive after the member event. Never infer an adder from an
 // unrelated event or an older installation.
 for(let i=0;i<3;i++){
  const log=await m.guild.fetchAuditLogs({type:AuditLogEvent.BotAdd,limit:10}).catch(()=>null);
  const e=log?.entries.find(e=>e.targetId===m.id&&Math.abs(e.createdTimestamp-m.joinedTimestamp)<15000);
  if(e)return {id:e.executorId,authorized:await actorAuthorized(m.guild,e.executorId)};
  if(i<2)await wait(650);
 }
 return {id:null,authorized:null};
}
async function facts(m,{checkAdder=false}={}){
 const u=m.user;let flags=u.flags;
 if(u.bot&&!flags)flags=await u.fetchFlags().catch(()=>null);
 const add=u.bot&&checkAdder?await botAdder(m):{};
 return {bot:u.bot,avatar:u.avatar,ageMs:Math.max(0,Date.now()-u.createdTimestamp),names:[u.username,u.globalName,m.nickname].filter(Boolean),
  verifiedBot:flags?.has(UserFlagsBitField.Flags.VerifiedBot)??null,authorizedAdder:add.authorized,adder:add.id};
}
async function configs(g){const [s,v,j,r]=await Promise.all(['security_general','verification','join_gate','anti_raid'].map(k=>config(g.id,k)));return {s,v,j,r}}
async function hold(m,s,{strip=false,quarantine=true}={}){
 if(m.pending)return {quarantined:false,removed:0,failed:0,screening:true};
 const roles=[s.mainUserRole,s.mainBotRole,...s.joinRoles,...s.botJoinRoles].filter(id=>id&&m.roles.cache.has(id));
 let removed=0,failed=0;
 if(strip)for(const id of roles){if(await validRole(m.guild,id)){if(await m.roles.remove(id,'Nexus admission hold').then(()=>true).catch(()=>false))removed++;else failed++;}else failed++}
 const quarantined=quarantine&&await validRole(m.guild,s.quarantineRole)?m.roles.cache.has(s.quarantineRole)||await m.roles.add(s.quarantineRole,'Nexus admission hold').then(()=>true).catch(()=>false):false;
 return {quarantined,removed,failed,screening:false};
}
async function dm(m,content){if(m.user.bot)return false;return m.send(content).then(()=>true).catch(()=>false)}
const buttons=(row)=>[{type:1,components:[['allow','Allow',3],['deny','Deny / hold',2],['kick','Deny · Kick',4],['ban','Deny · Ban',4]].map(([act,label,style])=>({type:2,style,label,custom_id:'nx:gate:'+row.token+':'+act+':'+row.user_id}))}];
async function reviewLog(m,s,row,details={}){
 const info={module:'Join Gate',headline:row.status==='review'?'Review required · '+m.user.username:'Admission '+row.status+' · '+m.user.username,member:m,reason:row.reason,
  evidence:[...(row.hits??[]).map(h=>h.label+' → '+h.action),...(row.risk??[]).map(x=>'Signal: '+x),'Account created <t:'+Math.floor(m.user.createdTimestamp/1000)+':R>','Bot: '+(m.user.bot?'Yes':'No'),...(row.adder?['Added by <@'+row.adder+'>']:m.user.bot?['Bot adder: unavailable']:[])],
  details:{'Member DM':row.dm??null,'Main role assignment withheld':details['Removal failures']>0?'Partial — inspect access':true,'Quarantine role':row.quarantined??null,'Action applied':row.actionOk??null,...details}};
 const msg=await securityAlert(m.guild,s.reviewChannel,info,{roles:s.moderatorRoles,components:row.status==='review'?buttons(row):[],requirePrivate:true,admission:s});
 await col().updateOne(freeze(m,row),{$set:msg?{logChannel:msg.channelId,logMessage:msg.id,logRetryAt:null}:{logRetryAt:new Date(Date.now()+60000)}});
 return msg;
}
async function sanction(m,action,reason,duration=600){
 try{
  if(action==='kick'&&m.kickable){await m.kick(reason);}
  else if(action==='ban'&&m.bannable){await m.ban({reason});}
  else if(action==='timeout'&&m.moderatable&&!m.user.bot){await m.timeout(duration*1000,reason);}
  else return {ok:false,caseId:null};
 }catch{return {ok:false,caseId:null}}
 const caseId=await recordCase(m.guild,m.id,m.client.user.id,action,reason,{duration:action==='timeout'?duration:undefined}).catch(()=>null);
 return {ok:true,caseId};
}
async function block(m,row,c,hits,risk,adder,{postJoin=false}={}){
 const pick=strongestAction(hits),reason=hits.map(x=>x.label).join('; ');
 const held=await hold(m,c.s,{strip:true});
 const message='Nexus security · '+m.guild.name+'\nYou did not pass the Join Gate: '+reason+'.'+(c.j.showMinimumAge&&hits.some(x=>x.key==='accountAge')?' Minimum account age: '+formatDuration(c.j.minimumAge)+'.':'')+'\n'+(pick.action==='log'?'Please wait for moderators to review your account. Your main role has not been granted.':'Configured action: '+pick.action+'. Contact server staff if this is incorrect. Access remains withheld until approval where applicable.');
 const notified=(pick.action==='log'||c.j.dmPunished)?await dm(m,{content:message,allowedMentions:{parse:[]}}):null;
 const action=pick.action==='log'?{ok:null}:await sanction(m,pick.action,'Nexus Join Gate: '+reason,pick.duration);
 const state=pick.action==='log'||!action.ok||pick.action==='timeout'?'review':'blocked';
 const extra={reason,hits,risk,adder,dm:notified,quarantined:held.quarantined,action:pick.action,actionOk:action.ok,caseId:action.caseId??null,timedUntil:pick.action==='timeout'&&action.ok?Date.now()+pick.duration*1000:null};
 await status(m,row,'checking',state,extra);
 const fresh={...row,...extra,status:state};
 await reviewLog(m,c.s,fresh,{'Action applied':action.ok,'Admission roles removed':held.removed,'Removal failures':held.failed,'Case':action.caseId??'—'});
 return false;
}
async function challenge(m,row,c,from){
 if(m.pending){await status(m,row,from,'screening',{gatePassed:true});return false;}
 if(!await status(m,row,from,'preparing',{gatePassed:true}))return false;
 const held=await hold(m,c.s,{quarantine:row.forceVerification||c.v.quarantineOnJoin,strip:true});
 const answer=makeCode(c.v),salt=token(),expires=new Date(Date.now()+c.v.duration*1000);
 let image;
 try{image=await captcha(c.v,answer)}catch{await status(m,row,'preparing','failed',{reason:'CAPTCHA rendering unavailable'});await reviewLog(m,c.s,{...row,status:'failed',reason:'CAPTCHA rendering unavailable'});return false;}
 const challengeToken=token();
 if(!await status(m,row,'preparing','verifying',{challengeToken,salt,answerHash:hash(salt,answer),attempts:0,expires,quarantined:held.quarantined}))return false;
 const sent=await dm(m,{embeds:[{color:0x6C9BFF,title:'Verify your membership',description:'Server: **'+m.guild.name.replace(/[*_`]/g,'')+'**\nEnter the characters in the image using the button below.'+(c.v.helpfulNotes?'\nNexus never asks for passwords, QR codes or account tokens. Answers are case-insensitive.':''),
  image:{url:'attachment://nexus-captcha.png'},footer:{text:'Expires in '+c.v.duration+' seconds • '+c.v.maxAttempts+' attempts'}}],files:[{attachment:image,name:'nexus-captcha.png'}],components:[{type:1,components:[{type:2,style:1,label:'Enter CAPTCHA',custom_id:'nx:captcha:'+m.guild.id+':'+challengeToken}]}],allowedMentions:{parse:[]}});
 if(!sent){
  await status(m,row,'verifying','review',{reason:'Verification DM could not be delivered. Open server DMs and use /verify.',dm:false,gatePassed:true,needsVerification:true});
  await reviewLog(m,c.s,{...row,status:'review',reason:'Verification DM blocked; allow restarts CAPTCHA, not bypasses it.',dm:false,quarantined:held.quarantined});
 }else if(c.v.channel)await securityAlert(m.guild,c.v.channel,{module:'Verification',headline:'Challenge sent',member:m,reason:'DM CAPTCHA required',details:{'Member DM':true,'Main role withheld':true}},{requirePrivate:true,admission:c.s});
 return false;
}
async function release(m,row,c,from){
 if(m.pending){await status(m,row,from,'screening',{gatePassed:true,verified:row.verified??false});return false;}
 if(!await status(m,row,from,'releasing'))return false;
 const live=await m.guild.members.fetch({user:m.id,force:true}).catch(()=>null);
 if(!live||live.joinedTimestamp!==row.joined)return false;
 m=live;
 if(m.pending){await status(m,row,'releasing','screening',{gatePassed:true,verified:row.verified??false});return false;}
 // Anti-nuke quarantine and admission are independent: never undo an active security quarantine.
 const nuc=(await q('record.get',[m.guild.id,'quarantine',m.id])).rows[0]?.data;
 if(nuc&&nuc.status!=='released'){await status(m,row,'releasing','failed',{reason:'Active Anti-Nuke quarantine'});return false;}
 const main=m.user.bot?c.s.mainBotRole:c.s.mainUserRole;
 const extras=c.s.joinRolesEnabled?(m.user.bot?c.s.botJoinRoles:c.s.joinRoles):[];
 const immediate=[...new Set([main,...(c.s.joinDelay&&!m.user.bot?[]:extras)].filter(Boolean))];
 const required=c.v.enabled||c.j.enabled||row.forceVerification;
 if((required&&!m.user.bot&&!main)||immediate.some(id=>id===c.s.quarantineRole)||!m.manageable&&immediate.length||!(await Promise.all(immediate.map(id=>validRole(m.guild,id)))).every(Boolean)){
  await status(m,row,'releasing','failed',{reason:'Main/admission role missing, unsafe or outside Nexus hierarchy'});
  await reviewLog(m,c.s,{...row,status:'failed',reason:'Main/admission role missing, unsafe or outside Nexus hierarchy'});return false;
 }
 try{
  if(c.v.replaceRoles&&row.verified&&!m.user.bot&&!row.postJoin){
   const reserved=await reservedDashboardRoles(m.guild.id);
   for(const r of m.roles.cache.values())if(!reserved.has(r.id)&&!immediate.includes(r.id)&&await securityRoleSafe(m.guild,r))await m.roles.remove(r,'Nexus set verified admission roles');
  }
  // Remove only the configured quarantine role after passing; do not remove
  // other punishments or timeouts (except an explicit staff decision).
  if(c.s.quarantineRole&&m.roles.cache.has(c.s.quarantineRole)){
   if(!await validRole(m.guild,c.s.quarantineRole))throw Error('Quarantine not manageable');
   await m.roles.remove(c.s.quarantineRole,'Nexus admission approved');
  }
  if(immediate.length)await m.roles.add(immediate,'Nexus admission approved');
 }catch{
  await hold(m,c.s,{strip:true}).catch(()=>{});
  await status(m,row,'releasing','review',{reason:'Role assignment failed; verify permissions and retry',gatePassed:true,verified:row.verified??false});
  await reviewLog(m,c.s,{...row,status:'review',reason:'Role assignment failed; verify permissions and retry'});
  return false;
 }
 await status(m,row,'releasing','admitted',{answerHash:null,salt:null,expires:null,needsVerification:false,logRetryAt:null,admittedAt:new Date(),extraDue:c.s.joinDelay&&extras.length&&!m.user.bot?new Date(Date.now()+c.s.joinDelay*1000):null});
 await audit(m.guild.id,m.client.user.id,'security.admitted',{user:m.id}).catch(()=>{});
 if(!row.postJoin)await admittedEffects(m).catch(()=>{});
 // Gateway role-added events can arrive while the row is still releasing.
 await roleTrigger(m,null,immediate).catch(()=>{});
 return true;
}
async function advance(m,row,c,from){
 if(m.pending){await status(m,row,from,'screening',{gatePassed:true});return false;}
 if(!row.verified&&(row.forceVerification||c.v.enabled&&(row.needsVerification||requiresVerification(c.v,await facts(m),c.j))))return challenge(m,row,c,from);
 return release(m,row,c,from);
}
export async function joinGate(m,raid=undefined){
 if(m.id===m.guild.ownerId||m.id===m.client.user.id)return true;
 const c=await configs(m.guild);
 if(raid===undefined)raid=await raidObserve(m);
 // Every join gets a token, bound to this exact membership; old buttons cannot
 // approve a rejoin. GuildMemberAdd duplicates do not reset a live challenge.
 let row=await current(m);
 if(row)return false;
 row={...key(m),joined:m.joinedTimestamp,token:token(),status:'checking',gatePassed:false,verified:false,forceVerification:!!raid?.forceVerification,createdAt:new Date(),updatedAt:new Date()};
 const previous=await col().findOne(key(m));
 if(previous?.joined===m.joinedTimestamp)return false;
 if(previous){
  const changed=await col().updateOne({...key(m),token:previous.token,joined:previous.joined},{$set:row,$unset:{logMessage:1,logChannel:1,logRetryAt:1,challengeToken:1,answerHash:1,salt:1,expires:1,needsVerification:1,postJoin:1,extraDue:1,timedUntil:1}});
  if(!changed.matchedCount)return false;
 }else try{await col().insertOne(row)}catch(e){if(e.code===11000)return false;throw e;}
 const f=await facts(m,{checkAdder:c.j.enabled&&c.j.botAdditionEnabled});
 const {hits,risk}=c.j.enabled?gateMatches(f,c.j):{hits:[],risk:[]};
 const joinLock=await joinLockAction(m.guild);if(joinLock)hits.push({key:'joinLock',label:'Emergency new-member lockdown',action:joinLock});
 if(raid?.kickYoung)hits.push({key:'raid',label:'Young account during active raid',action:'kick'});
 if(hits.length)return block(m,row,c,hits,risk,f.adder);
 await advance(m,row,c,'checking');
 return false; // async admission effects already run on release
}
// A second bot or staff role edit must not accidentally admit a held member.
export async function enforceAdmissionHold(old,m){
 const row=await current(m);
 if(!row||['admitted','releasing','verified'].includes(row.status)||m.pending)return;
 const c=await configs(m.guild);
 const added=[c.s.mainUserRole,c.s.mainBotRole,...c.s.joinRoles,...c.s.botJoinRoles].filter(id=>id&&m.roles.cache.has(id)&&!old.roles.cache.has(id));
 const quarantineRemoved=c.s.quarantineRole&&old.roles.cache.has(c.s.quarantineRole)&&!m.roles.cache.has(c.s.quarantineRole);
 if(added.length||quarantineRemoved)await hold(m,c.s,{strip:true,quarantine:row.status!=='verifying'||row.forceVerification||c.v.quarantineOnJoin});
}
export async function screeningAdmission(old,m){
 if(old.pending!==true||m.pending!==false)return;
 const row=await current(m);
 if(row?.status==='screening')await advance(m,row,await configs(m.guild),'screening');
 else if(row?.status==='review'||row?.status==='blocked')await hold(m,(await configs(m.guild)).s,{strip:true});
}
export async function usernameAdmission(m,oldName){
 if(!m||m.id===m.guild.ownerId||m.id===m.client.user.id)return;
 const c=await configs(m.guild);if(!c.j.enabled||!c.j.usernameEnabled||!c.j.usernamePostJoin)return;
 const f=await facts(m);if(oldName&&oldName===f.names.join('|'))return;
 const {hits,risk}=gateMatches(f,c.j,{postJoin:true});if(!hits.length)return;
 let row=await current(m);
 if(row&&row.status!=='admitted')return;
 const next={...key(m),joined:m.joinedTimestamp,token:token(),status:'checking',gatePassed:false,verified:row?.verified??false,postJoin:true,logMessage:null,logChannel:null,logRetryAt:null,createdAt:new Date(),updatedAt:new Date()};
 if(row){if(!await status(m,row,'admitted','checking',next))return;}else{try{await col().insertOne(next)}catch(e){if(e.code===11000)return;throw e;}}
 await block(m,next,c,hits,risk,null,{postJoin:true});
}
export async function roleTrigger(m,old,added=null){
 const c=await config(m.guild.id,'role_trigger_auto');
 if(!c.enabled||!c.triggerRole||!m.manageable||m.pending||!await isAdmitted(m))return;
 if(!(added?added.includes(c.triggerRole):m.roles.cache.has(c.triggerRole)&&!old?.roles.cache.has(c.triggerRole)))return;
 const reserved=await reservedDashboardRoles(m.guild.id);
 const roles=c.roles.filter(id=>id!==c.triggerRole&&!reserved.has(id)&&autoRoleSafe(m.guild,m.guild.roles.cache.get(id))&&!m.roles.cache.has(id));
 if(roles.length)await m.roles.add(roles,'Nexus auto role trigger');
}
async function failVerification(m,row,c,reason,from='verifying'){
 if(!await status(m,row,from,'verification_failed',{reason,answerHash:null,salt:null,expires:null}))return;
 const notified=await dm(m,{content:'Nexus verification · '+m.guild.name+' — '+reason+'. Your Main Role remains withheld. Contact staff for help.',allowedMentions:{parse:[]}});
 let action={ok:null};if(c.v.failAction!=='keep_unverified')action=await sanction(m,c.v.failAction,'Nexus verification: '+reason);
 await status(m,row,'verification_failed',c.v.failAction==='keep_unverified'||!action.ok?'review':'blocked',{needsVerification:true,gatePassed:true,reason,dm:notified,actionOk:action.ok});
 await reviewLog(m,c.s,{...row,status:c.v.failAction==='keep_unverified'||!action.ok?'review':'blocked',reason,dm:notified},{'Action applied':action.ok});
 if(c.v.channel&&c.v.channel!==c.s.reviewChannel)await securityAlert(m.guild,c.v.channel,{module:'Verification',headline:'Verification failed',member:m,reason,details:{'Action applied':action.ok}},{requirePrivate:true,admission:c.s});
}
export async function securityInteraction(i){
 const parts=i.customId.split(':');
 if(parts[1]==='captcha'||parts[1]==='captcha-answer'){
  const g=i.client.guilds.cache.get(parts[2]);const m=await g?.members.fetch({user:i.user.id,force:true}).catch(()=>null);
  const row=m&&await current(m);
  if(!row||row.status!=='verifying'||row.challengeToken!==parts[3]||+new Date(row.expires)<=Date.now())return i.reply({content:'This challenge has expired or is not yours. Use /verify in the server.',flags:i.guildId?64:undefined});
  if(parts[1]==='captcha')return i.showModal({custom_id:'nx:captcha-answer:'+g.id+':'+row.challengeToken,title:'Nexus CAPTCHA',components:[{type:1,components:[{type:4,custom_id:'answer',label:'Characters displayed in the image',style:1,min_length:1,max_length:12,required:true}]}]});
  await i.deferReply(i.guildId?{flags:64}:{});
  const c=await configs(g),answer=i.fields.getTextInputValue('answer').trim().toUpperCase();
  const equal=typeof row.answerHash==='string'&&row.answerHash.length===64&&timingSafeEqual(Buffer.from(hash(row.salt,answer),'hex'),Buffer.from(row.answerHash,'hex'));
  if(!equal){
   const res=await col().updateOne({...freeze(m,row),status:'verifying',challengeToken:row.challengeToken,attempts:row.attempts,expires:{$gt:new Date()}},{$inc:{attempts:1}});
   if(!res.matchedCount)return i.editReply('Challenge changed. Please retry.');
   if(row.attempts+1>=c.v.maxAttempts){await failVerification(m,row,c,'Attempt limit reached');return i.editReply('Attempt limit reached. Contact staff.');}
   return i.editReply('Incorrect. '+(c.v.maxAttempts-row.attempts-1)+' attempts left.');
  }
  const ok=await col().updateOne({...freeze(m,row),status:'verifying',challengeToken:row.challengeToken,attempts:{$lt:c.v.maxAttempts},expires:{$gt:new Date()}},{$set:{status:'verified',verified:true,answerHash:null,salt:null,expires:null}});
  if(!ok.matchedCount)return i.editReply('Challenge already handled or expired.');
  const released=await release(m,{...row,verified:true},c,'verified');
  return i.editReply(released?'Verification successful. Your admission roles are assigned.':'Answer accepted. Access is pending role assignment or screening; contact staff if needed.');
 }
 if(parts[1]!=='gate'||!i.guild)return;
 await i.deferReply({flags:64});
 const g=i.guild,c=await configs(g),actor=await g.members.fetch({user:i.user.id,force:true}).catch(()=>null);
 const [t,act,uid]=parts.slice(2);
 const m=await g.members.fetch({user:uid,force:true}).catch(()=>null),row=m&&await current(m);
 if(!actor||!m||!row||row.token!==t||row.status!=='review'||row.logMessage!==i.message.id||row.logChannel!==i.channelId)return i.editReply('This review is no longer active.');
 const owner=actor.id===g.ownerId;
 if(actor.id===m.id||m.id===g.ownerId||(!owner&&(!c.s.moderatorRoles.some(id=>actor.roles.cache.has(id))||!actor.permissions.has(P.ManageRoles)&&!actor.permissions.has(P.ModerateMembers)||actor.roles.highest.comparePositionTo(m.roles.highest)<=0)))return i.editReply('You lack the configured moderator role, permission or hierarchy.');
 if(act==='kick'&&!actor.permissions.has(P.KickMembers)||act==='ban'&&!actor.permissions.has(P.BanMembers))return i.editReply('Your Discord permissions do not permit that action.');
 if(!['allow','deny','kick','ban'].includes(act)||!await status(m,row,'review','reviewing',{reviewedBy:actor.id}))return i.editReply('Review was already handled.');
 let result;
 if(act==='allow'){
  if(row.timedUntil&&m.isCommunicationDisabled()&&m.communicationDisabledUntilTimestamp<=row.timedUntil+5000){
   if(!actor.permissions.has(P.ModerateMembers)||!m.moderatable||!await m.timeout(null,'Nexus approved Join Gate').then(()=>true).catch(()=>false)){
    await status(m,row,'reviewing','review');return i.editReply('Cannot clear the Join Gate timeout. Wait for expiry or ask a moderator with Moderate Members permission.');
   }
  }
  await advance(m,{...row,gatePassed:true},c,'reviewing');
  result='Allowed by moderator; verification still required when applicable.';
 }else if(act==='deny'){await status(m,row,'reviewing','blocked',{reason:row.reason});result='Denied; access remains withheld.';}
 else{const applied=await sanction(m,act,'Nexus Join Gate review by '+actor.id);await status(m,row,'reviewing',applied.ok?'blocked':'review',{actionOk:applied.ok});result=applied.ok?'Denied · '+act+' applied.':'Action failed; review remains open.';}
 const fresh=await current(m);
 await audit(g.id,actor.id,'security.join_review',{user:m.id,decision:act,state:fresh?.status}).catch(()=>{});
 if(fresh?.status!=='review'||fresh.logMessage!==row.logMessage)await i.message.edit({components:[],embeds:i.message.embeds.map(e=>({...e.toJSON(),footer:{text:'Nexus review • '+result}}))}).catch(()=>{});
 return i.editReply(result);
}
export async function admissionTick(g){
 if(runs.has(g.id)||(lastTick.get(g.id)??0)>Date.now()-15000)return;runs.add(g.id);lastTick.set(g.id,Date.now());if(lastTick.size>2000)lastTick.delete(lastTick.keys().next().value);
 try{
  const now=new Date();
  const expired=await col().find({guild_id:g.id,status:'verifying',expires:{$lte:now}}).limit(50).toArray();
  for(const row of expired){const m=await g.members.fetch(row.user_id).catch(()=>null);if(m&&m.joinedTimestamp===row.joined)await failVerification(m,row,await configs(g),'Verification expired');else await col().deleteOne({guild_id:g.id,user_id:row.user_id,token:row.token});}
  const delayed=await col().find({guild_id:g.id,status:'admitted',extraDue:{$lte:now,$ne:null}}).limit(50).toArray();
  for(const row of delayed){const m=await g.members.fetch(row.user_id).catch(()=>null);if(!m||m.joinedTimestamp!==row.joined)continue;
   const c=await configs(g);
   const ids=c.s.joinRolesEnabled?c.s.joinRoles:[];
   if(m.pending||!(await Promise.all(ids.map(id=>validRole(g,id)))).every(Boolean))continue;
   if(ids.length)try{await m.roles.add(ids,'Nexus delayed admission roles')}catch{continue}
   await update(m,row,'admitted',{extraDue:null});
  }
  const retry=await col().find({guild_id:g.id,status:'review',logRetryAt:{$lte:now,$ne:null}}).limit(10).toArray();
  for(const row of retry){const m=await g.members.fetch(row.user_id).catch(()=>null);if(m&&m.joinedTimestamp===row.joined)await reviewLog(m,(await configs(g)).s,row);}
  // Crash recovery: do not silently grant access on incomplete previous transitions.
  const stranded=await col().find({guild_id:g.id,status:{$in:['checking','preparing','releasing','reviewing','verified','verification_failed']},updatedAt:{$lt:new Date(Date.now()-120000)}}).limit(20).toArray();
  for(const row of stranded){const m=await g.members.fetch(row.user_id).catch(()=>null);if(!m||m.joinedTimestamp!==row.joined)continue;
   const c=await configs(g);await hold(m,c.s,{strip:true});if(await status(m,row,row.status,'review',{reason:'Interrupted security transition; staff review required'}))await reviewLog(m,c.s,{...row,status:'review',reason:'Interrupted security transition; staff review required'});
  }
 }finally{runs.delete(g.id)}
}
export async function admissionLeave(m){await col().deleteOne({...key(m),joined:m.joinedTimestamp})}
export const verificationCommand=command('verify','Request the configured verified role',[integer('answer',0,100,false)],async i=>{
 const m=await i.guild.members.fetch(i.user.id),c=await configs(i.guild),row=await current(m);
 if(!c.v.enabled&&!row?.forceVerification)return reply(i,'Verification is disabled.');
 if(!row)return reply(i,'No active admission record. Contact staff if you still need access.');
 if(row.status==='admitted')return reply(i,'You already passed admission.');
 if(row.status==='verifying')return reply(i,'Check the Nexus DM for your CAPTCHA.');
 if(row.status==='review'&&row.gatePassed&&row.needsVerification&&row.dm===false){await challenge(m,row,c,'review');return reply(i,'If your DMs are open, check the new challenge.');}
 return reply(i,'Admission is awaiting a moderator, screening or an existing challenge. Verification cannot bypass Join Gate.');
},0n,'verification');
