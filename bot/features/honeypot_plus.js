import { config, getConfig } from '../global_addons/config_service.js';
import { q, getDatabase, audit } from '../global_addons/db.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { recordCase, send } from './automod_logs_feature.js';
import { AppError } from '../global_addons/error_logger.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { PermissionFlagsBits as P } from 'discord.js';

export async function publishTrap(g, id, actor) {
  const r = (await q('record.get', [g.id, 'honeypots', id])).rows[0];
  if (!r || r.data.enabled === false) {
    throw new AppError('Honeypot panel not found or disabled');
  }
  const d = r.data,
    ch = await g.channels.fetch(d.channel);
  if (!ch?.isSendable()) {
    throw new AppError('Channel unavailable');
  }
  const message = await ch.send(await renderGuildMessage(d.message, context(g, null, ch)));
  await getDatabase()
    .collection('honeypot_deployments')
    .updateOne(
      { guild_id: g.id, id },
      { $set: { message: message.id, channel: ch.id, revision: r.revision } },
      { upsert: true }
    );
  await audit(g.id, actor, 'honeypot.publish', { id, message: message.id });
  return { id: message.id };
}

export async function honeypotMessage(m) {
  if (
    (await config(m.guildId,'honeypot')).singleTrap ||
    !(await config(m.guildId, 'honeypot')).enabled ||
    !m.member ||
    m.member.permissions.has(P.ManageMessages) ||
    m.author.bot
  ) {
    return false;
  }
  const rows = (await q('record.list', [m.guildId, 'honeypots'])).rows;
  for (const r of rows) {
    const d = r.data;
    if (
      d.enabled === false ||
      d.channel !== m.channelId ||
      d.immuneRoles.some((x) => m.member.roles.cache.has(x)) ||
      d.immuneUsers.split(/[ ,\n]+/).includes(m.author.id)
    ) {
      continue;
    }
    const deployed = await getDatabase()
      .collection('honeypot_deployments')
      .findOne({ guild_id: m.guildId, id: r.id, revision: r.revision, channel: m.channelId });
    if (!deployed) {
      continue;
    }
    if (!(await cooldown(m.guildId, 'honeypot:' + r.id, m.author.id, 60))) {
      return true;
    }
    const member = m.member;
    if (d.deleteMessage && m.deletable) {
      await m.delete();
    }
    const targetSafe =
      m.author.id !== m.guild.ownerId &&
      member.manageable &&
      !member.permissions.has(P.Administrator);
    let action = 'alert';
    if (targetSafe) {
      if (d.action === 'timeout' && member.moderatable) {
        await member.timeout(d.seconds * 1000, d.reason);
        action = 'timeout';
      } else if (d.action === 'kick' && member.kickable) {
        await member.kick(d.reason);
        action = 'kick';
      } else if (d.action === 'ban' && member.bannable) {
        await member.ban({ reason: d.reason });
        action = 'ban';
      } else if (d.action === 'warn') {
        action = 'warn';
      }
    }
    const id = await recordCase(
      m.guild,
      m.author.id,
      m.client.user.id,
      action === 'warn' ? 'warn' : 'honeypot',
      d.reason
    );
    await send(
      m.guild,
      d.logChannel,
      'Honeypot ' + r.data.name + ' · ' + action + ' · case #' + id + ' · ' + m.author.id
    );
    return true;
  }
  return false;
}

