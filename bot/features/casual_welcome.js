import {styleOutput} from './owner_studio.js';
import {context} from '../global_addons/variable_parser.js';
import { randomInt } from 'node:crypto';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { q } from '../global_addons/db.js';
import { reply, requireThat } from '../commands/common.js';
import { providerJSON } from './next_content.js';

// One private, guild-specific record. Never use normal welcome settings.
export const casualWelcomeKind = 'casual_welcome';
const recordId = 'settings';
const defaults = Object.freeze({ enabled: false, channel: '', type: 'praise', gif: false });

export const casualWelcomeLines = Object.freeze({
  praise: [
    'just walked in with main character energy!',
    'has officially upgraded the vibes in here.',
    'made this server a little brighter by joining!',
    'just unlocked a whole new chapter. Welcome aboard!',
    'has arrived, and the good vibes followed.',
    'just earned the legendary Welcome badge!',
    'joined the adventure. Glad you made it!',
    'is here to make some awesome memories!',
    'just made our little corner of Discord even better.',
    'has entered the lobby with impeccable timing!',
    'is officially part of the crew. Make yourself at home!',
    'just showed up and the party got better.',
    'has arrived with premium good-vibes energy!',
    'just made the community one friend stronger.',
    'is here! Let the good times begin.',
    'just entered the chat like a star.',
    'has joined the squad. You belong here!',
    'brought a fresh dose of sunshine to the server.'
  ],
  roast: [
    'just wandered into our lobby. The tutorial is somewhere around here.',
    'joined before reading the patch notes. Bold strategy!',
    'has arrived. Somebody hide the good snacks!',
    'just unlocked the chaos expansion pack. Welcome!',
    'joined the server and is already on the loading screen.',
    'has entered the chat. There goes our peaceful afternoon!',
    'just walked in like the Wi-Fi finally started working.',
    'found the invite link. The hardest quest is complete!',
    'has spawned in the lobby. Please don’t break the tutorial.',
    'joined just in time to witness our collective nonsense.',
    'is here. The server’s snack budget is officially in danger.',
    'has entered the group project. Good luck, team!',
    'just joined, so the chaos meter went up by one.',
    'has arrived. Someone show them where we keep the brain cells.',
    'joined the queue for absolutely no reason. Welcome aboard!',
    'just found the door. We were starting to wonder.',
    'has unlocked multiplayer mode. No refunds!',
    'just joined: our imaginary productivity has left the chat.'
  ]
});

// Keyless, curated SFW anime reactions. Keep GIF calls independent of join text.
export const casualWelcomeGifCategories = Object.freeze({
  praise: Object.freeze(['wave', 'happy', 'smile', 'clap', 'highfive', 'thumbsup']),
  roast: Object.freeze(['laugh', 'smug', 'facepalm', 'shrug', 'confused', 'teehee'])
});
const recentGifs = { praise: [], roast: [] };
function validGif(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ['nekos.best', 'cdn.nekos.best'].includes(url.hostname) &&
      url.pathname.toLowerCase().endsWith('.gif') ? url.href : null;
  } catch { return null; }
}
export async function getCasualWelcomeGif(type, {
  provider = providerJSON, pick = randomInt,
  externalEnabled = process.env.FUN_EXTERNAL_CONTENT !== 'false'
} = {}) {
  if (!externalEnabled) return null;
  const mode = type === 'roast' ? 'roast' : 'praise';
  const categories = [...casualWelcomeGifCategories[mode]];
  // Try a different category if the first response is empty or malformed.
  for (let attempt = 0; attempt < 2 && categories.length; attempt++) {
    const category = categories.splice(pick(categories.length), 1)[0];
    try {
      const data = await provider('https://nekos.best/api/v2/' + category + '?amount=10', 300000);
      const urls = [...new Set((Array.isArray(data?.results) ? data.results : []).map(r => validGif(r?.url)).filter(Boolean))];
      if (!urls.length) continue;
      const available = urls.filter(url => !recentGifs[mode].includes(url));
      const choices = available.length ? available : urls.filter(url => url !== recentGifs[mode].at(-1));
      const pool = choices.length ? choices : urls;
      const result = pool[pick(pool.length)];
      recentGifs[mode].push(result);
      if (recentGifs[mode].length > 30) recentGifs[mode].shift();
      return result;
    } catch { /* Provider outage or rate limit: try a second category, then text-only. */ }
  }
  return null;
}

