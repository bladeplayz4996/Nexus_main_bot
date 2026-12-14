import { PermissionFlagsBits as P } from 'discord.js';
import { liveMember, assertOwner, reservedDashboardRoles, dashboardOnlyRoles } from './permission_guard.js';
import { getDatabase, sqlTx } from './db.js';
import { createOps } from './db_operations.js';
import { AppError } from './error_logger.js';
import { managerScopes, grantableScopes, canAccess, ownerOnly } from '../../shared/dashboard_access.js';

const normalizeScopes=values=>[...new Set((values??[]).map(x=>x==='Earning, Risk & Cooldowns'?'Earning & Streaks':x).filter(x=>grantableScopes.includes(x)))];
const normalizeRules=rules=>(rules??[]).map(r=>({...r,allow:normalizeScopes(r.allow),deny:normalizeScopes(r.deny)}));
export const threeManagerPermissions = P.ManageGuild | P.ManageRoles | P.ManageChannels;
export function evaluateAccess(guild, member, rules = []) {
  const owner = guild.ownerId === member.id;
  const admin = owner || member.permissions.has(P.Administrator);
  if (admin) return { owner, admin: true, admitted: true, level: owner ? 'owner' : 'administrator', scopes: [...grantableScopes] };
  const manager = member.permissions.has(threeManagerPermissions);
  const roles = member.roles?.cache;
  const ownRules = normalizeRules(rules).filter(r => r.roleId !== guild.id && roles?.has(r.roleId));
  const allow = new Set(manager ? managerScopes : []);
  for (const r of ownRules) for (const scope of r.allow ?? []) if (grantableScopes.includes(scope)) allow.add(scope);
  for (const r of ownRules) for (const scope of r.deny ?? []) allow.delete(scope);
  const admitted = manager || allow.size > 0;
  return { owner: false, admin: false, admitted, level: manager ? 'manager' : admitted ? 'delegated' : 'none', scopes: [...allow].sort() };
}
export async function readDashboardAccess(id) {
  const row = await getDatabase().collection('dashboard_access').findOne({ guild_id: id });
  return { revision: row?.revision ?? 0, rules: normalizeRules(row?.rules) };
}
export async function authorizeDashboard(client, guildId, userId) {
  const { guild, member } = await liveMember(client, guildId, userId);
  // A native admin or actual owner is not affected by delegated role policy.
  const native = evaluateAccess(guild,member,[]);
  const access = native.admin?native:evaluateAccess(guild,member,(await readDashboardAccess(guild.id)).rules);
  // Permit grants are individual and re-evaluated on every protected request.
  const permits=await getDatabase().collection('configurations').findOne({guild_id:guild.id,module:'security_permits'});
  const ids=String(permits?.value?.trustedUsers??'').split(',').map(x=>x.trim());
  access.security=access.owner||(!member.user?.bot&&member.permissions.has(P.ManageRoles)&&ids.includes(member.id));
  if(access.security){access.admitted=true;if(!access.admin&&!access.scopes.length)access.level='security permit';}
  if (!access.admitted) throw new AppError('Dashboard access requires Administrator, all three management permissions, or an assigned dashboard role', 403);
  return { guild, member, access };
}
export function assertScope(access, scope) {
  if (ownerOnly.has(scope) && access?.owner !== true) throw new AppError('Only the server owner may access this module', 403);
  if (!scope || !canAccess(access, scope)) throw new AppError('Your dashboard role does not have access to this module', 403);
}
export function validateAccessRules(g, input) {
  if (!Array.isArray(input) || input.length > 50) throw new AppError('Select up to 50 dashboard roles');
  const seen = new Set();
  return input.map(row => {
    if (!row || Object.keys(row).some(k => !['roleId', 'allow', 'deny'].includes(k)) ||
      typeof row.roleId !== 'string' || !/^\d{17,22}$/.test(row.roleId) || seen.has(row.roleId)) throw new AppError('Invalid or duplicate dashboard role');
    seen.add(row.roleId);
    const role = g.roles.cache.get(row.roleId);
    if (!role || role.id === g.id || role.managed || role.permissions.has(P.Administrator)) throw new AppError('Select an existing non-administrator, unmanaged role (not @everyone)');
    for (const values of [row.allow, row.deny]) {
      if (!Array.isArray(values) || new Set(values).size !== values.length || values.some(x => !grantableScopes.includes(x))) throw new AppError('Invalid or protected dashboard permission');
    }
    if (row.allow.some(x => row.deny.includes(x))) throw new AppError('A module cannot be both allowed and denied on one role');
    return { roleId: row.roleId, allow: [...row.allow], deny: [...row.deny] };
  });
}
export async function saveDashboardAccess(g, actor, input, revision) {
  assertOwner(g, actor);
  if (!Number.isSafeInteger(revision) || revision < 0) throw new AppError('Invalid revision');
  const rules = validateAccessRules(g, input);
  const [reserved,existing]=await Promise.all([reservedDashboardRoles(g.id),dashboardOnlyRoles(g.id)]);
  if(rules.some(r=>reserved.has(r.roleId)&&!existing.has(r.roleId)))throw new AppError('Admission roles cannot grant dashboard access',403);
  return sqlTx(async (db, session) => {
    const col = db.collection('dashboard_access');
    const old = await col.findOne({ guild_id: g.id }, { session });
    if ((old?.revision ?? 0) !== revision) throw new AppError('Access settings changed; reload before saving', 409);
    const next = revision + 1;
    await col.updateOne({ guild_id: g.id }, { $set: { rules, revision: next, actor, updated_at: new Date() } }, { upsert: true, session });
    await createOps(db, session)['audit.create']([g.id, actor, 'dashboard.access.save', { revision: next, roleIds: rules.map(r => r.roleId) }]);
    return { rules, revision: next };
  });
}
