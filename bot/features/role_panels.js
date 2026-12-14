import {
  panelOptions as opts,
  panelLimit as limit,
  panelCapacity,
  planPanelSelection, buttonOptionRows
} from './role_panel_rules.js';
import { q, audit, getDatabase } from '../global_addons/db.js';
import { roleSafe, reservedDashboardRoles, roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { AppError } from '../global_addons/error_logger.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { config } from '../global_addons/config_service.js';

const styles = { primary: 1, secondary: 2, success: 3, danger: 4 };

const safe = (g, r) => roleSafe(g, r) && r.permissions.bitfield === 0n;
const messageOption=o=>['message','ephemeral'].includes(o.action);
const componentCount=nodes=>nodes.reduce((n,c)=>n+1+componentCount(c.components??[])+(c.accessory?1:0),0);

// One runtime instance serves the guild. Serialize a member's changes to one panel.
const pending = new Map();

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
    return [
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
  return serialized(g.id + ':publish:' + id, () => publishPanelUnlocked(g, id, actor));
}

async function publishPanelUnlocked(g, id, actor) {
  const row = (await q('record.get', [g.id, 'role_panels', id])).rows[0];
  if (!row || row.data.enabled === false) {
    throw new AppError('Panel not found or disabled', 404);
  }
  const d = { mode: 'multi', interface: 'button', ...row.data },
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
  const controls=panelComponents(id,d,roles,g,row.revision);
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
  const old = (await q('record.get', [g.id, 'role_panel_deployment', id])).rows[0];
  let msg;
  if (old?.data.channel === ch.id && (old.data.native??false)===native) {
    msg = await ch.messages.fetch(old.data.message).catch(() => null);
    if (msg?.author.id === g.client.user.id) {
      msg = await msg.edit(payload);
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
      await msg.react(g.emojis.cache.get(r.emoji) ?? r.emoji);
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
  await audit(g.id, actor, 'rolepanel.publish', { id, message: msg.id });
  return { id: msg.id };
}

async function applySelection(g, row, member, action) {
  const id = row.id,
    d = row.data,
    options = opts(d),
    ids = options.flatMap((o) => o.roles),
    owned = [];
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
  for (const rid of ids) {
    const key = id + ':' + member.id + ':' + rid,
      entitlement = (await q('record.get', [g.id, 'panel_entitlement', key])).rows[0];
    if (entitlement) {
      owned.push(rid);
    }
  }
  const previous = options
    .map((o, i) => {
      // A partially completed binding must not allow switching to another choice.
      if(messageOption(o))return -1;
      const held =
        d.mode === 'binding'||o.action==='random'
          ? o.roles.some((r) => owned.includes(r))
          : o.roles.every((r) => owned.includes(r));
      return held ? i : -1;
    })
    .filter((x) => x >= 0);
  if (d.mode === 'binding' && !previous.length) {
    const former = await getDatabase().collection('records').findOne({
      guild_id: g.id,
      kind: 'panel_entitlement',
      'data.panel': id,
      'data.user': member.id
    });
    if (former) {
      throw new AppError('Your previous binding choice is no longer available');
    }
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
      await q('record.entitlement.create', [
        g.id,
        key,
        { role: rid, panel: id, user: member.id, expires,joined:member.joinedTimestamp },
        member.id
      ]);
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
  await audit(g.id, member.id, 'rolepanel.select', { id, roles });
  return { roles, added, removed,publicMessages,privateMessages,notify:(action.kind==='remove'?[action.index]:roleChoices).some(i=>options[i].notify!==false) };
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
  if (!(await config(g.id, 'reaction_roles')).enabled) {
    throw new AppError('Role panels disabled');
  }
  const row = (await q('record.get', [g.id, 'role_panels', id])).rows[0],
    dep = (await q('record.get', [g.id, 'role_panel_deployment', id])).rows[0];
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
  await livePanel(i.guild, id, i.channelId, i.message.id);
  if (!(await cooldown(i.guildId, 'rolepanel:' + id, i.user.id, 5))) {
    throw new AppError('Wait before selecting again');
  }
  const changes = await serialized(i.guildId + ':' + id + ':' + i.user.id, async () => {
    const fresh = await livePanel(i.guild, id, i.channelId, i.message.id);
    if (fresh.deployment.componentVersion === 1 && revision !== String(fresh.revision)) {
      throw new AppError('Panel changed; use the latest message controls');
    }
    const member = await i.guild.members.fetch({ user: i.user.id, force: true });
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
  await serialized(g.id + ':' + dep.id + ':' + user.id, async () => {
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
    const result=await applySelection(g, row, member, { kind: add ? 'add' : 'remove', index });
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
