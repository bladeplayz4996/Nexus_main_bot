import { triviaBank } from '../features/trivia_bank.js';
import { leaderboardResponse } from '../features/leaderboard_card.js';
import { enforceModeratorPolicy } from '../features/moderation_plus.js';
import { announce } from '../features/messaging_events_feature.js';
import { rerollGiveaway } from '../features/messaging_events_feature.js';
import { auction } from '../features/auctions.js';
import { caseMaterial } from '../features/case_evidence.js';
import { lookup } from '../features/utility_plus.js';
import { relationship, socialAllowed } from '../features/social_relationships.js';
import {addMemberLevels} from '../features/xp_adjustment.js';
import { lockdownCommand } from '../features/lockdown.js';
import { communityPlus } from '../features/community_plus.js';
import { extendedTicket } from '../features/support_panels.js';
import { startArcade, arcadeTypes } from '../features/arcade.js';
import { ticketStaff } from '../features/legendary_tickets.js';
import { randomInt } from 'node:crypto';
import { getDatabase, q, audit } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { guardTarget } from '../global_addons/permission_guard.js';
import { recordCase } from '../features/automod_logs_feature.js';
import { economy } from '../features/economy_shop_feature.js';
import { jokes, compliments, roasts, memes } from '../features/fun_content_bank.js';
import { riddleBank } from '../features/trivia_bank.js';
import { chooseContent, getJoke, getCompliment, getRoast, getRiddle, memeResponse } from '../features/fun_content.js';
import { startPuzzle, puzzleTypes } from '../features/legendary_games.js';
import { string, user, integer, reply, requireThat, text, num } from './common.js';
import { PermissionFlagsBits as P } from 'discord.js';

const sub = (name, description, options = []) => ({ type: 1, name, description, options });

const choose = (name, choices) => ({
  ...string(name, 'Choose ' + name),
  choices: choices.map((x) => ({ name: x, value: x }))
});

const pools = {
  dadjoke: [
    'I used to hate facial hair, but then it grew on me.',
    'I only know 25 letters of the alphabet. I do not know Y.',
    'What do you call cheese that is not yours? Nacho cheese.',
    'The calendar was nervous. Its days were numbered.',
    'I told my computer I needed a break; it said no problem, it would go to sleep.',
    'I bought a pencil with two erasers. It was pointless.'
  ],
  pun: [
    'I am reading a book about anti-gravity. It is impossible to put down.',
    'A bicycle cannot stand on its own; it is two tired.',
    'My electrician friend is delighted to be working in his current field.',
    'The baker was always kneading a break.',
    'A broken clock has excellent timing twice a day.'
  ],
  truth: [
    'What hobby would you try if time were unlimited?',
    'What song always improves your mood?',
    'What was your most memorable game night?',
    'What is a skill you are proud of learning?',
    'What is your favorite fictional world?'
  ],
  dare: [
    'Write a wholesome compliment for the channel.',
    'Describe your favorite game using only three emojis.',
    'Tell a joke without using the letter E.',
    'Draw a tiny spaceship using text.',
    'Share a fun non-personal fact you learned recently.'
  ],
  never: [
    'Never have I ever forgotten why I entered a room.',
    'Never have I ever accidentally muted myself during a presentation.',
    'Never have I ever finished an entire game in one sitting.',
    'Never have I ever tried to learn a new language.',
    'Never have I ever lost track of time while reading.'
  ],
  quote: [
    'Small progress still counts.',
    'Curiosity turns obstacles into questions.',
    'Consistency matters more than perfection.',
    'Kindness makes communities stronger.',
    'Start where you are and use what you have.'
  ],

  joke: jokes,
  riddle: riddleBank,
  roast: roasts,
  meme: memes,
  conversation: [
    'What tiny invention makes your life easier?',
    'What hobby would you learn with unlimited free time?',
    'Which fictional place would you visit for a day?',
    'What food deserves more appreciation?',
    'What is your favorite small victory this week?',
    'What skill would you teach a friend?'
  ],
  compliment: compliments,
  challenge: [
    'Share a photo of something blue (no private info).',
    'Describe your day in three emojis.',
    'Invent a new word and define it.',
    'Draw a tiny mascot in 30 seconds.',
    'Name five animals beginning with different letters.'
  ],
  fact: [
    'Octopuses have three hearts.',
    'Venus rotates in the opposite direction to most planets.',
    'A group of flamingos is called a flamboyance.',
    'Sound travels faster in water than air.',
    'A day on Venus is longer than its year.'
  ],
  wouldyou: [
    'Explore a deep ocean reef or a mountain observatory?',
    'Make every meal perfectly or learn every instrument?',
    'Travel 500 years into the past or 500 years into the future?',
    'Have a garden library or a rooftop workshop?',
    'Always have perfect timing or perfect directions?'
  ]
};

