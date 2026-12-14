import { config } from '../global_addons/config_service.js';
import { getDatabase, q, audit, sqlTx } from '../global_addons/db.js';
import { AppError } from '../global_addons/error_logger.js';
import { roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { PermissionFlagsBits as P } from 'discord.js';

export async function enforceModeratorPolicy(i, m) {
  const c = await config(i.guildId, 'moderation_plus');
  if (!c.enabled) {
    return;
  }
  if (
    c.immuneUsers.split(/[ ,\n]+/).includes(m.id) ||
    c.immuneRoles.some((r) => m.roles.cache.has(r))
  ) {
    throw new AppError('Member is immune to Nexus moderation');
  }
  if (c.ignoredChannels.includes(i.channelId)) {
    throw new AppError('Moderation disabled in this channel');
  }
  if (
    (c.moderatorRoles.length||c.administratorRoles.length) &&
    i.guild.ownerId !== i.user.id &&
    !i.member.permissions.has(P.Administrator) &&
    ![...c.moderatorRoles,...c.administratorRoles].some((r) => i.member.roles.cache.has(r))
  ) {
    throw new AppError('Configured moderator role required');
  }
}

export async function warningPoints(g, user) {
  const now = new Date(),
    rows = await getDatabase()
      .collection('cases')
      .find({
        guild_id: g.id,
        target: user,
        kind: 'warn',
        active: true,
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }]
      })
      .toArray();
  return rows.reduce((n, r) => n + (r.points ?? 1), 0);
}

export async function warningPlan(g, reason, options = {}) {
  const c = await config(g.id, 'warning_points');
  const presets = c.enabled ? (await q('record.list', [g.id, 'warning_presets'])).rows.filter(r => r.data.enabled !== false) : [];
  const selected = options.preset
    ? presets.find(r => r.id === options.preset || r.data.name.toLowerCase() === options.preset.toLowerCase())
    : options.points == null ? presets.find(r => r.data.name.toLowerCase() === reason.trim().toLowerCase()) : null;
  if (options.preset && !selected) throw new AppError('Warning preset unavailable');
  if (options.points != null && (!Number.isSafeInteger(options.points) || options.points < 1 || options.points > 100)) throw new AppError('Warning points must be 1–100');
  if (options.preset && options.points != null) throw new AppError('Choose preset or custom points, not both');
  const value = options.points ?? selected?.data.points ?? (c.enabled ? c.defaultPoints : 1);
  const thresholds = (await q('record.list', [g.id, 'warning_thresholds'])).rows.filter(r => r.data.enabled !== false && (r.data.metric==='count'||c.enabled));
  return { value, thresholds, expiry: selected?.data.expireDays || (c.enabled ? c.expireDays : 0), reason: (selected?.data.reason ? selected.data.reason + ' — ' + reason : reason).slice(0, 2000), preset: selected?.id ?? null };
}

export async function createWarningCase(g, target, actor, reason, options = {}) {
  const plan = await warningPlan(g, reason, options);
  return sqlTx((db, session) => insertWarningCase(db, session, g, target, actor, plan));
}

// Can participate in the same transaction as a heat threshold, preventing
// double warnings from duplicate gateway events or concurrent messages.
export async function insertWarningCase(db, session, g, target, actor, plan) {
    const { value, thresholds, expiry, reason, preset } = plan;
    const now = new Date(),
      seq = await db
        .collection('sequences')
        .findOneAndUpdate(
          { _id: 'case:' + g.id },
          { $inc: { value: 1 } },
          { session, upsert: true, returnDocument: 'after' }
        );
    const col = db.collection('cases'),
      rows = await col
        .find(
          {
            guild_id: g.id,
            target,
            kind: 'warn',
            active: true,
            $or: [
              { expiresAt: { $exists: false } },
              { expiresAt: null },
              { expiresAt: { $gt: now } }
            ]
          },
          { session }
        )
        .toArray();
    const before = rows.reduce((n, r) => n + (r.points ?? 1), 0),
      points = before + value,
      id = seq.value,
      row = {
        guild_id: g.id,
        id,
        target,
        actor,
        kind: 'warn',
        reason,
        active: true,
        created_at: now,
        points: value,
        totalPoints: points,
        preset,
        expiresAt: expiry ? new Date(+now + expiry * 86400000) : null
      };
    await col.insertOne(row, { session });
    for (const r of thresholds.filter((r) => r.data.metric==='count'?r.data.points===rows.length+1:r.data.points > before && r.data.points <= points)) {
      await db.collection('warning_actions').insertOne(
        {
          guild_id: g.id,
          user: target,
          case: id,
          rule: r.id,
          action: r.data,
          status: 'reserved',
          createdAt: now
        },
        { session }
      );
    }
    return row;
}

