import { AppError } from '../global_addons/error_logger.js';
import { randomInt } from 'node:crypto';
import { gameTx, check, changeWallet, record, saveProfile } from './gameplay_store.js';
import { account } from './economy_shop_feature.js';
import { cooldown, cooldownMessage } from '../global_addons/cooldown_manager.js';
import { reply } from '../commands/common.js';
import { config } from '../global_addons/config_service.js';
import { logEvent } from './automod_logs_feature.js';

// All stakes are fictional Nexus Coins, never purchased or redeemed for money.
// Guild lock + ledger unique references protect simultaneous or replayed interactions.
export async function economyActivity(i, op, opts = {}) {
  const rules = await config(i.guildId, 'earning'),
    game = await config(i.guildId, 'games');
  const result = await gameTx(i, async (q, g, u, c) => {
    if (op === 'streak') {
      const s = (await record(q, g, 'economy_streak', u))?.data ?? {};
      return {
        message: ['daily', 'chat', 'voice'].map(k => k + ': ' + (s[k]?.days ?? 0) + ' days · last ' + (s[k]?.last ?? 'never')).join('\n'),
        replay: true
      };
    }
    const receipt = await record(q, g, 'economy_activity_receipt', i.id);
    if (receipt) {
      check(receipt.data.user === u, 'Invalid action receipt.');
      return {
        message: receipt.data.message,
        replay: true
      };
    }
    const a = await account(q, g, u, c);
    let delta = 0,
      message = '';
    const claim = async seconds => {
      if (!(await cooldown(g, 'earn:' + op, u, seconds, q))) throw new AppError(await cooldownMessage(g, 'earn:' + op, u, op, q));
    };
    if (op === 'beg' || op === 'dig') {
      check(rules[op + 'Enabled'] !== false, 'This reward is disabled.');
      await claim(rules[op + 'Cooldown'] ?? (op === 'beg' ? 3600 : 1800));
      const items = ['a polished pebble', 'an ancient button', 'a tiny fossil', 'a shiny marble', 'a lost key'];
      delta = randomInt(1, op === 'beg' ? 11 : 16);
      message = op === 'beg' ? 'A generous stranger gifted you ' : 'You found ' + items[randomInt(items.length)] + ' and earned ';
    } else if (op === 'crime') {
      check(rules.crimeEnabled !== false, 'Fictional crime is disabled.');
      await claim(rules.crimeCooldown ?? 3600);
      const successful = randomInt(100) < rules.crimeSuccess;
      delta = successful ? randomInt(Math.min(rules.crimeMin,rules.crimeMax),rules.crimeMax+1) : -Math.min(a.wallet, randomInt(Math.min(rules.crimeFineMin,rules.crimeFineMax),rules.crimeFineMax+1));
      message = successful ? 'The fictional heist succeeded! ' : 'The fictional heist failed; you paid a fine. ';
    } else if (op === 'steal') {
      check(c.robEnabled, 'The fictional vault game is disabled in this server.');
      await claim(c.robCooldown ?? 3600);
      // No involuntary loss. Only a fictional NPC target, never another member.
      const successful = randomInt(100)<c.robSuccess;
      delta = successful ? randomInt(Math.min(c.robMin,c.robMax),c.robMax+1) : -Math.min(a.wallet,c.robFine);
      message = successful ? 'You sneaked past the imaginary vault guard! ' : 'The imaginary guard caught you. ';
    } else {
      check(game.enabled && game.chance, 'Chance games are disabled by the server.');
      check(c.wagersEnabled === true, 'Wagering Nexus Coins is disabled in this server.');
      const stake = opts.stake;
      check(Number.isSafeInteger(stake) && stake >= 1 && stake <= Math.min(a.wallet, c.maxWager ?? 1000), 'Choose a positive stake within your wallet and server limit.');
      await claim(10);
      let won = false,
        multiplier = 1,
        detail = '';
      if (op === 'coinflip') {
        const side = randomInt(2) ? 'heads' : 'tails';
        won = side === opts.choice;
        detail = 'The coin landed on **' + side + '**.';
      } else if (op === 'dice') {
        const n = randomInt(1, 7);
        won = n >= 4;
        detail = 'You rolled **' + n + '**.';
      } else if (op === 'slots') {
        const symbols = ['🍒', '🍋', '⭐', '🔷'];
        const rolls = Array.from({
          length: 3
        }, () => randomInt(4));
        won = rolls.every(x => x === rolls[0]);
        multiplier = 8;
        detail = rolls.map(x => symbols[x]).join(' ');
      } else if (op === 'cups') {
        const n = randomInt(1, 4);
        won = n === opts.cup;
        multiplier = 2;
        detail = 'The token was under cup **' + n + '**.';
      } else if (op === 'snakeeyes') {
        const a = randomInt(1, 7),
          b = randomInt(1, 7);
        won = a === 1 && b === 1;
        multiplier = 20;
        detail = 'Dice: **' + a + ' + ' + b + '**.';
      } else if (op === 'blackjack') {
        const hand = () => {
          let n = 0;
          while (n < 17) n += randomInt(2, 12);
          return n;
        };
        const a = hand(),
          b = hand();
        won = a <= 21 && (b > 21 || a > b);
        detail = 'Your hand: **' + a + '** · dealer: **' + b + '** (automatic draw to 17).';
        if (a === b && a <= 21) {
          multiplier = 0;
          won = true;
        }
      } else check(false, 'Unknown game.');
      delta = won ? stake * multiplier : -stake;
      message = detail + '\n' + (delta === 0 ? 'Push. Stake returned. ' : won ? 'You won! ' : 'Better luck next time. ');
    }
    delta = await changeWallet(q, g, u, c, delta, 'activity_' + op, i.id, {
      clamp: true
    });
    const wallet = (await account(q, g, u, c)).wallet;
    message += (delta >= 0 ? '+' : '') + delta + ' ' + c.currency + ' · Wallet: **' + wallet + '**.';
    await saveProfile(q, g, 'economy_activity_receipt', i.id, null, {
      message,
      delta,
      user: u
    });
    return {
      message,
      replay: false
    };
  });
  await reply(i, result.message);
  if (!result.replay) await logEvent(i.guild, 'economy_reward', result.message, i.channelId, i.user.id, {
    actorId: i.user.id
  }).catch(() => {});
}