const socialActions = ['hug', 'pat', 'high-five', 'wave', 'cheer', 'poke', 'dance', 'cuddle'];

export const legendaryGroups = [
  {
    type: 2,
    name: 'fun',
    description: 'Original curated entertainment',
    options: [
      sub('content', 'Get fun content', [choose('kind', Object.keys(pools))]),
      sub('social', 'Send a friendly action', [choose('action', socialActions), user()]),
      sub('rep', 'Give an appreciation point', [user()]),
      sub('profile', 'View community reputation', [user('user', false)])
    ]
  },
  {
    type: 2,
    name: 'puzzle',
    description: 'Persistent solo puzzles and scores',
    options: [
      sub('play', 'Start a puzzle', [choose('game', puzzleTypes)]),
      sub('scores', 'View puzzle leaderboard', [
        choose('game', [...puzzleTypes, ...arcadeTypes, 'rps'])
      ]),
      sub('arcade', 'Play a button arcade game', [choose('game', arcadeTypes)])
    ]
  },
  {
    type: 2,
    name: 'manage',
    description: 'Extended moderation tools',
    options: [
      sub('amend', 'Append a case amendment', [
        integer('case', 1, 100000000),
        string('note', 'Amendment')
      ]),
      sub('evidence', 'Attach private case evidence', [
        integer('case', 1, 100000000),
        { type: 11, name: 'file', description: 'Evidence attachment, max 1 MB', required: true }
      ]),
      sub('materials', 'List case material references', [integer('case', 1, 100000000)]),
      sub('lockdown', 'Owner: lock selected emergency channels'),
      sub('unlockdown', 'Owner: restore emergency channels'),
      sub('tempban', 'Ban a member for a defined time', [
        user(),
        integer('minutes', 1, 43200),
        string('reason', 'Required reason')
      ]),
      sub('note', 'Record a confidential staff note', [user(), string('reason', 'Note')]),
      sub('history', 'Read a member case history', [user()]),
      sub('nickname', 'Set a member nickname', [user(), string('name', 'New nickname')]),
      sub('purge', 'Purge by filter', [
        integer('count', 1, 100),
        choose('filter', ['bots', 'links', 'attachments', 'member']),
        user('user', false)
      ])
    ]
  },
  {
    type: 2,
    name: 'support',
    description: 'Staff ticket workflow',
    options: [
      sub('claim', 'Claim the current ticket'),
      sub('unclaim', 'Release the ticket claim'),
      sub('transfer', 'Transfer claim to support staff', [user()]),
      sub('rename', 'Rename ticket', [string('name', 'Channel name')]),
      sub('lock', 'Prevent opener from sending'),
      sub('unlock', 'Restore opener sending'),
      sub('priority', 'Set ticket priority', [
        choose('priority', ['low', 'normal', 'high', 'urgent'])
      ]),
      sub('transcript', 'Download a private recent transcript'),
      sub('add', 'Add a panel ticket participant', [user()]),
      sub('remove', 'Remove a panel ticket participant', [user()]),
      sub('close', 'Close a panel-created ticket'),
      sub('reopen', 'Reopen a panel-created ticket'),
      sub('rate', 'Rate your closed panel ticket', [
        string('ticket', 'Ticket ID'),
        integer('rating', 1, 5)
      ])
    ]
  },
  {
    type: 2,
    name: 'auction',
    description: 'Escrow-backed collectible item auctions',
    options: [
      sub('create', 'Auction a collectible', [
        string('item', 'Item ID'),
        integer('minimum', 1, 100000000),
        integer('hours', 1, 72)
      ]),
      sub('list', 'List active auctions'),
      sub('bid', 'Bid Nexus Coins on an auction', [
        string('id', 'Auction ID'),
        integer('amount', 1, 100000000)
      ]),
      sub('cancel', 'Cancel auction without bids', [string('id', 'Auction ID')]),
      sub('credits', 'View settlement credits'),
      sub('claim', 'Claim available settlement credits')
    ]
  },
  {
    type: 2,
    name: 'rankings',
    description: 'Period XP leaderboards',
    options: [
      sub('overall', 'All-time server XP leaderboard'),
      sub('weekly', 'Current UTC week XP leaderboard'),
      sub('monthly', 'Current UTC month XP leaderboard'),
      sub('add-level', 'Server owner only: add member levels', [user(),integer('amount',1,100)])
    ]
  },
  {
    type: 2,
    name: 'bonds',
    description: 'Opt-in community relationships',
    options: [
      sub('preferences', 'Set your social consent', [
        {
          type: 5,
          name: 'allow',
          description: 'Allow requests and friendly actions',
          required: true
        }
      ]),
      sub('request', 'Request a community bond', [user()]),
      sub('accept', 'Accept a request', [string('id', 'Request ID')]),
      sub('decline', 'Decline a request', [string('id', 'Request ID')]),
      sub('status', 'View your bond'),
      sub('end', 'End your bond')
    ]
  },
  {
    type: 2,
    name: 'community',
    description: 'Counting and voice room ownership',
    options: [
      sub('giveaway-reroll', 'Reroll a completed giveaway', [string('id', 'Giveaway ID')]),
      sub('count-status', 'View counting progress'),
      sub('count-reset', 'Reset counting progress'),
      sub('voice-name', 'Rename your room', [string('name', 'Room name')]),
      sub('voice-limit', 'Set your room size', [integer('limit', 0, 99)]),
      sub('voice-lock', 'Lock your room'),
      sub('voice-unlock', 'Unlock your room'),
      sub('voice-transfer', 'Transfer voice room ownership', [user()])
    ]
  },
  {
    type: 2,
    name: 'lookup',
    description: 'Optional external public utilities',
    options: [
      ...['weather', 'dictionary', 'github', 'steam', 'timezone'].map((n) =>
        sub(n, 'Look up ' + n, [string('query', 'Lookup query')])
      ),
      sub('translate', 'Translate text using public provider', [
        string('query', 'Text to translate'),
        string('language', 'Language pair e.g. en|fr')
      ])
    ]
  },
  {
    type: 2,
    name: 'tools',
    description: 'Useful community tools',
    options: [
      sub('timestamp', 'Convert unix seconds to Discord timestamp', [
        integer('seconds', 0, 4102444800)
      ]),
      sub('convert', 'Convert common units', [
        integer('value', 0, 1000000),
        choose('unit', ['km-mi', 'mi-km', 'kg-lb', 'lb-kg', 'c-f', 'f-c'])
      ]),
      sub('choose', 'Randomly select a comma-separated option', [
        string('options', 'List of choices')
      ])
    ]
  }
];

