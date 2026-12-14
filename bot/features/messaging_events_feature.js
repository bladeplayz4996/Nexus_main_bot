import { systemResponse, systemEdit } from '../global_addons/response_style.js';
import { logEvent } from './automod_logs_feature.js';
import { eligibility, weightedWinners } from './giveaway_manager.js';
import {runMessagingPanels} from './messaging_panels.js';
import { queueActions } from './action_rules.js';
import { renderWelcome } from './member_cards.js';
import { config } from '../global_addons/config_service.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { q, tx, audit } from '../global_addons/db.js';
import { randomUUID, randomInt } from 'node:crypto';
import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { command, string, text, reply, requireThat, integer } from '../commands/common.js';

export async function cardFile(g, u, c, extra = {}) {
  const ctx = context(g, u, null, extra);
  return {
    attachment: await renderWelcome(
      u,
      {...c,cardMessage:parse(c.cardMessage,ctx)},
      parse(c.title, ctx),
      parse(c.subtitle, ctx),
      undefined,
      g.id
    ),
    name: 'nexus-member.png'
  };
}

// A generated image can live in the embed, as an attachment below it, or in a second message.
export function placeMemberCard(out, card, placement) {
  if (!card || placement === 'separate') return out;
  if(placement==='automatic')placement=(out.flags===32768?out.components.some(c=>c.type===17):out.embeds?.length)?'embed':'attachment';
  out.files = [...(out.files ?? []), card];
  const containsImage=node=>Array.isArray(node)?node.some(containsImage):node&&typeof node==='object'&&(node.url==='attachment://'+card.name||Object.values(node).some(containsImage));
  if(containsImage([out.embeds,out.components]))return out;
  if (out.flags === 32768 && placement === 'attachment') out.components.push({ type: 12, items: [{ media: { url: 'attachment://' + card.name } }] });
  if (placement === 'embed') {
    if (out.flags === 32768) {
      const container = out.components.find(c => c.type === 17);
      if (container && container.components.length < 30) {
        const footer=container.components.findIndex(c=>c.type===10&&c.content?.startsWith('-# ')||c.type===9&&c.components?.[0]?.content?.startsWith('-# '));
        container.components.splice(footer<0?container.components.length:footer,0,{ type: 12, items: [{ media: { url: 'attachment://' + card.name } }] });
      }
      else out.components.push({type:17,accent_color:0x378bff,components:[{type:12,items:[{media:{url:'attachment://'+card.name}}]}]});
    } else {
      const embeds = out.embeds ?? [];
      out.embeds = embeds.length ? embeds.map((e, i) => i === embeds.length - 1 ? { ...e, image: { url: 'attachment://' + card.name } } : e) : [{ color: 0x378bff, image: { url: 'attachment://' + card.name } }];
    }
  }
  return out;
}
export async function sendMemberMessage(destination, message, ctx, card, placement) {
  const out = placeMemberCard(await renderGuildMessage(message, {...ctx,'announcement.image':card&&placement!=='separate'?'attachment://'+card.name:''}), card, placement);
  await destination.send(out);
  if (card && placement === 'separate') await destination.send({ files: [card], allowedMentions: { parse: [] } });
}
export async function announce(k, g, u, { privateOnly = false } = {}) {
  const c = await config(g.id, k);
  if (!c.enabled || (c.skipBots && u.bot)) {
    return;
  }
  let card = null;
  const image = await config(g.id, 'welcome_image');
  const customDM=k==='welcome_dm'&&!c.shared&&c.imageMode==='custom';
  if(customDM){if(c.image)card=await cardFile(g,u,c);}
  else if (
    (k === 'join' && image.enabled && image.attachToWelcome) ||
    (k === 'welcome_dm' && image.enabled && (c.shared?image.attachToWelcome:image.attachToDM))
  ) {
    card = await cardFile(g, u, image);
  } else if (['leave', 'ban', 'boost'].includes(k) && c.image) {
    card = await cardFile(g, u, c);
  }
  const placement = ['join', 'welcome_dm'].includes(k)&&!customDM ? image.imagePlacement : c.imagePlacement;
  const build = (message, dest) => sendMemberMessage(dest, message, context(g, u, dest?.guild?.id===g.id?dest:undefined), card, placement);
  if (k === 'welcome_dm' || privateOnly) {
    if (k === 'welcome_dm' || c.dm) {
      const message =
        k === 'welcome_dm'
          ? c.shared
            ? (await config(g.id, 'join')).message
            : c.message
          : c.shared === false
            ? c.dmMessage
            : c.message;
      await build(message, u).catch(() => {});
    }
    return;
  }
  if (c.channel) {
    const ch = await g.channels.fetch(c.channel).catch(() => null);
    if (ch?.isSendable()) {
      await build(c.message, ch).catch(() => {});
    }
  }
  if (k === 'leave' && c.dm) {
    await build(c.shared ? c.message : c.dmMessage, u).catch(() => {});
  }
}

