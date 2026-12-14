import { purgeMessages } from '../features/purge.js';
import { enforceModeratorPolicy, warningPoints } from '../features/moderation_plus.js';
import { announce } from '../features/messaging_events_feature.js';
import { punishmentPolicy } from '../features/legendary_protection.js';
import { command, string, user, integer, target, text, num, reply, requireThat } from './common.js';
import { PermissionFlagsBits as P, PermissionFlagsBits } from 'discord.js';
import {prepareMuteRole,applyMuteRole,removeMuteRoles} from '../features/mute_role.js';
import {config} from '../global_addons/config_service.js';
import {findReasonPreset} from '../../shared/moderation_settings.js';
import { q } from '../global_addons/db.js';
import { recordCase } from '../features/automod_logs_feature.js';
import { guardTarget } from '../global_addons/permission_guard.js';

const reason = string('reason', 'Required moderation reason');

const pun = (name, permission, action, extra = []) =>
  command(
    name,
    'Moderation: ' + name,
    [user(), ...extra, reason, ...(name === 'warn' ? [integer('points', 1, 100, false), { ...string('preset', 'Choose a saved warning type', false), autocomplete: true, max_length: 100 }] : [])],
    async (i) => {
      const u = target(i);
      const m = await i.guild.members.fetch(u.id);
      guardTarget(i, m);
      await enforceModeratorPolicy(i, m);
      const policy=await config(i.guildId,'moderation_plus');
      const requested=text(i,'reason'),preset=findReasonPreset((await q('record.list',[i.guildId,'reason_presets'])).rows,requested);
      if(/^preset:/i.test(requested)&&!preset)throw Error('Reason preset not found');
      const resolved=preset?.reason??requested,kind=name==='timeout'&&i.options.getSubcommand?.(false)==='mute'?'mute':name;
      const duration=name==='timeout'?(preset?.duration||num(i,'seconds')):name==='ban'?(preset?.duration||0):0;
      const notify=preset?.dm&&preset.dm!=='default'?preset.dm:policy.configured?policy['dm'+kind[0].toUpperCase()+kind.slice(1)]??'none':null;
      const dm=async()=>{if(notify&&notify!=='none')await u.send({content:('Moderation action in '+i.guild.name+': '+kind+(notify==='reason'?'\nReason: '+resolved:'')).slice(0,2000),allowedMentions:{parse:[]}}).catch(()=>{});};
      const before=notify&&policy.sendBeforeBan&&['ban','softban'].includes(name);
      if(before)await dm();
      if (['ban', 'softban'].includes(name)) await announce('ban', i.guild, u, { privateOnly: true }).catch(() => {});
      const muteRole=kind==='mute'?await prepareMuteRole(i,policy):null;
      let markerWarning='';
      if(name==='timeout'){await m.timeout(duration*1000,resolved);if(muteRole)try{await applyMuteRole(i,m,muteRole,duration)}catch{markerWarning=' · Native timeout applied; muted role marker failed.';}}
      else if(name==='ban'&&duration){const marker='NEXUS TEMP '+i.id+' · '+resolved.slice(0,420);await q('job.temp_ban.create',[i.id,i.guildId,JSON.stringify({user:u.id,marker}),duration/60]);try{await m.ban({reason:marker})}catch(e){await q('job.delete',[i.id]);throw e;}}
      else {await action(i,m,resolved);if(name==='unmute')try{await removeMuteRoles(i,m)}catch{markerWarning=' · Timeout removed; muted role marker needs review.';}}
      const id=await recordCase(i.guild,u.id,i.user.id,name,resolved,{duration,skipWarningDM:notify!==null,...(name==='warn'?{points:num(i,'points'),preset:text(i,'preset')}: {})});
      if(!before)await dm();
      await punishmentPolicy(i,m,name,resolved,id,{skipDM:notify!==null});
      if(policy.configured&&policy.deleteCommand&&i.nexusSourceMessage?.deletable)await i.nexusSourceMessage.delete().catch(()=>{});
      await reply(i,'Completed '+kind+' · Case #'+id+(policy.configured&&policy.respondReason?' · '+resolved:'')+(name==='warn'?' · '+await warningPoints(i.guild,u.id)+' active warning points':'')+markerWarning);

    },
    permission
  );

