import { systemResponse, systemEdit } from '../global_addons/response_style.js';
import { renderWelcome } from './member_cards.js';
import { q, tx, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { roleSafeForAssignment, guardTarget } from '../global_addons/permission_guard.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import {
  command,
  string,
  integer,
  user,
  target,
  reply,
  text,
  requireThat
} from '../commands/common.js';
import { randomUUID } from 'node:crypto';
import { PermissionFlagsBits as P, ChannelType } from 'discord.js';

export async function eventAction(k, g, u) {
  const c = await config(g.id, 'actions');
  if (c.enabled && c.trigger === k && !u.bot) {
    const ch = await g.channels.fetch(c.channel);
    await ch.send(await renderGuildMessage(c.message, context(g, u, ch)));
  }
}

export async function welcomeImage(m) {
  const c = await config(m.guild.id, 'welcome_image');
  if (!c.enabled || m.user.bot || c.attachToWelcome || c.attachToDM) {
    return;
  }
  const ctx = context(m.guild, m.user),
    buffer = await renderWelcome(
      m.user,
      {...c,cardMessage:parse(c.cardMessage,ctx)},
      parse(c.title, ctx),
      parse(c.subtitle, ctx),
      undefined,
      m.guild.id
    );
  const destination = c.channel || (await config(m.guild.id, 'join')).channel;
  if (!destination) {
    return;
  }
  const ch = await m.guild.channels.fetch(destination);
  if (!ch?.isSendable()) {
    return;
  }
  if (['automatic', 'attachment', 'separate'].includes(c.imagePlacement)) {
    await ch.send({ files: [{ attachment: buffer, name: 'nexus-welcome.png' }], allowedMentions: { parse: [] } });
    return;
  }
  await ch.send(
    systemResponse(
      {
        files: [
          {
            attachment: buffer,
            name: 'nexus-welcome.png',
            description: 'Welcome ' + m.user.username
          }
        ]
      },
      {
        tone: 'celebration',
        title: '✦ Welcome',
        description: 'Welcome ' + m.user.username + '!',
        image: 'attachment://nexus-welcome.png'
      }
    )
  );
}

export async function voiceText(old, s) {
  const g = s.guild,
    c = await config(g.id, 'voice_text');
  if (c.enabled && s.channelId === c.voice && old.channelId !== c.voice && !s.member.user.bot) {
    const id = s.id + ':' + c.voice;
    const r = await q('record.voice_text.create', [g.id, id, s.id]);
    if (!r.rowCount) {
      return;
    }
    let ch;
    try {
      ch = await g.channels.create({
        type: ChannelType.GuildText,
        name:
          'voice-' +
          s.member.user.username
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, '')
            .slice(0, 40),
        parent: c.category || undefined,
        permissionOverwrites: [
          { id: g.id, deny: [P.ViewChannel] },
          { id: s.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
          { id: g.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }
        ]
      });
      await q('record.voice_text.update', [g.id, id, JSON.stringify({ channel: ch.id })]);
    } catch (e) {
      if (!ch) {
        await q('record.voice_text.delete', [g.id, id]);
      }
      throw e;
    }
  }
  if (old.channelId && old.channelId !== s.channelId) {
    const id = s.id + ':' + old.channelId;
    const r = (await q('record.voice_text.get', [g.id, id])).rows[0];
    if (r?.data.channel) {
      const ch = await g.channels.fetch(r.data.channel).catch(() => null);
      if (ch) {
        await ch.permissionOverwrites.edit(s.id, { ViewChannel: false });
      }
      await q('record.voice_text.delete', [g.id, id]);
    }
  }
}

