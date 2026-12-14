import {feedVariables} from '../../shared/social_feed_settings.js';
import {advancedContext,advancedVariables,OWNER_CONTEXT,ownerToken} from './owner_variables.js';
export const variables = (
  'announcement.image user user.display_name user.created_at server.icon server.member_count server.member_count.ordinal server.member_count_ordinal ' +
  'user_count server_count case_id balance date time user.mention user.username ' +
  'user.tag user.id user.avatar user.nick user1 user2 percent server.name server.id ' +
  'server.memberCount member.count server.onlineCount server.boosts server.tag channel.mention ' +
  'channel.name vc.name role.name role.mention role.duration faction.name ' +
  'color.role bot.name bot.avatar bot.ping prefix command.name args trigger keyword response ' +
  'tag.name thread.name embed.title message.content before.content after.content ' +
  'author.tag message.link count case.id moderator.mention moderator.tag ' +
  'target.mention reason duration warns.count violation.type honeypot.channel honeypot.count ' +
  'slowmode.delay wallet bank currency amount fine cooldown level xp rank points ' +
  'stars item.name item.price stock ticket.id ticket.number ticket.opener ticket.closer ticket.closer_id ticket.reason panel.name number prize ' +
  'winners ends_at ends_relative host form.answer event.title event.description event.time event.type event.reference event.channel event.details actor.id actor.name actor.mention actor.avatar target.id target.name target.avatar ' +
  'age star.emoji star.count message.image channel.id birthday.user game.winner stat.value platform creator.name title url artist.name response.content response.title response.description response.fields response.footer response.image response.thumbnail response.author response.text'
).split(' ').concat(feedVariables);

// English ordinal suffixes: 11, 12 and 13 always use "th".
export function ordinal(value) {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) return '';
  const lastTwo = n % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13
    ? 'th'
    : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return String(n) + suffix;
}

export function context(g, u, c, extra = {}) {
  return {
    user: u?.username,
    'user.display_name': u?.globalName ?? u?.username,
    'user.created_at': u?.createdAt?.toISOString(),
    'server.icon': g?.iconURL?.(),
    'server.member_count': g?.memberCount,
    'server.member_count.ordinal': ordinal(g?.memberCount),
    'server.member_count_ordinal': ordinal(g?.memberCount),
    server_count: g?.client?.guilds?.cache?.size,
    user_count: g?.client?.guilds?.cache?.reduce((n, x) => n + x.memberCount, 0),
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toISOString().slice(11, 19) + ' UTC',
    'user.mention': u?.id ? '<@' + u.id + '>' : '',
    'user.username': u?.username,
    'user.tag': u?.tag,
    'user.id': u?.id,
    'user.avatar': u?.displayAvatarURL?.(),
    'server.name': g?.name,
    'server.id': g?.id,
    'server.memberCount': g?.memberCount,
    'member.count': g?.memberCount,
    'server.boosts': g?.premiumSubscriptionCount,
    'server.tag': u?.primaryGuild?.identityGuildId === g?.id ? u?.primaryGuild?.tag : '',
    'channel.mention': c ? '<#' + c.id + '>' : '',
    'channel.name': c?.name,
    'channel.id': c?.id,
    'bot.name': 'Nexus',
    'bot.avatar': g?.client?.user?.displayAvatarURL?.(),
    'bot.ping': g?.client?.ws?.ping,
    ...advancedContext(g,u,c),
    ...extra
  };
}

export function parse(text, ctx = {}) {
  if(ctx[OWNER_CONTEXT])return String(text??'').replace(/\{([a-zA-Z0-9_.]+(?:\|[^{}]{1,150})*)\}/g,(_,key)=>ownerToken(key,ctx,[...variables,...advancedVariables]));
  return String(text ?? '').replace(/\{([a-zA-Z0-9_.]+)\}/g, (_, key) =>
    variables.includes(key)
      ? String(ctx[key] ?? (['server.member_count.ordinal', 'server.member_count_ordinal'].includes(key)
        ? ordinal(ctx['server.member_count'] ?? ctx['server.memberCount'] ?? ctx['member.count'])
        : ''))
      : ''
  );
}
