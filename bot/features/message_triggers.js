import {roastPayload} from './roast_payload.js';
// Discord-only message rules. Separate record kinds keep legacy command triggers,
// dashboard auto responders and event action rules independent.
import { PermissionFlagsBits as P } from 'discord.js';
import { q } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { ignoredCommand } from '../global_addons/command_restrictions.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { reply, requireThat, text } from '../commands/common.js';
import { socialAllowed } from './social_relationships.js';
import { getRoast } from './fun_content.js';

export const triggerKind = 'discord_message_triggers';
export const roastKind = 'auto_roast_keywords';
const normal = value => String(value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ');
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const safeName = value => {
  const name = normal(value);
  requireThat(/^[a-z0-9_-]{1,32}$/.test(name), 'Use a 1–32 character name with letters, digits, hyphens or underscores.');
  return name;
};

export function validateMatch({ word, mention, match = 'word' }) {
  const keyword = normal(word);
  requireThat(Boolean(keyword) !== Boolean(mention), 'Choose either a word/phrase or a mention, not both.');
  requireThat(['word', 'contains', 'exact'].includes(match), 'Select a valid matching mode.');
  if (keyword) {
    requireThat(keyword.length <= 200 && !/[\u0000-\u001f]/u.test(keyword), 'Use a word or phrase up to 200 characters.');
    return { keyword, match };
  }
  requireThat(['user','role'].includes(mention.type) && /^\d{17,22}$/.test(mention.id), 'Select a valid member or role.');
  return { mention: { type: mention.type, id: mention.id } };
}

export function matchesMessage(rule, m) {
  if (rule.enabled === false || (rule.channel && rule.channel !== m.channelId)) return false;
  const value = rule.mention;
  if (value) {
    // Require the actual Discord mention token, not plain IDs or implicit reply mentions.
    const marker = value.type === 'role' ? '<@&' + value.id + '>' : '<@' + value.id + '>';
    const mentioned = value.type === 'role' ? m.mentions?.roles : m.mentions?.users;
    if (mentioned && !mentioned.has(value.id)) return false;
    return (m.content ?? '').includes(marker) ||
      (value.type === 'user' && (m.content ?? '').includes('<@!' + value.id + '>'));
  }
  const input = normal(m.content).replace(/<@!(\d{17,22})>/g,'<@$1>'), keyword = rule.keyword?.replace(/<@!(\d{17,22})>/g,'<@$1>');
  if (!keyword || !input) return false;
  if (rule.match === 'exact') return input === keyword;
  if (rule.match === 'contains') return input.includes(keyword);
  return new RegExp('(?:^|[^\\p{L}\\p{N}_])' + escape(keyword) + '(?=$|[^\\p{L}\\p{N}_])', 'u').test(input);
}

function validMessage(m) {
  return Boolean(m.guild && m.member && m.author && !m.author.bot && !m.webhookId && !m.system && m.content);
}

async function records(guild, kind, query = q) {
  return (await query('record.list', [guild, kind])).rows;
}

async function create(guild, kind, id, data, actor, query = q) {
  try {
    await query('record.create', [guild, kind, id, JSON.stringify(data), actor]);
  } catch (error) {
    if (error.code === 11000) requireThat(false, 'A rule with this name already exists.');
    throw error;
  }
}

async function remove(guild, kind, row, query = q) {
  requireThat(row, 'Rule not found.');
  requireThat((await query('record.version_delete', [guild, kind, row.id, row.revision])).rowCount, 'Rule changed. Try again.');
}

function summary(data) {
  return data.mention ? (data.mention.type === 'role' ? '<@&' : '<@') + data.mention.id + '>' :
    data.keyword ? data.keyword.replace(/[`*_~|>]/g, '\\$&') + ' (' + data.match + ')' : 'Legacy prefix/slash command';
}

function showRules(i, list, heading) {
  const page = i.options.getInteger('page', false) ?? 1;
  const size = 10, pages = Math.max(1, Math.ceil(list.length / size));
  requireThat(page <= pages, 'Choose a page from 1 to ' + pages + '.');
  const entries = list.slice((page - 1) * size, page * size).map(row =>
    '**' + row.data.name + '** — ' + summary(row.data) + (row.data.channel ? ' · <#' + row.data.channel + '>' : ''));
  return reply(i, { embeds: [{
    title: heading,
    description: entries.join('\n') || 'No rules configured.',
    footer: { text: 'Page ' + page + ' / ' + pages + ' · ' + list.length + ' rules' }
  }], allowedMentions: { parse: [], repliedUser: false } });
}

export async function manageMessageTrigger(i, op, query = q) {
  requireThat(i.memberPermissions?.has(P.ManageGuild), 'Manage Server permission is required to manage triggers.');
  const guild = i.guildId;
  if (op === 'view') {
    const current = await records(guild, triggerKind, query);
    const legacy = await records(guild, 'command_triggers', query);
    const name = text(i, 'name');
    if (name) {
      const rule = [...current, ...legacy].find(row => row.data.name === safeName(name))?.data;
      requireThat(rule, 'Rule not found.');
      return reply(i, {
        embeds: [{
          title: 'Trigger: ' + rule.name,
          description: 'Match: ' + summary(rule) + '\nChannel: ' + (rule.channel ? '<#' + rule.channel + '>' : 'Any eligible channel') +
            '\nCooldown: ' + (rule.cooldown ?? 10) + ' seconds\n\n**Response**\n' +
            (rule.response ?? rule.message?.content ?? 'Legacy embedded response').slice(0, 1800)
        }],
        allowedMentions: { parse: [], repliedUser: false }
      });
    }
    return showRules(i, [...current, ...legacy], 'Discord message triggers');
  }
  const name = safeName(text(i, 'name'));
  const existing = (await query('record.get', [guild, triggerKind, name])).rows[0];
  const legacy = (await query('record.find_name', [guild, 'command_triggers', name])).rows[0];
  if (op === 'remove') {
    await remove(guild, existing ? triggerKind : 'command_triggers', existing ?? legacy, query);
    return reply(i, 'Removed trigger **' + name + '**.');
  }
  requireThat(!existing && !legacy, 'This trigger name already exists. Remove it first or choose another name.');
  const mention = i.options.getMentionable('mention', false);
  const rule = validateMatch({
    word: text(i, 'word'),
    mention: mention ? { type: (mention.user || mention.username) ? 'user' : 'role', id: mention.id } : undefined,
    match: text(i, 'match') ?? 'word'
  });
  const response = text(i, 'response')?.trim();
  requireThat(response && response.length <= 1800, 'Enter a response between 1 and 1800 characters.');
  const channel = i.options.getChannel('channel', false);
  const seconds = i.options.getInteger('cooldown', false) ?? 15;
  requireThat(Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= 3600, 'Cooldown must be 1–3600 seconds.');
  await create(guild, triggerKind, name, {
    name, ...rule, channel: channel?.id ?? '', cooldown: seconds, response, enabled: true
  }, i.user.id, query);
  return reply(i, 'Created **' + name + '**. It now responds to ' + summary(rule) + ' in ' +
    (channel ? '<#' + channel.id + '>' : 'eligible server channels') + '. No prefix is required.');
}

export async function manageRoastTrigger(i, op, query = q) {
  const guild = i.guildId, owner = i.user.id;
  if (op === 'list'||op==='trigger-list') {
    return showRules(i, (await records(guild, roastKind, query)).filter(row => row.data.owner === owner), 'Your word & mention roasts');
  }
  const name = safeName(text(i, 'name')), id = owner + ':' + name;
  const current = (await query('record.get', [guild, roastKind, id])).rows[0];
  if (op === 'off'||op==='trigger-remove') {
    await remove(guild, roastKind, current, query);
    return reply(i, 'Removed your roast trigger **' + name + '**.');
  }
  requireThat(!current, 'You already have a roast trigger with this name.');
  const word=text(i,'word')?.trim();
  // Discord can represent a user mention with either <@id> or <@!id>.
  // A direct mention of the rule owner remains an incoming, self-opted-in trigger.
  const direct=word?.match(/^<@([!&]?)(\d{17,22})>$/);
  const legacySelf=op==='trigger-add'&&i.options.getBoolean('mention',false)===true;
  const selfMention=legacySelf||direct&&direct[1]!=='&'&&direct[2]===owner;
  const rule = validateMatch({
    word: selfMention||direct?undefined:word,
    mention: selfMention?{type:'user',id:owner}:direct?{type:direct[1]==='&'?'role':'user',id:direct[2]}:undefined,
    match: text(i,'match')??'word'
  });
  if(rule.mention)rule.incoming=Boolean(selfMention);
  await create(guild, roastKind, id, { name, owner, ...rule }, owner, query);
  return reply(i, 'Opted into **' + name + '**. ' +
    (selfMention ? 'A friendly roast may appear when another member mentions you.' : 'A friendly roast may appear when you send matching text.') +
    ' This is separate from your hourly auto-roast preference.');
}

export async function messageTrigger(m, deps = {}) {
  const query = deps.query ?? q, settings = deps.config ?? config, claim = deps.cooldown ?? cooldown;
  if (!validMessage(m)) return false;
  if (ignoredCommand(await settings(m.guildId, 'settings'), m.member, m.channelId)) return false;
  for (const row of await records(m.guildId, triggerKind, query)) {
    const rule = row.data;
    if (!matchesMessage(rule, m)) continue;
    // One response per incoming message; shared per-channel cooldown prevents floods.
    if (!(await claim(m.guildId, 'message-trigger:' + row.id, m.author.id, rule.cooldown ?? 15))) continue;
    if (!(await claim(m.guildId, 'message-trigger-channel', m.channelId, 3))) return false;
    const payload = await (deps.render ?? renderGuildMessage)(
      { content: rule.response },
      context(m.guild, m.author, m.channel, { trigger: rule.name, keyword: rule.keyword ?? summary(rule) })
    );
    await m.reply(payload);
    return true;
  }
  return false;
}

export async function keywordRoast(m, deps = {}) {
  const query = deps.query ?? q, settings = deps.config ?? config, claim = deps.cooldown ?? cooldown;
  const consent = deps.socialAllowed ?? socialAllowed;
  if (!validMessage(m)) return false;
  const social = await settings(m.guildId, 'social');
  if (social.enabled === false || (social.channels?.length && !social.channels.includes(m.channelId))) return false;
  if (ignoredCommand(await settings(m.guildId, 'settings'), m.member, m.channelId)) return false;
  for (const { data: rule } of await records(m.guildId, roastKind, query)) {
    // Keyword rules roast only their owner on their own message. Mention rules
    // roast the consenting owner, regardless of who explicitly mentions them.
    const incoming=rule.mention&&(rule.incoming??(rule.mention.type==='user'&&rule.mention.id===rule.owner));
    if (!rule.owner || (incoming ? rule.owner === m.author.id : rule.owner !== m.author.id)) continue;
    if(incoming&&(rule.mention.type!=='user'||rule.mention.id!==rule.owner))continue;
    if (!matchesMessage(rule, m) || !(await consent(m.guildId, rule.owner))) continue;
    if (!(await claim(m.guildId, 'keyword-roast', rule.owner, 60))) continue;
    if (!(await claim(m.guildId, 'keyword-roast-channel', m.channelId, 5))) return false;
    await m.reply(roastPayload(rule.owner,(deps.getRoast??getRoast)(m.guildId)));
    return true;
  }
  return false;
}