export const communityCommands = [
  command(
    'form',
    'Open a configured application form',
    [string('name', 'Form name')],
    async (i) => {
      const r = (await q('record.forms.find_name', [i.guildId, text(i, 'name').toLowerCase()]))
        .rows[0];
      requireThat(r, 'Form not found');
      if(r.data.questions){const base=process.env.PUBLIC_URL??'http://localhost:3000';requireThat(base,'Dashboard URL not configured');const url=new URL('/forms/'+i.guildId+'/'+r.id,base).toString();return reply(i,{content:'Open the form in your browser.',components:[{type:1,components:[{type:2,style:5,label:'Open form',url}]}]});}
      requireThat((await config(i.guildId,'forms')).enabled,'Forms disabled');
      await reply(i, {
        content: 'Open the form to submit privately to the configured review channel.',
        components: [
          {
            type: 1,
            components: [{ type: 2, style: 1, label: 'Open form', custom_id: 'nx:form:' + r.id }]
          }
        ]
      });
    },
    0n,
    'forms'
  ),
  command(
    'poll',
    'Create a two-option community poll',
    [
      string('question', 'Poll question'),
      string('option1', 'First choice'),
      string('option2', 'Second choice')
    ],
    async (i) => {
      const id = randomUUID(),
        data = {
          question: text(i, 'question').slice(0, 240),
          options: Array.from({length:10},(_,n)=>i.options.getString('option'+(n+1),false)).filter(Boolean).map(x=>x.slice(0,80)),
          votes: {},
          expires: Date.now() + 86400000
        };
      requireThat(data.options.length>=2&&new Set(data.options).size===data.options.length,'Choose 2–10 distinct options');
      const picture=i.options.getAttachment('image',false);
      requireThat(!picture||picture.contentType?.startsWith('image/'),'Select an image attachment');
      const msg = await i.channel.send(
        systemResponse(
          {
            content: '📊 **' + data.question + '**\nVotes: 0 · closes in 24h',
            components: [0,5].filter(start=>start<data.options.length).map(start=>({type:1,components:data.options.slice(start,start+5).map((label,index)=>({type:2,style:1,label,custom_id:'nx:poll:'+id+':'+(start+index)}))})),
            ...(picture?{embeds:[{description:'📊 **'+data.question+'**\nVotes: 0 · closes in 24h',image:{url:picture.url},color:0x378bff}],content:''}:{}),
            allowedMentions: { parse: [] }
          },
          { tone: 'info' }
        )
      );
      data.message = msg.id;
      data.channel = i.channelId;
      await q('record.polls.create', [i.guildId, id, JSON.stringify(data), i.user.id]);
      await reply(i, 'Poll posted.');
    },
    P.ManageMessages,
    'polls'
  ),
  command(
    'suggest',
    'Post a community suggestion',
    [string('idea', 'Your suggestion')],
    async (i) => {
      const c = await config(i.guildId, 'suggestions');
      const ch = await i.guild.channels.fetch(c.channel);
      requireThat(ch?.isSendable(), 'Suggestion channel not configured');
      const m = await ch.send(
        systemResponse(
          {
            content:
              '💡 Suggestion from ' + i.user.username + '\n' + text(i, 'idea').slice(0, 1700),
            allowedMentions: { parse: [] }
          },
          { tone: 'info' }
        )
      );
      await m.react('👍');
      await m.react('👎');
      await q('record.suggestions.create', [
        i.guildId,
        m.id,
        JSON.stringify({ channel: ch.id, status: 'submitted' }),
        i.user.id
      ]);
      await reply(i, 'Suggestion submitted.');
    },
    0n,
    'suggestions'
  ),
  command(
    'temprole',
    'Assign the configured temporary role',
    [user(), string('reason', 'Reason')],
    async (i) => {
      const c = await config(i.guildId, 'temporary_roles'),
        r = i.guild.roles.cache.get(c.role),
        m = await i.guild.members.fetch(target(i).id);
      guardTarget(i, m);
      requireThat(
        await roleSafeForAssignment(i.guild, r) && m.manageable && !m.roles.cache.has(r.id),
        'Unsafe role, target unavailable, or role already assigned'
      );
      const id = i.guildId + ':' + m.id + ':' + r.id;
      await q('job.temp_role.upsert', [
        id,
        i.guildId,
        JSON.stringify({ user: m.id, role: r.id }),
        c.duration
      ]);
      try {
        await m.roles.add(r, text(i, 'reason'));
      } catch (e) {
        await q('job.delete', [id]);
        throw e;
      }
      await reply(i, 'Temporary role granted for ' + c.duration + ' minutes.');
    },
    P.ManageRoles,
    'temporary_roles'
  ),
  command(
    'faction',
    'Join an administrator-configured faction',
    [string('name', 'Faction name')],
    async (i) => {
      const r = (await q('record.factions.find_name', [i.guildId, text(i, 'name').toLowerCase()]))
        .rows[0];
      requireThat(r, 'Faction not found');
      const role = i.guild.roles.cache.get(r.data.role);
      requireThat(
        await roleSafeForAssignment(i.guild, role) && role.permissions.bitfield === 0n,
        'Unsafe faction role'
      );
      requireThat((await config(i.guildId,'factions')).enabled,'Factions are disabled');
      requireThat(!i.member.roles.cache.has(role.id),'You already belong to this faction');
      requireThat(await cooldown(i.guildId,'faction.change','guild',(await config(i.guildId,'factions')).guildCooldown??0),'Faction changes are temporarily on cooldown in this server.');
      await i.member.roles.add(role);
      await reply(i, 'Joined ' + r.data.name);
    },
    0n,
    'factions'
  ),
  command('birthday-remove', 'Remove your saved birthday', [], async (i) => {
    await q('record.birthday.delete', [i.guildId, i.user.id]);
    await reply(i, 'Birthday removed.');
  }),
  command(
    'remind',
    'Set a private reminder',
    [integer('minutes', 1, 43200), string('message', 'Reminder text')],
    async (i) => {
      await q('job.reminder.create', [
        i.id,
        i.guildId,
        JSON.stringify({ user: i.user.id, message: text(i, 'message').slice(0, 1000) }),
        i.options.getInteger('minutes')
      ]);
      await reply(i, 'Reminder scheduled. Allow DMs from this server.');
    }
  )
];

