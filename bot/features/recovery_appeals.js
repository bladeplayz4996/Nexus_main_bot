import {logEvent} from './automod_logs_feature.js';
import { systemResponse } from '../global_addons/response_style.js';
import { q, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { randomBytes, createHash } from 'node:crypto';
import { PermissionFlagsBits as P } from 'discord.js';
import { assertOwner } from '../global_addons/permission_guard.js';
import { AppError } from '../global_addons/error_logger.js';

const hash = (s) => createHash('sha256').update(s).digest('hex');

export async function issueRescue(i) {
  if (i.user.id !== i.guild.ownerId) {
    throw new AppError('Server owner required', 403);
  }
  const old = (await q('record.locks.get', [i.guildId, i.channelId])).rows[0];
  if (!old) {
    throw new AppError('No Nexus-managed lock in this channel');
  }
  const key = randomBytes(24).toString('base64url');
  await q('record.rescue.upsert', [
    i.guildId,
    i.user.id,
    { hash: hash(key), expires: Date.now() + 600000, channel: i.channelId }
  ]);
  await audit(i.guildId, i.user.id, 'recovery.issue', { channel: i.channelId });
  return (
    'One-time Nexus lock rescue key (10 minutes): ' +
    key +
    '\nUse /server rescue-use in the same channel, or the text command without arguments to open a private form. Never post the key in chat.'
  );
}

export async function redeemRescue(i, key) {
  if (i.user.id !== i.guild.ownerId) {
    throw new AppError('Server owner required', 403);
  }
  const old = (await q('record.locks.get', [i.guildId, i.channelId])).rows[0];
  if (!old || !i.channel.permissionOverwrites.cache.get(i.guildId)?.deny.has(P.SendMessages)) {
    throw new AppError('Nexus lock missing or Discord state changed');
  }
  const r = await q('record.rescue.consume', [i.guildId, i.user.id, hash(key), i.channelId]);
  if (!r.rowCount) {
    throw new AppError('Invalid, expired, redeemed or wrong-channel key');
  }
  await i.channel.permissionOverwrites.edit(
    i.guildId,
    { SendMessages: old.data.send },
    { reason: 'Nexus owner rescue key' }
  );
  await q('record.locks.delete', [i.guildId, i.channelId]);
  await audit(i.guildId, i.user.id, 'recovery.redeem', { channel: i.channelId });
  return 'Nexus channel lock restored. Key consumed.';
}

async function notify(g, c, text) {
  if (!c.channel) {
    return;
  }
  const ch = await g.channels.fetch(c.channel).catch(() => null);
  if (ch?.isSendable() && ch.permissionOverwrites.cache.get(g.id)?.deny.has(P.ViewChannel)) {
    await ch
      .send(systemResponse({ content: text, allowedMentions: { parse: [] } }, { tone: 'warning' }))
      .catch(() => {});
  }
}

export async function submitAppeal(i, caseId, reason) {
  const c = await config(i.guildId, 'permits');
  if (!c.enabled || !c.appealEnabled) {
    throw new AppError('Appeals disabled');
  }
  const row = (await q('case.get', [i.guildId, caseId])).rows[0];
  if (!row || row.target !== i.user.id) {
    throw new AppError('You can appeal only your own case', 403);
  }
  const id = caseId + ':' + i.user.id;
  const result = await q('record.appeal.create', [
    i.guildId,
    id,
    { caseId, status: 'pending', reason: reason.slice(0, 1000) },
    i.user.id
  ]);
  if (!result.rowCount) {
    throw new AppError('Appeal already submitted');
  }
  await audit(i.guildId, i.user.id, 'appeal.submit', { caseId });
  await notify(
    i.guild,
    c,
    'Nexus: a new private appeal is available in the dashboard. Case #' + caseId
  );
  return 'Appeal submitted for server owner review. It does not automatically reverse the sanction.';
}

export async function submitReport(i, target, reason) {
  const c = await config(i.guildId, 'permits');
  if (!c.enabled || !c.reportEnabled) {
    throw new AppError('Reports disabled');
  }
  if (target === i.user.id) {
    throw new AppError('Choose another member');
  }
  await q('record.create', [
    i.guildId,
    'reports',
    i.id,
    { target, status: 'pending', reason: reason.slice(0, 1000) },
    i.user.id
  ]);
  await audit(i.guildId, i.user.id, 'report.submit', { id: i.id });
  await logEvent(i.guild,'moderation_report_create','Private report submitted',null,null,{id:i.id,actorId:i.user.id}).catch(()=>{});
  await notify(i.guild, c, 'Nexus: a new private member report is available in the dashboard.');
  return 'Report submitted privately to the server owner.';
}

export async function review(g, kind, id, actor, status, reason, revision) {
  assertOwner(g, actor);
  if (
    !['appeals', 'reports'].includes(kind) ||
    !['approved', 'declined'].includes(status) ||
    typeof reason !== 'string' ||
    !reason.trim() ||
    reason.length > 500
  ) {
    throw new AppError('Invalid review');
  }
  const old = (await q('record.get', [g.id, kind, id])).rows[0];
  if (!old || old.revision !== revision || old.data.status !== 'pending') {
    throw new AppError('Record changed or already reviewed', 409);
  }
  const result = await q('record.version_update', [
    g.id,
    kind,
    id,
    { ...old.data, status, reviewReason: reason, reviewer: actor },
    actor,
    revision
  ]);
  if (!result.rowCount) {
    throw new AppError('Record changed', 409);
  }
  await audit(g.id, actor, kind + '.review', { id, status });
  if(kind==='reports')await logEvent(g,status==='approved'?'moderation_report_accept':'moderation_report_ignore','Private report reviewed',null,null,{id,actorId:actor,fields:{Status:status}}).catch(()=>{});
  return { status };
}
