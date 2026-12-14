import {translationDescription,translationOptions} from '../../shared/translation.js';
import {translateNow,translateSetting} from '../features/translation.js';
import {roastTriggerOptions} from '../../shared/auto_roast_schema.js';
import {roastPayload} from '../features/roast_payload.js';
import {interactions,gameCatalog} from '../../shared/social_game_settings.js';
import {colourRoleCommand} from '../features/colour_roles.js';
import {extraGameKeys,startExtraGame,assertGame,recordGameStart} from '../features/minigames_extra.js';
import {logEvent} from '../features/automod_logs_feature.js';
import { statsPayload } from '../features/stats_v11.js';
import { manageCasualWelcome } from '../features/casual_welcome.js';
import {auditColors} from '../../shared/log_design.js';
import { AppError } from '../global_addons/error_logger.js';
import { randomInt, randomUUID } from 'node:crypto';
import { PermissionFlagsBits as P, AuditLogEvent } from 'discord.js';
import { command, string, user, role, integer, text, num, target, reply, requireThat } from './common.js';
import { getDatabase, q, audit } from '../global_addons/db.js';
import { config, getConfig, save } from '../global_addons/config_service.js';
import { guardTarget, roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { enforceModeratorPolicy, warningEdit } from '../features/moderation_plus.js';
import { recordCase } from '../features/automod_logs_feature.js';
import { validateRecord, writeRecord } from '../global_addons/collections.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { lookup } from '../features/utility_plus.js';
import { relationship, socialAllowed } from '../features/social_relationships.js';
import { communityPlus } from '../features/community_plus.js';
import { extendedTicket, closeSupport } from '../features/support_panels.js';
import { startManagedGiveaway, manageGiveaway } from '../features/giveaway_manager.js';
import { economyActivity } from '../features/next_economy.js';
import { interactionAction, mediaSearch, xkcd, illustratedCard, imageCategory, colourChallenge } from '../features/next_content.js';
import { animalPicture } from '../features/animal_pictures.js';
import { getCompliment, getRoast, getComplaint, memeResponse, externalMemeCategories } from '../features/fun_content.js';
import { normalizeItem } from '../features/shop_market.js';
import { cooldown, cooldownMessage } from '../global_addons/cooldown_manager.js';
import { manageMessageTrigger, manageRoastTrigger, keywordRoast } from '../features/message_triggers.js';
const records = () => getDatabase().collection('records');
const cases = () => getDatabase().collection('cases');
const rows = async (g, k) => (await q('record.list', [g, k])).rows;
const choice = (name, description, values, required = true) => ({
  type: 3,
  name,
  description,
  required,
  choices: values.map(value => ({
    name: value,
    value
  }))
});
const channel = (name = 'channel', required = true) => ({
  type: 7,
  name,
  description: 'Discord channel',
  required
});
const boolean = (name, description, required = true) => ({
  type: 5,
  name,
  description,
  required
});
const attachment = (name = 'image') => ({
  type: 11,
  name,
  description: 'Discord image attachment',
  required: true
});
const sub = (name, description, options, run, permission = 0n, module = null) => ({
  name,
  description,
  options,
  run,
  permission,
  module
});
const list = (a, empty = 'Nothing to display.') => a.join('\n').slice(0, 3900) || empty;
const reason = string('reason', 'Reason for this action');
const id = () => integer('case_id');
const group = (name, description, children, permission = 0n, module = null) => {
  const c = command(name, description, children.map(x => x.type === 2 ? {
    type: 2,
    name: x.name,
    description: x.description,
    options: x.options
  } : {
    type: 1,
    name: x.name,
    description: x.description,
    options: x.options
  }), async i => {
    const groupName = i.options.getSubcommandGroup(false);
    if (groupName) {
      const g = children.find(x => x.type === 2 && x.name === groupName);
      requireThat(g, 'Unknown command group');
      return g.run(i);
    }
    const child = children.find(x => x.name === i.options.getSubcommand());
    requireThat(child, 'Unknown command');
    if (child.permission) requireThat(i.memberPermissions.has(child.permission), 'You need the appropriate Discord permission for this action.');
    if (child.module) requireThat((await config(i.guildId, child.module)).enabled, 'This feature is disabled in this server.');
    const legacyPaths = [child.old !== name ? child.old : null, child.legacyPath, child.previousCommand].filter(Boolean);
    for (const legacyPath of new Set(legacyPaths)) {
      const old = (await q('record.command_settings.get', [i.guildId, legacyPath])).rows[0]?.data;
      requireThat(old?.enabled !== false && (!old?.channel || old.channel === i.channelId) && (!old?.allowRole || i.member.roles.cache.has(old.allowRole)) && (!old?.denyRole || !i.member.roles.cache.has(old.denyRole)), 'Command restricted by its previous configuration.');
      if (old?.cooldown && !(await cooldown(i.guildId, 'cmd:' + legacyPath, i.user.id, old.cooldown))) throw new AppError(await cooldownMessage(i.guildId, 'cmd:' + legacyPath, i.user.id, name + ' ' + child.name));
    }
    return child.run(i);
  }, permission, module);
  c.childPermissions = Object.fromEntries(children.filter(x => x.type !== 2).map(x => [x.name, x.permission || permission]));
  return c;
};
async function moderationTarget(i, u = target(i)) {
  const m = await i.guild.members.fetch(u.id);
  guardTarget(i, m);
  await enforceModeratorPolicy(i, m);
  return m;
}
async function getCase(i) {
  const c = await cases().findOne({
    guild_id: i.guildId,
    id: num(i, 'case_id')
  });
  requireThat(c, 'Case not found.');
  return c;
}
async function protectCase(i, c) {
  const m = await i.guild.members.fetch(c.target).catch(() => null);
  if (m) {
    guardTarget(i, m);
    await enforceModeratorPolicy(i, m);
  }
}
async function configIgnore(i, kind) {
  const c = await getConfig(i.guildId, 'settings'),
    key = 'ignored' + kind[0].toUpperCase() + kind.slice(1) + 's';
  const selected = kind === 'role' ? i.options.getRole('role') : kind === 'channel' ? i.options.getChannel('channel') : target(i);
  requireThat(selected.id !== i.guild.ownerId && selected.id !== i.guildId, 'The server owner and everyone role cannot be blocked.');
  const ids = new Set(kind === 'user' ? (c.value[key] ?? '').split(',').map(x => x.trim()).filter(Boolean) : c.value[key] ?? []);
  if (ids.has(selected.id)) ids.delete(selected.id);else ids.add(selected.id);
  await save(i.guild, 'settings', {
    ...c.value,
    [key]: kind === 'user' ? [...ids].join(',') : [...ids]
  }, c.revision, i.user.id);
  return reply(i, ids.has(selected.id) ? 'Command access restricted.' : 'Command access restored.');
}
async function namedRecords(i, kind, op) {
  const name = text(i, 'name')?.trim().toLowerCase();
  if (op === 'list') return reply(i, list((await rows(i.guildId, kind)).filter(x => kind !== 'command_triggers' || i.memberPermissions.has(P.ManageGuild) || x.data.enabled !== false).map(x => '**' + x.data.name + '**')));
  const current = (await q('record.find_name', [i.guildId, kind, name])).rows[0];
  if (op === 'remove') {
    requireThat(current, 'Name not found.');
    requireThat((await q('record.version_delete', [i.guildId, kind, current.id, current.revision])).rowCount, 'Record changed; refresh.');
  } else {
    requireThat(name && /^[a-z0-9_-]{1,32}$/.test(name), 'Use 1–32 letters, numbers, hyphens or underscores.');
    requireThat(!current, 'This name already exists.');
    const data = validateRecord(i.guild, kind, {
      name,
      message: {
        content: text(i, 'response')
      }
    });
    await writeRecord(i.guild, kind, data, i.user.id);
  }
  await audit(i.guildId, i.user.id, kind + '.' + op, {
    name
  });
  return reply(i, op === 'remove' ? 'Removed ' + name + '.' : 'Created ' + name + '.');
}
async function asset(i, kind, op) {
  const isEmoji = kind === 'emoji',
    manager = isEmoji ? i.guild.emojis : i.guild.stickers;
  const raw = text(i, 'id'),
    image = i.options.getAttachment('image', false);
  if (op === 'add' || op === 'steal') {
    const name = text(i, 'name');
    requireThat(/^[a-zA-Z0-9_]{2,30}$/.test(name), 'Use 2–30 letters, digits or underscores.');
    let url = image?.url;
    if (op === 'steal') {
      const match = /^<(a?):[a-zA-Z0-9_]+:(\d{17,20})>$/.exec(text(i, 'emoji'));
      requireThat(match, 'Paste a custom Discord emoji.');
      url = 'https://cdn.discordapp.com/emojis/' + match[2] + (match[1] ? '.gif' : '.png');
    }
    requireThat(url && new URL(url).protocol === 'https:' && ['cdn.discordapp.com', 'media.discordapp.net'].includes(new URL(url).hostname) && (!image || image.size <= 512000), 'Use a Discord-hosted image under 500 KB.');
    const created = await manager.create(isEmoji ? {
      name,
      attachment: url,
      reason: 'Nexus emoji management'
    } : {
      name,
      file: url,
      tags: '✨',
      description: 'Server sticker'
    });
    return reply(i, 'Created **' + created.name + '**.');
  }
  requireThat(/^\d{17,20}$/.test(raw ?? ''), 'Enter a Discord asset ID.');
  const item = await manager.fetch(raw);
  requireThat(item, 'Asset not found.');
  if (op === 'image') return reply(i, {
    embeds: [{
      title: item.name,
      image: {
        url: isEmoji ? item.imageURL() : item.url
      },
      color: 0x378bff
    }]
  });
  if (op === 'rename') await item.setName(text(i, 'name'), 'Nexus asset management');else await item.delete('Nexus asset management');
  return reply(i, op === 'remove' ? 'Asset deleted.' : 'Asset renamed.');
}
export function calculate(input) {
  const v = input.replace(/\s/g, '');
  requireThat(v.length <= 200 && /^[\d.+*/%()^-]+$/.test(v), 'Use numbers, parentheses and + − * / % ^.');
  const tokens = v.match(/\d*\.?\d+|[+*/%()^-]/g) ?? [];
  requireThat(tokens.join('') === v, 'Invalid expression.');
  let n = 0;
  const atom = () => {
    const t = tokens[n++];
    if (t === '(') {
      const z = expr();
      requireThat(tokens[n++] === ')', 'Missing closing parenthesis.');
      return z;
    }
    if (t === '-' || t === '+') return (t === '-' ? -1 : 1) * power();
    requireThat(t !== undefined && Number.isFinite(Number(t)), 'Expected a number.');
    return Number(t);
  };
  const power = () => {
    let a = atom();
    if (tokens[n] === '^') {
      n++;
      a = a ** power();
    }
    return a;
  };
  const mult = () => {
    let a = power();
    while (['*', '/', '%'].includes(tokens[n])) {
      const op = tokens[n++],
        b = power();
      a = op === '*' ? a * b : op === '/' ? a / b : a % b;
    }
    return a;
  };
  const expr = () => {
    let a = mult();
    while (['+', '-'].includes(tokens[n])) {
      const op = tokens[n++],
        b = mult();
      a = op === '+' ? a + b : a - b;
    }
    return a;
  };
  const result = expr();
  requireThat(n === tokens.length && Number.isFinite(result), 'That expression has no finite result.');
  return result;
}
async function stats(i, member) {
  return i.editReply(await statsPayload(i,member?target(i).id:'',text(i,'type')==='vc'?'voice':text(i,'type')==='text'?'messages':'overview'));
}
async function autoRoast(i, op) {
  const r = await records().findOne({
    guild_id: i.guildId,
    kind: 'auto_roast',
    id: i.user.id
  });
  if (op === 'hourly-list') return reply(i, r ? 'You have opted in.' : 'You have not opted in.');
  if (op === 'remove') {
    if (r) await q('record.version_delete', [i.guildId, 'auto_roast', r.id, r.revision]);
  } else if (!r) await q('record.create', [i.guildId, 'auto_roast', i.user.id, '{}', i.user.id]);
  return reply(i, op === 'remove' ? 'Automatic roasts disabled for you.' : 'Opted in. At most one friendly roast per hour.');
}
export async function automaticRoast(m) {
  if (await keywordRoast(m)) return;
  if (m.author.bot || !(await socialAllowed(m.guildId, m.author.id)) || (await config(m.guildId, 'social')).enabled === false) return;
  if (!(await records().findOne({
    guild_id: m.guildId,
    kind: 'auto_roast',
    id: m.author.id
  }))) return;
  if (!(await cooldown(m.guildId, 'auto-roast', m.author.id, 3600))) return;
  await m.reply(roastPayload(m.author.id,getRoast(m.guildId)));
}
export function upgradeCategories(categories, allExtra = []) {
  const all = new Map([...Object.values(categories).flat(), ...allExtra].map(c => [c.name, c]));
  const removed = new Set();
  const old = (root, name = root, description) => {
    const c = all.get(root);
    if (!c) throw Error('Missing ' + root);
    removed.add(root);
    return {
      ...sub(name, description ?? c.description, c.options, c.run, c.permission, c.module),
      old: root,
      legacyPath: c.legacyPath,
      previousCommand: c.previousCommand
    };
  };
  const add = (category, ...commands) => {
    (categories[category] ??= []).push(...commands);
  };
  const cmd = (...args) => command(...args);
  const install = (category, name, description, children, perm = 0n, module = null) => {
    removed.add(name);
    add(category, group(name, description, children, perm, module));
  };
  // New group roots are distinguished from the original objects, which are removed below.
  const originals = new Set(Object.values(categories).flat());
  install('Moderation', 'ban', 'Ban members and review the server ban list', [old('ban', 'add', 'Ban a member with an audited reason'), sub('list', 'List recent active bans', [], async i => reply(i, list([...(await i.guild.bans.fetch()).values()].slice(0, 25).map(x => x.user.username + ' · ' + x.user.id + ' · ' + (x.reason ?? 'No reason')))), P.BanMembers), sub('check', 'Inspect a user’s ban and recorded actor', [string('user_id', 'Discord user ID')], async i => {
    const u = text(i, 'user_id');
    const b = await i.guild.bans.fetch(u).catch(() => null);
    requireThat(b, 'No active ban found.');
    const c = await cases().find({
      guild_id: i.guildId,
      target: u,
      kind: {
        $in: ['ban', 'tempban']
      }
    }).sort({
      id: -1
    }).limit(1).next();
    return reply(i, '**' + b.user.username + '**\nReason: ' + (b.reason ?? c?.reason ?? 'Not recorded') + '\nActor: ' + (c?.actor ? '<@' + c.actor + '>' : 'Unknown') + '\nDate: ' + (c?.created_at ?? 'Unknown'));
  }, P.BanMembers)], P.BanMembers);
  install('Moderation', 'warn', 'Manage member warnings and warning points', [old('warn', 'add', 'Issue a warning and record points'), old('warnings', 'list', 'View a member’s active warnings'), old('clearwarns', 'clear', 'Forgive all active warnings'), sub('remove', 'Forgive an individual warning', [id()], async i => {
    const c = await getCase(i);
    await protectCase(i, c);
    await warningEdit(i.guild, c.id, 'forgive', null, i.user.id);
    await logEvent(i.guild,'moderation_warn_remove','Warning forgiven',null,c.target,{id:c.id,actorId:i.user.id}).catch(()=>{});
    return reply(i, 'Warning forgiven.');
  }, P.ModerateMembers)], P.ModerateMembers);
  install('Moderation', 'lock', 'Lock channels and inspect Nexus locks', [old('lock', 'channel', 'Lock the current channel'), sub('list', 'List saved channel locks', [], async i => reply(i, list((await rows(i.guildId, 'locks')).map(x => '<#' + x.id + '>'))), P.ManageChannels)], P.ManageChannels);
  install('Moderation', 'purne', 'Remove recent messages by member or author type', [old('purgetype', 'type', 'Remove bot or human messages'), old('purge', 'user', 'Remove recent messages from a chosen member')], P.ManageMessages);
  add('Moderation', cmd('mute', 'Temporarily restrict a member using Discord timeout', all.get('timeout').options, all.get('timeout').run, P.ModerateMembers), cmd('untimeout', 'Remove a Discord timeout from a member', all.get('unmute').options, all.get('unmute').run, P.ModerateMembers), group('note', 'Manage private moderator notes', [sub('add', 'Record a private staff note', [user(), reason], async i => {
    const m = await moderationTarget(i);
    const r = (await q('case.create', [i.guildId, m.id, i.user.id, 'note', text(i, 'reason')])).rows[0];
    await audit(i.guildId, i.user.id, 'note.add', {
      id: r.id,
      target: m.id
    });
    await logEvent(i.guild,'moderation_note_add','Private staff note recorded',null,m.id,{id:r.id,actorId:i.user.id,caseAction:'note'}).catch(()=>{});
    return reply(i, 'Note recorded.');
  }), sub('list', 'List private moderator notes', [user()], async i => reply(i, list((await cases().find({
    guild_id: i.guildId,
    target: target(i).id,
    kind: 'note',
    active: true
  }).sort({
    id: -1
  }).limit(25).toArray()).map(x => '#' + x.id + ' · ' + x.reason)))), sub('remove', 'Deactivate a moderator note', [id()], async i => {
    const c = await getCase(i);
    await protectCase(i, c);
    requireThat(c.kind === 'note', 'Not a note.');
    await cases().updateOne({
      guild_id: i.guildId,
      id: c.id
    }, {
      $set: {
        active: false
      }
    });
    await audit(i.guildId, i.user.id, 'note.remove', {
      id: c.id
    });
    await logEvent(i.guild,'moderation_note_remove','Private staff note removed',null,c.target,{id:c.id,actorId:i.user.id}).catch(()=>{});
    return reply(i, 'Note removed.');
  })], P.ModerateMembers), cmd('reason', 'Amend a case reason while preserving the previous value', [id(), reason], async i => {
    const c = await getCase(i);
    await protectCase(i, c);
    const r = await cases().updateOne({
      guild_id: i.guildId,
      id: c.id,
      reason: c.reason
    }, {
      $set: {
        reason: text(i, 'reason')
      },
      $push: {
        reasonHistory: {
          reason: c.reason,
          actor: i.user.id,
          at: new Date()
        }
      }
    });
    requireThat(r.modifiedCount, 'Case unchanged or modified concurrently.');
    await audit(i.guildId, i.user.id, 'case.reason', {
      id: c.id
    });
    await logEvent(i.guild,'moderation_case_update','Case reason updated',null,c.target,{id:c.id,actorId:i.user.id}).catch(()=>{});
    return reply(i, 'Case reason updated.');
  }, P.ModerateMembers));
  add('Manager', group('role', 'Assign or remove safe member roles', [...['add', 'remove'].map(op => sub(op, op === 'add' ? 'Assign a role to a member' : 'Remove a role from a member', [user(), role()], async i => {
    const m = await moderationTarget(i),
      r = i.options.getRole('role');
    requireThat((await roleSafeForAssignment(i.guild, r)) && m.manageable && (i.user.id === i.guild.ownerId || i.member.roles.highest.comparePositionTo(r) > 0), 'Role cannot be managed safely.');
    await m.roles[op](r, 'Nexus role management');
    await audit(i.guildId, i.user.id, 'role.' + op, {
      target: m.id,
      role: r.id
    });
    return reply(i, 'Role ' + (op === 'add' ? 'assigned' : 'removed') + '.');
  })), old('temprole', 'temporary', 'Assign the configured temporary role')], P.ManageRoles), cmd('setnick', 'Set a member’s server nickname', [user(), string('nickname', 'New nickname')], async i => {
    const m = await moderationTarget(i);
    requireThat(m.manageable, 'Bot role is too low.');
    await m.setNickname(text(i, 'nickname').slice(0, 32));
    return reply(i, 'Nickname updated.');
  }, P.ManageNicknames), group('ignore', 'Manage role, channel and user command access', [sub('list', 'Show existing command restrictions', [], async i => {
    const s = await config(i.guildId, 'settings');
    return reply(i, ['Roles: ' + (s.ignoredRoles ?? []).map(x => '<@&' + x + '>').join(' '), 'Channels: ' + (s.ignoredChannels ?? []).map(x => '<#' + x + '>').join(' '), 'Users: ' + (s.ignoredUsers ?? '').split(',').filter(Boolean).map(x => '<@' + x + '>').join(' ')].join('\n'));
  }), ...['role', 'channel', 'user'].map(k => sub(k, 'Toggle command access for a ' + k, [k === 'role' ? role() : k === 'channel' ? channel() : user()], i => configIgnore(i, k)))], P.ManageGuild), cmd('announce', 'Send a plain announcement or a saved message template', [channel(), choice('type', 'Message format', ['plain', 'template']), string('message', 'Message text or saved template name')], async i => {
    const ch = i.options.getChannel('channel');
    requireThat(ch.isSendable() && ch.permissionsFor(i.member).has(P.SendMessages) && ch.permissionsFor(i.guild.members.me).has(P.SendMessages), 'Channel unavailable or forbidden.');
    let message = {
      content: text(i, 'message'),
      allowedMentions: {
        parse: []
      }
    };
    if (text(i, 'type') === 'template') {
      const r = (await rows(i.guildId, 'templates')).find(x => x.data.name.toLowerCase() === text(i, 'message').toLowerCase());
      requireThat(r, 'Template not found.');
      message = await renderGuildMessage(r.data.message, context(i.guild, i.user, ch));
    }
    await ch.send(message);
    return reply(i, 'Announcement sent to <#' + ch.id + '>.');
  }, P.ManageGuild));
  add('Statistics', group('stats', 'View recorded server and member activity', [sub('server', 'View server activity over the last week', [{...choice('type', 'Activity type', ['vc', 'text']),required:false}], i => stats(i, false)), sub('member', 'View a member’s activity over the last week', [{...choice('type', 'Activity type', ['vc', 'text']),required:false}, user('user', false)], i => stats(i, true))], 0n, 'analytics'));
  install('Utilities', 'afk', 'Manage your away status', [old('afk', 'set', 'Set an away status'), sub('remove', 'Clear your away status', [], async i => {
    await q('record.afk.delete', [i.guildId, i.user.id]);
    return reply(i, 'Away status cleared.');
  }), sub('toggle', 'Toggle your away status', [], async i => {
    const r = (await q('record.afk.get', [i.guildId, i.user.id])).rows[0];
    if (r) await q('record.afk.delete', [i.guildId, i.user.id]);else await q('record.afk.upsert', [i.guildId, i.user.id, '{"reason":"Away"}']);
    return reply(i, r ? 'You are back.' : 'You are now away.');
  }), sub('list', 'View members with away status', [], async i => reply(i, list((await rows(i.guildId, 'afk')).map(x => '<@' + x.id + '> · ' + x.data.reason))))]);
  install('Utilities', 'birthday', 'Manage your optional birthday', [old('birthday', 'set', 'Save your birthday without a birth year'), old('birthday-remove', 'remove', 'Remove your birthday'), sub('show', 'View your saved birthday', [], async i => {
    const r = (await q('record.get', [i.guildId, 'birthday', i.user.id])).rows[0];
    return reply(i, r ? r.data.day + '/' + r.data.month + ' (day/month)' : 'No birthday saved.');
  })], 0n, 'birthdays');
  install('Utilities', 'faction', 'Join, leave or browse community factions', [old('faction', 'join', 'Join a configured faction'), sub('leave', 'Leave a configured faction', [string('name', 'Faction name')], async i => {
    const r = (await q('record.factions.find_name', [i.guildId, text(i, 'name').toLowerCase()])).rows[0];
    const role = i.guild.roles.cache.get(r?.data.role);
    requireThat((await roleSafeForAssignment(i.guild, role)) && role.permissions.bitfield === 0n, 'Faction unavailable.');
    requireThat((await config(i.guildId,'factions')).enabled,'Factions are disabled');
    requireThat(i.member.roles.cache.has(role.id),'You do not belong to this faction');
    requireThat(await cooldown(i.guildId,'faction.change','guild',(await config(i.guildId,'factions')).guildCooldown??0),'Faction changes are temporarily on cooldown in this server.');
    await i.member.roles.remove(role);
    return reply(i, 'Faction left.');
  }), sub('list', 'List configured factions', [], async i => reply(i, list((await rows(i.guildId, 'factions')).map(x => x.data.name+(x.data.description?' — '+x.data.description:'')))))],0n,'factions');
  install('Utilities', 'giveaway', 'Create and manage community giveaways', [sub('start', 'Schedule a new giveaway in this channel', [string('prize', 'Prize name'), integer('minutes', 1, 43200), integer('winners', 1, 20)], async i => {
    const r = await startManagedGiveaway(i.guild, {
      channel: i.channelId,
      prize: text(i, 'prize'),
      minutes: num(i, 'minutes'),
      winners: num(i, 'winners')
    }, i.user.id);
    return reply(i, 'Giveaway scheduled · ' + r.id);
  }), ...['end', 'reroll', 'delete'].map(op => sub(op, op === 'delete' ? 'Cancel an active giveaway' : 'Manage giveaway ' + op, [string('id', 'Giveaway ID')], async i => {
    await manageGiveaway(i.guild, text(i, 'id'), op === 'delete' ? 'cancel' : op, i.user.id);
    return reply(i, 'Giveaway ' + op + ' completed.');
  }))], P.ManageMessages, 'giveaways');
  install('Utilities', 'remindme', 'Schedule and view your private reminders', [old('remind', 'add', 'Schedule a reminder delivered by DM'), sub('list', 'List pending reminders', [], async i => reply(i, list((await getDatabase().collection('jobs').find({
    guild_id: i.guildId,
    kind: 'remind',
    'data.user': i.user.id,
    status: 'pending'
  }).sort({
    due_at: 1
  }).limit(25).toArray()).map(x => x.data.message + ' · <t:' + Math.floor(+x.due_at / 1000) + ':R>'))))]);
  add('Utilities', cmd('maths', 'Evaluate arithmetic expressions without running code', [string('expression', 'Arithmetic expression')], i => reply(i, 'Result: **' + calculate(text(i, 'expression')) + '**')), cmd('define', 'Look up an English word in a dictionary', [string('query', 'English word')], i => lookup(i, 'dictionary')), group('translate', translationDescription, translationOptions.map(o=>sub(o.name,o.description,o.options,o.name==='now'?translateNow:translateSetting))), group('search', 'Find public anime, movies, apps and songs', ['anime', 'movie', 'app', 'song'].map(k => sub(k, 'Search ' + k + ' by name', [string('query', 'Search term')], i => mediaSearch(i, k)))), group('tempvc', 'Control a temporary voice room you own', [sub('lock', 'Lock your voice room', [], i => communityPlus(i, 'voice-lock')), sub('unlock', 'Unlock your voice room', [], i => communityPlus(i, 'voice-unlock')), sub('add', 'Allow a member to join your voice room', [user()], async i => {
    const ch = i.member.voice.channel;
    const r = ch && (await q('record.voice_rooms.get', [i.guildId, ch.id])).rows[0];
    requireThat(r?.data.owner === i.user.id, 'You must own a temporary voice room.');
    await i.guild.members.fetch(target(i).id);
    await ch.permissionOverwrites.edit(target(i).id, {
      Connect: true,
      ViewChannel: true
    });
    return reply(i, 'Member allowed.');
  })], 0n, 'temporary_voice'), group('ticket', 'Manage support ticket participants and closure', [sub('add', 'Add a member to this support ticket', [user()], i => extendedTicket(i, 'add')), sub('delete', 'Close and delete this ticket channel after confirmation', [boolean('confirm', 'Confirm permanent Discord channel deletion')], async i => {
    requireThat(i.options.getBoolean('confirm'), 'Confirm deletion first.');
    const col = getDatabase().collection('support_tickets');
    const r = await col.findOne({
      guild_id: i.guildId,
      channel: i.channelId
    });
    requireThat(r, 'Not a panel-created ticket.');
    requireThat(i.memberPermissions.has(P.Administrator) || (r.staffRoles ?? [r.staffRole]).some(x => i.member.roles.cache.has(x)), 'Support staff required.');
    requireThat(i.channel.deletable, 'The bot cannot delete this channel.');
    if (r.status === 'open') await closeSupport(i.guild, r, i.user.id);else requireThat(r.status === 'closed', 'The ticket is not closed.');
    await reply(i, 'Ticket closed. Deleting the Discord channel; the ticket record is retained.');
    await i.channel.delete('Nexus ticket deletion by ' + i.user.id);
    await col.updateOne({
      guild_id: i.guildId,
      id: r.id
    }, {
      $set: {
        deletedAt: new Date(),
        deletedBy: i.user.id
      }
    });
    await audit(i.guildId, i.user.id, 'ticket.delete', {
      id: r.id
    });
  })], 0n, 'tickets'), cmd('starboard', 'Browse recorded highlighted messages you can access', [], async i => {
    const entries = (await rows(i.guildId, 'starboard')).sort((a, b) => (b.data.count ?? 0) - (a.data.count ?? 0)),
      out = [];
    for (const x of entries.slice(0, 50)) {
      const ch = i.guild.channels.cache.get(x.data.channel);
      if (ch?.permissionsFor(i.member)?.has(P.ViewChannel)) out.push('⭐ ' + (x.data.count ?? '—') + ' · [Highlighted message](https://discord.com/channels/' + i.guildId + '/' + x.data.channel + '/' + x.data.message + ')');
      if (out.length === 20) break;
    }
    return reply(i, list(out));
  }, 0n, 'starboard'));
  install('Leveling', 'xp', 'Adjust a member’s experience points', [old('addxp', 'add', 'Add XP to a member'), old('removexp', 'remove', 'Subtract XP from a member'), old('resetxp', 'reset', 'Reset a member’s XP')], P.ManageGuild);
  install('Information', 'info', 'Inspect members, roles, channels and Nexus', [old('serverinfo', 'server', 'View server statistics'), old('userinfo', 'user', 'View member information'), old('roleinfo', 'role', 'View role permissions'), old('channelinfo', 'channel', 'View channel details'), old('uptime', 'nexus', 'View Nexus process uptime'), old('servertag', 'server-tag', 'Refresh your server tag reward')]);
  add('Information', cmd('avater', 'Display a member’s Discord avatar', all.get('avatar').options, all.get('avatar').run));
  categories.Information.find(x => x.name === 'avater').previousCommand = 'avatar';
  removed.add('avatar');
  for (const kind of ['emoji', 'sticker']) {
    const children = [sub('add', 'Upload a new server ' + kind, [string('name', 'Asset name'), attachment()], i => asset(i, kind, 'add'), P.ManageGuildExpressions), sub('image', 'Display a server ' + kind + ' image', [string('id', 'Asset ID')], i => asset(i, kind, 'image')), sub('rename', 'Rename a server ' + kind, [string('id', 'Asset ID'), string('name', 'New name')], i => asset(i, kind, 'rename'), P.ManageGuildExpressions), sub('remove', 'Delete a server ' + kind, [string('id', 'Asset ID')], i => asset(i, kind, 'remove'), P.ManageGuildExpressions)];
    if (kind === 'emoji') children.push(sub('steal', 'Import a custom Discord emoji from its markup', [string('emoji', 'Custom emoji markup'), string('name', 'New emoji name')], i => asset(i, kind, 'steal'), P.ManageGuildExpressions));
    add('Information', group(kind, 'Manage and inspect server ' + kind + ' assets', children));
  }
  const matchMode = choice('match', 'Match a whole word, substring or complete message', ['word', 'contains', 'exact'], false);
  const pageOption = integer('page', 1, 100000, false);
  install('Messaging', 'trigger', 'Create Discord-only keyword and mention responses', [
    sub('add', 'Respond automatically to a word, phrase or member/role mention', [
      string('name', 'Unique trigger name'), string('response', 'Custom text or emoji response'),
      string('word', 'Keyword or phrase', false),
      { type: 9, name: 'mention', description: 'Member or role that must be mentioned', required: false },
      matchMode,
      { ...channel('channel', false), channel_types: [0, 5, 10, 11, 12] },
      integer('cooldown', 1, 3600, false)
    ], i => manageMessageTrigger(i, 'add'), P.ManageGuild),
    sub('view', 'List triggers or inspect one rule and its response', [string('name', 'Inspect a specific trigger', false), pageOption], i => manageMessageTrigger(i, 'view'), P.ManageGuild),
    sub('remove', 'Remove a trigger by name', [string('name', 'Trigger name')], i => manageMessageTrigger(i, 'remove'), P.ManageGuild),
    old('trigger', 'run', 'Run a previously configured legacy command trigger')
  ]);
  add('Images', group('image', 'Explore image categories', ['art', 'space', 'food', 'tech', 'nature', 'anime'].map(k => sub(k, 'Discover ' + k + ' images', [], i => imageCategory(i, k)))));
  install('Images', 'animal', 'Discover adorable animals and wildlife photos', [...['cat', 'dog', 'panda', 'bird', 'fox'].map(k => old(k, k, 'Get a random ' + k + ' picture')), ...['aww', 'capybara', 'insect'].map(k => sub(k, k==='aww'?'Find adorable kittens, puppies and other little animals':'Get a random ' + k + ' picture', [], async i => reply(i, await animalPicture(k, i.guildId))))]);
  install('Fun', 'coinflip', 'Flip a coin for fun or stake Nexus Coins', [old('coinflip', 'play', 'Flip a coin without stakes'), sub('bid', 'Stake coins on heads or tails', [integer('stake', 1, 1000000), choice('side', 'Choose a side', ['heads', 'tails'])], i => economyActivity(i, 'coinflip', {
    stake: num(i, 'stake'),
    choice: text(i, 'side')
  }), 0n, 'economy')]);
  install('Fun', 'meme', 'Discover memes by topic or create illustrated cards', [old('meme', 'random', 'Get a text or picture meme by topic'),
    sub('external', 'Get a community meme from an external source',
      [{ type: 3, name: 'category', description: 'Choose an external meme topic', required: false, choices: externalMemeCategories }],
      async i => reply(i, await memeResponse(i.guildId, 'external', true, text(i,'category') ?? 'random'))), sub('meirl', 'Discover a relatable everyday meme', [], async i => reply(i, await memeResponse(i.guildId + ':meirl', 'meirl'))), sub('casual', 'Discover a casual community meme', [], async i => reply(i, await memeResponse(i.guildId + ':casual', 'casual'))), ...['pokecard', 'yugioh'].map(k => sub(k, 'Create an original fan-inspired collectible card', [string('name', 'Card name'), string('description', 'Card description')], async i => reply(i, await illustratedCard(text(i, 'name'), text(i, 'description'), k))))]);
  removed.add('colorrole');
  install('Fun', 'colour', 'Generate colors and play color challenges', [old('color', 'show', 'Generate a random color'), old('colorgrid', 'palette', 'View a palette'), {type:2,name:'role',description:'Manage your server color role',options:[{type:1,name:'pick',description:'Choose an available color role',options:[{...string('color','Color name or hexadecimal code',false),max_length:40}]},{type:1,name:'list',description:'List available color roles',options:[]},{type:1,name:'remove',description:'Remove your Nexus color role',options:[]}],run:i=>colourRoleCommand(i,i.options.getSubcommand()==='role'?'pick':i.options.getSubcommand())}, sub('attack', 'Identify a displayed hexadecimal color', [], colourChallenge)]);
  add('Fun', cmd('dice', 'Roll a die with a selectable number of sides', all.get('roll').options, all.get('roll').run), cmd('mixname', 'Blend two names into a playful nickname', [string('first', 'First name'), string('second', 'Second name')], i => {
    const a = text(i, 'first'),
      b = text(i, 'second');
    return reply(i, a.slice(0, Math.ceil(a.length / 2)) + b.slice(Math.floor(b.length / 2)));
  }), cmd('rate', 'Get a playful rating for an idea or object', [string('subject', 'Something to rate')], i => reply(i, '**' + text(i, 'subject').slice(0, 100) + '** · ' + randomInt(1, 11) + '/10 (just for fun)')), cmd('ship', 'Generate a fictional compatibility score', [user()], all.get('lovecalc').run), cmd('kill', 'Create a fictional arcade defeat scene', [user('user', false)], i => interactionAction(i, 'bang'), 0n, 'social'), cmd('complaint', 'Share a lighthearted fictional complaint', [user('user',false)], async i=>{const u=target(i);if(u.id!==i.user.id)requireThat(await socialAllowed(i.guildId,u.id),'Recipient has not opted in to friendly actions');return reply(i,{content:'<@'+u.id+'>',allowedMentions:{parse:[],users:[u.id]},embeds:[{description:'**'+u.username+'** — '+getComplaint(i.guildId),color:0xd9ae6a}]});}), cmd('praise', 'Share a friendly compliment', [user('user', false)], i => reply(i, target(i).username + ' — ' + getCompliment(i.guildId))), cmd('quote', 'Discover a thought-provoking original quote', [], i => reply(i, ['Small steps make meaningful progress.', 'Curiosity is the beginning of understanding.', 'Kindness makes a community stronger.', 'Take the long route when it teaches you something.'][randomInt(4)])), cmd('xkcd', 'Read a random xkcd comic', [], xkcd), group('text', 'Transform text into playful styles and translations', [sub('emoji', 'Append a playful emoji to each word', [string('text', 'Text')], i => reply(i, text(i, 'text').split(/\s+/).map(w => w + ['✨', '🌟', '💫', '🎈'][randomInt(4)]).join(' ').slice(0, 1800))), sub('lenguage', 'Translate text between languages', [string('query', 'Text'), string('language', 'Pair e.g. en|hi')], i => lookup(i, 'translate')), sub('symbol', 'Convert ASCII letters to full-width symbols', [string('text', 'Text')], i => reply(i, text(i, 'text').replace(/[!-~]/g, c => String.fromCharCode(c.charCodeAt(0) + 65248)))), sub('style', 'Reverse or space out text', [string('text', 'Text'), choice('style', 'Choose style', ['reverse', 'spacing', 'flip'])], i => {
    const a = [...text(i, 'text')],
      mode = text(i, 'style');
    return reply(i, (mode === 'spacing' ? a.join(' ') : mode === 'flip' ? a.reverse().map(c => ({
      a: 'ɐ',
      b: 'q',
      c: 'ɔ',
      d: 'p',
      e: 'ǝ',
      f: 'ɟ',
      g: 'ƃ',
      h: 'ɥ',
      i: 'ᴉ',
      j: 'ɾ',
      k: 'ʞ',
      l: 'ן',
      m: 'ɯ',
      n: 'u',
      o: 'o',
      p: 'd',
      q: 'b',
      r: 'ɹ',
      s: 's',
      t: 'ʇ',
      u: 'n',
      v: 'ʌ',
      w: 'ʍ',
      x: 'x',
      y: 'ʎ',
      z: 'z'
    })[c.toLowerCase()] ?? c).join('') : a.reverse().join('')).slice(0, 1800));
  }), sub('cowsay', 'Let a friendly cow say your message', [string('text', 'Message')], i => reply(i, '🐄 says: **' + text(i, 'text').slice(0, 500) + '**'))]), group('auto', 'Manage automatic friendly roasts and casual welcomes', [{
    type: 2,
    name: 'roast',
    description: 'Manage automatic roast preferences',
    options: [
      ...['add', 'remove', 'hourly-list'].map(op => ({
        type: 1,
        name: op,
        description: op === 'add' ? 'Opt into hourly self-roasts' : op === 'remove' ? 'Opt out of hourly self-roasts' : 'View your hourly roast preference',
        options: []
      })),
      ...roastTriggerOptions
    ],
    run: i => {
      const op = i.options.getSubcommand();
      return ['on','off','list','trigger-add','trigger-remove','trigger-list'].includes(op) ? manageRoastTrigger(i, op) : autoRoast(i, op);
    }
  }, {
    type: 2,
    name: 'wlcm',
    description: 'Manage the separate casual member welcome',
    options: [
      { type: 1, name: 'on', description: 'Activate casual welcomes in a channel', options: [
        { ...channel('channel'), channel_types: [0, 5] },
        choice('type', 'Welcome mode', ['praise', 'roast']),
        boolean('gif', 'Include a playful animated GIF (default false)', false)
      ] },
      { type: 1, name: 'off', description: 'Deactivate casual welcomes', options: [] },
      { type: 1, name: 'config', description: 'Privately view casual welcome settings', options: [] }
    ],
    run: manageCasualWelcome
  }]));
  removed.add('roll');
  add('Social', group('interect', 'Send friendly opt-in social reactions', Object.keys(interactions).map(k => sub(k, 'Share a playful ' + k + ' reaction', [user('user', false)], i => interactionAction(i, k))), 0n, 'social'));
  const social = all.get('social');
  install('Social', 'social', 'Manage social preferences, bonds and friendly interactions', [...social.options.map(x => ({
    ...x,
    run: social.run
  })), sub('view', 'View your active community bond', [], i => relationship(i, 'status')), sub('stats', 'View your active community bond and preference', [], async i => reply(i, 'Social interactions: ' + ((await socialAllowed(i.guildId, i.user.id)) ? 'Allowed' : 'Opted out'))), sub('letter', 'Send a friendly note to an opted-in member', [user(), string('message', 'Letter text')], async i => {
    const u = target(i);
    requireThat(!u.bot && (await socialAllowed(i.guildId, u.id)), 'Recipient has not opted in.');
    await u.send({
      embeds: [{
        title: 'A note from ' + i.user.username,
        description: text(i, 'message'),
        color: 0x9c83ed
      }],
      allowedMentions: {
        parse: []
      }
    }).catch(() => requireThat(false, 'Recipient cannot receive DMs.'));
    return reply(i, 'Letter delivered.');
  }), sub('propose', 'Request a mutual community bond', [user()], i => relationship(i, 'request'))], 0n, 'social');
  for (const k of ['crime', 'steal', 'beg', 'dig', 'streak']) add('Economy', cmd(k, {
    crime: 'Attempt a fictional heist with a chance of a fine',
    steal: 'Attempt to steal coins from an imaginary vault',
    beg: 'Ask a fictional stranger for a small coin reward',
    dig: 'Dig for hidden objects and earn a small coin reward',
    streak: 'View your current reward and activity streaks'
  }[k], [], i => economyActivity(i, k), 0n, 'economy'));
  add('Economy', group('bet', 'Play optional Nexus Coin chance games', ['dice', 'slots'].map(k => sub(k, 'Stake Nexus Coins on ' + k, [integer('stake', 1, 1000000)], i => economyActivity(i, k, {
    stake: num(i, 'stake')
  }))), 0n, 'economy'), ...['blackjack', 'snakeeyes', 'cups'].map(k => cmd(k, 'Play ' + k + ' with an optional server-enabled Nexus Coin stake', [integer('stake', 1, 1000000), ...(k === 'cups' ? [integer('cup', 1, 3)] : [])], i => economyActivity(i, k, {
    stake: num(i, 'stake'),
    cup: num(i, 'cup')
  }), 0n, 'economy')));
  install('Economy', 'item', 'Inspect, purchase, use or return shop items', [old('buy', 'buy', 'Purchase a server shop item'), old('refund', 'refund', 'Preview a refund'), old('use', 'use', 'Consume an eligible item'), sub('info', 'View details of a shop item', [string('item', 'Item ID')], async i => {
    const r = (await q('record.get', [i.guildId, 'shop', text(i, 'item')])).rows[0];
    requireThat(r, 'Item not found.');
    const d = normalizeItem(r.data);
    return reply(i, '**' + d.name + '** · ' + d.price + ' Nexus Coins\n' + d.description + '\nType: ' + d.type);
  })], 0n, 'economy');
  const guardedGame=(root,name,description)=>{const c=old(root,name,description);return {...c,run:async i=>{await assertGame(i,name);const result=await c.run(i);await recordGameStart(i,name);return result}}};
  const rps=old('rps','rps','Play Rock Paper Scissors');
  install('Games','game','Play multiplayer or solo games',[
    guardedGame('tictactoe','tictactoe','Challenge another member to Tic-Tac-Toe'),
    {...rps,options:[...rps.options,user('user',false)],run:async i=>{await assertGame(i,'rps');if(i.options.getUser('user'))return startExtraGame(i,'rps');const result=await rps.run(i);await recordGameStart(i,'rps');return result}},
    guardedGame('connect4','connect4','Challenge a member to Connect Four'),
    old('game','puzzle','Play an interactive solo puzzle'),
    ...extraGameKeys.map(k=>sub(k,gameCatalog[k][1],['wordle','minesweeper'].includes(k)?[]:[user('user',k==='elimination')],i=>k==='hangman'&&!i.options.getUser('user')?all.get('hangman').run(i):startExtraGame(i,k)))
  ],0n,'games');
  add('Games', cmd('gamescore', 'View a game leaderboard', all.get('gamescores').options, all.get('gamescores').run));
  categories.Games.find(x => x.name === 'gamescore').legacyPath = all.get('gamescores').legacyPath;
  categories.Games.find(x => x.name === 'gamescore').previousCommand = 'gamescores';
  removed.add('gamescores');
  install('Invites', 'invite', 'Inspect invite statistics, links and authorization history', [old('invites', 'count', 'View member invite statistics'), sub('view', 'List active invites and inviter information', [], async i => reply(i, list([...(await i.guild.invites.fetch()).values()].map(x => x.code + ' · ' + x.uses + ' uses · ' + (x.inviter?.username ?? 'Unknown')))), P.ManageGuild), sub('leaderboard', 'Rank members by total invites', [integer('page',1,1000,false)], async i => {
    const {inviteLeaderboardResponse}=await import('../features/leaderboard_card.js');
    return reply(i,await inviteLeaderboardResponse(i.guild,i.options.getString('period')??'all',{owner:i.user.id,page:(i.options.getInteger('page')??1)-1}));
  }), sub('vanity', 'View the server vanity invite usage', [], async i => {
    const v = await i.guild.fetchVanityData().catch(() => null);
    return reply(i, v ? 'Vanity: ' + v.code + ' · ' + v.uses + ' uses' : 'Vanity invite unavailable.');
  }, P.ManageGuild), sub('oauth2', 'View recent bot authorization audit events', [], async i => {
    const a = await i.guild.fetchAuditLogs({
      type: AuditLogEvent.BotAdd,
      limit: 20
    });
    return reply(i, list([...a.entries.values()].map(x => (x.target?.username ?? x.targetId) + ' · authorized by ' + (x.executor?.username ?? 'Unknown') + ' · <t:' + Math.floor(x.createdTimestamp / 1000) + ':R>')));
  }, P.ViewAuditLog)], 0n, 'invite_tracker');
  for (const category of Object.keys(categories)) categories[category] = categories[category].filter(x => !originals.has(x) || !removed.has(x.name));
  // Discord permits only 100 chat-input roots. Preserve less-common commands
  // as actual leaf actions under a related root, retaining their old policy.
  const consolidate = (category, name, description, roots) => {
    const children = [];
    for (const root of roots) {
      for (const items of Object.values(categories)) {
        const idx = items.findIndex(c => c.name === root);
        if (idx < 0) continue;
        const [c] = items.splice(idx, 1);
        removed.add(root);
        if (c.options.some(o => o.type === 1 || o.type === 2)) throw Error('Cannot flatten ' + root);
        children.push({
          ...sub(root, c.description, c.options, c.run, c.permission, c.module),
          old: root,
          legacyPath: c.legacyPath,
          previousCommand: c.previousCommand
        });
        if (root === name) children.at(-1).name = name === 'timeout' ? 'add' : 'content';
        break;
      }
    }
    add(category, group(name, description, children));
  };
  consolidate('Fun', 'fun', 'Discover entertainment and playful text activities', ['fun', 'mixname', 'rate', 'ship', 'kill', 'complaint', 'praise', 'quote', 'lovecalc', 'pickteam', 'wanted']);
  consolidate('Economy', 'bank', 'Manage wallet savings and economic rankings', ['deposit', 'withdraw', 'richlist']);
  // The remaining standalone free simulation is available alongside stakes.
  const bet = categories.Economy.find(c => c.name === 'bet');
  const slots = categories.Games.find(c => c.name === 'slots');
  if (slots) {
    categories.Games = categories.Games.filter(c => c !== slots);
    removed.add('slots');
    const previous = bet.run;
    bet.options.push({
      type: 1,
      name: 'free-slots',
      description: 'Play a free slot simulation without coins',
      options: []
    });
    bet.run = i => i.options.getSubcommand() === 'free-slots' ? slots.run(i) : previous(i);
  }
  // Keep moderation aliases together to avoid registering duplicate roots.
  consolidate('Moderation', 'timeout', 'Apply or remove a communication timeout', ['timeout', 'mute', 'unmute', 'untimeout']);
  return [...removed];
}
