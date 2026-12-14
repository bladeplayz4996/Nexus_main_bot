import { config } from '../global_addons/config_service.js';
import { getDatabase } from '../global_addons/db.js';
import { roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { context } from '../global_addons/variable_parser.js';
import { cardFile, sendMemberMessage } from './messaging_events_feature.js';

export function displaysServerTag(user, guildId) {
  const identity = user?.primaryGuild;
  return identity?.identityEnabled === true && identity.identityGuildId === guildId && Boolean(identity.tag);
}

const active = new Set();
const checked = new Map();
const lastFetch=new Map();
export async function syncServerTag(member, force = true, updatedUser = null) {
  if (!member || member.user.bot || !member.guild.available) return 'unavailable';
  const g = member.guild, id = member.id, key = g.id + ':' + id;
  if (active.has(key) || (!force && (checked.get(key) ?? 0) > Date.now())) return 'busy';
  if (checked.size >= 10000) checked.delete(checked.keys().next().value);
  checked.set(key, Date.now() + 60000);
  active.add(key);
  try {
    const c = await config(g.id, 'server_tag');
    if (!c.enabled) return 'disabled';
    const col = getDatabase().collection('records');
    const filter = { guild_id: g.id, kind: 'server_tag_entitlement', id };
    const old = await col.findOne(filter);
    let user=updatedUser??member.user;
    // Refresh only known reward holders, and only periodically. Missing identity
    // metadata is not evidence that a member removed their tag.
    if(!updatedUser&&(force||old&&Date.now()-(lastFetch.get(key)??0)>300000)){
      const fetched=await g.client.users.fetch(id,{force:true}).catch(()=>null);
      if(fetched){user=fetched;if(lastFetch.size>=10000)lastFetch.delete(lastFetch.keys().next().value);lastFetch.set(key,Date.now());}
    }
    if(user.primaryGuild===undefined)return 'unavailable';
    const tagged = displaysServerTag(user, g.id);
    // Never remove a manually assigned role; only remove recorded grants.
    if (old && (!tagged || old.data.role !== c.role)) {
      const previous = g.roles.cache.get(old.data.role);
      if (member.roles.cache.has(old.data.role) && await roleSafeForAssignment(g, previous)) await member.roles.remove(previous, 'NEXUS server tag removed');
      else if (member.roles.cache.has(old.data.role)) return 'unmanageable';
      await col.deleteOne(filter);
    }
    const role = g.roles.cache.get(c.role);
    if (!tagged) return 'inactive';
    if (member.roles.cache.has(c.role)) return 'active';
    if (!await roleSafeForAssignment(g, role)) return 'unmanageable';
    await member.roles.add(role, 'NEXUS server tag reward');
    try {
      await col.updateOne(filter, { $set: { data: { role: c.role }, actor: g.client.user.id, created_at: new Date() } }, { upsert: true });
    } catch (error) {
      // Do not leave an untracked reward after a failed database write.
      await member.roles.remove(role, 'NEXUS reward persistence failed').catch(() => {});
      throw error;
    }
    if (c.sendAnnouncement !== false && c.channel) {
      const ch = await g.channels.fetch(c.channel).catch(() => null);
      if (ch?.isSendable()) {
        const extra = { 'server.tag': user.primaryGuild.tag };
        const card = c.image ? await cardFile(g, member.user, c, extra) : null;
        await sendMemberMessage(ch, c.message, context(g, member.user, ch, extra), card, c.imagePlacement);
      }
    }
    return 'granted';
  } finally {
    active.delete(key);
  }
}

import { command, reply } from '../commands/common.js';
export const serverTagCommand = command('servertag', 'Refresh your server tag reward using your current Discord profile', [], async i => {
  await i.client.users.fetch(i.user.id, {force:true});
  const member = await i.guild.members.fetch({user:i.user.id,force:true});
  const status = await syncServerTag(member);
  await reply(i, ({
    active:'Your server tag reward role is already active.', granted:'Your server tag reward role has been assigned.',
    inactive:'You are not displaying this server’s tag. Enable it in your Discord profile and try again.',
    unmanageable:'The configured reward role cannot be managed safely. Contact a server administrator.',
    disabled:'Server tag rewards are disabled.', busy:'A synchronization is already in progress. Please try again shortly.'
  })[status] ?? 'Server tag information is unavailable. Please try again.');
}, 0n, 'server_tag');

const offsets = new Map();
export async function reconcileServerTags(g) {
  if (!g.available || !(await config(g.id, 'server_tag')).enabled) return;
  const list = [...g.members.cache.values()];
  if (!list.length) return;
  const start = (offsets.get(g.id) ?? 0) % list.length;
  for (let i=0; i<Math.min(25,list.length); i++) {
    await syncServerTag(list[(start+i)%list.length],false).catch(()=>{});
  }
  if (offsets.size >= 5000) offsets.delete(offsets.keys().next().value);
  offsets.set(g.id,(start+25)%list.length);
}
