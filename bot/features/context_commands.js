import { ignoredCommand } from '../global_addons/command_restrictions.js';
import { privateContextCommand, deferVisibility } from '../global_addons/interaction_visibility.js';
import { config } from '../global_addons/config_service.js';
import { cooldown } from '../global_addons/cooldown_manager.js';
import { q } from '../global_addons/db.js';
import { requireThat, reply } from '../commands/common.js';
import { PermissionFlagsBits as P } from 'discord.js';

export const contextCommands = [
  { name: 'NEXUS User Profile', type: 2, dm_permission: false },
  { name: 'NEXUS Save Bookmark', type: 3, dm_permission: false }
];

export async function contextCommand(i) {
  await i.deferReply(deferVisibility(privateContextCommand(i.commandName)));
  const c = await config(i.guildId, 'context_menu'),
    s = await config(i.guildId, 'settings');
  requireThat(c.enabled && s.slashEnabled, 'Context commands disabled');
  requireThat(!ignoredCommand(s,i.member,i.channelId),'Command access restricted.');
  requireThat(
    await cooldown(i.guildId, 'context:' + i.commandName, i.user.id, s.commandCooldown),
    'Command cooldown'
  );
  if (i.commandName === 'NEXUS User Profile') {
    requireThat(c.profile, 'Profile context command disabled');
    const u = i.targetUser;
    return reply(i, {
      embeds: [
        {
          title: u.username,
          description:
            'User ID: ' + u.id + '\nCreated <t:' + Math.floor(u.createdTimestamp / 1000) + ':R>',
          thumbnail: { url: u.displayAvatarURL() },
          color: 0x378bff
        }
      ]
    });
  }
  if (i.commandName === 'NEXUS Save Bookmark') {
    requireThat(c.bookmark, 'Bookmark context command disabled');
    const m = i.targetMessage;
    requireThat(
      m.guildId === i.guildId &&
        m.channel.permissionsFor(i.member)?.has(P.ViewChannel | P.ReadMessageHistory),
      'Message is not accessible'
    );
    await q('record.bookmarks.create', [
      i.guildId,
      i.id,
      JSON.stringify({ link: m.url }),
      i.user.id
    ]);
    return reply(i, 'Private bookmark saved. Use /bookmark list.');
  }
}
