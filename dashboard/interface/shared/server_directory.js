import { makeBotInvite } from '../../../shared/discord_invite.js';

// Maintain the server-side authorization policy; inviting is not the same as managing.
export function serverGroups(guilds, query = '') {
  const normalized = query.trim().toLowerCase();
  const sorted = guilds
    .filter((g) => g.name.toLowerCase().includes(normalized))
    .sort(
      (a, b) =>
        Number(b.manageable) - Number(a.manageable) ||
        Number(b.inviteable) - Number(a.inviteable) ||
        Number(b.installed) - Number(a.installed) ||
        a.name.localeCompare(b.name),
    );
  return {
    available: sorted.filter((g) => g.manageable || g.inviteable),
    restricted: sorted.filter((g) => !g.manageable && !g.inviteable),
  };
}

export function guildInvite(clientId, guildId, permissions) {
  if (!guildId) return null;
  return makeBotInvite(clientId, { guildId, permissions });
}
