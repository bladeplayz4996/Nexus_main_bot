import { PermissionFlagsBits as P } from 'discord.js';
export function ignoredCommand(settings, member, channelId) {
  return Boolean(member && !member.permissions?.has(P.Administrator) && ((settings.ignoredUsers ?? '').split(',').map(x => x.trim()).includes(member.id) || (settings.ignoredChannels ?? []).includes(channelId) || (settings.ignoredRoles ?? []).some(r => member.roles.cache.has(r))));
}
