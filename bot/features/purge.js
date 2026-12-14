import { AppError } from '../global_addons/error_logger.js';
import { PermissionFlagsBits as P } from 'discord.js';
export function purgeMatches(message, { userId, kind = 'all' } = {}, now = Date.now()) {
  return !message.pinned && !message.system && now - message.createdTimestamp < 14 * 86400000 &&
    (!userId || message.author?.id === userId) &&
    (kind === 'all' || (kind === 'bot' ? Boolean(message.author?.bot || message.webhookId) : Boolean(message.author && !message.author.bot && !message.webhookId)));
}
export async function purgeMessages(i, filter, count = 100) {
  if (!i.memberPermissions?.has(P.ManageMessages) || !i.channel.permissionsFor(i.guild.members.me)?.has(P.ManageMessages | P.ReadMessageHistory)) throw new AppError('Manage Messages and Read Message History required', 403);
  const selected = [];
  let before;
  for (let page = 0; page < (filter.userId || filter.kind !== 'all' ? 5 : 1) && selected.length < count; page++) {
    const messages = await i.channel.messages.fetch({ limit: filter.userId || filter.kind !== 'all' ? 100 : count, ...(before ? { before } : {}) });
    if (!messages.size) break;
    for (const m of messages.values()) if (purgeMatches(m, filter) && selected.length < count) selected.push(m);
    before = messages.last()?.id;
    if (!before || messages.size < 100) break;
  }
  if (!selected.length) return 0;
  const result = await i.channel.bulkDelete(selected, true);
  return result.size;
}
