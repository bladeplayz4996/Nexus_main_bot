import {applyTemporaryRoleTimer} from '../features/temporary_role_panels.js';
import {restoreVoiceLock} from '../commands/command_upgrade.js';
import { applyGuildProfile } from '../features/bot_profile.js';
import { systemResponse } from './response_style.js';
import { publishManagedGiveaway } from '../features/giveaway_manager.js';
import { expirePanelRole } from '../features/role_panels.js';
import {runStickyPanel,runDeliveryDelete} from '../features/messaging_panels.js';
import { runActionChain } from '../features/action_rules.js';
import { deliver, nextZonedOccurrence } from '../features/delivery.js';
import { nextOccurrence } from '../features/recurrence.js';
import { roleSafe, autoRoleSafe, reservedDashboardRoles } from './permission_guard.js';
import { q } from './db.js';
import { authorizeDashboard, assertScope } from './dashboard_access.js';
import { configScope } from '../../shared/dashboard_access.js';
import { getConfig, config } from './config_service.js';
import { renderGuildMessage } from './template_service.js';
import { context } from './variable_parser.js';
import { logError } from './error_logger.js';
import { drawGiveaway } from '../features/messaging_events_feature.js';

export async function work(client) {
  if (!client.isReady()) {
    return;
  }
  for (const o of (await q('operation.pending')).rows) {
    const g = client.guilds.cache.get(o.guild_id);
    if (!g?.available) {
      continue;
    }
    try {
      const current = await getConfig(g.id, o.module);
      if (current.revision !== o.revision) {
        await q('operation.supersede', [o.id]);
        continue;
      }
      if (['profile', 'slowmode'].includes(o.module)) {
        const auth = await authorizeDashboard(client, g.id, o.data.actor);
        assertScope(auth.access, configScope(o.module));
      }
      if (o.module === 'profile') {
        await applyGuildProfile(g, current.value);
      }
      if (o.module === 'slowmode' && current.value.enabled) {
        const c = await g.channels.fetch(current.value.channel);
        await c.setRateLimitPerUser(current.value.seconds);
      }
      await q('operation.applied', [o.id]);
    } catch (e) {
      logError('operation', e);
      await q('operation.failed', [o.id, e.code === 'PROFILE_STYLE_UNCONFIRMED'
        ? 'Discord did not confirm the display name style. Select Keep or try a different style.'
        : 'Discord apply failed: ' + (e.code ?? e.name)]);
    }
  }
  for (const j of (await q('job.pending')).rows) {
    const g = client.guilds.cache.get(j.guild_id);
    if (!g?.available) {
      continue;
    }
    const claimed = await q('job.claim', [j.id]);
    if (!claimed.rowCount) {
      continue;
    }
    try {
      if (j.kind === 'voice_unlock') {
        await restoreVoiceLock(g,j.data);
      } else if (j.kind === 'giveaway_start') {
        await publishManagedGiveaway(g, j.data.id);
      } else if (j.kind === 'temporary_role_panel') {
        await applyTemporaryRoleTimer(g,j.data);
      } else if (j.kind === 'panel_role_expire') {
        await expirePanelRole(g, j.data);
      } else if (j.kind === 'action_chain') {
        if (!(await runActionChain(g, j))) {
          continue;
        }
      } else if (j.kind === 'message') {
        if (!(await config(g.id, 'calendar')).enabled) {
          throw Error('Scheduler disabled');
        }
        const record = (await q('record.schedule.actor', [j.guild_id, j.id])).rows[0];
        if (!record) {
          throw Error('Schedule removed');
        }
        const auth = await authorizeDashboard(client, g.id, record.actor);
        assertScope(auth.access, 'Message Builder');
        const sent = await deliver(g, j.data, null, {}, auth.member);
        await q('record.delivery_history.create', [
          g.id,
          j.id + ':' + j.due_at.toISOString(),
          JSON.stringify({
            name: j.data.name,
            message: sent.id,
            channel: j.data.channel,
            status: 'sent',
            time: new Date()
          }),
          record.actor
        ]);
        const next = j.data.time
          ? nextZonedOccurrence(j.data.time, j.data.repeat, j.data.timezone ?? 'UTC')
          : nextOccurrence(j.due_at, j.data.repeat);
        if (next) {
          await q('job.recur', [j.id, next]);
          continue;
        }
      } else if(j.kind==='sticky_panel'){await runStickyPanel(g,j);
      } else if(j.kind==='delivery_delete'){await runDeliveryDelete(g,j);
      } else if (j.kind === 'delete_message') {
        const c = await config(g.id, 'auto_delete');
        if (c.enabled && c.channel === j.data.channel) {
          const ch = await g.channels.fetch(j.data.channel);
          const m = await ch.messages.fetch(j.data.message).catch(() => null);
          if (m && !m.pinned && !m.author.bot) {
            await m.delete();
          }
        }
      } else if (j.kind === 'remind') {
        const u = await client.users.fetch(j.data.user);
        await u.send(
          systemResponse(
            { content: 'Reminder: ' + j.data.message, allowedMentions: { parse: [] } },
            { tone: 'info' }
          )
        );
      } else if (j.kind === 'expire_role') {
        const m = await g.members.fetch(j.data.user).catch(() => null);
        if (m && m.roles.cache.has(j.data.role) && !(await reservedDashboardRoles(g.id)).has(j.data.role)) {
          await m.roles.remove(j.data.role, 'Nexus temporary role expired');
        }
      } else if (j.kind === 'expire_ban') {
        const b = await g.bans.fetch(j.data.user).catch((e) => {
          if (e.code === 10026) {
            return null;
          }
          throw e;
        });
        if (b?.reason === j.data.marker) {
          await g.members.unban(j.data.user, 'Nexus temporary ban expired');
        }
      } else if (j.kind === 'delayed_roles') {
        // Legacy on-join jobs cannot bypass the new coordinated admission state.
        // The new pipeline schedules additional roles only after admission.
      } else if (j.kind === 'giveaway') {
        await drawGiveaway(g, j.data.id);
      } else {
        throw Error('Unknown job');
      }
      await q('job.applied', [j.id]);
    } catch (e) {
      logError('job', e);
      await q('job.failed', [j.id, 'Action failed: ' + (e.code ?? e.name)]);
    }
  }
}
