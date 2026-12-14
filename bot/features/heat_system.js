import {securityAlert} from './security_alerts.js';
import { config } from '../global_addons/config_service.js';
import { getDatabase, sqlTx, q } from '../global_addons/db.js';
import { matches } from './legendary_automation.js';
import { warningPlan, insertWarningCase } from './moderation_plus.js';
import { publishCase, send } from './automod_logs_feature.js';

const windows = new Map();
const day = 86400000;

export function cooledHeat(value, updatedAt, decay, now = Date.now()) {
  return Math.max(
    0,
    Number(value || 0) - (Math.max(0, now - new Date(updatedAt).getTime()) / 60000) * decay,
  );
}
export function heatOutcome(current, gain, threshold) {
  const total = current + gain;
  // At most one warning per violating message. Consume one threshold;
  // clamp excess to prevent giant events creating an avalanche of warnings.
  return {
    crossed: total >= threshold,
    heat: total >= threshold ? Math.min(threshold - 1, total - threshold) : total,
  };
}
export function heatFactors(m, basic, advanced, heat, history, custom = []) {
  const content = String(m.content ?? ''),
    normalized = content.trim().toLowerCase();
  const hits = [];
  const add = (kind, weight, condition) => {
    if (weight && condition) hits.push({ kind, weight });
  };
  if (basic.enabled) {
    add('Message length', heat.lengthHeat, content.length > basic.maxLength);
    add(
      'Mass mentions',
      heat.mentionsHeat,
      m.mentions.users.size + m.mentions.roles.size + (m.mentions.everyone ? 1 : 0) >
        basic.maxMentions,
    );
    add(
      'Invite advertisement',
      heat.inviteHeat,
      basic.blockInvites && /(?:discord\.gg|discord(?:app)?\.com\/invite)\//i.test(content),
    );
    add(
      'Blocked word',
      heat.blacklistHeat,
      basic.blacklist
        .split(',')
        .some((x) => x.trim() && normalized.includes(x.trim().toLowerCase())),
    );
  }
  if (
    advanced.enabled &&
    !advanced.exemptChannels.includes(m.channelId) &&
    !advanced.exemptRoles.some((r) => m.member.roles.cache.has(r))
  ) {
    const links = content.match(/https?:\/\/[^\s<>]+/gi) ?? [];
    const domains = advanced.blockedDomains
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const blocked = links.some((link) => {
      try {
        const host = new URL(link).hostname.toLowerCase();
        return domains.some((d) => host === d || host.endsWith('.' + d));
      } catch {
        return false;
      }
    });
    add('Blocked link', heat.linkHeat, (advanced.blockLinks && links.length) || blocked);
    add('Flood', heat.floodHeat, advanced.flood && history.length + 1 >= advanced.flood);
    add(
      'Duplicate message',
      heat.duplicateHeat,
      advanced.duplicates &&
        normalized &&
        history.filter((x) => x.text === normalized).length + 1 >= advanced.duplicates,
    );
    const chars = content.match(/[a-z]/gi) ?? [],
      upper = content.match(/[A-Z]/g) ?? [];
    add(
      'Capitalization',
      heat.capsHeat,
      advanced.caps && chars.length >= 12 && (upper.length / chars.length) * 100 >= advanced.caps,
    );
    add(
      'Emoji spam',
      heat.emojiHeat,
      advanced.emoji &&
        (content.match(/<a?:\w+:\d+>|\p{Extended_Pictographic}/gu) ?? []).length > advanced.emoji,
    );
  }
  for (const d of custom) {
    if (
      (!d.channel || d.channel === m.channelId) &&
      !d.exemptRoles.some((r) => m.member.roles.cache.has(r)) &&
      matches(d, content)
    ) {
      add('Custom: ' + d.name.slice(0, 80), heat.customHeat, true);
    }
  }
  return hits;
}

