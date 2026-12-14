import { Events, AuditLogEvent, GatewayIntentBits, ChannelType, AutoModerationActionType, PermissionFlagsBits as P } from 'discord.js';
import { logEvent } from './automod_logs_feature.js';
import { createMessageLogCache } from './message_log_cache.js';
import { openMessageSnapshotStore } from './message_snapshot_store.js';
import { snapshotAllowed } from './message_snapshot_policy.js';
import { config as readConfig } from '../global_addons/config_service.js';

const eventLabelLocal = event=>event.replaceAll('_',' ');
const label = (entity) => entity?.name ?? entity?.username ?? 'Unavailable';
const comparable=v=>{
 if(v?.cache instanceof Map)return JSON.stringify([...v.cache.keys()].sort());
 if(v instanceof Map)return JSON.stringify([...v.keys()].sort());
 try{return JSON.stringify(v,(_k,x)=>typeof x==='bigint'?String(x):x instanceof Map?[...x.keys()].sort():x)??'undefined';}catch{return String(v);}
};
const diff = (before, after, keys) => Object.fromEntries(keys.flatMap(([key, name]) => {
  const a = before?.[key], b = after?.[key];
  if (comparable(a) === comparable(b)) return [];
  const format = (value) => {
    if (value === undefined || value === null || value === '') return 'None';
    if (key.endsWith('ChannelId') || key === 'parentId') return '<#' + value + '>';
    if (key.endsWith('Timestamp') && Number.isFinite(value)) return '<t:' + Math.floor(value / 1000) + ':F>';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return typeof value==='object'?comparable(value):String(value);
  };
  return [[name, format(b)], ['Previous '+name.toLowerCase(), format(a)]];
}));
const avatar = (u) => u?.displayAvatarURL?.();
export function messageText(message) {
  if (message?.partial || typeof message?.content !== 'string') return undefined;
  if (message.client?.options?.intents?.has(GatewayIntentBits.MessageContent) === false) return undefined;
  return message.content;
}
const attachmentDetails = message => [...(message?.attachments?.values()??[])].map(file => ({
  id:file.id, name:file.name, contentType:file.contentType, size:file.size,
  spoiler:file.spoiler===true||file.name?.startsWith('SPOILER_'), url:file.url
}));
function createdAtOf(m){
  if(m.createdAt instanceof Date&&Number.isFinite(+m.createdAt))return m.createdAt.toISOString();
  if(typeof m.id==='string'&&/^\d{17,22}$/.test(m.id)){try{const date=new Date(Number((BigInt(m.id)>>22n)+1420070400000n));if(Number.isFinite(+date)&&+date<=Date.now()+60000)return date.toISOString();}catch{}}
  return undefined;
}
export function messageDetails(m, before, deleted = false) {
  const count = m.partial ? 'Unavailable' : String(m.attachments?.size ?? 0);
  return {
    id:m.id, authorId:m.author?.id,authorName:m.author?.username,createdAt:createdAtOf(m),editedAt:m.editedAt?.toISOString(),deletedAt:deleted?new Date().toISOString():undefined,avatar: avatar(m.author), memberName: m.author?.globalName ?? m.author?.username,
    parentId: m.channel?.parentId,
    roleIds: m.member?.roles?.cache ? [...m.member.roles.cache.keys()] : undefined,
    fields: before ? {
      ...(before.attachments?.size?{'Attachments before':String(before.attachments.size)}:{}),
      ...(m.attachments?.size?{'Attachments after':count}:{})
    } : (m.attachments?.size?{Attachments:count}:{}),
    messageLink: deleted ? undefined : m.url,
    content: messageText(m),
    beforeContent: messageText(before),
    attachments: attachmentDetails(m),
    beforeAttachments: attachmentDetails(before)
  };
}
const permissions = (r) => r?.permissions?.bitfield?.toString();
const overwrites = (ch) => [...(ch?.permissionOverwrites?.cache.values() ?? [])]
  .sort((a, b) => a.id.localeCompare(b.id))
  .map(x => (x.type === 0 ? '<@&' : '<@') + x.id + '> — Allow: ' +
    (x.allow.toArray().join(', ') || 'None') + '; Deny: ' + (x.deny.toArray().join(', ') || 'None'))
  .join('\n');
export function permissionDelta(before, after) {
  const added=after.filter(x=>!before.includes(x)),removed=before.filter(x=>!after.includes(x));
  return {...(added.length?{'Permissions granted':added.join(', ')}:{}),...(removed.length?{'Permissions revoked':removed.join(', ')}:{})};
}
export function overwriteDelta(before, after) {
  const a=before?.permissionOverwrites?.cache??new Map(), b=after?.permissionOverwrites?.cache??new Map();
  const lines=[];
  for(const id of new Set([...a.keys(),...b.keys()])){
    const old=a.get(id),next=b.get(id),target=(next??old).type===0?'<@&'+id+'>':'<@'+id+'>';
    for(const kind of ['allow','deny']){
      const changes=permissionDelta(old?.[kind]?.toArray()??[],next?.[kind]?.toArray()??[]);
      for(const [label,value] of Object.entries(changes))lines.push(target+' · '+kind+' '+(label.endsWith('granted')?'added':'removed')+': '+value);
    }
    if(!old||!next)lines.push(target+' · Overwrite '+(!old?'created':'removed'));
  }
  return lines.join('\n');
}
const memberDetails = (m) => ({
  avatar: avatar(m.user), memberName: m.user?.tag ?? m.user?.username, roleIds: [...(m.roles?.cache.keys() ?? [])],
  fields: { 'Display name': m.displayName ?? m.user?.globalName, Created: m.user?.createdTimestamp ? '<t:' + Math.floor(m.user.createdTimestamp / 1000) + ':R>' : undefined, Members: m.guild.memberCount }

});

