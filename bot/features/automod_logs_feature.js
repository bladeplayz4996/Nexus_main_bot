import {securityAlert} from './security_alerts.js';
import {styleOutput} from './owner_studio.js';
import { enrichLogActor } from './log_actor.js';
import { context } from '../global_addons/variable_parser.js';
import { activeLogEvents, canonicalLogEvent, resolveLogSettings,logDestination } from '../../shared/log_catalog.js';
import { systemResponse } from '../global_addons/response_style.js';
import { createWarningCase, warningAdded } from './moderation_plus.js';
import { logPayload, logVariables, privateLogDestination, customizeLogPayload, preserveDeleteEvidence,bulkDetailsForRule } from './log_rules.js';
import { queueActions } from './action_rules.js';
import { activity } from './analytics.js';
import { q, audit, getDatabase } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { deliverPayload } from './delivery.js';
import { renderGuildMessage } from '../global_addons/template_service.js';

export async function send(g, id, payload) {
  if (!id) {
    return;
  }
  const ch = await g.channels.fetch(id);
  if (ch?.isTextBased() && ch.isSendable()) {
    return ch.send(
      typeof payload === 'string'
        ? systemResponse(payload, { tone: 'log' })
        : await renderGuildMessage(payload, { 'server.id': g.id })
    );
  }
}

export async function recordCase(g, target, actor, kind, reason, options = {}) {
  const row =
    kind === 'warn'
      ? await createWarningCase(g, target, actor, reason, options)
      : (await q('case.create', [g.id, target, actor, kind, reason, options.duration])).rows[0];
  return publishCase(g, row, options);
}

export async function publishCase(g, row, options={}) {
  const { target, actor, kind, reason } = row;
  const r = { rows: [row] };
  await audit(g.id, actor, 'moderation.' + kind, { target, case: r.rows[0].id });
  await activity(g, 'moderation', { user: actor }).catch(() => {});
  // Notes are staff-only evidence, not ordinary moderation notifications.
  if(kind==='note' && !(await config(g.id,'logs')).moderationLogActions?.includes('note')) return row.id;
  const event = ({ note:'moderation_note_add',mute:'member_timeout',untimeout:'member_timeout_remove',warn: 'moderation_warn', kick: 'moderation_kick', timeout: 'moderation_timeout', unmute: 'moderation_timeout_remove', automod: 'moderation_automod', ban: 'moderation_ban', softban: 'moderation_ban', unban: 'moderation_unban', purge: 'moderation_purge', clearwarns: 'moderation_clearwarns' })[kind] ?? 'moderation_other';
  await logEvent(g, event, 'Moderation case #' + row.id, kind === 'purge' ? target : null, kind === 'purge' ? null : target, {
    id: row.id, actorId: actor, caseAction:kind,
    fields: { Action: kind, Moderator: '<@' + actor + '>', Reason: reason || 'Not provided' }
  }).catch(() => {});
  if (kind === 'warn') {
    const member = await g.members.fetch(target).catch(() => null);
    if (member) {
      await warningAdded(g, member, row.id, reason, actor, {skipDM:options.skipWarningDM}).catch(() => {});
    }
    const u = await g.client.users.fetch(target).catch(() => null);
    if (u) {
      await queueActions(
        g,
        'warn',
        u,
        { reason, case_id: r.rows[0].id },
        'case:' + r.rows[0].id
      ).catch(() => {});
    }
  }
  return r.rows[0].id;
}

