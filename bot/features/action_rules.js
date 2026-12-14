import { cooldown } from '../global_addons/cooldown_manager.js';
import { getDatabase, q, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { validateTemplate } from '../global_addons/embed_renderer.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { AppError } from '../global_addons/error_logger.js';
import { roleSafe, roleSafeForAssignment } from '../global_addons/permission_guard.js';
import {deleteDeliveryLater} from './messaging_panels.js';
import { deliver, validateDelivery } from './delivery.js';
import { createHash } from 'node:crypto';
import { PermissionFlagsBits as P } from 'discord.js';

export const actionEvents = [
  'join',
  'leave',
  'ban',
  'unban',
  'warn',
  'timeout',
  'timeout_removed',
  'role_added',
  'role_removed',
  'level_up',
  'message',
  'message_deleted',
  'ticket_open',
  'ticket_close',
  'giveaway_start',
  'giveaway_end',
  'boost'
];

export const actionTypes = ['send','send_channel','edit_message','delete_message', 'dm', 'add_role', 'remove_role','toggle_role', 'timeout', 'delay'];

export function validateSteps(g, steps) {
  if (!Array.isArray(steps) || !steps.length || steps.length > 8) {
    throw new AppError('Choose 1–8 actions');
  }
  for (const s of steps) {
    if (!s || !actionTypes.includes(s.type)) {
      throw new AppError('Unsupported action type');
    }
    if(Object.keys(s).some(k=>!['type','channel','delivery','webhookName','webhookAvatar','webhookUrl','message','role','seconds','temporaryMinutes','deleteAfter','ephemeral','target'].includes(k)))throw new AppError('Unknown action step field');
    if(['edit_message','delete_message'].includes(s.type)&&!['previous','source'].includes(s.target??'previous'))throw new AppError('Invalid message target');
    if (['send','send_channel','edit_message', 'dm'].includes(s.type)) {
      validateTemplate(s.message);
    }
    if (['send','send_channel'].includes(s.type)) {
      if ((s.type==='send_channel'||s.channel)&& ![0, 5].includes(g.channels.cache.get(s.channel)?.type)) {
        throw new AppError('Choose a message channel');
      }
      validateDelivery(s);
    }
    if (['add_role', 'remove_role','toggle_role'].includes(s.type) && !roleSafe(g, g.roles.cache.get(s.role))) {
      throw new AppError('Choose a safe manageable role');
    }
    if(s.type==='add_role'&&s.temporaryMinutes!==undefined&&(!Number.isSafeInteger(s.temporaryMinutes)||s.temporaryMinutes<0||s.temporaryMinutes>525600))throw new AppError('Temporary role duration must be 0–525600 minutes');
    if(s.deleteAfter!==undefined&&(!Number.isInteger(s.deleteAfter)||s.deleteAfter<0||s.deleteAfter>300))throw new AppError('Delete after must be 0–300 seconds');
    if(s.ephemeral)throw new AppError('Ephemeral messages require a live Discord interaction');
    if (
      ['delay', 'timeout'].includes(s.type) &&
      (!Number.isSafeInteger(s.seconds) ||
        s.seconds < 1 ||
        s.seconds > (s.type === 'delay' ? 86400 : 2419200))
    ) {
      throw new AppError('Invalid action duration');
    }
  }
  return steps;
}

export async function queueActions(g, event, user, details = {}, eventId = null) {
  const c = await config(g.id, 'actions');
  if (!c.enabled || user?.bot) {
    return;
  }
  const suppression = { guild_id: g.id, user: user?.id ?? '', event, role: details.role ?? '' };
  if (user && ['role_added', 'role_removed', 'timeout', 'timeout_removed'].includes(event)) {
    const matched = await getDatabase()
      .collection('action_suppressions')
      .findOneAndDelete({ ...suppression, expires: { $gt: new Date() } });
    if (matched) {
      return;
    }
  }
  const rows = (await q('record.list', [g.id, 'action_rules'])).rows;
  for (const r of rows) {
    const d = r.data;
    if (
      d.enabled === false ||
      d.event !== event ||
      (d.channelFilter && d.channelFilter !== details.channel) ||
      (d.contains &&
        !String(details.text ?? details.reason ?? '')
          .toLowerCase()
          .includes(d.contains.toLowerCase()))
    ) {
      continue;
    }
    const member = user ? g.members.cache.get(user.id) : null;
    if (
      (d.requiredRole && !member?.roles.cache.has(d.requiredRole)) ||
      d.excludedRoles?.some((x) => member?.roles.cache.has(x)) || (d.allowedRoles?.length&&!d.allowedRoles.some(x=>member?.roles.cache.has(x))) || d.deniedRoles?.some(x=>member?.roles.cache.has(x)) || (d.allowedChannels?.length&&!d.allowedChannels.includes(details.channel)) || d.deniedChannels?.includes(details.channel)
    ) {
      continue;
    }
    if (
      user &&
      ['role_added', 'role_removed', 'timeout', 'timeout_removed'].includes(event) &&
      !(await cooldown(g.id, 'action-loop:' + r.id, user.id, 10))
    ) {
      continue;
    }
    if(!await cooldown(g.id,'action:user:'+r.id,user?.id??'system',d.userCooldown??1)||!await cooldown(g.id,'action:guild:'+r.id,'guild',d.guildCooldown??0))continue;
    if (!eventId) {
      eventId = event + ':' + (user?.id ?? 'system') + ':' + Math.floor(Date.now() / 1000);
    }
    const id =
      'action:' +
      createHash('sha256')
        .update(g.id + ':' + r.id + ':' + eventId)
        .digest('hex');
    // One job per event/rule with durable idempotency and immutable step snapshot.
    await getDatabase()
      .collection('jobs')
      .updateOne(
        { id },
        {
          $setOnInsert: {
            id,
            guild_id: g.id,
            kind: 'action_chain',
            due_at: new Date(),
            status: 'pending',
            error: null,
            data: {
              rule: r.id,
              revision: r.revision,
              actor: r.actor ?? null,
              event,
              user: user?.id ?? '',
              details: {
                channel: details.channel ?? '',messageId:event==='message'?String(eventId):'',
                reason: String(details.reason ?? '').slice(0, 500),
                level: details.level ?? '',
                xp: details.xp ?? '',
                case_id: details.case_id ?? '',
                ticket: details.ticket ?? '',
                prize: details.prize ?? '',
                role: details.role ?? ''
              },
              steps: d.steps,
              index: 0
            }
          }
        },
        { upsert: true }
      );
  }
}

export async function runActionChain(g, job) {
  const col = getDatabase().collection('jobs'),
    data = job.data,
    rule = (await q('record.get', [g.id, 'action_rules', data.rule])).rows[0];
  if (!(await config(g.id, 'actions')).enabled || !rule || rule.data.enabled === false) {
    throw new AppError('Action rule disabled or removed');
  }
  let u = data.user ? await g.client.users.fetch(data.user).catch(() => null) : null,
    m = u ? await g.members.fetch(u.id).catch(() => null) : null;
  const actor=data.actor?await g.members.fetch(data.actor).catch(()=>null):null;
  const ctx = {
    trigger: data.event,
    reason: data.details.reason,
    level: data.details.level,
    xp: data.details.xp,
    case_id: data.details.case_id,
    'case.id': data.details.case_id,
    'ticket.id': data.details.ticket,
    prize: data.details.prize,
    'role.mention': data.details.role ? '<@&' + data.details.role + '>' : '',
    'event.title': data.event
  };
  for (let i = data.index; i < data.steps.length; i++) {
    const s = data.steps[i];
    if (s.type === 'delay') {
      await col.updateOne(
        { id: job.id, status: 'running' },
        {
          $set: {
            status: 'pending',
            'data.index': i + 1,
            due_at: new Date(Date.now() + s.seconds * 1000)
          }
        }
      );
      return false;
    }
    if (['send','send_channel'].includes(s.type)) {
      if(!actor)throw new AppError('Action creator no longer available');
      const sent=await deliver(g,{...s,channel:s.channel||data.details.channel},u,ctx,actor);
      await col.updateOne({id:job.id,status:'running'},{$set:{'data.lastMessage':{id:sent.id,channel:sent.channelId,bot:(s.delivery??'bot')==='bot'}}});
      data.lastMessage={id:sent.id,channel:sent.channelId,bot:(s.delivery??'bot')==='bot'};
      await deleteDeliveryLater(g,sent,s.deleteAfter);
    }
    if(['edit_message','delete_message'].includes(s.type)){
      const target=s.target==='source'?{id:data.details.messageId,channel:data.details.channel}:data.lastMessage;
      if(!target?.id||!target.channel)throw new AppError('No matching message target');
      const ch=await g.channels.fetch(target.channel),msg=await ch.messages.fetch(target.id).catch(()=>null);
      if(!msg||!actor||!ch.permissionsFor(actor)?.has(P.ViewChannel | (s.target==='source'?P.ManageMessages:P.SendMessages)))throw new AppError('Target message unavailable or insufficient permission');
      if(s.type==='edit_message'){if(msg.author.id!==g.client.user.id||!msg.editable)throw new AppError('Only Nexus bot messages can be edited');await msg.edit(await renderGuildMessage(s.message,context(g,u,ch,ctx)));}
      else if(msg.deletable&&!msg.pinned)await msg.delete();else throw new AppError('Message cannot be deleted');
    }
    if (s.type === 'dm' && u) {
      await u.send(await renderGuildMessage(s.message, context(g, u, null, ctx)));
    }
    if (['add_role', 'remove_role','toggle_role', 'timeout'].includes(s.type)) {
      if (
        !m ||
        m.user.bot ||
        m.id === g.ownerId ||
        !m.manageable ||
        m.permissions.has(P.Administrator)
      ) {
        throw new AppError('Protected or unavailable automation target');
      }
      if (s.type === 'timeout') {
        if (!m.moderatable) {
          throw new AppError('Target cannot be timed out');
        }
        await getDatabase()
          .collection('action_suppressions')
          .updateOne(
            { guild_id: g.id, user: m.id, event: 'timeout', role: '' },
            { $set: { expires: new Date(Date.now() + 30000) } },
            { upsert: true }
          );
        await m.timeout(s.seconds * 1000, 'Nexus configured automation');
      } else {
        const r = g.roles.cache.get(s.role);
        if (!(await roleSafeForAssignment(g, r))) {
          throw new AppError('Unsafe or unavailable role');
        }
        const add=s.type==='add_role'||s.type==='toggle_role'&&!m.roles.cache.has(r.id);
        if (
          (s.type === 'add_role' && m.roles.cache.has(r.id)) ||
          (s.type === 'remove_role' && !m.roles.cache.has(r.id))
        ) {
          await col.updateOne({ id: job.id, status: 'running' }, { $set: { 'data.index': i + 1 } });
          continue;
        }
        await getDatabase()
          .collection('action_suppressions')
          .updateOne(
            {
              guild_id: g.id,
              user: m.id,
              event: add ? 'role_added' : 'role_removed',
              role: r.id
            },
            { $set: { expires: new Date(Date.now() + 30000) } },
            { upsert: true }
          );
        const tempId=g.id+':'+m.id+':'+r.id;
        if (add) {
          if(s.temporaryMinutes)await q('job.temp_role.upsert',[tempId,g.id,JSON.stringify({user:m.id,role:r.id}),s.temporaryMinutes]);
          try{await m.roles.add(r,'Nexus automation')}catch(e){if(s.temporaryMinutes)await q('job.delete',[tempId]);throw e;}
        } else {
          await m.roles.remove(r, 'Nexus automation');await q('job.delete',[tempId]);
        }
      }
    }
    await col.updateOne({ id: job.id, status: 'running' }, { $set: { 'data.index': i + 1 } });
    await audit(g.id, g.client.user.id, 'action.step', {
      rule: data.rule,
      event: data.event,
      step: i,
      type: s.type
    });
  }
  return true;
}
