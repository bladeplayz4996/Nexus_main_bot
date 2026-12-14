import {securityAlert} from './security_alerts.js';
import { config } from '../global_addons/config_service.js';
import { q, audit } from '../global_addons/db.js';
import { context } from '../global_addons/variable_parser.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { recordCase, send } from './automod_logs_feature.js';

const windows = new Map();

export function detect(c, content, history = []) {
  const chars = content.match(/[a-z]/gi) ?? [],
    upper = content.match(/[A-Z]/g) ?? [],
    emojis = content.match(/<a?:\w+:\d+>|\p{Extended_Pictographic}/gu) ?? [];
  const normalized = content.trim().toLowerCase();
  const links = content.match(/https?:\/\/[^\s<>]+/gi) ?? [];
  const domains = c.blockedDomains
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (c.blockLinks && links.length) {
    return 'Web link';
  }
  for (const x of links) {
    try {
      const h = new URL(x).hostname.toLowerCase();
      if (domains.some((d) => h === d || h.endsWith('.' + d))) {
        return 'Blocked domain';
      }
    } catch {}
  }
  if (c.flood && history.length + 1 >= c.flood) {
    return 'Message flood';
  }
  if (
    c.duplicates &&
    normalized &&
    history.filter((x) => x.text === normalized).length + 1 >= c.duplicates
  ) {
    return 'Duplicate messages';
  }
  if (c.caps && chars.length >= 12 && (upper.length / chars.length) * 100 >= c.caps) {
    return 'Excessive capitalization';
  }
  if (c.emoji && emojis.length > c.emoji) {
    return 'Excessive emojis';
  }
  return null;
}

export async function adaptiveProtection(m) {
  const c = await config(m.guildId, 'advanced_guard');
  if (
    !c.enabled ||
    !m.member ||
    m.member.permissions.has('ManageMessages') ||
    c.exemptChannels.includes(m.channelId) ||
    c.exemptRoles.some((r) => m.member.roles.cache.has(r))
  ) {
    return false;
  }
  const key = m.guildId + ':' + m.author.id,
    now = Date.now(),
    history = (windows.get(key) ?? []).filter((x) => x.at > now - c.window * 1000);
  const hit = detect(c, m.content, history);
  history.push({ at: now, text: m.content.trim().toLowerCase().slice(0, 2000) });
  if (windows.size >= 5000) {
    windows.delete(windows.keys().next().value);
  }
  windows.set(key, history.slice(-50));
  if (!hit) {
    return false;
  }
  const removed=c.action!=='alert'&&m.deletable?await m.delete().then(()=>true).catch(()=>false):false;
  let applied=c.action==='alert'?null:removed;
  if(c.action==='timeout')applied=m.member.moderatable?await m.member.timeout(c.timeout*1000,'Nexus: '+hit).then(()=>true).catch(()=>false):false;
  const id = await recordCase(m.guild, m.author.id, m.client.user.id, 'adaptive_guard', hit);
  await securityAlert(m.guild,c.channel,{module:'AutoMod',headline:'Adaptive filter · '+m.author.username,member:m.member,reason:hit,channel:m.channelId,caseId:id,details:{'Requested action':c.action,'Action applied':applied,'Message removed':c.action==='alert'?null:removed,'Member DM':null}});
  return c.action !== 'alert';
}

export async function punishmentPolicy(i, m, kind, reason, id, {skipDM=false}={}) {
  const c = await config(i.guildId, 'mod_policy');
  if (!c.enabled) {
    return;
  }
  if (c.dm&&!skipDM) {
    await m.user
      .send(
        await renderGuildMessage(
          c.notice,
          context(i.guild, m.user, i.channel, {
            reason,
            case_id: id,
            'case.id': id,
            moderator: i.user.username
          })
        )
      )
      .catch(() => {});
  }
  if (c.log) {
    await send(
      i.guild,
      c.log,
      'Case #' + id + ' · ' + kind + ' · ' + m.id + ' · moderator ' + i.user.id
    ).catch(() => {});
  }
  if (
    kind === 'warn' &&
    c.threshold &&
    m.moderatable &&
    !(await config(i.guildId, 'warning_points')).enabled && !(await q('record.list',[i.guildId,'warning_thresholds'])).rows.some(r=>r.data.metric==='count'&&r.data.enabled!==false)
  ) {
    const warnings = (await q('case.warnings', [i.guildId, m.id])).rows;
    if (warnings.length === c.threshold) {
      await m.timeout(c.timeout * 1000, 'Nexus warning escalation');
      await recordCase(
        i.guild,
        m.id,
        i.client.user.id,
        'warning_escalation',
        'Warning threshold ' + c.threshold
      );
    }
  }
}