export async function automod(message) {
  const c = await config(message.guildId, 'automod');
  if (!c.enabled || !message.member || message.member.permissions.has('ManageMessages')) {
    return false;
  }
  const content = message.content.toLowerCase();
  const hit =
    content.length > c.maxLength ||
    message.mentions.users.size + message.mentions.roles.size > c.maxMentions ||
    (c.blockInvites && /discord(?:\.gg|\.com\/invite)\//i.test(content)) ||
    c.blacklist
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
      .some((x) => content.includes(x));
  if (!hit) {
    return false;
  }
  const removed=message.deletable&&await message.delete().then(()=>true).catch(()=>false);
  let applied=c.action==='delete'?removed:false;
  if(c.action==='timeout'&&message.member.moderatable)applied=await message.member.timeout(c.timeout*1000,'Nexus automod').then(()=>true).catch(()=>false);
  await recordCase(
    message.guild,
    message.author.id,
    message.client.user.id,
    'automod',
    'Configured content filter'
  );
  await securityAlert(message.guild,c.channel,{module:'AutoMod',headline:'Content filter · '+message.author.username,member:message.member,reason:'Configured content filter',channel:message.channelId,details:{'Requested action':c.action,'Action applied':applied,'Message removed':removed,'Member DM':null}});
  return removed;
}

const lifecycle=new Map(),statusCache=new Map();
async function deliveryStatus(guild_id,id,status,channel){
  const key=guild_id+':'+id,prev=statusCache.get(key);
  if(prev?.status===status&&prev.channel===channel&&prev.until>Date.now())return;
  try{await getDatabase().collection('log_rule_status').updateOne({guild_id,id},{$set:{status,channel,updatedAt:new Date()}},{upsert:true});
    statusCache.set(key,{status,channel,until:Date.now()+30000});if(statusCache.size>500)statusCache.delete(statusCache.keys().next().value);
  }catch{}
}

export async function logEvent(g, key, description, channelId, userId, details = {}) {
  key=canonicalLogEvent(key);
  if(!activeLogEvents.includes(key))return;
  const c = await config(g.id, 'logs');
  const parentId = details.parentId ?? g.channels.cache.get(channelId)?.parentId;
  if (!c.enabled || c.exemptChannels.includes(channelId) || c.exemptChannels.includes(parentId) || c.exemptChannels.includes(g.channels.cache.get(parentId)?.parentId)) return;
  const hierarchy=resolveLogSettings(c,key);
  const roles=details.roleIds??(userId?[...(g.members.cache.get(userId)?.roles?.cache.keys()??[])]:[]);
  if(c.ignoredRoles?.some(r=>roles.includes(r)))return;
  if(details.bulkEntries)details=bulkDetailsForRule(details,{ignoredRoles:c.ignoredRoles});
  const caseRoute=details.caseAction&&c.moderationLogActions?.includes(details.caseAction)?c.moderationLogChannel:'';
  if(details.caseAction==='note'&&!caseRoute)return;
  const target=caseRoute||logDestination(c,key,channelId,[parentId,g.channels.cache.get(parentId)?.parentId]);
  if(!target)return;
  if(userId&&['member_ban','member_unban','moderation_kick','member_timeout','member_timeout_remove'].includes(key)){
    const id=[g.id,key,userId].join(':');
    if(!details.actorId)await new Promise(resolve=>setTimeout(resolve,700));
    if((lifecycle.get(id)??0)>Date.now())return;
    lifecycle.set(id,Date.now()+2500);if(lifecycle.size>500)lifecycle.delete(lifecycle.keys().next().value);
  }
  details = await enrichLogActor(g, key, userId, {...details,sourceChannelId:channelId});
  if(key==='member_leave'&&c.showFormerRoles===false){details={...details,fields:{...details.fields}};delete details.fields.Roles;}
  // Retain metadata only; message bodies are never persisted in the event log.
  await getDatabase().collection('event_logs').insertOne({
    guild_id:g.id,event:key,description:String(description).slice(0,1000),channel:channelId??null,createdAt:new Date(),
    expires:new Date(Date.now()+86400000)
  }).catch(()=>{});
  try{
    const destination=await g.channels.fetch(target);
    const privateChannel=privateLogDestination(g,destination);
    if(/^moderation_(note|report)_/.test(key)&&!privateChannel){await deliveryStatus(g.id,key,'private destination required',target);return;}
    const includeContent=c.messageContent===true&&privateChannel;
    const payload=logPayload(key,description,channelId,userId,details,includeContent,{includeIds:c.showIds!==false});
    await deliverPayload(g,{channel:target,delivery:c.deliveryMode==='custom_webhook'?'custom_webhook':c.deliveryMode==='webhook'?'webhook':'bot',webhookUrl:c.customWebhooks?.[target],webhookName:'Nexus Audit'},payload,null,destination);
    await deliveryStatus(g.id,key,'sent',target);
  }catch(error){
    await deliveryStatus(g.id,key,'delivery failed — verify channel and bot permissions',target);
    throw error;
  }
}