export async function warningAdded(g, m, id, reason, actor, {skipDM=false}={}) {
  const c = await config(g.id, 'warning_points');
  const col = getDatabase().collection('warning_actions'),
    rows = await col.find({ guild_id: g.id, user: m.id, case: id, status: 'reserved' }).toArray(),
    points = await warningPoints(g, m.id);
  const priority = { notify: 0, role: 1, role_remove: 1, timeout: 2, ban: 3, kick: 4 };
  let removed = false;
  for (const r of rows.sort((a, b) => (priority[a.action.action] ?? 9) - (priority[b.action.action] ?? 9) || a.action.points - b.action.points)) {
    const key = { _id: r._id, status: 'reserved' },
      claim = await col.updateOne(key, { $set: { status: 'executing' } });
    if (!claim.modifiedCount) {
      continue;
    }
    const d = r.action;
    try {
      if (removed) { await col.updateOne({ _id: r._id }, { $set: { status: 'skipped', reason: 'Member already removed by a threshold' } }); continue; }
      if (d.action === 'notify') {
        await audit(g.id, actor, 'warning.threshold.notify', { target: m.id, points, rule: r.rule });
        const policy = await config(g.id, 'mod_policy');
        if (policy.enabled && policy.log) {
          const { send } = await import('./automod_logs_feature.js');
          await send(g, policy.log, 'Warning threshold reached · member ' + m.id + ' · ' + points + ' points').catch(() => {});
        }
        await col.updateOne({ _id: r._id }, { $set: { status: 'applied' } });
        continue;
      }
      if (m.id === g.ownerId || m.permissions.has(P.Administrator) || !m.manageable) {
        throw new AppError('Target is protected');
      }
      if (d.action === 'timeout' && m.moderatable) {
        await m.timeout(d.seconds * 1000, 'Nexus warning threshold ' + d.points);
      } else if (d.action === 'kick' && m.kickable) {
        await m.kick('Nexus warning threshold ' + d.points);
        removed = true;
      } else if (d.action === 'ban' && m.bannable) {
        if(d.metric==='count'&&d.seconds>0){const job=r._id.toString(),marker='NEXUS TEMP '+job;await q('job.temp_ban.create',[job,g.id,JSON.stringify({user:m.id,marker}),d.seconds/60]);try{await m.ban({reason:marker});}catch(e){await q('job.delete',[job]);throw e;}}else await m.ban({ reason: 'Nexus warning threshold ' + d.points });
        removed = true;
      } else if (d.action === 'role_remove' && await roleSafeForAssignment(g, g.roles.cache.get(d.role))) {
        await m.roles.remove(d.role, 'Nexus warning threshold ' + d.points);
      } else if (d.action === 'role' && await roleSafeForAssignment(g, g.roles.cache.get(d.role))) {
        await m.roles.add(d.role, 'Nexus warning threshold ' + d.points);
      } else {
        throw new AppError('Action is unavailable');
      }
      await col.updateOne({ _id: r._id }, { $set: { status: 'applied' } });
      await audit(g.id, actor, 'warning.threshold', { target: m.id, points, rule: r.rule });
      if(d.metric==='count'){const {recordCase}=await import('./automod_logs_feature.js');await recordCase(g,m.id,g.client.user.id,d.action,'Automatic warning panel: '+d.points+' warnings',{duration:d.seconds||undefined}).catch(()=>{});}
    } catch {
      await col.updateOne({ _id: r._id }, { $set: { status: 'failed' } });
    }
  }
  const ctx = context(g, m.user, null, {
    reason,
    case_id: id,
    'case.id': id,
    points,
    'warns.count': points
  });
  if (c.enabled&&c.dm&&!skipDM) {
    await m.user.send(await renderGuildMessage(c.message, ctx)).catch(() => {});
  }
}

export async function warningEdit(g, id, action, points, actor) {
  const filter = { guild_id: g.id, id, kind: 'warn' },
    col = getDatabase().collection('cases');
  if (action === 'forgive') {
    const r = await col.updateOne(filter, {
      $set: { active: false, forgivenAt: new Date(), forgivenBy: actor }
    });
    if (!r.matchedCount) {
      throw new AppError('Warning not found', 404);
    }
  } else if (action === 'points' && Number.isSafeInteger(points) && points >= 1 && points <= 100) {
    const r = await col.updateOne(filter, {
      $set: { points, editedBy: actor, editedAt: new Date() }
    });
    if (!r.matchedCount) {
      throw new AppError('Warning not found', 404);
    }
  } else {
    throw new AppError('Invalid warning operation');
  }
  await audit(g.id, actor, 'warning.' + action, { id, points });
}

export async function expireWarnings(g) {
  const c = await config(g.id, 'warning_points');
  if (!c.enabled) {
    return;
  }
  await getDatabase()
    .collection('cases')
    .updateMany(
      { guild_id: g.id, kind: 'warn', active: true, expiresAt: { $ne: null, $lte: new Date() } },
      { $set: { active: false, expired: true } }
    );
}
