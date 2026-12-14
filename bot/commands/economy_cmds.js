import { logEvent } from '../features/automod_logs_feature.js';
import { command, user, string, integer, target, text, num, reply } from './common.js';
import { economy } from '../features/economy_shop_feature.js';
import { PermissionFlagsBits as P } from 'discord.js';

const descriptions = {
  balance: 'View your or another member’s Nexus Coins wallet and bank balance',
  deposit: 'Move Nexus Coins from your wallet to your bank account',
  withdraw: 'Withdraw Nexus Coins from your bank into your wallet',
  work: 'Complete a shift to earn Nexus Coins according to server rewards',
  daily: 'Claim your daily Nexus Coins reward when the cooldown expires',
  weekly: 'Claim your weekly Nexus Coins reward when available',
  crime: 'Attempt a fictional heist with a chance of earning a reward or fine',
  richlist: 'View the wealthiest members by wallet and bank balance',
  give: 'Transfer Nexus Coins from your wallet to another server member',
  rob: 'Attempt a fictional robbery against an opted-in member',
  credit: 'Add Nexus Coins to a member balance', debit: 'Remove Nexus Coins from a member balance'
};
const exec = (name, options = [], permission = 0n, action = name) =>
  command(
    name,
    descriptions[action] ?? 'Manage Nexus Coins and member rewards',
    options,
    async (i) => {
      const selected=action;
      const result=await economy(i,selected,{amount:i.options.get('amount')?.value,user:target(i).id});
      await reply(i,result);
      const event=selected==='give'?'economy_transfer':['credit','debit'].includes(selected)?'economy_adjustment':['work','daily','weekly','monthly'].includes(selected)?'economy_reward':null;
      if(event)await logEvent(i.guild,event,result,i.channelId,target(i).id,{actorId:i.user.id}).catch(()=>{});
    },
    permission,
    'economy'
  );

export default [
  exec('balance', [user('user', false)]),
  exec('bal', [user('user', false)], 0n, 'balance'),
  exec('deposit', [string('amount', 'Positive amount or all')]),
  exec('withdraw', [string('amount', 'Positive amount or all')]),
  ...['work', 'daily', 'richlist'].map((n) => exec(n)),
  exec('weekly'),
  {...exec('monthly'),previousCommand:'weekly'},
  exec('baltop', [], 0n, 'richlist'),
  exec('give', [user(), integer('amount')]),
  exec('credit', [user(), integer('amount')], P.Administrator),
  exec('debit', [user(), integer('amount')], P.Administrator)
];