// Gateway event adapters. Missing cached information is never invented.
const timestamp = value => value ? '<t:' + Math.floor(value / 1000) + ':F>' : 'None';
const formatName = value => String(value ?? 'Unknown').replace(/([a-z])([A-Z])/g, '$1 $2');
export function entityLogDetails(event, e) {
  const fields = { Name: label(e) };
  if (event.startsWith('role_')) {
    fields.Color = e.hexColor ?? 'Default';
    fields.Position = e.position;
    fields.Permissions = e.permissions?.toArray().join(', ') || 'None';
    fields.Mentionable = e.mentionable ? 'Yes' : 'No';
  } else if (event.startsWith('channel_') || event.startsWith('thread_')) {
    fields.Type = formatName(ChannelType[e.type]);
    fields.Category = e.parentId ? (e.parent?.name ? e.parent.name+' · ' : '')+'<#'+e.parentId+'>' : 'None';
    if(e.position!==undefined)fields.Position=e.position;
    if (e.topic) fields.Topic = e.topic;
    if (e.rateLimitPerUser !== undefined) fields.Slowmode = e.rateLimitPerUser + ' seconds';
  } else if (event.startsWith('invite_')) {
    delete fields.Name;
    fields['Invite code'] = e.code ? '`'+e.code+'`' : undefined;
    fields.Inviter = e.inviter?.id ? '<@' + e.inviter.id + '>' : 'Unavailable';
    fields.Uses = e.uses ?? 'Unavailable';
    fields['Maximum uses'] = e.maxUses === 0 ? 'Unlimited' : e.maxUses ?? 'Unavailable';
    fields.Expiry = e.expiresAt ? timestamp(+e.expiresAt) : e.maxAge===0?'Never':undefined;
    if(typeof e.temporary==='boolean')fields['Temporary membership']=e.temporary?'Yes':'No';
  } else if (event.startsWith('scheduled_event_')) {
    fields.Start = timestamp(e.scheduledStartTimestamp);
    fields.End = timestamp(e.scheduledEndTimestamp);
    fields.Description = e.description || 'None';
    fields.Location = e.channelId ? '<#' + e.channelId + '>' : e.entityMetadata?.location ?? 'Unavailable';
  } else if (event.startsWith('emoji_') || event.startsWith('sticker_')) {
    fields.Image = e.url ? '[View asset](' + e.url + ')' : undefined;
    if(typeof e.animated==='boolean')fields.Animated=e.animated?'Yes':'No';
    if (e.description) fields.Description = e.description;
  } else if (event === 'webhook_update') {
    fields.Change = 'Webhook configuration changed in this channel; Discord does not supply the changed webhook in this gateway event.';
  }
  const channelName = ({[ChannelType.GuildText]:'Text channel',[ChannelType.GuildVoice]:'Voice channel',[ChannelType.GuildCategory]:'Category',[ChannelType.GuildAnnouncement]:'Announcement channel',[ChannelType.GuildForum]:'Forum channel',[ChannelType.GuildStageVoice]:'Stage channel',[ChannelType.GuildMedia]:'Media channel'})[e.type]??'Channel';
  const thumbnail = /^(emoji|sticker)_/.test(event)?e.url:event.startsWith('role_')?e.iconURL?.():undefined;
  return {
    id: e.id ?? e.code, parentId: e.parentId, fields, thumbnail,
    ...(/^channel_(create|delete)$/.test(event)?{title:channelName+' '+(event==='channel_create'?'created':'deleted')}:{}),
    ...(event.startsWith('invite_')?{avatar:avatar(e.inviter)}:{})
  };
}

export function bulkMessageDetails(messages) {
  const entries = [...messages.values()].filter(m => !m.author?.bot && !m.webhookId);
  const cached = entries.filter(m => typeof messageText(m) === 'string');
  const bulkEntries = cached.map(m => ({
    userId: m.author?.id,
    roleIds: m.member?.roles?.cache ? [...m.member.roles.cache.keys()] : undefined,
    text: (m.author?.tag ?? 'Unknown member') + ': ' + (messageText(m) || '(No text)')
  }));
  const sample = bulkEntries.map(m => m.text);
  return {
    fields: { 'Messages deleted': messages.size, 'Cached member messages': cached.length, 'Shown in sample': sample.length },
    bulkEntries,
    content: sample.length ? sample.join('\n\n') : undefined
  };
}

