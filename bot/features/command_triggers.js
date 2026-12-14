import { ignoredCommand } from '../global_addons/command_restrictions.js';
import { config } from '../global_addons/config_service.js';
import { q } from '../global_addons/db.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { context } from '../global_addons/variable_parser.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { command, string, text } from '../commands/common.js';
import { AppError } from '../global_addons/error_logger.js';

export function triggerAllowed(rule, channelId, roles) {
  return rule.enabled !== false && (!rule.channel || rule.channel === channelId) &&
    (!rule.requiredRoles?.length || rule.requiredRoles.some(id => roles.has(id))) &&
    !rule.ignoredRoles?.some(id => roles.has(id));
}
async function runTrigger(g, u, member, channel, name, args) {
  if (!(await config(g.id, 'command_triggers')).enabled) return null;
  const row = (await q('record.find_name', [g.id, 'command_triggers', name.toLowerCase()])).rows[0];
  if (!row || !triggerAllowed(row.data, channel.id, member.roles.cache)) return null;
  if (!(await cooldown(g.id, 'trigger:' + row.id, u.id, row.data.cooldown))) throw new AppError('This trigger is on cooldown');
  return renderGuildMessage(row.data.message, context(g, u, channel, { 'command.name': row.data.name, trigger: row.data.name, args }));
}
export async function prefixTrigger(m) {
  const s = await config(m.guildId, 'settings');
  if (ignoredCommand(s,m.member,m.channelId) || !s.prefixEnabled || !m.content.startsWith(s.prefix)) return;
  const [name, ...args] = m.content.slice(s.prefix.length).trim().split(/\s+/);
  if (!name || ['ping','help','serverinfo'].includes(name.toLowerCase())) return;
  const payload = await runTrigger(m.guild, m.author, m.member, m.channel, name, args.join(' '));
  if (payload) await m.reply(payload);
}
export const triggerCommand = command('trigger', 'Run a server-defined command trigger with optional arguments', [
  string('name', 'Trigger name'), string('args', 'Optional arguments', false)
], async i => {
  const payload = await runTrigger(i.guild, i.user, i.member, i.channel, text(i,'name'), text(i,'args') ?? '');
  if (!payload) throw new AppError('Trigger unavailable in this channel or for your roles', 403);
  await i.editReply(payload);
}, 0n, 'command_triggers');