export async function messaging(m) {
  await runMessagingPanels(m);
  const g = m.guild,
    u = m.author,
    c = await config(g.id, 'autoresponders');
  if (c.enabled && c.keyword && (!c.channel || c.channel === m.channelId)) {
    let v = m.content,
      k = c.keyword;
    if (!c.caseSensitive) {
      v = v.toLowerCase();
      k = k.toLowerCase();
    }
    const match = {
      exact: () => v === k,
      contains: () => v.includes(k),
      starts: () => v.startsWith(k),
      ends: () => v.endsWith(k)
    }[c.match]();
    if (match && (await cooldown(g.id, 'auto_response', u.id, c.cooldown))) {
      await m.reply(
        await renderGuildMessage(
          c.message,
          context(g, u, m.channel, {
            trigger: c.keyword,
            keyword: c.keyword,
            'message.content': m.content
          })
        )
      );
    }
  }
  const thread = await config(g.id, 'autothreads');
  if (
    thread.enabled && !(await q('record.list',[g.id,'auto_thread_panels'])).rows.some(r=>r.data.enabled!==false&&r.data.channel===m.channelId) &&
    thread.channel === m.channelId &&
    m.content.length >= thread.minimum &&
    !m.hasThread
  ) {
    await m.startThread({
      name: parse(thread.name, context(g, u, m.channel)).slice(0, 100) || 'Discussion'
    });
  }
  const sticky = await config(g.id, 'sticky');
  if (
    sticky.enabled && !(await q('record.list',[g.id,'sticky_panels'])).rows.some(r=>r.data.enabled!==false&&r.data.channel===m.channelId) &&
    sticky.channel === m.channelId &&
    (await cooldown(g.id, 'sticky', m.channelId, sticky.interval))
  ) {
    const old = (await q('record.sticky.get', [g.id, m.channelId])).rows[0];
    const msg = await m.channel.send(
      await renderGuildMessage(sticky.message, context(g, u, m.channel))
    );
    await q('record.sticky.upsert', [
      g.id,
      m.channelId,
      JSON.stringify({ message: msg.id }),
      m.client.user.id
    ]);
    if (old) {
      await m.channel.messages.delete(old.data.message).catch(() => {});
    }
  }
  const del = await config(g.id, 'auto_delete');
  if (del.enabled && del.channel === m.channelId && !m.pinned) {
    await q('job.delete_message.create', [
      m.id,
      g.id,
      JSON.stringify({ channel: m.channelId, message: m.id }),
      del.seconds
    ]);
  }
  const afk = await q('record.afk.delete', [g.id, u.id]);
  if (afk.rowCount) {
    await m.reply(
      systemResponse(
        { content: 'Welcome back! AFK cleared.', allowedMentions: { parse: [] } },
        { tone: 'info' }
      )
    );
  }
  for (const v of m.mentions.users.values()) {
    const r = (await q('record.afk.get', [g.id, v.id])).rows[0];
    if (r && (await cooldown(g.id, 'afk_notice', u.id, 30))) {
      await m.reply(
        systemResponse(
          { content: v.username + ' is AFK: ' + r.data.reason, allowedMentions: { parse: [] } },
          { tone: 'info' }
        )
      );
    }
  }
}

const find = async (i, k) => {
  const n = text(i, 'name').toLowerCase();
  return (await q('record.find_name', [i.guildId, k, n])).rows[0];
};

