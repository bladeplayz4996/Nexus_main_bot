import { roleSafe, autoRoleSafe, reservedDashboardRoles, dashboardOnlyRoles } from './permission_guard.js';

const pending = new Map(),
  cache = new Map(), refreshing = new Map();

export async function resources(g, force = false) {
  const hit = cache.get(g.id);
  if (!force && hit && hit.until > Date.now()) {
    return hit.data;
  }
  if(force&&refreshing.has(g.id))return refreshing.get(g.id);
  if(!force&&refreshing.has(g.id))return refreshing.get(g.id);
  if(!force&&pending.has(g.id))return pending.get(g.id);
  if(force&&pending.has(g.id)){await pending.get(g.id).catch(()=>{});return resources(g,true);}
  const run = (async () => {
    // Discord gateway already maintains channels, roles and emojis in cache.
    // Explicit refresh/mutations still fetch authoritative resources.
    if(force)await Promise.all([g.channels.fetch(), g.roles.fetch(), g.emojis.fetch()]);
    const reserved = await reservedDashboardRoles(g.id), dashboardReserved=await dashboardOnlyRoles(g.id);
    const data = {
      channels: g.channels.cache.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
        parentId: c.parentId,
        visible: !!c.permissionsFor(g.members.me)?.has('ViewChannel'),
        sendable: !!c.permissionsFor(g.members.me)?.has('SendMessages')
      })),
      roles: g.roles.cache.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.hexColor,
        position: r.position,
        managed: r.managed,
        assignable: !!roleSafe(g, r) && !reserved.has(r.id),
        autoAssignable: !!autoRoleSafe(g,r) && !reserved.has(r.id),
        securityAssignable: !!autoRoleSafe(g,r) && !dashboardReserved.has(r.id),
        panelAssignable: !!roleSafe(g, r) && r.permissions.bitfield === 0n && !reserved.has(r.id)
      })),
      emojis: g.emojis.cache.map((e) => ({ id: e.id, name: e.name, animated: e.animated }))
    };
    if (cache.size >= 1000) {
      cache.delete(cache.keys().next().value);
    }
    cache.set(g.id, { data, until: Date.now() + 15000 });
    return data;
  })().finally(() => (force?refreshing:pending).delete(g.id));
  (force?refreshing:pending).set(g.id, run);
  return run;
}

export function overview(g) {
  return {
    id: g.id,
    name: g.name,
    icon: g.iconURL(),
    members: g.memberCount,
    boosts: g.premiumSubscriptionCount,
    channels: g.channels.cache.size,
    roles: g.roles.cache.size,
    ping: g.client.ws.ping,
    permissions: g.members.me?.permissions.toArray(),
    intents: g.client.options.intents.toArray()
  };
}