export function registerDiscordLogging(client, safe, emit = logEvent, {readSettings=readConfig,openStore=openMessageSnapshotStore}={}) {
  const on = (event, handler) => client.on(event, safe('logging.' + event, handler));
  for (const [ev, key, verb] of [
    [Events.GuildMemberAdd, 'member_join', 'joined the server'],
    [Events.GuildMemberRemove, 'member_leave', 'left the server']
  ]) on(ev, m => {
    const details=memberDetails(m);
    if(key==='member_leave'){
      delete details.fields.Created;
      details.fields.Joined=m.joinedTimestamp?'<t:'+Math.floor(m.joinedTimestamp/1000)+':R>':'Unavailable';
      details.fields.Roles=[...(m.roles?.cache?.values()??[])].filter(r=>r.id!==m.guild.id).map(r=>'<@&'+r.id+'> ('+r.name+')').join(', ')||'None';
    }
    return emit(m.guild,key,label(m.user)+' '+verb,null,m.id,details);
  });
  for (const [ev, key] of [[Events.GuildBanAdd, 'member_ban'], [Events.GuildBanRemove, 'member_unban']]) {
    on(ev, b => emit(b.guild, key, label(b.user), null, b.user.id, { avatar: avatar(b.user), memberName: b.user.username }));
  }
  on(Events.GuildMemberUpdate, async (o, m) => {
    const base = memberDetails(m);
    const change = (key, fields) => emit(m.guild, key, label(m.user), null, m.id, { ...base, fields,...(key==='nickname_update'?{actorHint:'nickname'}:{}) });
    if (o.nickname !== m.nickname) await change('nickname_update', { Nickname: m.nickname ?? 'None', 'Previous nickname': o.nickname ?? 'None' });
    if (o.pending !== m.pending) await change('member_pending_update', { 'Membership screening': String(o.pending) + ' → ' + String(m.pending) });
    if (o.avatar !== m.avatar) await change('member_avatar_update', {
      'Before avatar': o.displayAvatarURL?.() ? '[View previous avatar](' + o.displayAvatarURL() + ')' : 'Unavailable',
      'After avatar': m.displayAvatarURL?.() ? '[View current avatar](' + m.displayAvatarURL() + ')' : 'Unavailable'
    });
    if(o.banner!==m.banner)await change('member_banner_update',{Current:assetLink(m.displayBannerURL?.()),Previous:assetLink(o.displayBannerURL?.())});
    if (o.communicationDisabledUntilTimestamp !== m.communicationDisabledUntilTimestamp) {
      await change(m.isCommunicationDisabled() ? 'member_timeout' : 'member_timeout_remove', {
        'Previous timeout': timestamp(o.communicationDisabledUntilTimestamp), 'Current timeout': timestamp(m.communicationDisabledUntilTimestamp)
      });
    }
    for (const [old, current, key] of [[o, m, 'member_role_add'], [m, o, 'member_role_remove']]) {
      const roles = current.roles.cache.filter(r => !old.roles.cache.has(r.id));
      if (roles.size) await change(key, { [key === 'member_role_add' ? 'Roles added' : 'Roles removed']: roles.map(r => '<@&' + r.id + '> (' + r.name + ')').join(', ') });
    }
    if (Boolean(o.premiumSince) !== Boolean(m.premiumSince)) await change(m.premiumSince ? 'member_boost_start' : 'member_boost_end', base.fields);
  });
  // Gateway evidence is independent of discord.js's own bounded message cache.
  // Only received guild messages in authorized moderation scopes are retained.
  const snapshots=createMessageLogCache();
  const scope=m=>[m.guildId??m.guild?.id,m.channelId??m.channel?.id,m.id];
  const source=m=>m.channel??m.guild?.channels?.cache?.get(m.channelId);
  const realClient=Boolean(client.guilds);
  const intent=()=>!realClient||client.options?.intents?.has(GatewayIntentBits.MessageContent)===true;
  const allowed=m=>{
    const me=m.guild?.members?.me,ch=source(m);
    return Boolean(m.guild&&me&&ch&&ch.permissionsFor?.(me)?.has(P.ViewChannel)===true);
  };
  let diskPromise,disk,nextOpen=0,lastWarning=0;
  const warn=e=>{if(Date.now()-lastWarning>=30000||!lastWarning){lastWarning=Date.now();console.warn(JSON.stringify({scope:'logging.snapshots',code:e?.code??e?.name??'ERROR',message:'Snapshot storage or configuration operation failed; retrying on later events.'}));}};
  const openDisk=async()=>{
    if(disk)return disk;
    if(Date.now()<nextOpen)return null;
    if(!diskPromise)diskPromise=openStore().then(s=>(disk=s)).catch(e=>{warn(e);nextOpen=Date.now()+30000;return null;}).finally(()=>{diskPromise=undefined;});
    return diskPromise;
  };
  const settings=async g=>{if(!realClient)return null;try{return await readSettings(g.id,'logs');}catch(e){warn(e);return null;}};
  const eligible=(m,c,event,forDisk=false)=>snapshotAllowed(m.guild,source(m),forDisk?c:{...c,retainMessageSnapshots:true},P.ViewChannel,event);
  // A per-channel ordered pipeline prevents CREATE -> UPDATE -> DELETE races.
  // REST delivery is performed outside the pipeline; a slow log channel cannot block capture.
  const queues=new Map();
  const serial=(m,fn)=>{
    const k=scope(m).slice(0,2).join(':');const old=queues.get(k)??Promise.resolve();
    const task=old.catch(()=>{}).then(fn);queues.set(k,task);
    return task.finally(()=>{if(queues.get(k)===task)queues.delete(k);});
  };
  const remember=async(m,details)=>{
    if(!allowed(m)||m.author?.bot||m.webhookId)return;
    if(!intent())return;
    const snap=details??{...messageDetails(m),content:messageText(m)?.slice(0,4000),attachments:attachmentDetails(m).slice(0,10),poll:!!m.poll};
    if(typeof snap.content!=='string'||!snap.authorId)return;
    const cfg=await settings(m.guild);
    if(realClient&&(!eligible(m,cfg)||cfg.ignoredRoles?.some(r=>snap.roleIds?.includes(r))))return;
    snapshots.put(...scope(m),snap);
    if(!realClient||!eligible(m,cfg,undefined,true))return;
    try{const store=await openDisk();if(store)store.put(...scope(m),snap);}catch(e){warn(e);}
  };
  const cached=async(m,event)=>{
    if(!allowed(m)||!intent())return undefined;
    const cfg=await settings(m.guild);
    if(realClient&&!eligible(m,cfg,event))return undefined;
    const mem=snapshots.get(...scope(m));if(mem&&typeof mem.content==='string')return mem;
    if(realClient&&eligible(m,cfg,event,true))try{const value=(await openDisk())?.get(...scope(m));if(value)return value;}catch(e){warn(e);}
    return mem;
  };
  const forget=async m=>{snapshots.delete(...scope(m));if(!realClient)return;try{if(!disk){const cfg=await settings(m.guild);if(cfg?.retainMessageSnapshots!==false)await openDisk();}disk?.delete(...scope(m));}catch(e){warn(e);}};
  // Raw dispatch and high-level callbacks represent the same event. Pair them
  // across either ordering, but never discard two successive same-source edits.
  const recent=new Map();
  const claim=(kind,m,origin)=>{
    const k=kind+':'+scope(m).join(':');
    const stamp=kind==='edit'?(m.editedTimestamp??(m.editedAt?+m.editedAt:undefined)):undefined;
    const t=Date.now(),old=recent.get(k);
    if(old&&old.until>t&&old.origin!==origin&&(old.stamp==null||stamp==null||old.stamp===stamp)){recent.delete(k);return false;}
    recent.delete(k);recent.set(k,{origin,stamp,until:t+3000});
    while(recent.size>4096)recent.delete(recent.keys().next().value);return true;
  };
  // Clone the relevant fields immediately: discord.js mutates cached Message
  // instances when a later UPDATE packet arrives.
  const copy=m=>m?{id:m.id,guild:m.guild,guildId:m.guildId,channel:m.channel,channelId:m.channelId,client:m.client,author:m.author,member:m.member,content:m.content,partial:m.partial,webhookId:m.webhookId,attachments:m.attachments?new Map(m.attachments):undefined,createdAt:m.createdAt,editedAt:m.editedAt,editedTimestamp:m.editedTimestamp,poll:m.poll,url:m.url,flags:m.flags,fetch:typeof m.fetch==='function'?m.fetch.bind(m):undefined}:undefined;
  const rawMessage=(d,g,ch)=>{
    const author=d.author?{...d.author,globalName:d.author.global_name,tag:d.author.username}:undefined;
    const edited=typeof d.edited_timestamp==='string'?new Date(d.edited_timestamp):undefined;
    const created=typeof d.timestamp==='string'?new Date(d.timestamp):undefined;
    return {id:d.id,guild:g,guildId:g.id,channel:ch,channelId:ch.id,client,author,webhookId:d.webhook_id,member:d.member?.roles?{roles:{cache:new Map(d.member.roles.map(id=>[id,{}]))}}:undefined,
      content:typeof d.content==='string'?d.content:undefined,partial:typeof d.content!=='string',createdAt:created,editedAt:edited,editedTimestamp:edited?+edited:undefined,poll:d.poll,
      attachments:Array.isArray(d.attachments)?new Map(d.attachments.map(a=>[a.id,{id:a.id,name:a.filename,contentType:a.content_type,size:a.size,url:a.url,spoiler:a.filename?.startsWith('SPOILER_')}])):undefined};
  };
  const createEvidence=(m,origin)=>claim('create',m,origin)?serial(m,()=>remember(m)):Promise.resolve();
  const deleteEvidence=async(m,origin)=>{
    if(!claim('delete',m,origin))return;
    const detail=await serial(m,async()=>{
      if(!allowed(m)||m.author?.bot||m.webhookId){await forget(m);return;}
      const snap=await cached(m,'message_delete');await forget(m);
      const d=messageDetails(m,undefined,true);
      if(snap){if(typeof d.content!=='string')Object.assign(d,{...snap,deletedAt:d.deletedAt,messageLink:undefined});else{d.authorId??=snap.authorId;d.roleIds??=snap.roleIds;d.parentId??=snap.parentId;if(!m.attachments)d.attachments=snap.attachments??[];}}
      if(!intent())d.content=undefined;
      if(typeof d.content!=='string')d.fields={...d.fields,'Capture status':!intent()?'Message Content Intent is disabled':'No retained message body was available for this ID'};
      if(snap?.poll)d.poll=true;
      return d;
    });
    if(!detail)return;
    await emit(m.guild,'message_delete','A message was deleted',m.channelId,detail.authorId,detail);
    if(m.poll||detail.poll)await emit(m.guild,'poll_delete','Poll deleted',m.channelId,detail.authorId,{id:m.id});
  };
  const editEvidence=async(o,m,origin)=>{
    if(!claim('edit',m,origin))return;
    const d=await serial(m,async()=>{
      if(!allowed(m)||m.author?.bot||m.webhookId)return;
      const snap=await cached(m,'message_edit');
      const before=o?messageDetails(o):{};
      // A raw UPDATE may omit unchanged fields. Never replace a known body
      // with undefined or an empty partial generated by the library.
      if(origin!=='raw'&&m.partial&&typeof m.fetch==='function')m=copy(await m.fetch().catch(()=>m));
      if(!allowed(m)||m.author?.bot||m.webhookId)return;
      const d=messageDetails(m,o);
      d.beforeContent=snap?.content??before.content;
      d.beforeAttachments=snap?.attachments??before.attachments??[];
      if(typeof d.content!=='string'&&snap&&origin==='raw')d.content=snap.content;
      if(!m.attachments&&snap)d.attachments=snap.attachments??[];
      if(snap){for(const k of ['authorId','authorName','memberName','roleIds','parentId','createdAt'])d[k]??=snap[k];}
      if(!intent()){d.content=undefined;d.beforeContent=undefined;}
      if(typeof d.content==='string')await remember(m,{...d,beforeContent:undefined,beforeAttachments:undefined,poll:!!(m.poll??snap?.poll)});
      if((typeof d.beforeContent==='string'||m.editedTimestamp)&&(d.content!==d.beforeContent||d.attachments.map(x=>x.id).join()!==d.beforeAttachments.map(x=>x.id).join()))return d;
    });
    if(d)await emit(m.guild,'message_edit','A message was edited',m.channelId,d.authorId,d);
  };
  const bulkEvidence=async(messages,ch,origin)=>{
    const ref={guild:ch.guild,channelId:ch.id,channel:ch,id:'bulk'};
    if(!claim('bulk',ref,origin)||!allowed(ref))return;
    const d=await serial(ref,async()=>{
      const result=bulkMessageDetails(messages);
      for(const [id,m] of messages){const one={...ref,id};const snap=await cached(one,'message_bulk_delete');await forget(one);if(snap&&!m.author?.bot&&!m.webhookId&&typeof messageText(m)!=='string'&&typeof snap.content==='string')result.bulkEntries.push({userId:snap.authorId,roleIds:snap.roleIds,text:(snap.memberName??'Unknown member')+': '+(snap.content||'(No text)')});}
      if(!intent())result.bulkEntries=[];
      result.fields['Cached member messages']=result.bulkEntries.length;result.fields['Shown in sample']=result.bulkEntries.length;result.content=result.bulkEntries.map(x=>x.text).join('\n\n')||undefined;
      return result;
    });
    await emit(ch.guild,'message_bulk_delete','Messages were bulk deleted',ch.id,null,d);
  };
  // The raw gateway packet still includes message IDs even when discord.js
  // cannot construct a Message object. No history fetch or permission bypass.
  on(Events.Raw,packet=>{
    const d=packet?.d,t=packet?.t;
    if(!d?.guild_id||!d.channel_id||!['MESSAGE_CREATE','MESSAGE_UPDATE','MESSAGE_DELETE','MESSAGE_DELETE_BULK'].includes(t))return;
    const g=client.guilds?.cache?.get(d.guild_id),ch=g?.channels?.cache?.get(d.channel_id);
    if(!g||!ch||!allowed({guild:g,channel:ch}))return;
    const m=rawMessage(d,g,ch);
    if(t==='MESSAGE_CREATE'){if(m.partial||!m.author||m.author.bot||m.webhookId)return;return createEvidence(m,'raw');}
    if(t==='MESSAGE_UPDATE'){if(!intent()||m.author?.bot||m.webhookId||(!Object.hasOwn(d,'content')&&!Object.hasOwn(d,'attachments')))return;return editEvidence(undefined,m,'raw');}
    if(t==='MESSAGE_DELETE'){const known=ch.messages?.cache?.get(d.id);return deleteEvidence(known?copy(known):m,'raw');}
    if(!Array.isArray(d.ids))return;
    return bulkEvidence(new Map(d.ids.map(id=>[id,copy(ch.messages?.cache?.get(id))??{id,partial:true}])),ch,'raw');
  });
  on(Events.MessageCreate, async m=>{
    if(!allowed(m))return;
    if(!m.partial&&!m.author?.bot&&!m.webhookId)await createEvidence(copy(m),'typed');
    if(m.poll)await emit(m.guild,'poll_create','Poll created',m.channelId,m.author?.id,{id:m.id,fields:{'Answer count':m.poll.answers?.size},messageLink:m.url});
    if(m.interactionMetadata||m.interaction)await emit(m.guild,'message_command','Command response sent',m.channelId,(m.interactionMetadata??m.interaction)?.user?.id,{id:m.id,messageLink:m.url});
    if(!m.author?.bot&&!m.webhookId&&/(?:discord\.gg|discord\.com\/invite)\/[\w-]+/i.test(m.content??''))await emit(m.guild,'invite_post','Invite posted',m.channelId,m.author?.id,{id:m.id,messageLink:m.url});
  });
  on(Events.MessageDelete,m=>m.guild&&deleteEvidence(copy(m),'typed'));
  on(Events.MessageUpdate,async(o,m)=>{
    if(!allowed(m)||m.author?.bot||m.webhookId)return;
    const previous=copy(o),next=copy(m);
    if(realClient&&next.partial)await Promise.resolve(); // let the raw packet supply the exact revision
    await editEvidence(previous,next,'typed');
    if(!o?.flags?.has('Crossposted')&&m.flags?.has('Crossposted'))await emit(m.guild,'message_publish','Message published',m.channelId,m.author?.id,{id:m.id,messageLink:m.url});
    if(!o?.poll?.resultsFinalized&&m.poll?.resultsFinalized)await emit(m.guild,'poll_finalize','Poll finalized',m.channelId,m.author?.id,{id:m.id,messageLink:m.url});
  });
  for(const [ev,key] of [[Events.MessagePollVoteAdd,'poll_vote_add'],[Events.MessagePollVoteRemove,'poll_vote_remove']])if(ev)on(ev,(answer,userId)=>{const m=answer.poll?.message;return m?.guild&&emit(m.guild,key,'Poll vote changed',m.channelId,userId,{id:m.id,fields:{'Answer ID':answer.id}});});
  on(Events.MessageBulkDelete,async(messages,ch)=>{
    const list=new Map([...messages].map(([id,m])=>[id,copy(m)]));
    if(realClient)await Promise.resolve(); // prefer raw ID list over the library's partial collection
    return bulkEvidence(list,ch,'typed');
  });
  let sweeping=false;
  const timer=setInterval(async()=>{
    snapshots.prune();if(!realClient||sweeping||!client.isReady?.())return;sweeping=true;
    try{if(!disk){const {existsSync}=await import('node:fs');const {join}=await import('node:path');if(existsSync(join(process.env.NEXUS_MESSAGE_CACHE_DIR||'data/runtime/message-log-cache','snapshots.sqlite')))await openDisk();}
      if(disk){disk.prune();const configs=new Map();
        for(const {guild,channel} of disk.scopes()){
          const g=client.guilds.cache.get(guild);if(!g){disk.clearGuild(guild);continue;}if(g.available===false)continue;
          if(!configs.has(guild))configs.set(guild,await settings(g));const cfg=configs.get(guild);if(!cfg)continue;
          const ch=g.channels.cache.get(channel);if(!ch)continue; // uncached thread is not evidence of revoked access
          if(!snapshotAllowed(g,ch,cfg,P.ViewChannel)){disk.clearChannel(guild,channel);snapshots.clearChannel(guild,channel);}
        }
      }
    }catch(e){warn(e);}finally{sweeping=false;}
  },60_000);timer.unref?.();
  on(Events.GuildDelete,g=>{snapshots.clearGuild(g.id);if(!g.available&&g.available!==undefined)return;try{disk?.clearGuild(g.id);}catch(e){warn(e);}});
  on(Events.ChannelPinsUpdate, (ch, time) => ch.guild && !ch.guild.members?.me?.permissions?.has(P.ViewAuditLog) && emit(ch.guild, 'message_pin_update', 'Channel pins changed', ch.id, null, { fields: { 'Latest pin': time ? timestamp(+time) : 'None' } }));
  for (const [ev, key] of [[Events.MessageReactionAdd, 'reaction_add'], [Events.MessageReactionRemove, 'reaction_remove']]) {
    on(ev, (r, u) => !u.bot && r.message.guild && emit(r.message.guild, key, 'A member changed a reaction', r.message.channelId, u.id, { id: r.message.id, actorId: u.id, actor: u, fields: { Emoji: r.emoji.toString() } }));
  }
  on(Events.MessageReactionRemoveAll, m => m.guild && emit(m.guild, 'reaction_clear', 'All reactions removed', m.channelId, null, { id: m.id }));
  on(Events.VoiceStateUpdate, async (o, s) => {
    const change = (key, fields) => emit(s.guild, key, label(s.member?.user), s.channelId ?? o.channelId, s.id, { fields, avatar: avatar(s.member?.user) });
    if (o.channelId !== s.channelId) await change(!o.channelId ? 'voice_join' : !s.channelId ? 'voice_leave' : 'voice_switch', {
      From: o.channelId ? '<#' + o.channelId + '>' : 'Disconnected', To: s.channelId ? '<#' + s.channelId + '>' : 'Disconnected'
    });
    if(o.channelId!==s.channelId&&s.channel?.userLimit>0&&s.channel.members.size===s.channel.userLimit)await change('voice_full',{Limit:s.channel.userLimit});
    for (const [key, properties] of [
      ['voice_mute', [['selfMute', 'Self muted'], ['serverMute', 'Server muted']]],
      ['voice_deafen', [['selfDeaf', 'Self deafened'], ['serverDeaf', 'Server deafened']]],
      ['voice_stream', [['streaming', 'Streaming']]],
      ['voice_video', [['selfVideo', 'Camera']]],
      ['voice_stage', [['suppress', 'Suppressed'], ['requestToSpeakTimestamp', 'Request to speak']]]
    ]) {
      const fields = diff(o, s, properties);
      if (Object.keys(fields).length) await change(key, fields);
    }
  });
  for (const [ev, key, source] of [
    [Events.GuildRoleCreate, 'role_create', false], [Events.GuildRoleDelete, 'role_delete', false],
    [Events.ChannelCreate, 'channel_create', true], [Events.ChannelDelete, 'channel_delete', true],
    [Events.ThreadCreate, 'thread_create', true], [Events.ThreadDelete, 'thread_delete', true],
    [Events.GuildEmojiCreate, 'emoji_create', false], [Events.GuildEmojiDelete, 'emoji_delete', false],
    [Events.GuildStickerCreate, 'sticker_create', false], [Events.GuildStickerDelete, 'sticker_delete', false],
    [Events.GuildScheduledEventCreate, 'scheduled_event_create', false], [Events.GuildScheduledEventDelete, 'scheduled_event_delete', false],
    [Events.InviteCreate, 'invite_create', false], [Events.InviteDelete, 'invite_delete', false],
    [Events.WebhooksUpdate, 'webhook_update', true]
  ]) on(ev, e => {
    if(e.guild&&['channel_delete','thread_delete'].includes(key)){snapshots.clearChannel(e.guild.id,e.id);try{disk?.clearChannel(e.guild.id,e.id);}catch(err){warn(err);}}
    return e.guild && !(key==='webhook_update'&&e.guild.members?.me?.permissions?.has(P.ViewAuditLog)) && emit(e.guild, key, key.startsWith('invite_') ? 'An invite was ' + (key.endsWith('create') ? 'created' : 'deleted') : label(e), source ? e.id : e.channelId, e.inviter?.id ?? null, { ...entityLogDetails(key, e), ...(key === 'invite_create' && e.inviter ? {actorId:e.inviter.id,actor:e.inviter} : {}) });});
  const updates=[
    [Events.ChannelUpdate,'channel',true,[['name','name'],['topic','topic'],['nsfw','nsfw'],['parentId','parent'],['type','type'],['bitrate','bitrate'],['userLimit','user_limit'],['rateLimitPerUser','slowmode'],['rtcRegion','rtc_region'],['videoQualityMode','video_quality'],['defaultAutoArchiveDuration','default_archive'],['defaultThreadRateLimitPerUser','default_thread_slowmode'],['defaultReactionEmoji','default_reaction'],['defaultSortOrder','default_sort'],['availableTags','forum_tags'],['defaultForumLayout','forum_layout']]],
    [Events.ThreadUpdate,'thread',true,[['name','name'],['rateLimitPerUser','slowmode'],['autoArchiveDuration','archive_duration']]],
    [Events.GuildRoleUpdate,'role',false,[['name','name'],['colors','color'],['hoist','hoist'],['mentionable','mentionable']]],
    [Events.GuildEmojiUpdate,'emoji',false,[['name','name'],['roles','roles']]],
    [Events.GuildStickerUpdate,'sticker',false,[['name','name'],['description','description'],['tags','emoji']]],
    [Events.GuildScheduledEventUpdate,'scheduled_event',false,[['name','name'],['status','status'],['scheduledStartTimestamp','start'],['scheduledEndTimestamp','end'],['description','description'],['privacyLevel','privacy'],['entityMetadata','location'],['channelId','location']]],
    [Events.StageInstanceUpdate,'stage',false,[['topic','topic'],['privacyLevel','privacy']]],
    [Events.AutoModerationRuleUpdate,'automod_rule',false,[['name','name'],['enabled','toggle'],['actions','actions'],['triggerMetadata','content'],['exemptRoles','roles'],['exemptChannels','channels']]],
    [Events.GuildSoundboardSoundUpdate,'soundboard',false,[['name','name'],['volume','volume'],['_emoji','emoji']]]
  ];
  for(const [ev,prefix,source,props] of updates)if(ev)on(ev,async(o,e)=>{
    const g=e.guild;if(!g||!o)return;
    const send=async(key,fields,extra={})=>{if(Object.keys(fields).length)await emit(g,key,label(e),source?e.id:e.channelId,null,{id:e.id??e.soundId,parentId:e.parentId,fields,...extra})};
    const emitted=new Set();
    for(const [prop,suffix] of props){
      const fields=prop==='colors'?diff({colors:o.colors??o.hexColor},{colors:e.colors??e.hexColor},[['colors','Color']]):prop==='triggerMetadata'?diff({value:{...o[prop],allowList:undefined}},{value:{...e[prop],allowList:undefined}},[['value','Rule content']]):diff(o,e,[[prop,suffix.replaceAll('_',' ')]]);
      if(suffix==='location'&&prefix==='scheduled_event'){if(emitted.has(suffix))continue;Object.assign(fields,diff(o,e,[['channelId','Channel'],['entityMetadata','External location']]));}if(Object.keys(fields).length&&!emitted.has(suffix)){emitted.add(suffix);await send(prefix+'_'+suffix+(suffix==='toggle'?'':'_update'),fields);}
    }
    if(prefix==='automod_rule'){
      const fields=diff(o.triggerMetadata,e.triggerMetadata,[['allowList','Allow list']]);if(Object.keys(fields).length)await send('automod_rule_whitelist_update',fields);
    }
    if(prefix==='thread'){if(o.archived!==e.archived)await send(e.archived?'thread_archive':'thread_unarchive',{Thread:e.name});if(o.locked!==e.locked)await send(e.locked?'thread_lock':'thread_unlock',{Thread:e.name});}

    if(prefix==='role'&&permissions(o)!==permissions(e))await send('role_permissions_update',permissionDelta(o.permissions.toArray(),e.permissions.toArray()));
    if(prefix==='channel'&&overwrites(o)!==overwrites(e))await send('channel_permissions_update',{Changes:overwriteDelta(o,e)});
    for(const [p,key,method] of prefix==='role'?[['icon','role_icon_update','iconURL']]:prefix==='scheduled_event'?[['image','scheduled_event_image_update','coverImageURL']]:[]){
      if(o[p]!==e[p]||(prefix==='role'&&o.unicodeEmoji!==e.unicodeEmoji))await send(key,{'Previous image':assetLink(o[method]?.()),'Current image':assetLink(e[method]?.()),...(prefix==='role'?diff(o,e,[['unicodeEmoji','Emoji']]):{})},{thumbnail:e[method]?.()});
    }
  });
  on(Events.GuildUpdate,async(o,e)=>{for(const [key,detail] of serverLogChanges(o,e))await emit(e,key,label(e),null,null,detail);});
  for(const [ev,key] of [[Events.GuildSoundboardSoundCreate,'soundboard_create'],[Events.GuildSoundboardSoundDelete,'soundboard_delete']])if(ev)on(ev,e=>e.guild&&emit(e.guild,key,label(e),null,null,{id:e.id??e.soundId,fields:{Name:e.name,Volume:e.volume}}));
  on(Events.AutoModerationActionExecution, e => e.guild && emit(e.guild, 'native_automod', 'Discord AutoMod executed a rule', e.channelId, e.userId, {
    id: e.ruleId, fields: { Action: formatName(AutoModerationActionType[e.action?.type]), 'Rule ID': e.ruleId }
  }));
  // Audit events supply webhook and integration targets that gateway changes omit.
  on(Events.GuildAuditLogEntryCreate, async (entry,g)=>{
    if(entry.action===AuditLogEvent.MemberKick&&entry.executorId!==g.client.user.id){
      await emit(g,'moderation_kick','Member kicked',null,entry.targetId,{...auditIdentity(entry),avatar:avatar(entry.target),memberName:entry.target?.tag??entry.target?.username,fields:{Reason:entry.reason??'Not provided'}});
    }
    if([AuditLogEvent.MessagePin,AuditLogEvent.MessageUnpin].includes(entry.action)){
      const channelId=entry.extra?.channel?.id??entry.extra?.channelId;
      const messageId=entry.extra?.messageId;
      const channel=channelId?g.channels.cache.get(channelId):null;
      const cached=channel?.messages?.cache?.get(messageId);
      const message=cached??(messageId?await channel?.messages?.fetch(messageId).catch(()=>null):null);
      const details=message?messageDetails(message):{id:messageId,fields:{}};
      if(channelId&&messageId&&!details.messageLink)details.messageLink='https://discord.com/channels/'+g.id+'/'+channelId+'/'+messageId;
      await emit(g,'message_pin_update','Channel pins changed',channelId,message?.author?.id??entry.targetId,{
        ...details,...auditIdentity(entry),title:entry.action===AuditLogEvent.MessagePin?'Message pinned':'Message unpinned'
      });
    }
    for(const [event,channel,user,detail] of auditLogChanges(entry,g))await emit(g,event,'Discord audit event',channel,user,detail);
  });
  on(Events.MessageReactionRemoveEmoji,r=>r.message.guild&&emit(r.message.guild,'reaction_emoji_clear','All reactions for an emoji removed',r.message.channelId,null,{id:r.message.id,fields:{Emoji:r.emoji.toString()}}));
  on(Events.ThreadMembersUpdate,async(added,removed,thread)=>{
    for(const [members,event] of [[added,'thread_member_add'],[removed,'thread_member_remove']])
      for(const [id] of members)await emit(thread.guild,event,eventLabelLocal(event),thread.id,id,{id:thread.id,parentId:thread.parentId,fields:{Thread:thread.name}});
  });
  for(const [ev,key] of [[Events.GuildScheduledEventUserAdd,'scheduled_event_subscribe'],[Events.GuildScheduledEventUserRemove,'scheduled_event_unsubscribe']])
    on(ev,(event,user)=>event.guild&&emit(event.guild,key,event.name,event.channelId,user.id,{id:event.id,actorId:user.id,actor:user,fields:{Event:event.name}}));
  for(const [ev,key] of [[Events.StageInstanceCreate,'stage_create'],[Events.StageInstanceDelete,'stage_delete']])
    on(ev,stage=>stage.guild&&emit(stage.guild,key,stage.topic,stage.channelId,null,{id:stage.id,fields:{Topic:stage.topic,Privacy:stage.privacyLevel}}));

  for(const [ev,key] of [[Events.AutoModerationRuleCreate,'automod_rule_create'],[Events.AutoModerationRuleDelete,'automod_rule_delete']])
    on(ev,rule=>rule.guild&&emit(rule.guild,key,rule.name,null,null,{id:rule.id,fields:{Name:rule.name,Enabled:String(rule.enabled),Trigger:String(rule.triggerType)}}));

  on(Events.UserUpdate, async (before,user)=>{
    const nameChanged=before.username!==user.username||before.globalName!==user.globalName;
    const avatarChanged=before.avatar!==user.avatar;
    if(!nameChanged&&!avatarChanged)return;
    for(const guild of client.guilds?.cache?.values()??[]){
      if(!guild.members.cache.has(user.id))continue;
      const base={actorId:user.id,actor:user,avatar:avatar(user),memberName:user.tag};
      if(nameChanged)await emit(guild,'member_username_update','Account name changed',null,user.id,{...base,fields:{Username:user.username,'Previous username':before.username,'Display name':user.globalName??'None','Previous display name':before.globalName??'None'}});
      if(avatarChanged)await emit(guild,'member_account_avatar_update','Account avatar changed',null,user.id,{...base,fields:{Current:assetLink(avatar(user)),Previous:assetLink(avatar(before))}});
    }
  });
}

