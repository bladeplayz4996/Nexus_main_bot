import {q,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {context} from '../global_addons/variable_parser.js';
import {renderGuildMessage} from '../global_addons/template_service.js';
import {roleSafeForAssignment} from '../global_addons/permission_guard.js';
import {AppError,logError} from '../global_addons/error_logger.js';
import {birthdayDate,localBirthdayDay,birthdaySetupDefault} from '../../shared/engagement_panel_settings.js';
import {ModalBuilder,TextInputBuilder,TextInputStyle,ActionRowBuilder} from 'discord.js';
const rows=async(g,k)=>(await q('record.list',[g.id,k])).rows;
const record=async(g,k,id)=>(await q('record.get',[g.id,k,id])).rows[0];
const remove=(g,k,r)=>q('record.version_delete',[g.id,k,r.id,r.revision]);
const put=async(g,k,id,data,actor)=>{const old=await record(g,k,id);return old?q('record.version_update',[g.id,k,id,JSON.stringify(data),actor,old.revision]):q('record.create',[g.id,k,id,JSON.stringify(data),actor]);};
export const birthdayZone=async g=>(await config(g.id,'analytics')).timeZone||'UTC';
const buttons={type:1,components:[['add','Add / update birthday',1],['view','View birthday',2],['upcoming','Upcoming',2],['remove','Remove birthday',4]].map(([id,label,style])=>({type:2,style,label,custom_id:'nx:birthday:'+id}))};
const empty=m=>!m||typeof m==='string'&&!m.trim()||typeof m==='object'&&!m.content?.trim()&&!m.embeds?.length&&!m.blocks?.length&&!m.actionRows?.length&&!m.buttons?.length&&!m.imageId&&!m.templateId;
const defaultMessage=age=>({content:age?'Happy birthday, {user.mention}! You are {age} today. 🎂':'Happy birthday, {user.mention}! 🎂',embeds:[]});
export async function birthdaySetupStatus(g){const r=await record(g,'birthday_setup','setup');return {publication:r?.data??null,timeZone:await birthdayZone(g)};}
const publishLocks=new Set();
export async function birthdaySetup(g,actor,action){
 if(publishLocks.has(g.id))throw new AppError('Another birthday setup update is in progress',409);
 publishLocks.add(g.id);
 try{
 const old=await record(g,'birthday_setup','setup'),previous=old?.data;
 const oldChannel=previous?await g.channels.fetch(previous.channel).catch(()=>null):null;
 const oldMessage=oldChannel?await oldChannel.messages?.fetch(previous.message).catch(e=>{if(e.code===10008)return null;throw e}):null;
 if(action==='remove'){
  if(oldMessage)await oldMessage.delete();
  if(old)await remove(g,'birthday_setup',old);
  await audit(g.id,actor,'birthday.setup.remove',{});return birthdaySetupStatus(g);
 }
 const c=await config(g.id,'birthdays');
 if(!c.enabled||!c.setupChannel)throw new AppError('Enable birthdays, select a setup channel and save first');
 const ch=await g.channels.fetch(c.setupChannel);
 if(!ch?.isSendable())throw new AppError('The selected setup channel cannot receive messages');
 const payload=await renderGuildMessage(empty(c.setupMessage)?birthdaySetupDefault:c.setupMessage,context(g,undefined,ch),{mentions:false});
 payload.components??=[];
 if(payload.flags!==32768&&payload.components.length>=5)throw new AppError('Leave one action row for birthday buttons');
 payload.components.push(buttons);
 let sent;
 // A change from Components V2 to classic requires replacement, not an edit.
 if(oldMessage&&oldChannel.id===ch.id&&(!oldMessage.flags.has(32768)||payload.flags===32768))sent=await oldMessage.edit({...payload,attachments:[]});
 else {sent=await ch.send(payload);if(oldMessage)try{await oldMessage.delete();}catch(e){await sent.delete().catch(()=>{});throw e;}}
 await put(g,'birthday_setup','setup',{channel:ch.id,message:sent.id},actor);
 await audit(g.id,actor,'birthday.setup.publish',{channel:ch.id});return birthdaySetupStatus(g);
 }finally{publishLocks.delete(g.id)}
}
export async function saveBirthday(g,user,month,day,year){
 const c=await config(g.id,'birthdays');if(!c.enabled)throw new AppError('Birthdays are disabled');
 if(!c.allowYear&&year!==undefined)throw new AppError('This server does not collect birth years');
 if(c.requireYear&&year===undefined)throw new AppError('A birth year is required. Use the birthday setup message to register.');
 let data;try{data=birthdayDate(month,day,year)}catch(e){throw new AppError(e.message)}
 await q('record.birthday.upsert',[g.id,user,JSON.stringify(data)]);return data;
}
const privateReply=(i,content)=>i.reply({content,flags:64,allowedMentions:{parse:[]}});
export async function birthdayInteraction(i){
 if(!i.guild)return privateReply(i,'This feature is available in a server.');
 const c=await config(i.guildId,'birthdays');
 if(!c.enabled)return privateReply(i,'Birthdays are disabled in this server.');
 const action=i.customId.split(':')[2],old=await record(i.guild,'birthday',i.user.id);
 if(action!=='submit'){const setup=await record(i.guild,'birthday_setup','setup');if(setup?.data.message!==i.message?.id)return privateReply(i,'This setup message is no longer active.');}
 if(i.isModalSubmit()&&action==='submit'){
  try{const year=c.allowYear?i.fields.getTextInputValue('year').trim():'';await saveBirthday(i.guild,i.user.id,Number(i.fields.getTextInputValue('month')),Number(i.fields.getTextInputValue('day')),year?Number(year):undefined);return privateReply(i,'Your birthday has been saved.');}catch(e){return privateReply(i,e.message);}
 }
 if(action==='add'){
  const input=(id,label,value,required=true)=>{const x=new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(TextInputStyle.Short).setRequired(required).setMaxLength(id==='year'?4:2);if(value)x.setValue(String(value));return new ActionRowBuilder().addComponents(x)};
  const modal=new ModalBuilder().setCustomId('nx:birthday:submit').setTitle('Register your birthday').addComponents(input('month','Month (1–12)',old?.data.month),input('day','Day (1–31)',old?.data.day));
  if(c.allowYear)modal.addComponents(input('year','Birth year'+(c.requireYear?'':' (optional)'),old?.data.year,c.requireYear));
  return i.showModal(modal);
 }
 if(action==='view')return privateReply(i,old?'Your birthday: '+old.data.day+'/'+old.data.month+(c.allowYear&&old.data.year?'/'+old.data.year:''):'No birthday registered.');
 if(action==='remove'){await q('record.birthday.delete',[i.guildId,i.user.id]);return privateReply(i,'Your birthday has been removed.');}
 if(action==='upcoming'){
  const today=localBirthdayDay(new Date(),await birthdayZone(i.guild)),key=today.month*100+today.day;
  await i.deferReply({flags:c.privateUpcoming?64:0});
  const candidates=(await rows(i.guild,'birthday')).sort((a,b)=>((a.data.month*100+a.data.day-key+1200)%1200)-((b.data.month*100+b.data.day-key+1200)%1200));
  const upcoming=[];
  for(const candidate of candidates){if(i.guild.members.cache.has(candidate.id)||await i.guild.members.fetch(candidate.id).catch(()=>null))upcoming.push(candidate);if(upcoming.length>=20)break;}
  const content=upcoming.length?'Upcoming birthdays\n'+upcoming.map(x=>'<@'+x.id+'> — '+x.data.day+'/'+x.data.month).join('\n'):'No upcoming birthdays registered.';
  return i.editReply({content,allowedMentions:{parse:[]}});
 }
 return privateReply(i,'Unknown birthday action.');
}
export async function birthdayTick(g,now=new Date()){
 const c=await config(g.id,'birthdays'),day=localBirthdayDay(now,await birthdayZone(g)),actor=g.client.user.id;
 for(const r of await rows(g,'birthday_role')){
  if(r.data.date===day.date)continue;
  try{const member=await g.members.fetch(r.id).catch(e=>{if(e.code===10007)return null;throw e});const role=g.roles.cache.get(r.data.role);if(member?.roles.cache.has(r.data.role)&&role&&await roleSafeForAssignment(g,role))await member.roles.remove(role,'Birthday period ended');await remove(g,'birthday_role',r);}catch(e){logError('birthday.role.cleanup',e);}
 }
 if(!c.enabled||day.hour<Number(c.announcementHour))return;
 const ledger=await rows(g,'birthday_announcement');
 for(const r of ledger.filter(x=>x.data.date<day.date)){
  try{if(c.cleanupAnnouncements&&r.data.message){const ch=await g.channels.fetch(r.data.channel).catch(e=>{if(e.code===10003)return null;throw e});if(ch)await ch.messages.delete(r.data.message).catch(e=>{if(e.code!==10008)throw e});await remove(g,'birthday_announcement',r);}
  else if(Date.parse(day.date)-Date.parse(r.data.date)>31*86400000)await remove(g,'birthday_announcement',r);}catch(e){logError('birthday.cleanup',e)}
 }
 const channel=c.channel?await g.channels.fetch(c.channel).catch(()=>null):null;
 for(const r of (await q('record.birthday.today',[g.id,day.month,day.day])).rows){
  try{
   const m=await g.members.fetch(r.id).catch(()=>null);if(!m||m.user.bot)continue;
   const role=g.roles.cache.get(c.role);
   if(role&&!m.roles.cache.has(role.id)&&await roleSafeForAssignment(g,role)&&!await record(g,'birthday_role',m.id)){
    await m.roles.add(role,'Birthday');try{await put(g,'birthday_role',m.id,{role:role.id,date:day.date},actor)}catch(e){await m.roles.remove(role).catch(()=>{});throw e}
   }
   const id=day.date+':'+r.id;if(!channel?.isSendable()||ledger.some(x=>x.id===id))continue;
   const age=c.allowYear&&r.data.year?day.year-r.data.year:undefined,template=age===undefined?c.message:c.messageWithAge;
   const payload=await renderGuildMessage(empty(template)?defaultMessage(age!==undefined):template,context(g,m.user,channel,{age,'birthday.user':m.user.username}));
   const msg=await channel.send(payload);
   try{await put(g,'birthday_announcement',id,{date:day.date,channel:channel.id,message:msg.id},actor)}catch(e){await msg.delete().catch(()=>{});throw e}
  }catch(e){logError('birthday.announce',e)}
 }
}
