import { legendaryGroups, legendaryRun } from './legendary_cmds.js';
import {
  issueRescue,
  redeemRescue,
  submitAppeal,
  submitReport
} from '../features/recovery_appeals.js';
import { command, string, integer, reply, requireThat, text } from './common.js';
import { q, getDatabase } from '../global_addons/db.js';
import { getConfig, save, config } from '../global_addons/config_service.js';
import { PermissionFlagsBits as P } from 'discord.js';

const url = () => process.env.PUBLIC_URL ?? 'http://localhost:3000';

const sub = (name, desc, options = []) => ({ type: 1, name, description: desc, options });

export default [
  command(
    'server',
    'Open Nexus server tools, member services, moderation actions and dashboard access',
    [
      sub('status', 'Check bot status'),
      sub('setup', 'Open the authorized dashboard'),
      sub('rescue-issue', 'Issue a one-time owner rescue key'),
      sub('rescue-use', 'Redeem a rescue key in this channel', [string('key', 'One-time key')]),
      sub('appeal', 'Appeal your own case', [
        integer('case_id', 1, 100000000),
        string('reason', 'Appeal reason')
      ]),
      sub('report', 'Submit a private member report', [
        { type: 6, name: 'target', description: 'Member to report', required: true },
        string('reason', 'Report reason')
      ]),
      legendaryGroups.find(group=>group.name==='manage'),
      ...legendaryGroups.find(group=>group.name==='community').options.filter(x=>x.name!=='giveaway-reroll')
    ],
    async (i) => {
      const op = i.options.getSubcommand();
      const group = i.options.getSubcommandGroup(false);
      if (group) {
        requireThat(group==='manage', 'Unavailable command.');
        requireThat((await config(i.guildId, 'settings'))[i.nexusPrefix?'prefixEnabled':'slashEnabled'], 'Commands are disabled');
        return legendaryRun(i, group, op);
      }
      if (legendaryGroups.find(g=>g.name==='community').options.some(x=>x.name===op&&x.name!=='giveaway-reroll')) {requireThat((await config(i.guildId,'settings'))[i.nexusPrefix?'prefixEnabled':'slashEnabled'],'Commands are disabled');return legendaryRun(i,'community',op);}
      if (op === 'rescue-issue') {
        return reply(i, await issueRescue(i));
      }
      if (op === 'rescue-use') {
        return reply(i, await redeemRescue(i, text(i, 'key')));
      }
      if (op === 'appeal') {
        return reply(i, await submitAppeal(i, i.options.getInteger('case_id'), text(i, 'reason')));
      }
      if (op === 'report') {
        return reply(i, await submitReport(i, i.options.getUser('target').id, text(i, 'reason')));
      }
      if (op === 'status') {
        return reply(i, 'Nexus gateway connected · ' + i.client.ws.ping + ' ms');
      }
      if (op === 'setup') {
        return reply(i, 'Sign in and select this server: ' + url());
      }
      requireThat(false, 'Unavailable command. Refresh Discord resources from the dashboard.');
    }
  ),
  command('lb','Overall, weekly and monthly XP leaderboards',legendaryGroups.find(g=>g.name==='rankings').options,i=>legendaryRun(i,'rankings',i.options.getSubcommand())),
  command('social','Community actions, reputation and opt-in relationships',legendaryGroups.filter(g=>['fun','bonds'].includes(g.name)).map(g=>g.name==='fun'?{...g,options:g.options.filter(x=>x.name!=='content')}:g),i=>legendaryRun(i,i.options.getSubcommandGroup(),i.options.getSubcommand())),
  command('tools','External lookups and useful community tools',legendaryGroups.filter(g=>['lookup','tools'].includes(g.name)),i=>legendaryRun(i,i.options.getSubcommandGroup(),i.options.getSubcommand())),
  command(
    'settings',
    'View or modify selected Nexus settings',
    [
      sub('view', 'Show global configuration'),
      sub('set', 'Set global command cooldown', [integer('cooldown', 0, 3600)])
    ],
    async (i) => {
      const c = await getConfig(i.guildId, 'settings');
      if (i.options.getSubcommand() === 'view') {
        return reply(
          i,
          'Revision ' +
            c.revision +
            ' · default cooldown ' +
            c.value.commandCooldown +
            ' seconds · Slash enabled: ' +
            c.value.slashEnabled
        );
      }
      const r = await save(
        i.guild,
        'settings',
        { ...c.value, commandCooldown: i.options.getInteger('cooldown') },
        c.revision,
        i.user.id
      );
      await reply(i, 'Saved revision ' + r.revision + ' · operation ' + r.operationId);
    },
    P.Administrator
  ),
  command(
    'privacy',
    'Manage your personal Nexus data',
    [
      sub('preferences', 'Show what Nexus stores'),
      sub('export', 'Export your own current records'),
      sub('delete', 'Remove optional profile data')
    ],
    async (i) => {
      const k = i.options.getSubcommand(),
        u = i.user.id,
        g = i.guildId;
      if (k === 'preferences') {
        return reply(
          i,
          'Birthday and AFK preferences are optional. Archived historical data and purchased role entitlements are retained as economy records. Economy ledger and moderation ' +
            'case records are retained for integrity. Heat metadata expires after 30 days of inactivity; tracked invite departure history follows server retention. /privacy delete removes optional ' +
            'profile data, not staff case history.'
        );
      }
      if (k === 'delete') {
        await q('record.privacy.delete', [g, u]);
        await getDatabase().collection('translation_preferences').deleteOne({user_id:u});
        await q('record.bookmarks.delete_all', [g, u]);
        await getDatabase().collection('personal_rank_cards').deleteOne({guild_id:g,user_id:u});
        const sharedRank=await getDatabase().collection('personal_rank_cards').findOne({guild_id:'global',user_id:u});
        if(sharedRank)await getDatabase().collection('personal_rank_cards').updateOne({guild_id:'global',user_id:u},{$set:{'value.hiddenGuilds':[...new Set([...(sharedRank.value?.hiddenGuilds??[]),g])]}});
        await getDatabase().collection('activity_metrics').deleteMany({ guild_id: g, user: u });
        await getDatabase().collection('activity_voice_ticks').deleteMany({ guild_id: g, user: u });
        await getDatabase().collection('social_preferences').deleteOne({ guild_id: g, user_id: u });
        await getDatabase()
          .collection('relationships')
          .updateMany(
            { guild_id: g, members: u, status: { $in: ['pending', 'active'] } },
            { $set: { status: 'ended', endedAt: new Date() } }
          );
        return reply(
          i,
          'Optional preferences, personal rank card for this server, automatic roast rules, bookmarks and active community bonds removed. Your shared personal card is hidden in this server; manage its background in player settings. Ledger and case records are not deleted by this command.'
        );
      }
      const translationPreference=await getDatabase().collection('translation_preferences').findOne({user_id:u},{projection:{_id:0}});
      const records = (await q('record.privacy.list', [g, u])).rows;
      const account = (await q('account.get', [g, u])).rows[0];
      const xp = (await q('xp.get', [g, u])).rows[0];
      const social = await getDatabase()
        .collection('social_preferences')
        .findOne({ guild_id: g, user_id: u }, { projection: { _id: 0 } });
      const relationships = await getDatabase()
        .collection('relationships')
        .find({ guild_id: g, members: u }, { projection: { _id: 0 } })
        .limit(100)
        .toArray();
      const activity = await getDatabase()
        .collection('activity_metrics')
        .find({ guild_id: g, user: u }, { projection: { _id: 0 } })
        .sort({ hour: -1 })
        .limit(1000)
        .toArray();
      const heat = await getDatabase().collection('heat_events').find({ guild_id: g, user_id: u }, { projection: { _id: 0, gain: 1, heat: 1, caseId: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(100).toArray();
      const invites = await getDatabase().collection('invite_joins').find({ guild_id: g, user_id: u }, { projection: { _id: 0, type: 1, joinedAt: 1, leftAt: 1, suspicious: 1, rejoin: 1, departure: 1 } }).sort({ joinedAt: -1 }).limit(100).toArray();
      const personalRank=await getDatabase().collection('personal_rank_cards').findOne({guild_id:'global',user_id:u},{projection:{_id:0}})??await getDatabase().collection('personal_rank_cards').findOne({guild_id:g,user_id:u},{projection:{_id:0}});
      const personalImages=await getDatabase().collection('personal_rank_images').find({user_id:u},{projection:{_id:0,content:0}}).toArray();
      const data = JSON.stringify(
        { records, account, xp, social, relationships, activity, heat, invites, personalRank, personalImages, translationPreference },
        null,
        2
      );
      await reply(i, {
        content: 'Your personal current profile export:',
        files: [{ attachment: Buffer.from(data), name: 'nexus-privacy.json' }]
      });
    }
  ),
  command(
    'bookmark',
    'Manage private references to messages',
    [
      sub('save', 'Save a message link', [string('link', 'Discord message link')]),
      sub('list', 'List private bookmarks'),
      sub('remove', 'Remove a bookmark', [string('id', 'Bookmark ID')])
    ],
    async (i) => {
      const op = i.options.getSubcommand(),
        g = i.guildId,
        u = i.user.id;
      if (op === 'list') {
        return reply(
          i,
          (await q('record.bookmarks.list', [g, u])).rows
            .map((x) => x.id + ' · ' + x.data.link)
            .join('\n')
            .slice(0, 1900) || 'No bookmarks'
        );
      }
      if (op === 'remove') {
        await q('record.bookmarks.delete', [g, u, text(i, 'id')]);
        return reply(i, 'Bookmark removed if present.');
      }
      const match = text(i, 'link').match(
        /^https:\/\/(?:www\.)?discord\.com\/channels\/(\d{17,22})\/(\d{17,22})\/(\d{17,22})$/
      );
      requireThat(match && match[1] === g, 'Only message links in this server are allowed');
      const ch = await i.guild.channels.fetch(match[2]);
      requireThat(
        ch?.permissionsFor(i.member)?.has(P.ViewChannel | P.ReadMessageHistory),
        'You cannot access that message'
      );
      await ch.messages.fetch(match[3]);
      await q('record.bookmarks.create', [g, i.id, JSON.stringify({ link: match[0] }), u]);
      await reply(i, 'Private bookmark saved.');
    }
  )
];