const assetLink=(url)=>url?'[View asset]('+url+')':'None';
export function serverLogChanges(before,after){
  const out=[],id=after.id;
  if(before.description!==after.description)out.push(['guild_description_update',{id,fields:{Description:after.description??'None','Previous description':before.description??'None'}}]);
  const previous=new Set(before.features??[]),current=new Set(after.features??[]);
  const added=[...current].filter(x=>!previous.has(x)),removed=[...previous].filter(x=>!current.has(x));
  if(added.length||removed.length)out.push(['guild_features_update',{id,fields:{...(added.length?{'Added features':added.map(x=>'`'+x+'`').join(', ')}:{}),...(removed.length?{'Removed features':removed.map(x=>'`'+x+'`').join(', ')}:{})}}]);
  if(before.vanityURLCode!==after.vanityURLCode)out.push(['guild_vanity_update',{id,fields:{Code:after.vanityURLCode??'None','Previous code':before.vanityURLCode??'None'}}]);
  for(const [key,event,method] of [['banner','guild_banner_update','bannerURL'],['icon','guild_icon_update','iconURL']]){
    if(before[key]===after[key])continue;
    const url=after[method]?.({size:256}),old=before[method]?.({size:256});
    out.push([event,{id,thumbnail:url??old,fields:{Current:assetLink(url),Previous:assetLink(old)}}]);
  }
  for(const [prop,suffix] of [['afkChannelId','afk_channel'],['afkTimeout','afk_timeout'],['defaultMessageNotifications','notifications'],['explicitContentFilter','content_filter'],['mfaLevel','mfa'],['name','name'],['ownerId','owner'],['partnered','partnered'],['premiumTier','boost_level'],['premiumProgressBarEnabled','boost_bar'],['publicUpdatesChannelId','public_updates_channel'],['rulesChannelId','rules_channel'],['systemChannelId','system_channel'],['verificationLevel','verification'],['verified','verified'],['widgetEnabled','widget'],['preferredLocale','locale']]){
    const fields=diff(before,after,[[prop,suffix.replaceAll('_',' ')]]);
    if(Object.keys(fields).length)out.push(['guild_'+suffix+'_update',{id,fields}]);
  }
  for(const [prop,suffix,method] of [['splash','splash','splashURL'],['discoverySplash','discovery_splash','discoverySplashURL']])if(before[prop]!==after[prop])out.push(['guild_'+suffix+'_update',{id,fields:{'Previous image':assetLink(before[method]?.()),'Current image':assetLink(after[method]?.())}}]);
  return out;
}
const auditIdentity=entry=>({actorId:entry.executorId,actor:entry.executor,auditReason:entry.reason,timestamp:entry.createdTimestamp?new Date(entry.createdTimestamp).toISOString():undefined});
const validHash=h=>typeof h==='string'&&/^(a_)?[a-f0-9]{32}$/i.test(h);
const webhookAsset=(id,hash)=>/^\d{17,22}$/.test(id??'')&&validHash(hash)?'https://cdn.discordapp.com/avatars/'+id+'/'+hash+(hash.startsWith('a_')?'.gif':'.png')+'?size=256':undefined;
export function auditLogChanges(entry,g){
  const A=AuditLogEvent, target=entry.target??{}, changes=entry.changes??[], id=entry.targetId;
  const get=(key,side='new')=>changes.find(x=>x.key===key)?.[side];
  const base={id,...auditIdentity(entry)};
  if([A.WebhookCreate,A.WebhookUpdate,A.WebhookDelete].includes(entry.action)){
    // NEXUS's own delivery infrastructure should not recursively generate logs.
    if(entry.executorId===g.client?.user?.id&&entry.reason==='Nexus configured delivery')return [];
    const channel=target.channelId??get('channel_id')??get('channel_id','old')??null;
    const name=target.name??get('name')??get('name','old')??'Unknown webhook';
    const fields={Webhook:name};
    const changed=changes.find(x=>['avatar_hash','avatar'].includes(x.key));
    const detail={...base,fields};
    if(changed){
      const current=webhookAsset(id,changed.new),previous=webhookAsset(id,changed.old);
      detail.thumbnail=current??previous;
      fields['Current avatar']=assetLink(current);fields['Previous avatar']=assetLink(previous);
    }
    for(const c of changes.filter(c=>['name','channel_id'].includes(c.key))){
      fields[c.key==='name'?'Name':'Channel ID']=c.new??'None';fields[c.key==='name'?'Previous name':'Previous channel ID']=c.old??'None';
    }
    if(entry.action!==A.WebhookUpdate)return [[entry.action===A.WebhookCreate?'webhook_create':'webhook_delete',channel,null,detail]];
    const out=[];
    if(changed)out.push(['webhook_avatar_update',channel,null,{...detail,fields:{Webhook:name,'Current avatar':fields['Current avatar'],'Previous avatar':fields['Previous avatar']}}]);
    for(const [prop,key] of [['name','webhook_name_update'],['channel_id','webhook_channel_update']]){const c=changes.find(x=>x.key===prop);if(c)out.push([key,channel,null,{...base,fields:{Webhook:name,Current:c.new??'None',Previous:c.old??'None'}}]);}
    return out;
  }
  if(entry.action===A.OnboardingPromptCreate)return [['guild_onboarding_question_add',null,null,{...base,fields:{Question:get('title')??'Unavailable'}}]];
  if(entry.action===A.MemberMove||entry.action===A.MemberDisconnect)return [[entry.action===A.MemberMove?'voice_move':'voice_kick',entry.extra?.channel?.id??entry.extra?.channelId??null,id??null,{...base,fields:{Members:entry.extra?.count??'Unavailable'}}]];
  if(entry.action===A.MemberPrune)return [['member_prune',null,null,{...base,fields:{Members:entry.extra?.removed??'Unavailable'}}]];
  if(entry.action===A.ApplicationCommandPermissionUpdate)return [['application_permissions_update',null,null,{...base,fields:{Changes:changes.map(c=>c.key+': '+comparable(c.old)+' → '+comparable(c.new)).join('\n')}}]];
  if(entry.action===A.VoiceChannelStatusCreate||entry.action===A.VoiceChannelStatusDelete)return [['channel_voice_status_update',id,null,{...base,fields:{Status:get('status')??entry.extra?.status??'Removed'}}]];
  if(entry.action===A.OnboardingUpdate||entry.action===A.OnboardingCreate){
    const out=[];for(const [prop,key] of [['enabled','guild_onboarding_toggle'],['default_channel_ids','guild_onboarding_channels_update']]){const c=changes.find(x=>x.key===prop);if(c&&(prop!=='prompts'||(c.new??[]).some(n=>!(c.old??[]).some(o=>o.id===n.id))))out.push([key,null,null,{...base,fields:{Current:comparable(c.new),Previous:comparable(c.old)}}]);}return out;
  }
  if([A.IntegrationCreate,A.IntegrationUpdate,A.IntegrationDelete,A.BotAdd].includes(entry.action)){
    if(entry.action===A.IntegrationCreate&&(target.type??get('type'))==='discord')return [];
    const event=entry.action===A.BotAdd?'application_add':entry.action===A.IntegrationCreate?'integration_create':entry.action===A.IntegrationDelete?'integration_delete':'integration_update';
    return [[event,null,entry.action===A.BotAdd?id:null,{...base,avatar:entry.action===A.BotAdd?avatar(target):undefined,fields:{Application:target.name??target.username??get('name')??get('name','old')??'Unavailable','Application type':target.type??get('type')??get('type','old')??(entry.action===A.BotAdd?'Discord bot':'Unavailable')}}]];
  }
  return [];
}
