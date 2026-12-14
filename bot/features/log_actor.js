import { AuditLogEvent as A, PermissionFlagsBits as P } from 'discord.js';

// Only correlate an executor when the event kind AND target match a recent,
// unambiguous audit entry. Gateway events alone often identify only a subject.
const audits = {
  guild_description_update:A.GuildUpdate,guild_features_update:A.GuildUpdate,guild_vanity_update:A.GuildUpdate,guild_banner_update:A.GuildUpdate,guild_icon_update:A.GuildUpdate,
  role_create:A.RoleCreate, role_delete:A.RoleDelete, role_update:A.RoleUpdate,
  role_permissions_update:A.RoleUpdate, channel_create:A.ChannelCreate, channel_delete:A.ChannelDelete,
  channel_update:A.ChannelUpdate, thread_create:A.ThreadCreate, thread_delete:A.ThreadDelete,
  thread_update:A.ThreadUpdate, guild_update:A.GuildUpdate, emoji_create:A.EmojiCreate,
  emoji_delete:A.EmojiDelete, emoji_update:A.EmojiUpdate, sticker_create:A.StickerCreate,
  sticker_delete:A.StickerDelete, sticker_update:A.StickerUpdate,
  scheduled_event_create:A.GuildScheduledEventCreate, scheduled_event_delete:A.GuildScheduledEventDelete,
  scheduled_event_update:A.GuildScheduledEventUpdate, member_ban:A.MemberBanAdd,
  member_unban:A.MemberBanRemove, member_timeout:A.MemberUpdate, member_timeout_remove:A.MemberUpdate,
  stage_create:A.StageInstanceCreate,stage_update:A.StageInstanceUpdate,stage_delete:A.StageInstanceDelete,
  automod_rule_create:A.AutoModerationRuleCreate,automod_rule_update:A.AutoModerationRuleUpdate,automod_rule_delete:A.AutoModerationRuleDelete,
  nickname_update:A.MemberUpdate, member_role_add:A.MemberRoleUpdate, member_role_remove:A.MemberRoleUpdate
};
const selfEvents = new Set(['message_create','message_edit','member_boost_start','member_boost_end','reaction_add','reaction_remove','voice_join','voice_leave','voice_stream','voice_video','member_avatar_update','member_username_update','member_account_avatar_update','member_banner_update','scheduled_event_subscribe','scheduled_event_unsubscribe']);
const recent = new Map();
const auditKind=event=>audits[event]??(
 event.startsWith('guild_')?A.GuildUpdate:event.startsWith('channel_')?A.ChannelUpdate:event.startsWith('role_')?A.RoleUpdate:event.startsWith('thread_')?A.ThreadUpdate:event.startsWith('emoji_')?A.EmojiUpdate:event.startsWith('sticker_')?A.StickerUpdate:event.startsWith('scheduled_event_')?A.GuildScheduledEventUpdate:event.startsWith('automod_rule_')?A.AutoModerationRuleUpdate:event.startsWith('stage_')?A.StageInstanceUpdate:event.startsWith('soundboard_')?A.SoundboardSoundUpdate:undefined);

export function findAuditActor(entries, target, now = Date.now()) {
  const matches = [...entries].filter(e => e.targetId === target && e.executorId && Math.abs(now-e.createdTimestamp) <= 5000);
  return matches.length === 1 ? matches[0] : null;
}
async function auditEntries(g, type) {
  const key = g.id + ':' + type;
  const cached = recent.get(key);
  if (cached && cached.until > Date.now()) return cached.promise;
  if (recent.size > 300) recent.delete(recent.keys().next().value);
  const promise = g.fetchAuditLogs({ type, limit: 6 }).then(r=>[...r.entries.values()]).catch(()=>[]);
  recent.set(key, {until:Date.now()+1500,promise});
  return promise;
}
export async function enrichLogActor(g,event,userId,details) {
  const user = id => id ? g.members?.cache?.get(id)?.user ?? g.client?.users?.cache?.get(id) : null;
  const subject = user(userId);
  let actorId = details.actorId;
  let actor = details.actor;
  let auditReason=details.auditReason;
  if (!actorId && event.startsWith('dashboard_')) actorId = userId;
  if (!actorId && selfEvents.has(event)&&details.actorHint!=='nickname') actorId = userId;
  const kind=details.actorHint==='nickname'?A.MemberUpdate:auditKind(event);
  if (!actorId && kind !== undefined && g.members?.me?.permissions?.has(P.ViewAuditLog) && typeof g.fetchAuditLogs === 'function') {
    const target = event.startsWith('member_') || event === 'nickname_update' ? userId : details.id;
    if (target) {
      const entries=await auditEntries(g,kind);
      const matched = findAuditActor(details.actorHint==='nickname'?entries.filter(e=>e.changes?.some(c=>c.key==='nick')):entries, String(target));
      if (matched) { actorId = matched.executorId; actor = matched.executor; auditReason=matched.reason; }
    }
  }
  if(!actorId&&event==='member_leave'&&g.members?.me?.permissions?.has(P.ViewAuditLog)&&typeof g.fetchAuditLogs==='function'){
    const [kicks,bans]=await Promise.all([auditEntries(g,A.MemberKick),auditEntries(g,A.MemberBanAdd)]);
    const matched=findAuditActor([...kicks,...bans],String(userId));
    if(matched){
      actorId=matched.executorId;actor=matched.executor;auditReason=matched.reason;
      details={...details,fields:{...details.fields,Departure:matched.action===A.MemberBanAdd?'Banned':'Kicked'}};
    }
  }
  if(!actorId&&event==='channel_permissions_update'&&g.members?.me?.permissions?.has(P.ViewAuditLog)&&typeof g.fetchAuditLogs==='function'){
    const lists=await Promise.all([A.ChannelOverwriteCreate,A.ChannelOverwriteUpdate,A.ChannelOverwriteDelete].map(k=>auditEntries(g,k)));
    const match=findAuditActor(lists.flat(),String(details.id));if(match){actorId=match.executorId;actor=match.executor;}
  }
  if(!actorId&&event==='message_delete'&&userId&&details.sourceChannelId&&g.members?.me?.permissions?.has(P.ViewAuditLog)&&typeof g.fetchAuditLogs==='function'){
    const matches=(await auditEntries(g,A.MessageDelete)).filter(e=>(e.extra?.channel?.id??e.extra?.channelId)===details.sourceChannelId&&Number(e.extra?.count)===1);
    const match=findAuditActor(matches,String(userId));
    if(match){actorId=match.executorId;actor=match.executor;auditReason=match.reason;details={...details,actorInferred:true};}
  }
  actor ??= user(actorId);
  return {
    ...details, actorId, auditReason,
    actorUsername:actor?.username,
    actorName: details.actorName ?? actor?.globalName ?? actor?.username ?? (actorId === userId ? details.memberName : undefined),
    actorAvatar: details.actorAvatar ?? actor?.displayAvatarURL?.() ?? (actorId === userId ? details.avatar : undefined),
    memberName: details.memberName ?? subject?.globalName ?? subject?.username,
    avatar: details.avatar ?? subject?.displayAvatarURL?.()
  };
}