export async function reserveHeat(g, userId, actor, messageId, c, factors, now = new Date()) {
  const gain = factors.reduce((sum, hit) => sum + hit.weight, 0);
  if (!gain) return null;
  const reason =
    'Heat threshold: ' +
    factors
      .map((x) => x.kind)
      .join(', ')
      .slice(0, 1000);
  const plan = c.skipWarning ? null : await warningPlan(g, reason, { points: c.points });
  const reserve = () =>
    sqlTx(async (db, session) => {
      const events = db.collection('heat_events'),
        accounts = db.collection('heat_accounts');
      const filter = { guild_id: g.id, user_id: userId };
      if (await events.findOne({ guild_id: g.id, message_id: messageId }, { session })) return null;
      const prior = await accounts.findOne(filter, { session });
      const before = prior ? cooledHeat(prior.heat, prior.updatedAt, c.decay, +now) : 0;
      const result = heatOutcome(before, gain, c.threshold);
      if(c.nextEngine&&result.crossed)result.heat=c.reset?0:Math.min(c.threshold,before+gain);
      const warning = result.crossed && !c.skipWarning
        ? await insertWarningCase(db, session, g, userId, actor, plan)
        : null;
      await accounts.updateOne(
        filter,
        { $set: { heat: result.heat, updatedAt: now, expires: new Date(+now + 30 * day) } },
        { session, upsert: true },
      );
      await events.insertOne(
        {
          guild_id: g.id,
          user_id: userId,
          message_id: messageId,
          gain,
          before,
          heat: result.heat,
          factors,
          caseId: warning?.id ?? null,
          createdAt: now,
          expires: new Date(+now + 30 * day),
        },
        { session },
      );
      return { ...result, before, gain, warning };
    });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await reserve();
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error;
    }
  }
}

export async function heatMessage(m, c) {
  if (
    !m.member ||
    m.member.permissions.has('ManageMessages') ||
    m.member.permissions.has('Administrator') ||
    m.author.id === m.guild.ownerId ||
    c.exemptChannels.includes(m.channelId) ||
    c.exemptRoles.some((r) => m.member.roles.cache.has(r))
  )
    return false;
  const policy = await config(m.guildId, 'moderation_plus');
  if (
    policy.enabled &&
    (policy.ignoredChannels.includes(m.channelId) ||
      policy.immuneUsers.split(/[ ,\n]+/).includes(m.author.id) ||
      policy.immuneRoles.some((r) => m.member.roles.cache.has(r)))
  )
    return false;
  const [basic, advanced, custom] = await Promise.all([
    config(m.guildId, 'automod'),
    config(m.guildId, 'advanced_guard'),
    config(m.guildId, 'custom_guard'),
  ]);
  const key = m.guildId + ':' + m.author.id,
    now = Date.now();
  const history = (windows.get(key) ?? []).filter((x) => x.at > now - advanced.window * 1000);
  const rules = custom.enabled
    ? (await q('record.list', [m.guildId, 'guard_rules'])).rows.map((r) => r.data)
    : [];
  const factors = heatFactors(m, basic, advanced, c, history, rules);
  history.push({ at: now, text: m.content.trim().toLowerCase().slice(0, 2000) });
  if (windows.size >= 5000) windows.delete(windows.keys().next().value);
  windows.set(key, history.slice(-50));
  if (!factors.length) return false;
  const result = await reserveHeat(m.guild, m.author.id, m.client.user.id, m.id, c, factors);
  if (!result) return true;
  const removed=c.deleteMessage&&m.deletable?await m.delete().then(()=>true).catch(()=>false):false;
  if (result.warning) await publishCase(m.guild, result.warning).catch(() => {});
  await securityAlert(m.guild,c.channel,{module:'AutoMod',headline:'Heat incident · '+m.author.username,member:m.member,reason:'Configured heat filters triggered',channel:m.channelId,heat:'+'+result.gain+'% • '+result.heat.toFixed(1)+'% remaining',
    evidence:factors.map(x=>x.kind+' +'+x.weight+'%'),details:{'Message removed':c.deleteMessage?removed:null,'Warning created':result.warning?true:null,'Member DM':null},caseId:result.warning?.id});
  return true;
}

export async function heatStatus(guildId) {
  const next=await config(guildId,'automod_next');
  const c = next.configured?{...next,decay:next.decay*60}:await config(guildId, 'heat_system');
  const db = getDatabase();
  const accounts = await db
    .collection('heat_accounts')
    .find({ guild_id: guildId })
    .sort({ updatedAt: -1 })
    .limit(100)
    .toArray();
  return {
    threshold: c.threshold,
    items: accounts.map((a) => ({
      member: a.user_id,
      heat: Number(cooledHeat(a.heat, a.updatedAt, c.decay).toFixed(1)),
      updatedAt: a.updatedAt,
    })),
    events: await db
      .collection('heat_events')
      .find({ guild_id: guildId }, { projection: { _id: 0, expires: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray(),
  };
}