const trapKey=g=>({guild_id:g.id,id:'single'});
// A live check is intentionally separate from the persisted configuration.
// An old/deleted/unpinned warning must never leave a punitive trap armed.
export function trapChannelChecks(g,ch,log){
 const ordinary=ch?.type===0;
 const bot=ch?.permissionsFor?.(g.members.me),everyone=ch?.permissionsFor?.(g.roles.everyone);
 return [
   {id:'channel',label:'Dedicated text channel selected',ok:ordinary},
   {id:'separate',label:'Trap and staff log channels are separate',ok:!!ch&&(!log||log!==ch.id)},
   {id:'visible',label:'Everyone can view and post in the trap',ok:!!everyone?.has(P.ViewChannel|P.SendMessages)},
   {id:'bot',label:'Nexus can view, send, read and pin the warning',ok:!!bot?.has(P.ViewChannel|P.SendMessages|P.ReadMessageHistory)&&(bot.has(P.PinMessages)||bot.has(P.ManageMessages))}
 ];
}
export async function verifyTrapWarning(g,ch,deployment){
 if(!ch||!deployment?.message||!ch.messages?.fetch)return {ok:false,reason:'Warning has not been deployed'};
 try{const message=await ch.messages.fetch({message:deployment.message,force:true,cache:false});if(message?.author?.id!==g.client.user.id||!message.pinned)return {ok:false,reason:'Warning must be owned by Nexus and pinned'};return {ok:true,reason:''}}
 catch(e){return {ok:false,reason:e?.code===10008?'Pinned warning was deleted':'Unable to verify the warning in Discord'}}
}
export async function trapStatus(g){
 const db=getDatabase(),filter={guild_id:g.id};
 const [count,recent,deployment]=await Promise.all([db.collection('honeypot_catches').countDocuments(filter),db.collection('honeypot_catches').find(filter).sort({lastAt:-1}).limit(10).toArray(),db.collection('honeypot_deployments').findOne(trapKey(g))]);
 const {revision,value}=await getConfig(g.id,'honeypot');
 const ch=value.channel?await g.channels.fetch(value.channel).catch(()=>null):null;
 const checks=trapChannelChecks(g,ch,value.log);
 const candidate=!!(value.enabled&&value.singleTrap&&deployment?.ready&&deployment.revision===revision&&deployment.channel===value.channel);
 const warning=candidate?await verifyTrapWarning(g,ch,deployment):{ok:false,reason:'Publish the current configuration to arm the trap'};
 const ready=candidate&&checks.every(c=>c.ok)&&warning.ok;
 return {count,last:recent[0]?.lastAt??null,revision,ready,checks:[...checks,{id:'warning',label:'Current Nexus warning is pinned',ok:warning.ok}],reason:ready?'':checks.find(c=>!c.ok)?.label?checks.find(c=>!c.ok).label+' — not satisfied':warning.reason,message:deployment?.message??null,channel:value.channel||null,recent:recent.map(r=>({user:r.user_id,action:r.action,case:r.case,incidents:r.incidents,lastAt:r.lastAt}))};
}
const syncs=new Map();
export async function syncSingleTrap(g,result){const prev=syncs.get(g.id)??Promise.resolve();const run=prev.catch(()=>{}).then(()=>syncTrap(g,result));syncs.set(g.id,run);try{return await run}finally{if(syncs.get(g.id)===run)syncs.delete(g.id)}}
async function syncTrap(g,result){
 const liveConfig=await getConfig(g.id,'honeypot');if(liveConfig.revision!==result.revision)return trapStatus(g);
 const col=getDatabase().collection('honeypot_deployments'),key=trapKey(g),{value:v,revision}=result;
 // Serialize per guild through a revision claim; stale syncs never arm a trap.
 const old=await col.findOne(key);
 if(old?.revision>revision)return trapStatus(g);
 await col.updateOne(key,{$set:{ready:false,revision}},{upsert:true});
 const fetchOwned=async d=>{if(!d?.message)return null;const ch=await g.channels.fetch(d.channel).catch(()=>null);const msg=await ch?.messages?.fetch(d.message).catch(()=>null);return msg?.author.id===g.client.user.id?msg:null;};
 if(old?.channel&&(!v.enabled||old.channel!==v.channel)){const msg=await fetchOwned(old);if(msg?.pinned)await msg.unpin('Nexus trap configuration changed');if(msg)await msg.edit({content:'This Nexus trap is no longer active.',embeds:[],components:[],allowedMentions:{parse:[]}}).catch(()=>{});}
 if(!v.enabled)return trapStatus(g);
 const ch=await g.channels.fetch(v.channel);
 if(!ch?.isSendable()||!ch.messages)throw new AppError('Choose a message channel that Nexus can access');
 const checks=trapChannelChecks(g,ch,v.log);if(checks.some(c=>!c.ok))throw new AppError(checks.find(c=>!c.ok).label+' — not satisfied');
 const stats=await trapStatus(g);
 const payload=await renderGuildMessage(v.warningMessage,context(g,null,ch,{'honeypot.count':stats.count,'honeypot.channel':'<#'+ch.id+'>'}));
 payload.allowedMentions={parse:[]};
 let msg=old?.channel===ch.id?await fetchOwned(old):null;
 if(msg&&Boolean(msg.flags?.has(32768))!==Boolean(payload.flags===32768)){if(msg.pinned)await msg.unpin('Nexus warning layout changed');msg=null;}
 if(msg)await msg.edit({...payload,attachments:[]});else msg=await ch.send(payload);
 await col.updateOne({...key,revision},{$set:{channel:ch.id,message:msg.id}});
 if(!msg.pinned)await msg.pin('Nexus honeypot warning');
 const live=await getConfig(g.id,'honeypot');
 if(live.revision===revision)await col.updateOne({...key,revision},{$set:{ready:true}});
 return trapStatus(g);
}
export async function singleHoneypotMessage(m){
 const cached=await config(m.guildId,'honeypot');
 if(!cached.singleTrap||!cached.enabled||cached.channel!==m.channelId||!m.member||m.webhookId||m.author.id===m.client.user.id||m.author.id===m.guild.ownerId||m.member.permissions.has(P.Administrator))return false;
 const {revision,value:h}=await getConfig(m.guildId,'honeypot');
 if(!h.singleTrap||!h.enabled||h.channel!==m.channelId||h.ignoreBots&&m.author.bot||h.exemptRoles.some(r=>m.member.roles.cache.has(r)))return false;
 const db=getDatabase(), deployed=await db.collection('honeypot_deployments').findOne({...trapKey(m.guild),ready:true,revision,channel:m.channelId});
 if(!deployed||!trapChannelChecks(m.guild,m.channel,h.log).every(c=>c.ok)||!(await verifyTrapWarning(m.guild,m.channel,deployed)).ok)return false;
 if(!(await cooldown(m.guildId,'honeypot:single',m.author.id,60)))return true;
 const member=m.member,reason='Nexus trap channel message';
 if(m.deletable)await m.delete().catch(()=>{});
 let action=h.action;
 if(action!=='alert'&&(!member.manageable||action==='timeout'&&!member.moderatable||action==='kick'&&!member.kickable||['ban','softban'].includes(action)&&!member.bannable))action='alert';
 if(h.warnDM&&h.dmMessage&&action!=='alert')await m.author.send({content:parse(h.dmMessage,context(m.guild,m.author,m.channel,{reason})),allowedMentions:{parse:[]}}).catch(()=>{});
 try{
   if(action==='timeout')await member.timeout(h.timeout*1000,reason);
   if(action==='kick')await member.kick(reason);
   if(action==='ban'||action==='softban'){await member.ban({reason,...(action==='softban'?{deleteMessageSeconds:86400}:{})});if(action==='softban')try{await m.guild.members.unban(member.id,reason)}catch{action='ban';}}
 }catch{action='alert';}
 const id=await recordCase(m.guild,m.author.id,m.client.user.id,action==='alert'?'honeypot':action,reason,{duration:action==='timeout'?h.timeout:undefined,skipWarningDM:true});
 await db.collection('honeypot_catches').updateOne({_id:m.guildId+':'+m.author.id},{$set:{guild_id:m.guildId,user_id:m.author.id,lastAt:new Date(),action,case:id},$inc:{incidents:1}},{upsert:true});
 await send(m.guild,h.log,'Honeypot · '+action+' · case #'+id+' · '+m.author.id).catch(()=>{});
 return true;
}
