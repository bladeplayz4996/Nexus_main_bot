import { perkBonus } from './shop_perks.js';
import { record } from './gameplay_store.js';
import { streak } from './activity_rewards.js';
import { q, tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { cooldown, cooldownMessage, remainingCooldown } from '../global_addons/cooldown_manager.js';
import { AppError } from '../global_addons/error_logger.js';
import { randomInt } from 'node:crypto';

const assert = (v, m) => {
  if (!v) {
    throw new AppError(m);
  }
};

export async function account(query, g, u, c) {
  await query('account.ensure', [
    g,
    u,
    Math.min(c.startingWallet, c.walletCap),
    Math.min(c.startingBank, c.cap)
  ]);
  const row = (await query('account.locked_get', [g, u])).rows[0];
  return { wallet: Number(row.wallet), bank: Number(row.bank) };
}

export async function economy(i, action, { amount, user, item } = {}) {
  const g = i.guildId,
    u = i.user.id,
    c = await config(g, 'economy');
  assert(c.enabled, 'Economy disabled');
  return tx(async (query) => {
    await query('guild.transaction_lock', [g]);
    const a = await account(query, g, u, c);
    let out;
    const apply = async (id, old, dw, db) => {
      const w = old.wallet + dw,
        b = old.bank + db;
      assert(w >= 0 && b >= 0, 'Insufficient balance');
      assert(w <= c.walletCap && b <= c.cap, 'Capacity exceeded');
      await query('ledger.create', [g, id, action, dw, db, u, i.id]);
      await query('account.update', [g, id, w, b]);
      return { wallet: w, bank: b };
    };
    if (action === 'balance') {
      assert(
        !user || user === u || i.memberPermissions.has('Administrator'),
        'Only your own balance is visible'
      );
      const v = user && user !== u ? await account(query, g, user, c) : a;
      return (c.currencySymbol?c.currencySymbol+' ':'')+'Wallet: ' + v.wallet + ' · Bank: ' + v.bank + ' ' + c.currency;
    }
    if (action === 'deposit' || action === 'withdraw') {
      const v = amount === 'all' ? (action === 'deposit' ? a.wallet : a.bank) : Number(amount);
      assert(Number.isSafeInteger(v) && v > 0, 'Enter a positive integer or all');
      const sign = action === 'deposit' ? -1 : 1;
      out = await apply(u, a, v * sign, -v * sign);
      return 'Wallet: ' + out.wallet + ' · Bank: ' + out.bank;
    }
    if (['give','credit','debit'].includes(action)) assert(Number.isSafeInteger(amount)&&amount>0,'Enter a positive integer');
    if (action === 'give') {
      assert(c.transfers && user !== u, 'Transfers disabled or invalid target');
      const b = await account(query, g, user, c);
      await apply(u, a, -amount, 0);
      await apply(user, b, amount, 0);
      return 'Transferred ' + amount + ' ' + c.currency;
    }
    if (['credit', 'debit'].includes(action)) {
      const b = await account(query, g, user, c);
      await apply(user, b, amount * (action === 'credit' ? 1 : -1), 0);
      return 'Balance adjusted.';
    }
    if (['work','daily','weekly','monthly'].includes(action)) {
      const e = await config(g, 'earning');
      assert(e[action + 'Enabled'], 'Action disabled');
      if (!(await cooldown(g, 'earn:' + action, u, ({daily:86400,weekly:604800,monthly:2592000}[action] ?? e[action + 'Cooldown']), query))) {
        if(action==='daily'){
          const st=await record(query,g,'economy_streak',u),expiry=Math.ceil((Date.now()+await remainingCooldown(g,'earn:daily',u,query))/1000);
          throw new AppError('Your daily reward has already been claimed.\nNext daily: <t:'+expiry+':t> (<t:'+expiry+':R>)\nCurrent streak: **'+(st?.data?.daily?.days??0)+' days**');
        }
        throw new AppError(await cooldownMessage(g,'earn:'+action,u,action,query));
      }
      if(action==='work'&&randomInt(100)>=e.workSuccess){const fine=Math.min(a.wallet,e.workFine);if(fine)await apply(u,a,-fine,0);return 'Your shift was unsuccessful.'+(fine?' Fine: '+fine+' '+c.currency: ' No coins were deducted.');}
      let v = action==='work' ? randomInt(e.workMin,e.workMax+1) : e[action+'Amount'];
      if(action==='work')v+=await perkBonus(query,g,u,'work',v);
      await apply(u, a, v, 0);
      if(action==='daily'){
        const st=await streak(query,g,u,c,'daily',i.id,e);
        return '**Daily reward claimed**\n> + '+v+' '+c.currency+'\n> 🔥 **'+st.days+' day'+(st.days===1?'':'s')+' streak**\nNext milestone every '+e.streakMilestone+' days.'+(st.bonus?'\nMilestone bonus: '+st.bonus+' '+c.currency:'');
      }
      return 'You earned ' + v + ' ' + c.currency + '.';
    }
    if (action === 'richlist') {
      assert(c.leaderboard, 'Wealth rankings disabled');
      return (
        (await query('account.top10', [g])).rows
          .map((r, j) => j + 1 + '. <@' + r.user_id + '> — ' + r.total)
          .join('\n') || 'No accounts yet'
      );
    }
    throw new AppError('Unsupported economy operation');
  });
}
