import {savePersistentOnLeave,restorePersistentOnJoin} from './persistent_role_panels.js';
import {starboardReaction} from './starboard_panels.js';
import { activityCoins } from './activity_rewards.js';
import { logError } from '../global_addons/error_logger.js';
import { systemResponse } from '../global_addons/response_style.js';
import {
  rolePanelReaction,
  rememberStickyPanelRoles,
  restoreStickyPanelRoles
} from './role_panels.js';
import { award, eligible, xpEligible, bonus } from './legendary_progression.js';
import { q, audit, tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { roleSafe, autoRoleSafe, roleSafeForAssignment, reservedDashboardRoles } from '../global_addons/permission_guard.js';
import { randomInt } from 'node:crypto';
import { levelOf } from '../commands/leveling_cmds.js';
import { send } from './automod_logs_feature.js';
import { ChannelType } from 'discord.js';

// On-join assignments now run only through the coordinated security admission pipeline.
export async function assignAutoRoles(){}
export async function completeScreening(){}
export async function joinRoles(m) {
  await restoreStickyPanelRoles(m).catch((error) => logError('sticky.restore', error));
  await restorePersistentOnJoin(m);
}

export async function leaveRoles(m) {
  await rememberStickyPanelRoles(m).catch((error) => logError('sticky.remember', error));
  await savePersistentOnLeave(m);
}

export async function xp(m) {
  const c = await config(m.guildId, 'levels');
  const money = await config(m.guildId, 'economy');
  const rules = await config(m.guildId, 'engagement_plus');
  if (money.enabled && money.chatCoinsEnabled && m.member && !m.author.bot &&
      !m.webhookId && m.content.trim().length >= money.chatCoinMinimum && eligible(rules, m.member, m.channelId) &&
      !money.chatExcludedChannels.includes(m.channelId) && !money.chatExcludedRoles.some(r=>m.member.roles.cache.has(r))) {
    await activityCoins(m.guildId, m.author.id, 'chat', m.id, money.chatCoins, money.chatCoinCooldown, {content:m.content})
      .catch(error => console.error('Chat coin reward failed:', error.name));
  }
  if (
    !c.enabled ||
    m.content.length < c.minimum ||
    !(await cooldown(m.guildId, 'xp', m.author.id, c.cooldown))
  ) {
    return;
  }
  const p = await config(m.guildId, 'engagement_plus');
  if (p.enabled && !xpEligible(p, m.member, m.channelId)) {
    return;
  }
  let gain = Math.floor(randomInt(c.min, c.max + 1)*Number(c.xpRate??1));
  if (p.enabled) {
    gain = bonus(p, m.member, m.channelId, gain);
  }
  await award(m.guild, m.member, m.channelId, gain);
}

export async function voice(old, s) {
  const g = s.guild,
    legacy = await config(g.id, 'temporary_voice'),
    panels=(await q('record.list',[g.id,'temporary_voice_panels'])).rows,
    panel=panels.find(r=>r.data.hub===s.channelId),
    c=panel?{...panel.data,name:panel.data.template}:legacy;
  if (
    c.enabled &&
    s.channelId === c.hub &&
    old.channelId !== s.channelId &&
    !s.member?.user.bot &&
    (await cooldown(g.id, 'voice_room', s.id, 30))
  ) {
    const ch = await g.channels.create({
      type: ChannelType.GuildVoice,
      name: parse(c.name.replaceAll('{username}','{user.username}'), context(g, s.member.user)).slice(0, 100) || 'Voice room',
      parent: c.category || undefined,
      userLimit: c.limit
    });
    try {
      if(s.member.voice.channelId!==c.hub){await ch.delete('Member left trigger');return;}
      await q('record.voice_rooms.create', [g.id, ch.id, JSON.stringify({ owner: s.id, panel:panel?.id??null }), s.id]);
      await s.setChannel(ch);
    } catch(error) {
      await ch.delete('Temporary room creation failed').catch(()=>{});
      await q('record.voice_rooms.delete',[g.id,ch.id]).catch(()=>{});
      throw error;
    }
  }
  if (old.channelId && old.channelId !== s.channelId && old.channel?.members.size === 0) {
    const r = await q('record.voice_rooms.get', [g.id, old.channelId]);
    if (r.rowCount) {
      await old.channel.delete('Nexus empty temporary room');
      await q('record.voice_rooms.delete', [g.id, old.channelId]);
    }
  }
}

export async function reaction(reaction, u, add) {
  if (u.bot) {
    return;
  }
  if (reaction.partial) {
    await reaction.fetch();
  }
  const m = reaction.message;
  if (m.partial) {
    await m.fetch();
  }
  const g = m.guild;
  if (!g) {
    return;
  }
  await rolePanelReaction(reaction, u, add).catch(error => logError('rolepanel.reaction',error));
  const c = await config(g.id, 'reaction_roles');
  if (
    c.enabled &&
    m.id === c.messageId &&
    m.channelId === c.channel &&
    (reaction.emoji.id ?? reaction.emoji.name) === (c.customEmoji || c.emoji) &&
    (await roleSafeForAssignment(g, g.roles.cache.get(c.role)))
  ) {
    const member = await g.members.fetch(u.id);
    if (add) {
      if (!member.roles.cache.has(c.role)) {
        await member.roles.add(c.role);
        await q('record.reaction_entitlement.create', [
          g.id,
          u.id + ':' + c.role,
          JSON.stringify({ role: c.role }),
          u.id
        ]);
      }
    } else {
      const r = await q('record.reaction_entitlement.delete', [g.id, u.id + ':' + c.role]);
      if (r.rowCount) {
        await member.roles.remove(c.role);
      }
    }
  }
  await starboardReaction(reaction,u).catch(e=>logError('starboard.panels',e));
  const star = await config(g.id, 'starboard');
  if (
    !star.enabled ||
    star.source !== m.channelId ||
    (reaction.emoji.id ?? reaction.emoji.name) !== (star.customEmoji || star.emoji) ||
    star.source === star.channel ||
    m.channel.nsfw
  ) {
    return;
  }
  const dest = await g.channels.fetch(star.channel);
  if (!dest?.isSendable()) {
    return;
  }
  const existing = (await q('record.starboard.get', [g.id, m.id])).rows[0];
  if (reaction.count >= star.threshold && !existing) {
    const msg = await dest.send(
      systemResponse(
        {
          content: '⭐ ' + reaction.count + ' — highlighted message: ' + m.url,
          allowedMentions: { parse: [] }
        },
        { tone: 'info' }
      )
    );
    await q('record.starboard.create', [
      g.id,
      m.id,
      JSON.stringify({ channel: dest.id, message: msg.id, source:m.channelId,count:reaction.count }),
      u.id
    ]);
  } else if (existing && reaction.count >= star.threshold) {
    await q('record.version_update',[g.id,'starboard',m.id,JSON.stringify({...existing.data,source:m.channelId,count:reaction.count}),u.id,existing.revision]);
  } else if (existing && reaction.count < star.threshold) {
    const old = await g.channels.fetch(existing.data.channel);
    await old.messages.delete(existing.data.message).catch(() => {});
    await q('record.starboard.delete', [g.id, m.id]);
  }
}

export async function counter(g) {
  const c = await config(g.id, 'statistics_channels');
  if (!c.enabled || !c.channel) {
    return;
  }
  const ch = await g.channels.fetch(c.channel);
  const name = parse(c.template, context(g)).slice(0, 100);
  if (ch?.name !== name && name) {
    await ch.setName(name);
  }
}