export default [
  pun('ban', P.BanMembers, (i, m, r) => m.ban({ reason: r })),
  pun('softban', P.BanMembers, async (i, m, r) => {
    await m.ban({ reason: r, deleteMessageSeconds: 86400 });
    await i.guild.members.unban(m.id, r);
  }),
  pun('kick', P.KickMembers, (i, m, r) => m.kick(r)),
  pun('timeout', P.ModerateMembers, (i, m, r) => m.timeout(num(i, 'seconds') * 1000, r), [
    integer('seconds', 1, 2419200)
  ]),
  pun('unmute', P.ModerateMembers, (i, m, r) => m.timeout(null, r)),
  pun('warn', P.ModerateMembers, async () => {}),
  command(
    'unban',
    'Unban a user by ID',
    [string('user_id', 'User ID'), reason],
    async (i) => {
      await i.guild.members.unban(text(i, 'user_id'), text(i, 'reason'));
      await recordCase(i.guild, text(i, 'user_id'), i.user.id, 'unban', text(i, 'reason'));
      await reply(i, 'Unbanned');
    },
    P.BanMembers
  ),
  command(
    'warnings',
    'View active warnings',
    [user()],
    async (i) =>
      reply(
        i,
        (await q('case.warnings', [i.guildId, target(i).id])).rows
          .map((r) => '#' + r.id + ' · ' + (r.points ?? 1) + ' points · ' + r.reason.slice(0, 100))
          .join('\n') || 'No active warnings'
      ),
    P.ModerateMembers
  ),
  command(
    'clearwarns',
    'Deactivate warnings',
    [user(), reason],
    async (i) => {
      const m = await i.guild.members.fetch(target(i).id);
      guardTarget(i, m);
      await enforceModeratorPolicy(i, m);
      await q('case.clear_warnings', [i.guildId, m.id]);
      await recordCase(i.guild, m.id, i.user.id, 'clearwarns', text(i, 'reason'));
      await reply(i, 'Warnings cleared');
    },
    P.ModerateMembers
  ),
  command(
    'case',
    'View case',
    [integer('case_id')],
    async (i) => {
      const r = (await q('case.get', [i.guildId, num(i, 'case_id')])).rows[0];
      await reply(
        i,
        r
          ? '#' + r.id + ' ' + r.kind + ' · ' + r.target + ' · ' + r.reason.slice(0, 1200)
          : 'Case not found'
      );
    },
    P.ModerateMembers
  ),
  command(
    'purge',
    'Delete recent messages, optionally restricted to one member (default 25)',
    [integer('count', 1, 100, false), user('user', false), string('reason', 'Moderation reason', false)],
    async (i) => {
      const count = num(i, 'count') ?? 25;
      const selected = i.options.getUser('user');
      const done = await purgeMessages(i, { userId: selected?.id, kind: 'all' }, count);
      await recordCase(i.guild, i.channelId, i.user.id, 'purge', text(i, 'reason') ?? 'Message cleanup');
      await reply(i, 'Deleted ' + done + ' eligible messages' + (selected ? ' by ' + selected.username : '') + '. Pinned and older messages were preserved.');
    },
    P.ManageMessages
  ),
  command(
    'purgetype',
    'Delete recent messages from bots or human members only (default 25)',
    [{ type: 3, name: 'type', description: 'Author type', required: true, choices: [{name:'Bots and webhooks',value:'bot'},{name:'Human members',value:'human'}] }, integer('count', 1, 100, false), string('reason', 'Moderation reason', false)],
    async i => {
      const kind = text(i, 'type');
      const done = await purgeMessages(i, { kind }, num(i,'count') ?? 25);
      await recordCase(i.guild, i.channelId, i.user.id, 'purge', text(i,'reason') ?? 'Filtered message cleanup: ' + kind);
      await reply(i, 'Deleted ' + done + ' eligible ' + kind + ' messages. Pinned and older messages were preserved.');
    }, P.ManageMessages
  ),
  command(
    'slowmode',
    'Set channel slowmode',
    [integer('seconds', 0, 21600)],
    async (i) => {
      await i.channel.setRateLimitPerUser(num(i, 'seconds'));
      await reply(i, 'Slowmode updated');
    },
    P.ManageChannels
  ),
  command(
    'lock',
    'Lock current channel',
    [reason],
    async (i) => {
      const old = i.channel.permissionOverwrites.cache.get(i.guildId);
      await q('record.locks.create', [
        i.guildId,
        i.channelId,
        JSON.stringify({
          send: old?.allow.has(P.SendMessages) ? true : old?.deny.has(P.SendMessages) ? false : null
        }),
        i.user.id
      ]);
      await i.channel.permissionOverwrites.edit(
        i.guildId,
        { SendMessages: false },
        { reason: text(i, 'reason') }
      );
      await reply(i, 'Channel locked');
    },
    P.ManageChannels
  ),
  command(
    'unlock',
    'Restore Nexus channel lock',
    [reason],
    async (i) => {
      const r = (await q('record.locks.get', [i.guildId, i.channelId])).rows[0];
      requireThat(r, 'No Nexus lock record');
      requireThat(
        i.channel.permissionOverwrites.cache.get(i.guildId)?.deny.has(P.SendMessages),
        'Channel permissions changed; review manually'
      );
      await i.channel.permissionOverwrites.edit(
        i.guildId,
        { SendMessages: r.data.send },
        { reason: text(i, 'reason') }
      );
      await q('record.locks.delete', [i.guildId, i.channelId]);
      await reply(i, 'Channel restored');
    },
    P.ManageChannels
  )
];