export const messageCommands = [
  command(
    'ticket',
    'Open a private support channel',
    [],
    async (i) => {
      const c = await config(i.guildId, 'tickets');
      const id = i.user.id;
      const existing = await q('record.tickets.create', [i.guildId, id]);
      requireThat(existing.rowCount, 'You already have a ticket');
      let ch;
      try {
        ch = await i.guild.channels.create({
          name: 'ticket-' + id.slice(-6),
          type: ChannelType.GuildText,
          parent: c.category || undefined,
          permissionOverwrites: [
            { id: i.guildId, deny: [P.ViewChannel] },
            { id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
            { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
            ...(c.supportRole
              ? [
                  {
                    id: c.supportRole,
                    allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory]
                  }
                ]
              : [])
          ]
        });
        await q('record.tickets.update', [
          i.guildId,
          id,
          JSON.stringify({ channel: ch.id, priority: 'normal', openedAt: Date.now() })
        ]);
        await ch.send(await renderGuildMessage(c.message, context(i.guild, i.user, ch)));
        await reply(i, 'Ticket: <#' + ch.id + '>');
      } catch (e) {
        if (!ch) {
          await q('record.tickets.delete', [i.guildId, id]);
        }
        throw e;
      }
    },
    0n,
    'tickets'
  ),
  command(
    'ticketclose',
    'Archive your ticket by hiding it from the opener',
    [],
    async (i) => {
      const rows = (await q('record.tickets.find_channel', [i.guildId, i.channelId])).rows;
      const r = rows[0];
      requireThat(
        r && (r.id === i.user.id || i.memberPermissions.has(P.ManageChannels)),
        'Not your ticket'
      );
      await i.channel.permissionOverwrites.edit(r.id, { ViewChannel: false });
      await q('record.tickets.delete', [i.guildId, r.id]);
      await audit(i.guildId, i.user.id, 'ticket.close', { channel: i.channelId });
      await reply(i, 'Ticket archived; channel retained for support.');
    },
    0n,
    'tickets'
  ),
  command(
    'giveaway',
    'Start a free giveaway',
    [string('prize', 'Prize description'), integer('minutes', 1, 10080), integer('winners', 1, 20)],
    async (i) => {
      const eligibility = await config(i.guildId, 'giveaways');
      const id = randomUUID(),
        data = {
          requiredRole: eligibility.requiredRole,
          minAccountAge: eligibility.minAccountAge,
          prize: text(i, 'prize'),
          winners: i.options.getInteger('winners'),
          channel: i.channelId,
          entries: [],
          end: Date.now() + i.options.getInteger('minutes') * 60000
        };
      const m = await i.channel.send(
        systemResponse(
          {
            content:
              '🎉 **' +
              data.prize +
              '** · Free giveaway\nEnds <t:' +
              Math.floor(data.end / 1000) +
              ':R>',
            components: [
              {
                type: 1,
                components: [{ type: 2, style: 1, label: 'Enter', custom_id: 'nx:giveaway:' + id }]
              }
            ],
            allowedMentions: { parse: [] }
          },
          { tone: 'info' }
        )
      );
      data.message = m.id;
      await tx(async (query) => {
        await query('record.giveaways.create', [i.guildId, id, JSON.stringify(data), i.user.id]);
        await query('job.giveaway.create', [
          id,
          i.guildId,
          JSON.stringify({ id }),
          new Date(data.end)
        ]);
      });
      await reply(i, 'Giveaway posted. ID ' + id);
    },
    P.ManageGuild,
    'giveaways'
  )
];

export async function giveawayButton(i) {
  const id = i.customId.split(':')[2];
  await i.deferReply({ flags: 64 });
  await tx(async (query) => {
    const r = (await query('record.giveaways.get', [i.guildId, id])).rows[0];
    requireThat(
      r &&
        r.data.message === i.message.id &&
        r.data.end > Date.now() &&
        (!r.data.status || r.data.status === 'active'),
      'Giveaway ended or paused'
    );
    const d = r.data;
    requireThat(await eligibility(i.guild, i.member, d), 'Entry requirements not met');
    if (!d.entries.includes(i.user.id)) {
      requireThat(d.entries.length < 10000, 'Entry limit reached');
      d.entries.push(i.user.id);
      d.weights ??= {};
      d.weights[i.user.id] = d.bonusRoles?.some((x) => i.member.roles.cache.has(x))
        ? (d.bonusWeight ?? 2)
        : 1;
      await query('record.giveaways.update', [i.guildId, id, JSON.stringify(d)]);
    }
  });
  await reply(i, 'Entry recorded.');
}

export async function drawGiveaway(g, id) {
  const d = await tx(async (query) => {
    const r = (await query('record.giveaways.get', [g.id, id])).rows[0];
    if (!r) {
      return null;
    }
    const d = r.data;
    if (!d.result) {
      d.result = weightedWinners(d.entries, d.weights, d.winners);
      d.status = 'ended';
      await query('record.giveaways.update', [g.id, id, JSON.stringify(d)]);
    }
    return d;
  });
  if (!d) {
    return;
  }
  const c = await g.channels.fetch(d.channel);
  const m = await c.messages.fetch(d.message);
  const winners = d.result.map((x) => '<@' + x + '>').join(', ') || 'None';
  const payload = d.announcement
    ? await renderGuildMessage(d.announcement, context(g, null, c, { prize: d.prize, winners }))
    : systemResponse('Giveaway ended: ' + d.prize + '\nWinners: ' + winners, {
        tone: 'celebration'
      });
  if(m.flags.has(32768))await m.edit({components:payload.flags===32768?payload.components:[{type:10,content:('Giveaway ended: '+d.prize+'\nWinners: '+winners).slice(0,4000)}],allowedMentions:{parse:[]}});else await m.edit({
    content: null,
    embeds: [],
    ...payload,
    components: [],
    allowedMentions: { parse: [] }
  });
  if (d.winnerDM) {
    for (const x of d.result) {
      const u = await g.client.users.fetch(x).catch(() => null);
      if (u) {
        await u
          .send({
            embeds: [
              {
                title: 'Giveaway winner',
                description: 'You won ' + d.prize + ' in ' + g.name,
                color: 0x378bff
              }
            ],
            allowedMentions: { parse: [] }
          })
          .catch(() => {});
      }
    }
  }
  await logEvent(g, 'giveaway_end', 'Giveaway ended: ' + d.prize, c.id).catch(() => {});
  await queueActions(g, 'giveaway_end', null, { channel: d.channel, prize: d.prize }, id).catch(
    () => {}
  );
}

export async function rerollGiveaway(i, id) {
  requireThat(i.memberPermissions.has(P.ManageGuild), 'Manage Server required');
  const d = await tx(async (query) => {
    const r = (await query('record.giveaways.get', [i.guildId, id])).rows[0];
    requireThat(
      r && Array.isArray(r.data.result) && r.data.end < Date.now(),
      'Finished giveaway not found'
    );
    const d = r.data,
      old = new Set([...(d.previousWinners ?? []), ...d.result]),
      pool = d.entries.filter((x) => !old.has(x));
    requireThat(pool.length, 'No unused entrants');
    d.previousWinners = [...old];
    d.result = weightedWinners(pool, d.weights, d.winners);
    await query('record.giveaways.update', [i.guildId, id, JSON.stringify(d)]);
    await audit(i.guildId, i.user.id, 'giveaway.reroll', { id, winners: d.result }, query);
    return d;
  });
  const ch = await i.guild.channels.fetch(d.channel),
    m = await ch.messages.fetch(d.message);
  if(m.flags.has(32768))await m.edit({components:[{type:10,content:'Giveaway rerolled: '+d.prize+'\nWinners: '+d.result.map(x=>'<@'+x+'>').join(', ')}],allowedMentions:{parse:[]}});else await m.edit(
    systemEdit(
      {
        content:
          'Giveaway rerolled: ' +
          d.prize +
          '\nWinners: ' +
          d.result.map((x) => '<@' + x + '>').join(', '),
        components: [],
        allowedMentions: { parse: [] }
      },
      { tone: 'celebration' }
    )
  );
  return reply(i, 'Rerolled ' + d.result.length + ' winners.');
}
