import {counterName} from '../../shared/engagement_panel_settings.js';
import { getDatabase, q, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { AppError } from '../global_addons/error_logger.js';

export function counterValue(g, d) {
  switch (d.metric) {
    case 'members':
      return g.memberCount;
    case 'humans':
    case 'bots':
    case 'role':
      if (g.members.cache.size < g.memberCount) {
        return null;
      }
      return g.members.cache.filter((m) =>
        d.metric === 'humans'
          ? !m.user.bot
          : d.metric === 'bots'
            ? m.user.bot
            : m.roles.cache.has(d.role)
      ).size;
    case 'online':
      if (!g.client.options.intents.has('GuildPresences') || g.members.cache.size < g.memberCount) {
        return null;
      }
      return g.presences.cache.filter((p) => ['online', 'idle', 'dnd'].includes(p.status)).size;
    case 'boosts':
      return g.premiumSubscriptionCount ?? 0;
    case 'channels':
      return g.channels.cache.size;
    case 'roles':
      return g.roles.cache.size - 1;
    default:
      return null;
  }
}

const running = new Set();

export async function counterTick(g, forceId = null, actor = g.client.user.id) {
  if (running.has(g.id)) {
    if (forceId) {
      throw new AppError('Counter refresh already running', 409);
    }
    return;
  }
  running.add(g.id);
  try {
    return await updateCounters(g, forceId, actor);
  } finally {
    running.delete(g.id);
  }
}

async function updateCounters(g, forceId, actor) {
  const legacyEnabled=(await config(g.id,'statistics_channels')).enabled;
  const records = (await q('record.list', [g.id, 'static_counters'])).rows;
  const col = getDatabase().collection('counter_deployments');
  for (const row of records) {
    if ((forceId && forceId !== row.id) || row.data.enabled === false || (!legacyEnabled && !row.data.panelManaged && !row.data.format.includes('{count}'))) {
      continue;
    }
    const d = row.data,
      old = await col.findOne({ guild_id: g.id, id: row.id });
    if (
      !forceId &&
      old?.updatedAt &&
      Date.now() - old.updatedAt.getTime() < (d.interval ?? 10) * 60000
    ) {
      continue;
    }
    try {
      let channelId = d.channel || old?.channel,
        category = d.category || old?.category,
        ch = channelId ? await g.channels.fetch(channelId).catch(() => null) : null;
      if (!ch) {
        if (!d.autoCreate) {
          throw new AppError('Select an existing voice channel');
        }
        if (!g.members.me.permissions.has(P.ManageChannels)) {
          throw new AppError('Bot needs Manage Channels');
        }
        if (old?.channel) {
          throw new AppError('Previously created channel disappeared; review configuration');
        }
        if (d.createCategory && !category) {
          const cat = await g.channels.create({
            name: 'NEXUS • Statistics',
            type: ChannelType.GuildCategory
          });
          category = cat.id;
          await col.updateOne(
            { guild_id: g.id, id: row.id },
            { $set: { category } },
            { upsert: true }
          );
        }
        ch = await g.channels.create({
          name: 'Statistics',
          type: ChannelType.GuildVoice,
          parent: category || undefined,
          permissionOverwrites: [{ id: g.id, deny: [P.Connect] }]
        });
        channelId = ch.id;
        await col.updateOne(
          { guild_id: g.id, id: row.id },
          { $set: { channel: channelId, category: category ?? '' } },
          { upsert: true }
        );
        await audit(g.id, actor, 'counter.create', { id: row.id, channel: channelId });
      }
      if (ch.type !== ChannelType.GuildVoice) {
        throw new AppError('Counter must use a voice channel');
      }
      if(d.panelManaged&&!d.channel&&!d.createCategory&&ch.parentId!==(d.category||null))await ch.setParent(d.category||null,{lockPermissions:false});
      if(['humans','bots','role','online'].includes(d.metric)&&g.members.cache.size<g.memberCount&&g.client.options.intents.has('GuildMembers'))await g.members.fetch({withPresences:d.metric==='online'&&g.client.options.intents.has('GuildPresences')}).catch(()=>{});
      const value = counterValue(g, d), name=counterName(d,value);
      if (name && ch.name !== name) {
        await ch.setName(name, 'Nexus statistics counter');
      }
      await col.updateOne(
        { guild_id: g.id, id: row.id },
        {
          $set: {
            channel: channelId,
            category: category ?? '',
            value,
            status: 'active',
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );
    } catch (e) {
      await col.updateOne(
        { guild_id: g.id, id: row.id },
        {
          $set: {
            status: 'error',
            error: e instanceof AppError ? e.message : 'Discord operation failed',
            updatedAt: new Date()
          }
        },
        { upsert: true }
      );
    }
  }
}