export async function getCasualWelcome(guildId, query = q) {
  const row = (await query('record.get', [guildId, casualWelcomeKind, recordId])).rows[0];
  return { ...defaults, ...row?.data };
}

export function casualWelcomeConfigEmbed(settings) {
  return {
    title: 'Casual Welcome • Configuration',
    color: settings.enabled ? 0x43b581 : 0x95a5a6,
    fields: [
      { name: 'Status', value: settings.enabled ? 'Enabled' : 'Disabled', inline: true },
      { name: 'Channel', value: settings.channel ? '<#' + settings.channel + '>' : 'Not configured', inline: true },
      { name: 'Type', value: settings.type === 'roast' ? 'Roast' : 'Praise', inline: true },
      { name: 'GIF', value: settings.gif ? 'True' : 'False', inline: true }
    ]
  };
}

const supportedChannel = channel => channel && [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type) && channel.isSendable?.();
const sendPermissions = P.ViewChannel | P.SendMessages | P.EmbedLinks;
function canSend(channel, guild) {
  return supportedChannel(channel) && guild.members.me && channel.permissionsFor(guild.members.me)?.has(sendPermissions);
}

export async function manageCasualWelcome(i, query = q) {
  requireThat(i.guildId && i.memberPermissions?.has(P.ManageGuild), 'Manage Server permission is required for casual welcomes.');
  const operation = i.options.getSubcommand();
  if (operation === 'on') {
    const channel = i.options.getChannel('channel', true);
    const type = i.options.getString('type', true);
    const gif = i.options.getBoolean('gif') ?? false;
    requireThat(channel?.guildId === i.guildId && supportedChannel(channel), 'Select a server text or announcement channel.');
    requireThat(channel.permissionsFor(i.member)?.has(P.ViewChannel), 'You must be able to view the selected channel.');
    requireThat(['praise', 'roast'].includes(type), 'Select Praise or Roast.');
    requireThat(canSend(channel, i.guild), 'Nexus needs View Channel, Send Messages and Embed Links in that channel.');
    await query('record.casual_welcome.enable', [i.guildId, JSON.stringify({ enabled: true, channel: channel.id, type, gif }), i.user.id]);
  } else if (operation === 'off') {
    // Disable only this feature, retaining last channel, mode and GIF choice.
    await query('record.casual_welcome.disable', [i.guildId, i.user.id]);
  } else {
    requireThat(operation === 'config', 'Unknown welcome operation.');
  }
  const settings = await getCasualWelcome(i.guildId, query);
  return reply(i, { embeds: [casualWelcomeConfigEmbed(settings)], allowedMentions: { parse: [], repliedUser: false } });
}

function safeDisplayName(member) {
  const name = String(member.displayName ?? member.user?.globalName ?? member.user?.username ?? 'New member');
  return name.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/[@\x60*_~|<>\[\]\\]/g, '').trim().slice(0, 80) || 'New member';
}

export function casualWelcomePayload(member, settings, { pick = randomInt, gifUrl = null } = {}) {
  const type = settings.type === 'roast' ? 'roast' : 'praise';
  const lines = casualWelcomeLines[type];
  const embed = {
    title: safeDisplayName(member) + ' ' + lines[pick(lines.length)],
    color: type === 'roast' ? 0xe67e22 : 0x43b581
  };
  const payload = {
    content: '<@' + member.id + '>',
    embeds: [embed],
    allowedMentions: { parse: [], users: [member.id], repliedUser: false }
  };
  const image = settings.gif ? validGif(gifUrl) : null;
  if (image) embed.image = { url: image };
  return payload;
}

export async function sendCasualWelcome(member, query = q, { gifProvider = getCasualWelcomeGif } = {}) {
  if (!member?.guild || !member.user || member.user.bot) return false;
  const settings = await getCasualWelcome(member.guild.id, query);
  if (!settings.enabled || !settings.channel) return false;
  const channel = member.guild.channels.cache.get(settings.channel) ?? await member.guild.channels.fetch(settings.channel).catch(() => null);
  if (!canSend(channel, member.guild)) return false;
  let gifUrl = null;
  if (settings.gif && process.env.FUN_EXTERNAL_CONTENT !== 'false') {
    try { gifUrl = await gifProvider(settings.type); } catch { /* Keep the greeting available. */ }
  }
  const payload = casualWelcomePayload(member, settings, { gifUrl });
  await channel.send(styleOutput('event:casual_welcome',payload,context(member.guild,member.user,channel)));
  return true;
}
