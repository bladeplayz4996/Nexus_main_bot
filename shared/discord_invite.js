// One browser-safe permission preset for both Discord installation flows.
// Values are Discord's permission bit positions. Regression tests compare them
// against the installed discord.js PermissionFlagsBits.
export const invitePermissionBits = Object.freeze({
  KickMembers: 1,
  BanMembers: 2,
  ManageChannels: 4,
  ManageGuild: 5,
  AddReactions: 6,
  ViewAuditLog: 7,
  ViewChannel: 10,
  SendMessages: 11,
  ManageMessages: 13,
  EmbedLinks: 14,
  AttachFiles: 15,
  ReadMessageHistory: 16,
  UseExternalEmojis: 18,
  Connect: 20,
  MoveMembers: 24,
  ChangeNickname: 26,
  ManageNicknames: 27,
  ManageRoles: 28,
  ManageWebhooks: 29,
  UseApplicationCommands: 31,
  UseExternalStickers: 37,
  SendMessagesInThreads: 38,
  ModerateMembers: 40
});

export const DEFAULT_INVITE_PERMISSIONS = Object.values(invitePermissionBits)
  .reduce((mask, bit) => mask | (1n << BigInt(bit)), 0n)
  .toString();

export function resolveInvitePermissions(value) {
  // 3072 was shipped as the old default, not the management preset.
  // Migrate that exact legacy value even if copied into an existing .env.
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value)) {
    return DEFAULT_INVITE_PERMISSIONS;
  }
  const mask = BigInt(value);
  if (mask === 3072n || mask > (1n << 64n) - 1n) {
    return DEFAULT_INVITE_PERMISSIONS;
  }
  return mask.toString();
}

const snowflake = (value) => typeof value === 'string' && /^\d{17,22}$/.test(value);

export function makeBotInvite(clientId, { guildId, permissions } = {}) {
  if (!snowflake(clientId) || (guildId != null && !snowflake(guildId))) {
    return null;
  }
  const params = new URLSearchParams({
    client_id: clientId,
    scope: 'bot applications.commands',
    integration_type: '0',
    permissions: resolveInvitePermissions(permissions)
  });
  if (guildId != null) {
    params.set('guild_id', guildId);
    params.set('disable_guild_select', 'true');
  }
  return 'https://discord.com/oauth2/authorize?' + params;
}