export async function legendaryRun(i, group, op) {
  const db = getDatabase();
  if (['fun', 'puzzle'].includes(group)) {
    const c = await config(i.guildId, 'social');
    requireThat(
      c.enabled && (!c.channels.length || c.channels.includes(i.channelId)),
      'Social and puzzles are disabled here'
    );
    requireThat(
      await cooldown(i.guildId, 'social:' + group, i.user.id, c.cooldown),
      'Social cooldown active'
    );
    if (group === 'fun') {
      if (op === 'content') {
        const kind = text(i, 'kind');
        if (kind === 'meme') {
          return reply(i, await memeResponse(i.guildId));
        }
        if (kind === 'joke') {
          const joke = await getJoke(i.guildId);
          return reply(i, {
            embeds: [{
              title: '✦ NEXUS Joke',
              description: joke.text,
              color: 0xd9ae6a,
              footer: { text: 'NEXUS • ' + joke.source }
            }]
          });
        }
        if (kind === 'riddle') {
          const [answer, prompt] = getRiddle(i.guildId);
          return reply(i, {
            embeds: [{
              title: '◆ Riddle',
              description: prompt + '\n\n**Answer:** ||' + answer + '||',
              color: 0x9c83ed
            }]
          });
        }
        if (kind === 'compliment') {
          return reply(i, getCompliment(i.guildId));
        }
        if (kind === 'roast') {
          return reply(i, getRoast(i.guildId));
        }
        const pool = kind==='fact'?[...new Set([...pools.fact,...triviaBank.map(x=>x.explanation).filter(Boolean)])]:pools[kind];
        requireThat(pool, 'Unknown fun content');
        return reply(i, chooseContent(pool, i.guildId + ':fun:' + kind));
      }
      const u = i.options.getUser('user') ?? i.user;
      if (op === 'social') {
        requireThat(
          await socialAllowed(i.guildId, u.id),
          'Recipient has not opted in to friendly actions'
        );
        requireThat(u.id !== i.user.id && !u.bot, 'Choose another human member');
        return reply(
          i,
          i.user.username + ' sends a friendly ' + text(i, 'action') + ' to ' + u.username + '!'
        );
      }
      if (op === 'profile') {
        const n = await db
          .collection('reputation')
          .countDocuments({ guild_id: i.guildId, to: u.id });
        return reply(i, u.username + ' · ' + n + ' community appreciation points');
      }
      requireThat(
        c.reputation && u.id !== i.user.id && !u.bot,
        'Reputation disabled or invalid recipient'
      );
      const r = await db
        .collection('reputation')
        .updateOne(
          { guild_id: i.guildId, from: i.user.id, to: u.id },
          { $setOnInsert: { created_at: new Date() } },
          { upsert: true }
        );
      return reply(
        i,
        r.upsertedCount ? 'Appreciation recorded.' : 'You have already appreciated this member.'
      );
    }
    if (op === 'arcade') {
      return startArcade(i, text(i, 'game'));
    }
    if (op === 'play') {
      return startPuzzle(i, text(i, 'game'));
    }
    const rows = await db
      .collection('legendary_scores')
      .find({ guild_id: i.guildId, game: text(i, 'game') })
      .sort({ wins: -1, played: 1 })
      .limit(10)
      .toArray();
    return reply(i, {
      embeds: [
        {
          title: '🏆 Game leaderboard',
          description:
            '**' + text(i, 'game').replaceAll('-', ' ').toUpperCase() + '** · Server top 10',
          color: 0xd9ae6a,
          fields: rows.length
            ? rows.map((r, j) => ({
                name:
                  j < 3
                    ? ['🥇 First place', '🥈 Second place', '🥉 Third place'][j]
                    : '#' + (j + 1),
                value:
                  '<@' +
                  r.user_id +
                  '> • **' +
                  r.wins +
                  '** wins / ' +
                  r.played +
                  ' rounds' +
                  (r.best !== undefined ? ' • Best: **' + r.best + '**' : '')
              }))
            : [{ name: 'No completed rounds yet', value: 'Play a game to appear here.' }]
        }
      ],
      allowedMentions: { parse: [] }
    });
  }
  if (group === 'support') {
    if (
      [
        'add',
        'remove',
        'close',
        'reopen',
        'rate',
        'unclaim',
        'transfer',
        'rename',
        'lock',
        'unlock'
      ].includes(op) ||
      (await db
        .collection('support_tickets')
        .findOne({ guild_id: i.guildId, channel: i.channelId }, { projection: { _id: 1 } }))
    ) {
      return extendedTicket(i, op);
    }
    return ticketStaff(i, op);
  }
  if (group === 'auction') {
    return auction(i, op);
  }
  if (group === 'rankings') {
    if(op==='add-level'){
      const target=i.options.getUser('user',true);
      const result=await addMemberLevels(i.guild,i.user.id,target.id,num(i,'amount'));
      return reply(i,'Member level updated to '+result.level+'.');
    }
    requireThat(['overall','weekly','monthly'].includes(op),'Unavailable ranking command');
    const l = await config(i.guildId, 'levels');
    requireThat(l.enabled && l.leaderboard,'Member rankings disabled');
    if(op!=='overall'){
      const c=await config(i.guildId,'engagement_plus');
      requireThat(c.enabled&&c.periodRankings,'Period ranking disabled');
    }
    return i.editReply(await leaderboardResponse(i.guild, op==='overall'?'all':op,{owner:i.user.id}));
  }
  if (group === 'bonds') {
    return relationship(i, op);
  }
  if (group === 'community') {
    if (op === 'giveaway-reroll') {
      return rerollGiveaway(i, text(i, 'id'));
    }
    return communityPlus(i, op);
  }
  if (group === 'manage') {
    if (['amend', 'evidence', 'materials'].includes(op)) {
      return caseMaterial(i, op);
    }
    if (op === 'lockdown' || op === 'unlockdown') {
      return lockdownCommand(i, op === 'lockdown' ? 'lock' : 'unlock');
    }
    const permission =
      op === 'tempban'
        ? P.BanMembers
        : op === 'purge'
          ? P.ManageMessages
          : op === 'nickname'
            ? P.ManageNicknames
            : P.ModerateMembers;
    requireThat(i.memberPermissions.has(permission), 'Missing Discord permission');
    const u = i.options.getUser('user');
    if (op === 'history') {
      const rows = await db
        .collection('cases')
        .find({ guild_id: i.guildId, target: u.id })
        .sort({ id: -1 })
        .limit(15)
        .toArray();
      return reply(
        i,
        rows
          .map((x) => '#' + x.id + ' ' + x.kind + ' — ' + x.reason.slice(0, 70))
          .join('\n')
          .slice(0, 1900) || 'No cases'
      );
    }
    if (op === 'purge') {
      const f = text(i, 'filter');
      requireThat(f !== 'member' || u, 'Select a member');
      const rows = await i.channel.messages.fetch({ limit: num(i, 'count') });
      const selected = rows.filter(
        (m) =>
          !m.pinned &&
          Date.now() - m.createdTimestamp < 14 * 86400000 &&
          (f === 'bots'
            ? m.author.bot
            : f === 'links'
              ? /https?:\/\//i.test(m.content)
              : f === 'attachments'
                ? m.attachments.size > 0
                : m.author.id === u.id)
      );
      const done = await i.channel.bulkDelete(selected, true);
      await recordCase(i.guild, i.channelId, i.user.id, 'filtered_purge', f + ' · ' + done.size);
      return reply(i, 'Deleted ' + done.size + ' messages');
    }
    const m = await i.guild.members.fetch(u.id);
    guardTarget(i, m);
    await enforceModeratorPolicy(i, m);
    if (op === 'tempban') {
      requireThat(m.bannable, 'Bot hierarchy prevents ban');
      const marker = 'NEXUS TEMP ' + i.id + ' · ' + text(i, 'reason').slice(0, 420);
      await q('job.temp_ban.create', [
        i.id,
        i.guildId,
        JSON.stringify({ user: m.id, marker }),
        num(i, 'minutes')
      ]);
      try {
        await announce('ban', i.guild, m.user, { privateOnly: true }).catch(() => {});
        await m.ban({ reason: marker });
      } catch (e) {
        await q('job.delete', [i.id]);
        throw e;
      }
      const id = await recordCase(i.guild, m.id, i.user.id, 'tempban', text(i, 'reason'));
      return reply(i, 'Temporary ban recorded · Case #' + id);
    }
    if (op === 'nickname') {
      requireThat(m.manageable, 'Bot hierarchy prevents nickname changes');
      await m.setNickname(text(i, 'name').slice(0, 32));
      return reply(i, 'Nickname updated');
    }
    const id = await recordCase(i.guild, u.id, i.user.id, 'note', text(i, 'reason'));
    return reply(i, 'Staff note recorded as case #' + id);
  }
  if (group === 'lookup') {
    try {
      return await lookup(i, op);
    } catch (e) {
      return reply(
        i,
        e.name === 'Error' ? 'Lookup unavailable. Check input or try later.' : e.message
      );
    }
  }
  if (group === 'tools') {
    if (op === 'timestamp') {
      return reply(i, '<t:' + num(i, 'seconds') + ':F> · `<t:' + num(i, 'seconds') + ':F>`');
    }
    if (op === 'choose') {
      const a = text(i, 'options')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      requireThat(a.length >= 2, 'Enter at least two choices');
      return reply(i, a[randomInt(a.length)]);
    }
    const v = num(i, 'value'),
      unit = text(i, 'unit'),
      r = {
        'km-mi': v / 1.609344,
        'mi-km': v * 1.609344,
        'kg-lb': v / 0.45359237,
        'lb-kg': v * 0.45359237,
        'c-f': (v * 9) / 5 + 32,
        'f-c': ((v - 32) * 5) / 9
      }[unit];
    return reply(i, v + ' ' + unit.split('-')[0] + ' = ' + r.toFixed(4) + ' ' + unit.split('-')[1]);
  }
}
