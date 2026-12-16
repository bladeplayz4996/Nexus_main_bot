import {
  panelOptions as opts,
  panelLimit as limit,
  panelCapacity,
  planPanelSelection, buttonOptionRows, reconcilePanelOwnership
} from './role_panel_rules.js';
import { q, audit, getDatabase } from '../global_addons/db.js';
import { roleSafe, reservedDashboardRoles, roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { AppError, logError } from '../global_addons/error_logger.js';
import { config } from '../global_addons/config_service.js';

const styles = { primary: 1, secondary: 2, success: 3, danger: 4 };

const safe = (g, r) => roleSafe(g, r) && r.permissions.bitfield === 0n;
const messageOption=o=>['message','ephemeral'].includes(o.action);
const componentCount=nodes=>nodes.reduce((n,c)=>n+1+componentCount(c.components??[])+(c.accessory?1:0),0);

// One runtime instance serves the guild. Serialize a member's changes to one panel.
const pending = new Map(), selectionDepth = new Map();
async function serializeSelection(key, run) {
  const count = selectionDepth.get(key) ?? 0;
  if (count >= 6) throw new AppError('Too many role actions queued; wait for the current action');
  selectionDepth.set(key, count + 1);
  try { return await serialized(key, run); }
  finally {
    const left = selectionDepth.get(key) - 1;
    if (left) selectionDepth.set(key, left); else selectionDepth.delete(key);
  }
}

async function serialized(key, run) {
  const before = pending.get(key) ?? Promise.resolve();
  const next = before.catch(() => {}).then(run);
  pending.set(key, next);
  try {
    return await next;
  } finally {
    if (pending.get(key) === next) {
      pending.delete(key);
    }
  }
}

export function panelEmoji(raw, g) {
  if (!raw) {
    return undefined;
  }
  const token=String(raw).match(/^<a?:[a-zA-Z0-9_]+:(\d{17,22})>$/);
  const r = g?.emojis?.cache?.get(token?.[1]??raw);
  if(token&&!r)throw new AppError('Selected server emoji is unavailable');
  return r ? { id: r.id, name: r.name, animated: r.animated } : { name: raw };
}

export function panelComponents(id, d, roles, g, revision) {
  const suffix = revision === undefined ? '' : ':' + revision;
  const options = opts(d, roles);
  if (options.length > panelCapacity(d.interface)) {
    throw new AppError('Too many entries for this interaction type');
  }
  if (d.interface === 'reaction') {
    return [];
  }
  if (d.interface === 'menu') {
    const rows = [
      {
        type: 1,
        components: [
          {
            type: 3,
            custom_id: 'nx:rolepanel:' + id + ':menu' + suffix,
            placeholder: 'Choose role options',
            min_values: 0,
            max_values: limit(d, options),
            options: options.map((r, i) => ({
              label: r.label.slice(0, 100),
              value: String(i),
              ...(r.description ? { description: r.description } : {}),
              ...(r.emoji&&!r.disableEmoji ? { emoji: panelEmoji(r.emoji, g) } : {})
            }))
          }
        ]
      }
    ];
    if(d.mode==='unique'&&d.removeOnToggle!==false)rows.push({type:1,components:[{
      type:2,style:2,label:'Clear my selection',custom_id:'nx:rolepanel:'+id+':clear'+suffix
    }]});
    return rows;
  }
  return buttonOptionRows(options).map(row => ({
    type: 1,
    components: row.map(({entry:r,index}) => ({
      type: 2,
      style: styles[r.style] ?? 1,
      label: r.label.slice(0, 80),
      ...(r.emoji&&!r.disableEmoji ? { emoji: panelEmoji(r.emoji, g) } : {}),
      custom_id: 'nx:rolepanel:' + id + ':' + index + suffix
    }))
  }));
}

export async function publishPanel(g, id, actor) {
  return serialized(g.id + ':publish:' + id, async () => {try{return await publishPanelUnlocked(g,id,actor)}catch(e){throw new AppError(publicationError(e),e instanceof AppError?e.status:502)}});
}

async function preparePanel(g, data, id, revision) {
  const d = { mode: 'multi', interface: 'button', ...data },
    all = opts(d).flatMap((x) => x.roles),
    roles = all.map((x) => g.roles.cache.get(x));
  const reserved = await reservedDashboardRoles(g.id);
  if (!roles.every((r) => safe(g, r) && !reserved.has(r.id))) {
    throw new AppError('Roles must have no guild permissions and be manageable');
  }
  const ch = await g.channels.fetch(d.channel);
  if (!ch?.isSendable()) {
    throw new AppError('Channel unavailable');
  }
  const payload = await renderGuildMessage(d.message, context(g, null, ch));
  const controls=panelComponents(id,d,roles,g,revision);
  const native=payload.flags===32768;
  payload.components = native?[...(payload.components??[]),...controls]:[...controls,...(payload.components??[])];
  if(native?componentCount(payload.components)>40:payload.components.length>5)throw new AppError('Panel exceeds the Discord component budget; shorten the message or reduce options');
  if (d.interface === 'reaction' && d.options?.some((option) => option.name)) {
    const legend = opts(d)
      .map((option) => {
        const emoji = g.emojis.cache.get(option.emoji);
        const display = emoji
          ? '<' + (emoji.animated ? 'a:' : ':') + emoji.name + ':' + emoji.id + '>'
          : option.emoji;
        return display + ' — ' + option.label;
      })
      .join('\n');
    if(native){payload.components.push({type:10,content:legend});if(componentCount(payload.components)>40||legend.length>4000)throw new AppError('Reaction labels exceed component budget');}
    else {
    const embeds = payload.embeds ?? [];
    const textSize = (embed) => {
      const e = embed.toJSON?.() ?? embed;
      return [
        e.title,
        e.description,
        e.author?.name,
        e.footer?.text,
        ...(e.fields ?? []).flatMap((f) => [f.name, f.value])
      ].reduce((total, value) => total + (value?.length ?? 0), 0);
    };
    if (
      embeds.length >= 10 ||
      legend.length > 4096 ||
      embeds.reduce((total, embed) => total + textSize(embed), 0) + legend.length + 12 > 6000
    ) {
      throw new AppError(
        'Reaction labels exceed the message embed budget; shorten the panel message or labels'
      );
    }
    payload.embeds = [...embeds, { title: 'Role choices', description: legend, color: 0x378bff }];
    }
  }
  return {d,roles,ch,payload,native,controls};
}

// Save and Discord sync share the same lock. Preflight the actual guild context
// before committing, so invalid optional links / component budgets cannot stale a live panel.
export async function saveAndPublishPanel(g, id, data, actor, revision, write, enableModule) {
  const execute = async () => {
    const nextRevision = id ? Number(revision) + 1 : 1;
    let prepared;
    if(data.enabled!==false)try{prepared=await preparePanel(g,data,id??'preview',nextRevision)}catch(error){throw new AppError(publicationError(error),error instanceof AppError?error.status:502)};
    const saved = await write();
    if (!prepared) return {...saved,revision:nextRevision,published:false};
    try {
      await enableModule();
      // New panels receive their database ID on insert. Only generated controls are rewritten.
      if (!id) for (const row of prepared.controls) for (const c of row.components)
        c.custom_id = c.custom_id.replace('nx:rolepanel:preview:', 'nx:rolepanel:'+saved.id+':');
      const result = await publishPanelUnlocked(g,saved.id,actor,prepared);
      return {...saved,revision:result.revision,published:true,messageId:result.id};
    } catch (error) {
      return {...saved,revision:nextRevision,published:false,publishError:publicationError(error)};
    }
  };
  return id ? serialized(g.id+':publish:'+id,execute) : execute();
}
function publicationError(error) {
  if (error instanceof AppError) return error.message;
  const messages={50013:'Discord: missing permissions (check Manage Roles, Send Messages, Read Message History and Add Reactions)',50001:'Discord: missing channel access',10003:'Discord: channel not found',50035:'Discord rejected the message format; check your embeds, emojis and components'};
  if (messages[error?.code]) return messages[error.code];
  logError('rolepanel.publish',error);
  return 'Discord or database sync failed; retry Save or Publish after checking bot connectivity';
}

async function publishPanelUnlocked(g, id, actor, prepared) {
  const row = (await q('record.get', [g.id, 'role_panels', id])).rows[0];
  if (!row || row.data.enabled === false) throw new AppError('Panel not found or disabled',404);
  const {d,roles,ch,payload,native} = prepared ?? await preparePanel(g,row.data,id,row.revision);
  const old = (await q('record.get', [g.id, 'role_panel_deployment', id])).rows[0];
  let msg;
  if (old?.data.channel === ch.id && (old.data.native??false)===native) {
    msg = await ch.messages.fetch({message:old.data.message,force:true}).catch(error => {if(Number(error.code)===10008)return null;throw error});
    if (msg?.author.id === g.client.user.id) {
      msg = await msg.edit({...payload, attachments:[]});
    } else {
      msg = null;
    }
  }
  if (!msg) {
    msg = await ch.send(payload);
  }
  // Record incomplete publication so retries update the same message.
  await q('record.role_panel_deployment.upsert', [
    g.id,
    id,
    { channel: ch.id, message: msg.id, revision: -1, componentVersion: 1,native },
    actor
  ]);
  // Clear obsolete reactions after a panel is changed; keep member reactions
  // on still-valid emoji mappings. Missing Manage Messages is reported.
  if (old?.data.message === msg.id) {
    const wanted = new Set(d.interface === 'reaction' ? opts(d, roles).map((r) => r.emoji) : []);
    for (const reaction of msg.reactions.cache.values()) {
      if (reaction.me && !wanted.has(reaction.emoji.id ?? reaction.emoji.name)) {
        await reaction.remove();
      }
    }
  }
  if (d.interface === 'reaction') {
    for (const r of opts(d, roles)) {
      if (![...msg.reactions.cache.values()].some(x=>x.me&&(x.emoji.id??x.emoji.name)===r.emoji)) await msg.react(g.emojis.cache.get(r.emoji) ?? r.emoji);
    }
  }
  await q('record.role_panel_deployment.upsert', [
    g.id,
    id,
    { channel: ch.id, message: msg.id, revision: row.revision, componentVersion: 1,native },
    actor
  ]);
  if (old && old.data.message !== msg.id) {
    // A moved panel is no longer actionable, even if old-message cleanup fails.
    try {
      const previousChannel = await g.channels.fetch(old.data.channel);
      const previousMessage = await previousChannel?.messages?.fetch(old.data.message);
      if (previousMessage?.author.id === g.client.user.id) {
        await previousMessage.edit({ components: [] });
      }
    } catch {}
  }
  await audit(g.id, actor, 'rolepanel.publish', { id, message: msg.id }).catch(e=>logError('rolepanel.audit',e));
  return { id: msg.id, revision:row.revision };
}

async function applySelection(g, row, member, action) {
  const id = row.id,
    d = row.data,
    options = opts(d);
  if (d.enabled === false) {
    throw new AppError('Panel disabled');
  }
  if (
    (d.requiredRole && !member.roles.cache.has(d.requiredRole)) ||
    ((d.allowedRoles??[]).length&&!d.allowedRoles.some(r=>member.roles.cache.has(r))) ||
    (d.blacklistRoles ?? []).some((x) => member.roles.cache.has(x))
  ) {
    throw new AppError('You do not meet panel role requirements');
  }
  const selected=action.kind==='menu'?action.selection:action.kind==='remove'?[]:[action.index];
  const messages=selected.filter(i=>messageOption(options[i])).map(i=>options[i]);
  const publicMessages=messages.filter(o=>o.action==='message').map(o=>o.message);
  const privateMessages=messages.filter(o=>o.action==='ephemeral').map(o=>o.message);
  const roleChoices=selected.filter(i=>!messageOption(options[i]));
  if(selected.length&&!roleChoices.length)return {roles:[],added:[],removed:[],publicMessages,privateMessages,notify:false};
  if(action.kind==='remove'&&messageOption(options[action.index]))return {roles:[],added:[],removed:[]};
  if(action.kind==='menu')action={...action,selection:roleChoices};
  if(d.mode==='remove'){
    const removed=[];const reserved=await reservedDashboardRoles(g.id);
    for(const rid of roleChoices.flatMap(i=>options[i].roles)){const r=g.roles.cache.get(rid);if(!safe(g,r)||reserved.has(r.id))throw new AppError('Role unavailable');if(member.roles.cache.has(rid)){await member.roles.remove(r);removed.push(rid);}await q('record.entitlement.delete',[g.id,id+':'+member.id+':'+rid]);}
    return {roles:[],added:[],removed,publicMessages,privateMessages,notify:roleChoices.some(i=>options[i].notify!==false)};
  }
  // One indexed member lookup, instead of one database round trip per option.
  const records = await getDatabase().collection('records').find({
    guild_id:g.id,kind:'panel_entitlement',actor:member.id,'data.panel':id,'data.user':member.id
  }).toArray();
  const {owned,stale,previous} = reconcilePanelOwnership(d,options,records,member.roles.cache,member.joinedTimestamp);
  // Do not adopt roles granted by staff or another panel. Forget only stale grants.
  await Promise.all(stale.map(record=>q('record.entitlement.delete',[g.id,record.id])));
  if (d.mode === 'binding' && !previous.length && records.length) {
    throw new AppError('Your previous binding choice is no longer available');
  }
  let desired;
  try {
    desired = planPanelSelection(d, options, previous, action);
  } catch (error) {
    throw new AppError(error.message);
  }
  const roles = desired.flatMap((i) => {const o=options[i];if(o.action==='random'){const held=o.roles.find(r=>owned.includes(r));return [held??o.roles[Math.floor(Math.random()*o.roles.length)]];}return o.roles;});
  const reserved = await reservedDashboardRoles(g.id);
  for (const rid of roles) {
    const r = g.roles.cache.get(rid);
    if (!safe(g, r) || reserved.has(r.id)) {
      throw new AppError('Role unavailable');
    }
    if (member.roles.cache.has(rid) && !owned.includes(rid)) {
      throw new AppError('A selected role was assigned outside this panel');
    }
  }
  const added = [], removed = [];
  for (const rid of owned.filter(x=>!roles.includes(x))) {
    const r=g.roles.cache.get(rid);
    if(member.roles.cache.has(rid)&&(!safe(g,r)||reserved.has(r.id))) throw new AppError('Former panel role no longer safe');
  }
  for (const rid of owned.filter((x) => !roles.includes(x))) {
    const r = g.roles.cache.get(rid);
    if (member.roles.cache.has(rid)) {
      if (!safe(g, r) || reserved.has(r.id)) {
        throw new AppError('Former panel role no longer safe');
      }
      await member.roles.remove(r);
      removed.push(rid);
    }
    await q('record.entitlement.delete', [g.id, id + ':' + member.id + ':' + rid]);
  }
  for (const rid of roles) {
    if (
      !member.roles.cache.has(rid) &&
      !(owned.includes(rid) && ['sticky', 'binding'].includes(d.mode))
    ) {
      await member.roles.add(rid);
      added.push(rid);
    }
    if (!owned.includes(rid)) {
      const key = id + ':' + member.id + ':' + rid,
        expires = d.temporaryMinutes ? Date.now() + d.temporaryMinutes * 60000 : 0;
      try { await q('record.entitlement.create', [
        g.id,
        key,
        { role: rid, panel: id, user: member.id, expires,joined:member.joinedTimestamp },
        member.id
      ]); } catch(error) {
        if(added.includes(rid)) await member.roles.remove(rid,'Nexus could not record role grant').catch(e=>logError('rolepanel.grant.rollback',e));
        throw error;
      }
      if (expires) {
        await getDatabase()
          .collection('jobs')
          .updateOne(
            { id: 'panelrole:' + key + ':' + expires },
            {
              $setOnInsert: {
                id: 'panelrole:' + key + ':' + expires,
                guild_id: g.id,
                kind: 'panel_role_expire',
                status: 'pending',
                due_at: new Date(expires),
                data: { key, user: member.id, role: rid, expires },
                error: null
              }
            },
            { upsert: true }
          );
      }
    }
  }
  await audit(g.id, member.id, 'rolepanel.select', { id, roles }).catch(e=>logError('rolepanel.audit',e));
  return { roles, added, removed,publicMessages,privateMessages,notify:(action.kind==='remove'?[action.index]:action.kind==='menu'&&!roleChoices.length?previous:roleChoices).some(i=>options[i].notify!==false) };
}

export async function expirePanelRole(g,d){
  return serialized(g.id+':'+d.key.split(':')[0]+':'+d.user,()=>expirePanelRoleUnlocked(g,d));
}
async function expirePanelRoleUnlocked(g, d) {
  const r = (await q('record.get', [g.id, 'panel_entitlement', d.key])).rows[0];
  if (!r || r.data.expires !== d.expires) {
    return;
  }
  const m = await g.members.fetch({user:d.user,force:true}).catch(e=>{if(e.code===10007)return null;throw e});
  if (m?.roles.cache.has(d.role) && (r.data.joined===undefined||r.data.joined===m.joinedTimestamp)) {
    if (!safe(g, g.roles.cache.get(d.role)) || !(await roleSafeForAssignment(g, g.roles.cache.get(d.role)))) {
      throw new AppError('Former panel role no longer safe');
    }
    await m.roles.remove(d.role, 'Nexus temporary role expired');
  }
  await q('record.entitlement.delete', [g.id, d.key]);
}

async function livePanel(g, id, channel, message) {
  const [settings, panel, deployment] = await Promise.all([
    config(g.id,'reaction_roles'), q('record.get',[g.id,'role_panels',id]),
    q('record.get',[g.id,'role_panel_deployment',id])
  ]);
  if (!settings.enabled) throw new AppError('Role panels disabled');
  const row=panel.rows[0], dep=deployment.rows[0];
  if (
    !row ||
    row.data.enabled === false ||
    !dep ||
    dep.data.revision !== row.revision ||
    dep.data.message !== message ||
    dep.data.channel !== channel
  ) {
    throw new AppError('Panel stale; ask staff to republish');
  }
  return {
    ...row,
    data: { mode: 'multi', interface: 'button', ...row.data },
    deployment: dep.data
  };
}

// Acknowledge actual Discord role changes, without notifying the role or channel.
export function roleSelectionResponse({roles=[],added=[],removed=[]}){
  const mentions=ids=>[...new Set(ids)].map(id=>/^\d{17,22}$/.test(id)?'<@&'+id+'>':'Unknown role').join(', ');
  const lines=[];
  if(added.length)lines.push('**✓ Role'+(added.length===1?' added':'s added')+'**\n'+mentions(added));
  if(removed.length)lines.push('**− Role'+(removed.length===1?' removed':'s removed')+'**\n'+mentions(removed));
  if(!lines.length)lines.push(roles.length?'Your selected roles are unchanged.\n'+mentions(roles):'No roles selected.');
  return {embeds:[{description:lines.join('\n\n').slice(0,4096),color:added.length?0x32a66a:removed.length?0xe07174:0x7494b7}],allowedMentions:{parse:[],repliedUser:false}};
}
export async function rolePanelInteraction(i) {
  if (!(i.isButton() || i.isStringSelectMenu()) || !i.customId.startsWith('nx:rolepanel:')) {
    return false;
  }
  await i.deferReply({ flags: 64 });
  const [, , id, index, revision] = i.customId.split(':');
  const changes = await serializeSelection(i.guildId + ':' + id + ':' + i.user.id, async () => {
    const [fresh,member] = await Promise.all([livePanel(i.guild,id,i.channelId,i.message.id),
      i.guild.members.fetch({user:i.user.id,force:true})]);
    if (fresh.deployment.componentVersion === 1 && revision !== String(fresh.revision)) {
      throw new AppError('Panel changed; use the latest message controls');
    }
    const options = opts(fresh.data);
    const valid = (x) => /^\d{1,2}$/.test(x) && Number(x) < options.length;
    if (i.isStringSelectMenu()) {
      if (index !== 'menu' || fresh.data.interface !== 'menu' || !i.values.every(valid)) {
        throw new AppError('Invalid selection');
      }
      return applySelection(i.guild, fresh, member, {
        kind: 'menu',
        selection: i.values.map(Number)
      });
    }
    if(index==='clear'&&fresh.data.interface==='menu'&&fresh.data.mode==='unique'&&fresh.data.removeOnToggle!==false)return applySelection(i.guild,fresh,member,{kind:'menu',selection:[]});
    if (!valid(index) || fresh.data.interface !== 'button') {
      throw new AppError('Invalid option');
    }
    return applySelection(i.guild, fresh, member, { kind: 'toggle', index: Number(index) });
  });
  for(const content of changes.publicMessages??[])await i.channel.send({content,allowedMentions:{parse:[]}});
  if(changes.privateMessages?.length)await i.editReply({content:changes.privateMessages.join('\n').slice(0,2000),allowedMentions:{parse:[]}});
  else await i.editReply(changes.notify===false?{content:'Option completed.',allowedMentions:{parse:[]}}:roleSelectionResponse(changes));
  return true;
}

export async function rolePanelReaction(reaction, user, add) {
  const g = reaction.message.guild;
  if (!g) {
    return;
  }
  const dep = await getDatabase().collection('records').findOne({
    guild_id: g.id,
    kind: 'role_panel_deployment',
    'data.message': reaction.message.id,
    'data.channel': reaction.message.channelId
  });
  if (!dep) {
    return;
  }
  await serializeSelection(g.id + ':' + dep.id + ':' + user.id, async () => {
    const row = await livePanel(g, dep.id, reaction.message.channelId, reaction.message.id);
    if (row.data.interface !== 'reaction') {
      return;
    }
    const options = opts(row.data);
    const index = options.findIndex((x) => x.emoji === (reaction.emoji.id ?? reaction.emoji.name));
    if (index < 0) {
      return;
    }
    const member = await g.members.fetch({ user: user.id, force: true });
    let result;
    try{result=await applySelection(g,row,member,{kind:add?'add':'remove',index});}
    catch(error){
      if(!(error instanceof AppError))throw error;
      if(add){
        // Undo a rejected unique choice so the same reaction can be selected later.
        if(row.data.mode==='unique')await reaction.users?.remove(user.id).catch(()=>{});
        if(options[index].notify!==false)await member.send({content:error.message,allowedMentions:{parse:[]}}).catch(()=>{});
      }
      return;
    }
    for(const content of result.publicMessages??[])await reaction.message.channel.send({content,allowedMentions:{parse:[]}});
    if(result.notify&&(result.added.length||result.removed.length))await member.send(roleSelectionResponse(result)).catch(()=>{});
  });
}

// Sticky roles are restored only when the member actually held them at departure.
export async function rememberStickyPanelRoles(member) {
  if (member.partial || member.user?.bot) {
    return;
  }
  const db = getDatabase();
  const rows = await db
    .collection('records')
    .find({
      guild_id: member.guild.id,
      kind: 'panel_entitlement',
      'data.user': member.id
    })
    .toArray();
  for (const entitlement of rows) {
    const panel = (await q('record.get', [member.guild.id, 'role_panels', entitlement.data.panel]))
      .rows[0];
    if (panel?.data.mode !== 'sticky') {
      continue;
    }
    await db
      .collection('records')
      .updateOne(
        { guild_id: member.guild.id, kind: 'panel_entitlement', id: entitlement.id },
        { $set: { 'data.restoreOnJoin': member.roles.cache.has(entitlement.data.role) } }
      );
  }
}

export async function restoreStickyPanelRoles(member) {
  const guild = member.guild;
  if (member.user.bot || !(await config(guild.id, 'reaction_roles')).enabled) {
    return;
  }
  const db = getDatabase();
  const rows = await db
    .collection('records')
    .find({
      guild_id: guild.id,
      kind: 'panel_entitlement',
      'data.user': member.id,
      'data.restoreOnJoin': true
    })
    .toArray();
  for (const entitlement of rows) {
    const d = entitlement.data;
    const panel = (await q('record.get', [guild.id, 'role_panels', d.panel])).rows[0];
    if (
      !panel ||
      panel.data.enabled === false ||
      panel.data.mode !== 'sticky' ||
      (d.expires && d.expires <= Date.now()) ||
      !opts(panel.data).some((o) => o.roles.includes(d.role)) ||
      (panel.data.requiredRole && !member.roles.cache.has(panel.data.requiredRole)) ||
      (panel.data.blacklistRoles ?? []).some((id) => member.roles.cache.has(id)) ||
      (!safe(guild, guild.roles.cache.get(d.role)) || !(await roleSafeForAssignment(guild, guild.roles.cache.get(d.role))))
    ) {
      continue;
    }
    if (!member.roles.cache.has(d.role)) {
      await member.roles.add(d.role, 'Nexus sticky reaction role restored');
    }
    await db
      .collection('records')
      .updateOne(
        { guild_id: guild.id, kind: 'panel_entitlement', id: entitlement.id },
        { $set: { 'data.restoreOnJoin': false } }
      );
    await audit(guild.id, member.id, 'rolepanel.sticky.restore', { panel: d.panel, role: d.role });
  }
}

// A role manually removed before expiry is no longer owned by the panel.
export async function detachExpiredPanelGrants(old,m){
 if(old.partial||m.partial)return;
 const removed=[...old.roles.cache.keys()].filter(id=>!m.roles.cache.has(id));if(!removed.length)return;
 const records=getDatabase().collection('records');
 const entitlements=await records.find({guild_id:m.guild.id,kind:'panel_entitlement','data.user':m.id,'data.role':{$in:removed},'data.expires':{$gt:0}}).toArray();
 for(const r of entitlements)await serialized(m.guild.id+':'+r.data.panel+':'+m.id,async()=>{if(!m.guild.members.cache.get(m.id)?.roles.cache.has(r.data.role))await records.deleteOne({guild_id:m.guild.id,kind:'panel_entitlement',id:r.id,'data.expires':r.data.expires});});
}