export async function communityInteraction(i) {
  const [, kind, id, index] = i.customId.split(':');
  if (kind === 'form' && i.isButton()) {
    const c = await config(i.guildId, 'forms');
    requireThat(c.enabled, 'Forms disabled');
    const r = (await q('record.forms.get', [i.guildId, id])).rows[0];
    requireThat(r&&!r.data.questions, 'Use the new web form link');
    await i.showModal({
      custom_id: 'nx:formsubmit:' + id + ':' + r.revision,
      title: r.data.name.slice(0, 45),
      components: ['question1', 'question2'].map((k) => ({
        type: 1,
        components: [
          {
            type: 4,
            custom_id: k,
            label: r.data[k].slice(0, 45),
            style: 2,
            required: true,
            max_length: 500
          }
        ]
      }))
    });
    return true;
  }
  if (kind === 'formsubmit' && i.isModalSubmit()) {
    await i.deferReply({ flags: 64 });
    const c = await config(i.guildId, 'forms');
    requireThat(c.enabled, 'Forms disabled');
    const r = (await q('record.forms.get', [i.guildId, id])).rows[0];
    requireThat(r && !r.data.questions && String(r.revision) === index, 'Form changed; reopen it');
    const ch = await i.guild.channels.fetch(c.channel);
    requireThat(
      ch?.isSendable() && ch.permissionOverwrites.cache.get(i.guildId)?.deny.has(P.ViewChannel),
      'Review channel must explicitly deny @everyone View Channel'
    );
    if (c.reviewRole) {
      requireThat(
        ch.permissionsFor(c.reviewRole)?.has(P.ViewChannel),
        'Reviewer role cannot view review channel'
      );
    }
    const a = ['question1', 'question2'].map((k) => ({
      question: r.data[k],
      answer: i.fields.getTextInputValue(k)
    }));
    const row = await q('record.form_submission.create', [
      i.guildId,
      id + ':' + i.user.id,
      JSON.stringify({ form: id, status: 'submitted', answers: a }),
      i.user.id
    ]);
    requireThat(row.rowCount, 'Already submitted');
    await ch.send(
      systemResponse(
        {
          content:
            'Application: ' +
            r.data.name +
            ' · ' +
            i.user.id +
            '\n' +
            a.map((x) => x.question.slice(0, 60) + ': ' + x.answer).join('\n'),
          allowedMentions: { parse: [] }
        },
        { tone: 'info' }
      )
    );
    await reply(i, 'Application submitted.');
    return true;
  }
  if (kind === 'poll' && i.isButton()) {
    await i.deferReply({ flags: 64 });
    const c = await config(i.guildId, 'polls');
    requireThat(c.enabled, 'Polls disabled');
    const d = await tx(async (query) => {
      const row = (await query('record.polls.get', [i.guildId, id])).rows[0];
      requireThat(
        row &&
          row.data.message === i.message.id &&
          row.data.expires > Date.now() &&
          /^\d$/.test(index) && Number(index)<row.data.options.length,
        'Poll unavailable'
      );
      const d = row.data;
      d.votes[i.user.id] = Number(index);
      requireThat(Object.keys(d.votes).length <= 10000, 'Poll capacity reached');
      await query('record.polls.update', [i.guildId, id, JSON.stringify(d)]);
      return d;
    });
    await i.message.edit(
      systemEdit(
        {
          ...(i.message.embeds?.[0]?.image?{embeds:[{description:'📊 **'+d.question+'**\n'+d.options.map((x,j)=>x+': '+Object.values(d.votes).filter(n=>n===j).length).join('\n'),image:{url:i.message.embeds[0].image.url},color:0x378bff}]}:{}),
          content:i.message.embeds?.[0]?.image?'':
            '📊 **' +
            d.question +
            '**\n' +
            d.options
              .map((x, j) => x + ': ' + Object.values(d.votes).filter((n) => n === j).length)
              .join('\n'),
          allowedMentions: { parse: [] }
        },
        { tone: 'info' }
      )
    );
    await reply(i, 'Vote recorded.');
    return true;
  }
  return false;
}
