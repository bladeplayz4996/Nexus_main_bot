import {reconcileLevelRewards} from '../features/xp_adjustment.js';
import {inviteLeaderboardResponse} from '../features/leaderboard_card.js';
import {randomUUID} from 'node:crypto';
import {PermissionFlagsBits as P} from 'discord.js';
import {upgradedDefinitions} from '../../shared/command_upgrade.js';
import {command,reply,requireThat,text,num} from './common.js';
import {legendaryRun} from './legendary_cmds.js';
import {getDatabase,q,tx,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {guardTarget,roleSafeForAssignment} from '../global_addons/permission_guard.js';
import {enforceModeratorPolicy} from '../features/moderation_plus.js';
import {caseMaterial} from '../features/case_evidence.js';
import {renderGuildMessage} from '../global_addons/template_service.js';
import {context} from '../global_addons/variable_parser.js';
import {relationship,socialAllowed} from '../features/social_relationships.js';
import {publicForm} from '../features/form_panels.js';
import {communityPlus} from '../features/community_plus.js';

const noMentions={parse:[],repliedUser:false};
const privateText=(i,content)=>i.editReply({content,allowedMentions:noMentions});
const records=(g,k)=>q('record.list',[g,k]).then(x=>x.rows);
const pathOf=i=>[i.commandName,i.options.getSubcommandGroup(false),i.options.getSubcommand(false)].filter(Boolean).join('.');
const requirePerm=(i,p)=>requireThat(i.memberPermissions?.has(p),'Missing Discord permission');
function adapt(i,route,overrides={}){
 const [name,...parts]=route.split('.');
 const options=new Proxy(i.options,{get(t,k){
  if(k==='getSubcommand')return ()=>parts.at(-1)??null;
  if(k==='getSubcommandGroup')return ()=>parts.length===2?parts[0]:null;
  if(Object.hasOwn(overrides,k))return overrides[k];
  const v=t[k];return typeof v==='function'?v.bind(t):v;
 }});
 return new Proxy(i,{get(t,k){if(k==='commandName')return name;if(k==='options')return options;const v=t[k];return typeof v==='function'?v.bind(t):v;}});
}
export function cowsayContent(value){
 const input=String(value??'').replace(/[`\r\n\t]/g,' ').trim().slice(0,500);
 const words=input.match(/.{1,58}(?:\s|$)|.{1,58}/gu)??[''];
 const bubble=words.map(w=>'< '+w.trim()+' >').join('\n');
 return ['```',bubble,'        \\   ^__^','         \\  (oO)\\_______','            (__)\\       )\\/\\','                ||----w |','                ||     ||','```'].join('\n');
}
async function adjust(i){
 requireThat(i.user.id===i.guild.ownerId,'Only the server owner can adjust XP or levels');
 const u=i.options.getUser('user',true),amount=num(i,'amount'),type=text(i,'type'),direction=text(i,'adjust')==='remove'?-1:1;
 const targetMember=await i.guild.members.fetch(u.id).catch(()=>null);requireThat(targetMember,'Member unavailable');
 const result=await tx(async query=>{
  const before=Number((await query('xp.get',[i.guildId,u.id])).rows[0]?.xp??0),level=Math.floor(Math.sqrt(before/100));
  const delta=type==='level'?(Math.max(0,level+amount*direction)**2-level**2)*100:amount*direction;
  const xp=Math.max(0,before+delta);requireThat(Number.isSafeInteger(xp)&&xp<=100000000000000,'XP limit exceeded');
  await query('xp.adjust',[i.guildId,u.id,xp,true]);await audit(i.guildId,i.user.id,'xp.adjust.command',{target:u.id,before,xp,type,amount,direction},query);return xp;
 });
 await reconcileLevelRewards(i.guild,targetMember,Math.floor(Math.sqrt(result/100)));
 return reply(i,'Updated '+u.username+' · '+result+' XP · level '+Math.floor(Math.sqrt(result/100)));
}
async function reasonEvidence(i,old){
 const file=i.options.getAttachment('evidence',false);
 // Validate the evidence before editing the case; existing case handler enforces target hierarchy.
 if(file)requireThat(file.contentType?.startsWith('image/')&&file.size<=1000000,'Select an image under 1 MB');
 await old.run(i);
 if(file)await caseMaterial(adapt(i,'manage.evidence',{getAttachment:()=>file,getInteger:()=>num(i,'case_id')}),'evidence');
}
const announcements=new Map();
async function destination(i,id){
 const ch=await i.guild.channels.fetch(id).catch(()=>null),member=await i.guild.members.fetch(i.user.id).catch(()=>null);
 requireThat(member?.permissions.has(P.ManageGuild)&&ch?.isSendable()&&ch.permissionsFor(member)?.has(P.ViewChannel|P.SendMessages)&&ch.permissionsFor(i.guild.members.me)?.has(P.ViewChannel|P.SendMessages),'Announcement permission or channel unavailable');
 return ch;
}
async function announcement(i){
 const ch=await destination(i,i.options.getChannel('channel',true).id),type=text(i,'type'),source=text(i,'source');
 if(source==='template'){
  const name=text(i,'template');requireThat(name,'Choose a saved template');
  const saved=(await records(i.guildId,'templates')).find(x=>x.id===name||x.data.name.toLowerCase()===name.toLowerCase());requireThat(saved,'Template not found');
  const p=await renderGuildMessage(saved.data.message,context(i.guild,i.user,ch));
  // The chosen format applies to the saved content, without inventing or dropping its custom controls.
  requireThat(type==='plain'?!!p.content&&!p.embeds?.length&&!p.components?.length:!!p.embeds?.length,'Choose a template matching the selected message type');
  await ch.send({...p,allowedMentions:noMentions});return reply(i,'Announcement posted.');
 }
 requireThat(!i.nexusPrefix,'Use /announce for the message creation modal');
 const key=randomUUID();for(const [k,v] of announcements)if(v.expires<Date.now())announcements.delete(k);
 requireThat(announcements.size<1000,'Too many pending announcements');
 announcements.set(key,{guild:i.guildId,user:i.user.id,channel:ch.id,type,expires:Date.now()+600000});
 return i.editReply({content:'Create a new '+type+' announcement.',components:[{type:1,components:[{type:2,style:1,label:'Create new message',custom_id:'nx:announce:open:'+key}]}],allowedMentions:noMentions});
}
export async function upgradedComponent(i){
 const [,feature,op,key]=i.customId.split(':');
 if(feature==='invite-page'){
  if(!i.isButton())return false;
  requireThat(op===i.user.id,'Only the member who opened this leaderboard can change pages');
  const page=Number(key);requireThat(Number.isInteger(page)&&page>=1&&page<=1000,'Invalid page');
  requireThat((await config(i.guildId,'invite_tracker')).enabled,'Invite tracking disabled');
  const fresh=await i.guild.members.fetch(i.user.id).catch(()=>null);requireThat(fresh,'Member unavailable');
  await i.deferUpdate();await i.editReply({...await invitePage(i,page,i.customId.split(':')[4]??'all'),attachments:[]});return true;
 }
 if(feature!=='announce')return false;
 const pending=announcements.get(key);
 requireThat(pending&&pending.expires>Date.now()&&pending.guild===i.guildId&&pending.user===i.user.id,'This announcement editor expired or belongs to another member');
 const input=(id,label,style,max,required)=>({type:1,components:[{type:4,custom_id:id,label,style,max_length:max,required}]});
 if(op==='open'&&i.isButton()){
  await i.showModal({custom_id:'nx:announce:submit:'+key,title:'New Nexus announcement',components:pending.type==='plain'?[input('message','Message',2,2000,true)]:[input('title','Title',1,256,false),input('description','Description',2,4000,true),input('footer','Footer',1,2048,false)]});return true;
 }
 if(op==='submit'&&i.isModalSubmit()){
  await i.deferReply({flags:64});const ch=await destination(i,pending.channel);
  requireThat(announcements.delete(key),'Announcement already submitted');
  const field=k=>i.fields.getTextInputValue(k).trim();
  const payload=pending.type==='plain'?{content:field('message')}:{embeds:[{...(field('title')?{title:field('title')}:{}),description:field('description'),...(field('footer')?{footer:{text:field('footer').slice(0,1700)}}:{}),color:0x378bff}]};
  await ch.send({...payload,allowedMentions:noMentions});await privateText(i,'Announcement posted.');return true;
 }
 return false;
}
export async function upgradedAutocomplete(i){
 const kind=i.commandName==='announce'?'templates':i.commandName==='form'?'forms':null;if(!kind)return false;
 if(kind==='templates'&&!i.memberPermissions?.has(P.ManageGuild)){await i.respond([]);return true;}
 const term=String(i.options.getFocused()).toLowerCase(),type=i.options.getString?.('type',false);
 const list=(await records(i.guildId,kind)).filter(x=>{
  if(x.data.enabled===false||!String(x.data.name??'').toLowerCase().includes(term))return false;
  if(kind==='templates'&&type)return type==='plain'?!!x.data.message?.content&&!x.data.message?.embeds?.length:!!x.data.message?.embeds?.length;
  if(kind==='forms')return !['appeal','ban_appeal','ban-appeal'].includes(x.data.type)&&(!x.data.opens||Date.parse(x.data.opens)<=Date.now())&&(!x.data.closes||Date.parse(x.data.closes)>Date.now());
  return true;
 });
 const available=kind==='forms'? (await Promise.all(list.slice(0,25).map(async x=>!x.data.questions||await publicForm(i.guild,x.id,i.user.id).then(()=>true).catch(()=>false)?x:null))).filter(Boolean):list;
 await i.respond(available.slice(0,25).map(x=>({name:String(x.data.name).slice(0,100),value:String(x.data.name).slice(0,100)})));return true;
}
async function openForm(i){
 const name=text(i,'choose'),r=(await records(i.guildId,'forms')).find(x=>x.data.name?.toLowerCase()===name.toLowerCase());
 requireThat(r&&r.data.enabled!==false&&!['appeal','ban_appeal','ban-appeal'].includes(r.data.type),'Form unavailable');
 if(r.data.questions){await publicForm(i.guild,r.id,i.user.id);const url=new URL('/forms/'+i.guildId+'/'+r.id,process.env.PUBLIC_URL??'http://localhost:3000').toString();return reply(i,{content:'Open the form in your browser.',components:[{type:1,components:[{type:2,style:5,label:'Open form',url}]}]});}
 requireThat((await config(i.guildId,'forms')).enabled,'Forms disabled');
 return reply(i,{content:'Open the form to submit privately.',components:[{type:1,components:[{type:2,style:1,label:'Open form',custom_id:'nx:form:'+r.id}]}]});
}
async function roleTargets(i,scope){
 if(scope==='all'){requireThat(i.options.getBoolean('confirm')===true,'Confirm mass changes first');return [...(await i.guild.members.fetch()).values()].filter(m=>!m.user.bot);}
 const ids=[...new Set((text(i,'members')??'').match(/\d{17,22}/g)??[])];requireThat(ids.length>0&&ids.length<=100,'Enter 1–100 distinct member IDs or mentions');
 const list=await Promise.all(ids.map(id=>i.guild.members.fetch(id).catch(()=>null)));requireThat(list.every(Boolean),'Some members were not found');return list;
}
async function safeRole(i,r){
 requireThat(await roleSafeForAssignment(i.guild,r)&&(i.user.id===i.guild.ownerId||i.member.roles.highest.comparePositionTo(r)>0),'Role cannot be assigned safely');
}
async function roleChange(i,old,path){
 requirePerm(i,P.ManageRoles);const action=i.options.getSubcommand(),group=i.options.getSubcommandGroup(false);
 if(group==='temporary'&&action==='single')return old.run(adapt(i,'role.temporary'));
 if(group==='temporary'&&action==='view'){
  const list=await getDatabase().collection('jobs').find({guild_id:i.guildId,kind:'expire_role',status:'pending'}).sort({due_at:1}).limit(30).toArray();
  return reply(i,list.map(j=>'<@'+j.data.user+'> · <@&'+j.data.role+'> · <t:'+Math.floor(+new Date(j.due_at)/1000)+':R>').join('\n')||'No temporary roles pending.');
 }
 const roles=group?[i.options.getRole('role',true)]:['role','role2','role3','role4','role5'].map(n=>i.options.getRole(n,false)).filter(Boolean);
 for(const r of roles)await safeRole(i,r);
 const targets=group?await roleTargets(i,group==='mass'?text(i,'scope'):'selected'):[await i.guild.members.fetch(i.options.getUser('user',true).id)];
 const temp=group==='temporary';if(temp)requireThat((await config(i.guildId,'temporary_roles')).enabled,'Temporary roles disabled');
 let changed=0,skipped=0;
 for(const m of targets){
  try{
   guardTarget(i,m);await enforceModeratorPolicy(i,m);requireThat(m.manageable,'Target cannot be managed');
   for(const r of roles){
    if(temp){
     if(m.roles.cache.has(r.id)){skipped++;continue;}
     const job=i.guildId+':'+m.id+':'+r.id;
     await q('job.temp_role.upsert',[job,i.guildId,JSON.stringify({user:m.id,role:r.id}),num(i,'minutes')]);
     try{await m.roles.add(r,'Nexus temporary mass role');}catch(e){await q('job.delete',[job]);throw e;}
    }else await m.roles[action](r,'Nexus role management');
    changed++;
   }
  }catch{skipped++;}
 }
 await audit(i.guildId,i.user.id,'role.'+path,{changed,skipped,roles:roles.map(r=>r.id)});return reply(i,changed+' role changes · '+skipped+' skipped or failed.');
}
async function emojiSteal(i){
 requirePerm(i,P.ManageGuildExpressions);const values=[...String(text(i,'emoji')??'').matchAll(/<(a?):([A-Za-z0-9_]{2,32}):(\d{17,22})>/g)];
 requireThat(values.length>0&&values.length<=30,'Paste 1–30 custom Discord emojis');
 let ok=0;const failed=[];
 for(const [,animated,name,id] of values){
  try{await i.guild.emojis.create({name,attachment:'https://cdn.discordapp.com/emojis/'+id+(animated?'.gif':'.png'),reason:'Nexus emoji import'});ok++;}catch{failed.push(name);}
 }
 return reply(i,ok+' emojis imported. '+(failed.length?'Failed: '+failed.join(', '):'All successful.'));
}
async function stickerSteal(i){
 requirePerm(i,P.ManageGuildExpressions);
 requireThat(i.channel?.createMessageCollector,'Use a server text channel');
 await privateText(i,'Send your stickers right below (timeout: 2 minutes).');
 const stickers=new Map();const collector=i.channel.createMessageCollector({time:120000,filter:m=>m.author.id===i.user.id&&m.stickers.size>0});
 collector.on('collect',m=>{for(const s of m.stickers.values())if(stickers.size<30)stickers.set(s.id,s);if(stickers.size===30)collector.stop('limit');});
 collector.on('end',()=>{void(async()=>{
  const member=await i.guild.members.fetch(i.user.id).catch(()=>null);if(!member?.permissions.has(P.ManageGuildExpressions))return;
  let added=0;
  for(const s of stickers.values()){
   try{await i.guild.stickers.create({name:s.name,file:s.url,tags:'✨',description:'Imported by Nexus'});added++;}
   catch{await i.followUp({flags:64,embeds:[{title:s.name,description:'Could not import. [Download sticker]('+s.url+')',...(s.format!==3?{image:{url:s.url}}:{})}],allowedMentions:noMentions}).catch(()=>{});}
  }
  await i.followUp({flags:64,content:'Imported '+added+' of '+stickers.size+' stickers.',allowedMentions:noMentions}).catch(()=>{});
 })().catch(()=>{});});
}
const friendCol=()=>getDatabase().collection('records');
const friendFilter=i=>({guild_id:i.guildId,kind:'social_friends',id:i.user.id});
async function friendData(i){return (await friendCol().findOne(friendFilter(i)))?.data??{friends:[],bff:''};}
async function dmUser(user,content){requireThat(await user.send({content,allowedMentions:noMentions}).then(()=>true).catch(()=>false),'The recipient cannot receive private messages');}
async function social(i,path){
 const op=path.split('.').at(-1),d=await friendData(i);
 if(op==='view'||op==='list'||op==='profile'){
  requireThat(op!=='profile'||!i.options.getUser('user',false)||i.options.getUser('user',false).id===i.user.id,'Only your own private profile is available');
  return privateText(i,'Friends: '+(d.friends.map(x=>'<@'+x+'>').join(', ')||'None')+'\nBest friend: '+(d.bff?'<@'+d.bff+'>':'None'));
 }
 const u=i.options.getUser('user',true);requireThat(u.id!==i.user.id&&!u.bot&&await socialAllowed(i.guildId,u.id),'Choose an opted-in member');
 if(op==='add'){requireThat(d.friends.includes(u.id)||d.friends.length<100,'Friend list limit reached');await friendCol().updateOne(friendFilter(i),{$set:{data:{...d,friends:[...new Set([...d.friends,u.id])]},actor:i.user.id,updated_at:new Date()},$setOnInsert:{revision:1,created_at:new Date()}},{upsert:true});return privateText(i,'Friend added privately.');}
 requireThat(d.friends.includes(u.id),'Add this member as a friend first');
 if(op==='bff'){
  const theirs=(await friendCol().findOne({...friendFilter(i),id:u.id}))?.data;
  requireThat(theirs?.friends?.includes(i.user.id),'Both members must add each other first');
  await friendCol().updateOne(friendFilter(i),{$set:{'data.bff':u.id}});return privateText(i,'Best friend updated.');
 }
 await dmUser(u,'Private letter from '+i.user.username+':\n'+text(i,'message').slice(0,1500));return privateText(i,'Letter delivered privately.');
}
async function bond(i){
 const op=i.options.getSubcommand();
 if(op==='purpose'){
  const action=text(i,'action')??'propose';
  if(['opt-in','opt-out'].includes(action))return relationship(adapt(i,'social.bonds.preferences',{getBoolean:()=>action==='opt-in'}),'preferences');
  if(action==='propose'){
   requireThat(i.options.getUser('user',false),'Choose a member to propose to');
   return relationship(i,'request');
  }
  requireThat(text(i,'id'),'Provide the private request ID');return relationship(i,action);
 }
 if(op==='break')return relationship(i,'end');
 const r=await getDatabase().collection('relationships').findOne({guild_id:i.guildId,status:'active',members:i.user.id});
 if(op==='view')return relationship(i,'status');
 requireThat(r,'No active bond');
 const other=r.members.find(x=>x!==i.user.id);
 if(op==='stats')return privateText(i,'Bond with <@'+other+'> since <t:'+Math.floor(+new Date(r.acceptedAt)/1000)+':D>.');
 requireThat(await socialAllowed(i.guildId,other),'Your partner has opted out of friendly actions');
 const u=await i.client.users.fetch(other);await dmUser(u,op==='hug'?i.user.username+' sent you a warm hug 🫂':i.user.username+' sent a private letter:\n'+text(i,'message').slice(0,1500));return privateText(i,'Delivered privately.');
}
const lockId=ch=>'voice-lock:'+ch.id;
const lockStore=()=>getDatabase().collection('jobs');
function voiceAllowed(i,ch){return ch?.isVoiceBased()&&(i.user.id===i.guild.ownerId||ch.permissionsFor(i.member)?.has(P.ManageChannels));}
export async function restoreVoiceLock(g,data){
 const ch=await g.channels.fetch(data.channel).catch(()=>null);if(!ch)return;
 // Restore only Connect bits; other permission changes made during the lock survive.
 for(const o of data.overwrites){
  const existing=ch.permissionOverwrites.cache.get(o.id);
  if(!existing||(existing.allow.has(P.Connect)?true:existing.deny.has(P.Connect)?false:null)!==o.after)continue;
  if(o.created&&(existing.allow.bitfield|existing.deny.bitfield)===P.Connect)await existing.delete('Nexus voice lock expired');
  else if(existing)await ch.permissionOverwrites.edit(o.id,{Connect:o.connect},{type:o.type,reason:'Nexus voice access restored'});
 }
}
async function voice(i){
 const op=i.options.getSubcommand(),ch=i.member.voice.channel;requireThat(ch,'Join a voice channel first');
 if(op==='transfer'){
  const u=i.options.getUser('user',true),m=await i.guild.members.fetch(u.id),dest=i.options.getChannel('channel',true);
  requireThat(m.voice.channelId===ch.id&&dest.isVoiceBased()&&ch.permissionsFor(i.member)?.has(P.MoveMembers)&&dest.permissionsFor(i.member)?.has(P.MoveMembers|P.Connect),'Move Members and destination access required');guardTarget(i,m);await m.voice.setChannel(dest,'Nexus voice transfer');return reply(i,'Member moved.');
 }
 // Existing temporary channel owners retain access, otherwise Manage Channels.
 const own=(await q('record.voice_rooms.get',[i.guildId,ch.id])).rows[0]?.data.owner===i.user.id;
 requireThat(own||voiceAllowed(i,ch),'Manage Channels or temporary room ownership required');
 if(op==='limit'){await ch.setUserLimit(num(i,'limit'));return reply(i,'Voice member limit updated.');}
 const id=lockId(ch),old=await lockStore().findOne({id});
 if(op==='unlock'){
  requireThat(old?.status==='pending','No active Nexus voice lock');
  const claimed=await lockStore().updateOne({id,status:'pending'},{$set:{status:'running'}});requireThat(claimed.matchedCount,'Voice lock is already being restored');
  try{await restoreVoiceLock(i.guild,old.data);await q('job.applied',[id]);}catch(e){await lockStore().updateOne({id,status:'running'},{$set:{status:'pending'}});throw e;}
  return reply(i,'Original voice access restored.');
 }
 requireThat(!old||!['pending','running'].includes(old.status),'Voice channel already locked');
 const keep=new Set([...ch.members.keys()]);const existing=[...ch.permissionOverwrites.cache.values()];
 const all=new Set([i.guildId,...existing.map(o=>o.id),...keep]);const changes=[];
 for(const id of all){
  const o=ch.permissionOverwrites.cache.get(id);const before=o?.allow.has(P.Connect)?true:o?.deny.has(P.Connect)?false:null;
  const after=keep.has(id)?true:false;
  if(before!==after)changes.push({id,created:!o,connect:before,after,type:o?.type??(keep.has(id)?1:0)});
 }
 const data={channel:ch.id,overwrites:changes};const minutes=num(i,'period')??60;
 await lockStore().updateOne({id},{$set:{guild_id:i.guildId,kind:'voice_unlock',data,due_at:new Date(Date.now()+minutes*60000),status:'pending'},$setOnInsert:{created_at:new Date()}},{upsert:true});
 try{for(const o of changes)await ch.permissionOverwrites.edit(o.id,{Connect:o.after},{type:o.type,reason:'Nexus voice lock'});}
 catch(e){await restoreVoiceLock(i.guild,data);await lockStore().updateOne({id},{$set:{status:'applied'}});throw e;}
 return reply(i,'Voice locked for '+minutes+' minutes. Current members retain access; Discord administrators bypass channel permissions.');
}
async function invitePage(i,page,period='all'){
 return inviteLeaderboardResponse(i.guild,period,{owner:i.user.id,page:page-1});
}
async function suggestView(i){
 requirePerm(i,P.ManageGuild);
 const rows=(await records(i.guildId,'suggestions')).slice(-25);
 return reply(i,rows.map(r=>'['+r.id+'](https://discord.com/channels/'+i.guildId+'/'+r.data.channel+'/'+r.id+') · '+r.data.status).join('\n')||'No suggestions.');
}
export function upgradeCommandSurface(categories){
 const old=new Map(Object.entries(categories).flatMap(([category,items])=>items.map(c=>[c.name,{...c,category}])));
 const definitions=upgradedDefinitions([...old.values()].map(c=>({...c.manifest,name:c.name,options:c.options})));
 const categoryFor={coin:'Economy',leaderboard:'Leveling',add:'Leveling',complaint:'Fun',lookup:'Utilities',manage:'Moderation',count:'Community',voice:'Community',bond:'Social'};
 async function route(i,path){
  const name=path.split('.')[0],c=old.get(name);
  const call=(target,route=path,opts)=>{const original=old.get(target);requireThat(original,'Command unavailable');if(original.permission)requirePerm(i,original.permission);return original.run(adapt(i,route,opts));};
  switch(name){
   case 'reason':return reasonEvidence(i,c);
   case 'coin':return call(path.endsWith('.credit')?'credit':'debit',path.endsWith('.credit')?'credit':'debit');
   case 'leaderboard':return legendaryRun(i,'rankings',text(i,'period')??'overall');
   case 'add':return adjust(i);
   case 'game':if(path==='game.score')return call('gamescore','gamescore');break;
   case 'complaint':return call('fun','fun.complaint');
   case 'fun':if(path==='fun.choose')return legendaryRun(i,'tools','choose');break;
   case 'text':if(path==='text.cowsay')return i.editReply({content:cowsayContent(text(i,'text')),embeds:[],allowedMentions:noMentions});break;
   case 'tools':return legendaryRun(i,'tools',i.options.getSubcommand());
   case 'lookup':return legendaryRun(i,'lookup',i.options.getSubcommand());
   case 'auto':if(path.startsWith('auto.selfroast.'))return call('auto','auto.roast.'+(path.endsWith('.view')?'hourly-list':i.options.getSubcommand()));requirePerm(i,P.ManageGuild);break;
   case 'announce':return announcement(i);
   case 'form':return openForm(i);
   case 'manage':return legendaryRun(i,'manage',i.options.getSubcommand());
   case 'count':return communityPlus(i,'count-'+i.options.getSubcommand());
   case 'voice':return voice(i);
   case 'suggest':return path==='suggest.view'?suggestView(i):call('suggest','suggest');
   case 'role':return roleChange(i,c,path);
   case 'invite':if(path==='invite.lb')return i.editReply(await invitePage(i,num(i,'page')??1,text(i,'period')??'all'));break;
   case 'emoji':if(path==='emoji.steal')return emojiSteal(i);break;
   case 'sticker':if(path==='sticker.steal')return stickerSteal(i);break;
   case 'social':return social(i,path);
   case 'bond':return bond(i);
  }
  return c.run(i);
 }
 for(const k of Object.keys(categories))categories[k]=[];
 for(const def of definitions){
  const base=old.get(def.name),category=categoryFor[def.name]??base?.category??'Community';
  const permission=BigInt(def.default_member_permissions??0);
  const module=def.name==='bond'?'social':base?.module??(def.name==='coin'?'economy':null);
  const c=command(def.name,def.description,def.options,i=>route(i,pathOf(i)),permission,module);
  // Retain metadata for unchanged commands and child permission display.
  if(base){for(const k of ['legacyPath','previousCommand','childPermissions'])if(base[k]!==undefined)c[k]=base[k];}
  if(def.name==='invite')c.childPermissions={...c.childPermissions,lb:0n};
  if(def.name==='manage')c.childPermissions={amend:P.ModerateMembers,evidence:P.ModerateMembers,materials:P.ModerateMembers,tempban:P.BanMembers,note:P.ModerateMembers,history:P.ModerateMembers,nickname:P.ManageNicknames,purge:P.ManageMessages};
  if(def.name==='coin')c.childPermissions={credit:P.Administrator,debit:P.Administrator};
  (categories[category]??=[]).push(c);
 }
 return [...old.keys()].filter(n=>!definitions.some(d=>d.name===n));
}
