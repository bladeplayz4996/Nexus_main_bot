import { leaderboardResponse } from '../features/leaderboard_card.js';
import { rankCard } from '../features/rank_card.js';
import { config } from '../global_addons/config_service.js';
import { AppError } from '../global_addons/error_logger.js';
import { command, user, integer, target, num, reply } from './common.js';
import { q, audit } from '../global_addons/db.js';
import { PermissionFlagsBits as P } from 'discord.js';

export const levelOf = (x) => Math.floor(Math.sqrt(Number(x) / 100));

export default [
  ...['rank', 'level', 'rankcard'].map((n) =>
    command(
      n,
      'View member XP',
      [user('user', false)],
      async (i) => {
        const u = target(i);
        const x = (await q('xp.get', [i.guildId, u.id])).rows[0]?.xp ?? 0;
        // The rank card is the whole response, not an image nested in an embed.
        return i.editReply({
          content: null,
          embeds: [],
          files: [{ attachment: await rankCard(u, x, i.guild), name: 'nexus-rank.png' }],
          allowedMentions: { parse: [], repliedUser: false }
        });
      },
      0n,
      'levels'
    )
  ),
  ...['levels', 'leaderboard'].map((n) =>
    command(
      n,
      'XP leaderboard',
      [],
      async (i) => {
        if (!(await config(i.guildId, 'levels')).leaderboard) {
          throw new AppError('Member rankings disabled');
        }
        return i.editReply(await leaderboardResponse(i.guild));
      },
      0n,
      'levels'
    )
  ),
  ...['addxp', 'removexp', 'setlevel', 'resetxp'].map((n) =>
    command(
      n,
      'Adjust member XP',
      [
        user(),
        ...(n === 'resetxp' ? [] : [integer(n === 'setlevel' ? 'level' : 'amount', 0, 1000000)])
      ],
      async (i) => {
        const amount =
          n === 'resetxp'
            ? 0
            : n === 'setlevel'
              ? num(i, 'level') ** 2 * 100
              : num(i, 'amount') * (n === 'removexp' ? -1 : 1);
        await q('xp.adjust', [
          i.guildId,
          target(i).id,
          amount,
          ['resetxp', 'setlevel'].includes(n)
        ]);
        await audit(i.guildId, i.user.id, 'xp.' + n, { target: target(i).id, amount });
        await reply(i, 'XP updated');
      },
      P.Administrator,
      'levels'
    )
  )
];
