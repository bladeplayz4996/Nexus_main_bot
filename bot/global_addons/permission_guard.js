import {migrateLegacyAdmission} from '../../shared/security_settings.js';
import { getDatabase } from './db.js';
import { PermissionFlagsBits as P } from 'discord.js';
import { AppError } from './error_logger.js';

export async function liveMember(client, guildId, userId) {
  if (!client.isReady()) {
    throw new AppError('Discord gateway unavailable', 503);
  }
  const g = client.guilds.cache.get(guildId);
  if (!g?.available) {
    throw new AppError('Server unavailable', 404);
  }
  let m;
  try {
    m = await g.members.fetch({ user: userId, force: true });
  } catch {
    throw new AppError('Membership could not be verified', 403);
  }
  if (!m || m.id !== userId) {
    throw new AppError('Membership could not be verified', 403);
  }
  return { guild: g, member: m };
}

export async function authorize(client, guildId, userId) {
  const { guild: g, member: m } = await liveMember(client, guildId, userId);
  if (g.ownerId !== userId && !m.permissions.has(P.Administrator)) {
    throw new AppError('Administrator or owner required', 403);
  }
  return { guild: g, member: m };
}

// Never infer ownership from Administrator or a dashboard role.
export function assertOwner(guild, actor) {
  if (!actor || actor !== guild.ownerId) throw new AppError('Only the server owner may access this feature', 403);
}

export function guardTarget(i, m) {
  if (!m || m.id === i.guild.ownerId || m.id === i.client.user.id || m.id === i.user.id) {
    throw new AppError('Protected target');
  }
  if (
    i.guild.ownerId !== i.user.id &&
    i.member.roles.highest.comparePositionTo(m.roles.highest) <= 0
  ) {
    throw new AppError('Target exceeds your role hierarchy', 403);
  }
}

export function autoRoleSafe(g,r) {
  const elevated = Object.entries(P).filter(([key])=>/^(Manage|Moderate|Kick|Ban|Mute|Deafen|Move|Administrator|ViewAuditLog|ViewGuildInsights|MentionEveryone)/.test(key)).reduce((bits,[,v])=>bits|v,0n);
  return !!roleSafe(g,r) && !r.permissions.any(elevated) && ![...g.channels.cache.values()].some(ch=>((ch.permissionOverwrites?.cache.get(r.id)?.allow.bitfield??0n)&elevated)!==0n);
}
export function roleSafe(g, r) {
  return (
    r &&
    !r.managed &&
    r.id !== g.id &&
    g.members.me.roles.highest.comparePositionTo(r) > 0 &&
    !r.permissions.any(
      P.Administrator |
        P.ManageGuild |
        P.ManageRoles |
        P.ManageChannels |
        P.BanMembers |
        P.KickMembers |
        P.ModerateMembers |
        P.ManageWebhooks |
        P.ManageMessages |
        P.ManageNicknames |
        P.ManageEvents |
        P.ManageThreads |
        P.MentionEveryone |
        P.MoveMembers |
        P.MuteMembers |
        P.DeafenMembers
    )
  );
}

// Dashboard roles must be assigned by trusted staff in Discord, never by the
// bot's public role automation. Fetch the current policy, not a stale cache.
export async function dashboardOnlyRoles(guildId) {
  const policy = await getDatabase().collection('dashboard_access').findOne({ guild_id: guildId }, { projection: { rules: 1 } });
  return new Set((policy?.rules ?? []).map(rule => rule.roleId));
}

// Admission-owned roles cannot be handed out by public role panels, commands or
// delayed legacy jobs. Security's own pipeline explicitly checks the narrower list.
export async function reservedDashboardRoles(guildId) {
  const reserved=await dashboardOnlyRoles(guildId);
  const col=getDatabase().collection('configurations');
  const row=await col.findOne({guild_id:guildId,module:'security_general'});
  if(row){const x=row.value??{};for(const id of [x.mainUserRole,x.mainBotRole,x.quarantineRole,...(x.joinRoles??[]),...(x.botJoinRoles??[])].filter(Boolean))reserved.add(id);}
  else{
    const [v,a,n,r]=await Promise.all(['verification','auto_roles','anti_nuke','anti_raid'].map(module=>col.findOne({guild_id:guildId,module})));
    const x=migrateLegacyAdmission({verification:v?.value,auto_roles:a?.value,anti_nuke:n?.value,anti_raid:r?.value}).general;
    for(const id of [x.mainUserRole,x.mainBotRole,x.quarantineRole,...x.joinRoles,...x.botJoinRoles].filter(Boolean))reserved.add(id);
  }
  return reserved;
}
export async function securityRoleSafe(g,r){return autoRoleSafe(g,r)&&!(await dashboardOnlyRoles(g.id)).has(r.id)}
export async function roleSafeForAssignment(g, r) {
  return roleSafe(g, r) && !(await reservedDashboardRoles(g.id)).has(r.id);
}

export async function assertUnreservedRoles(g, ids) {
  const reserved = await reservedDashboardRoles(g.id);
  if (ids.some(id => reserved.has(id))) throw new AppError('A dashboard access role cannot be assigned or removed through bot automation', 403);
}
