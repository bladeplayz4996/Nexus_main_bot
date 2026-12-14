import { AppError } from '../../bot/global_addons/error_logger.js';
import { config } from '../../bot/global_addons/config_service.js';
import { account } from '../../bot/features/economy_shop_feature.js';
import { tx,audit } from '../../bot/global_addons/db.js';
import { logEvent } from '../../bot/features/automod_logs_feature.js';
import { Router } from 'express';
import { q } from '../../bot/global_addons/db.js';

export const economyRoutes = Router({ mergeParams: true });

economyRoutes.get('/accounts', async (req, res) =>
  res.json({ items: (await q('account.top100', [req.guild.id])).rows })
);

economyRoutes.get('/ledger', async (req, res) =>
  res.json({ items: (await q('ledger.list', [req.guild.id])).rows })
);

// Scoped purchase management.
economyRoutes.get('/purchases', async (req, res) => {
  const rows = (await q('record.list', [req.guild.id, 'shop_entitlement'])).rows;
  res.json({ items: rows.map(({id,data:d}) => ({member:id.split(':')[0],item:d.name,role:d.role,price:d.price,status:d.state})) });
});
// Balance adjustments are native-admin-only, even when the member economy
// workspace itself has been delegated. Every accepted request has a receipt.
economyRoutes.post('/adjust', async (req,res)=>{
  if(!req.access.admin)throw new AppError('Administrator permission required',403);
  const {member,amount,reason,requestId,confirm}=req.body??{};
  if(!confirm||typeof member!=='string'||!/^\d{17,22}$/.test(member)||!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>100000000||typeof reason!=='string'||!reason.trim()||reason.length>300||typeof requestId!=='string'||! /^[a-f0-9-]{36}$/i.test(requestId))throw new AppError('Enter a member ID, a nonzero integer adjustment, and a reason.');
  await req.guild.members.fetch(member);
  const g=req.guild.id,u=req.member.id,c=await config(g,'economy');
  if(!c.enabled)throw new AppError('Economy disabled');
  const out=await tx(async query=>{
    await query('guild.transaction_lock',[g]);
    const previous=(await query('record.get',[g,'balance_adjustment',requestId])).rows[0];
    if(previous){if(previous.actor!==u||previous.data.member!==member||previous.data.amount!==amount)throw new AppError('Adjustment already processed');return previous.data;}
    const a=await account(query,g,member,c),wallet=a.wallet+amount;
    if(wallet<0||wallet>c.walletCap)throw new AppError('Adjustment exceeds available balance or wallet capacity');
    await query('ledger.create',[g,member,'dashboard_adjust',amount,0,u,requestId]);
    await query('account.update',[g,member,wallet,a.bank]);
    const receipt={member,amount,reason:reason.trim(),wallet};
    await query('record.create',[g,'balance_adjustment',requestId,JSON.stringify(receipt),u]);
    await audit(g,u,'economy.adjust',receipt,query);
    return receipt;
  });
  await logEvent(req.guild,'economy_adjustment','Dashboard balance adjustment: '+amount+' Nexus Coins',null,member,{actorId:u,fields:{Reason:reason.trim(),Wallet:String(out.wallet)}}).catch(()=>{});
  res.json(out);
});
