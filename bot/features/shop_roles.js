import { tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { roleSafeForAssignment } from '../global_addons/permission_guard.js';
import { PermissionFlagsBits as P } from 'discord.js';
import { record,saveProfile,changeWallet,check } from './gameplay_store.js';
import { account } from './economy_shop_feature.js';
const locks=new Set();
const roleItem=d=>['role','refundable'].includes(d?.type);
const refundValue=d=>d.state==='pending_grant'?d.price:Math.floor(d.price*(d.refundRate??100)/100);

// Durable reserve/deliver/finalize. A definite failed grant is compensated;
// an uncertain Discord network outcome remains recoverable, never debited twice.
export async function roleShop(i,item,action,expected={}){
 const g=i.guildId,u=i.user.id,id=u+':'+item,key=g+':'+id;
 check(!locks.has(key),'Purchase is already processing.');locks.add(key);
 try{
  const c=await config(g,'economy'),shop=await config(g,'shop');check(c.enabled&&(action==='refund'||shop.enabled),'Shop disabled.');
  const member=await i.guild.members.fetch(u);
  const prepared=await tx(async q=>{
   await q('guild.transaction_lock',[g]);
   const old=await record(q,g,'shop_entitlement',id),d=old?.data,r=await record(q,g,'shop',item);
   if(action==='buy'){
    if(d?.state==='pending_grant')return d;
    check(!d||['refunded','failed'].includes(d.state),'Already purchased.');
    const x=r?.data;
    check(roleItem(x)&&x.enabled!==false&&(x.unlimited||x.stock>0)&&(!expected.revision||r.revision===expected.revision),'Item changed; preview again.');
    const cat=x.category?await record(q,g,'shop_categories',x.category):null;check(cat?.data.enabled!==false,'Category disabled.');
    check(!x.requiredRole||member.roles.cache.has(x.requiredRole),'Required role missing.');
    check(!x.limit||(d?.count??0)<x.limit,'Purchase limit reached.');
    const role=i.guild.roles.cache.get(x.role);
    check((!i.guild.members.me.permissions||i.guild.members.me.permissions.has(P.ManageRoles))&&await roleSafeForAssignment(i.guild,role),'Role cannot be assigned safely.');
    check(!member.roles.cache.has(x.role),'You already own this role independently.');
    await changeWallet(q,g,u,c,-x.price,'shop_role_purchase',i.id);
    if(!x.unlimited)await q('record.shop.stock',[g,item,x.stock-1]);
    const next={item,role:x.role,price:x.price,name:x.name,state:'pending_grant',purchase:i.id,refundable:x.refundable??x.type==='refundable',refundRate:x.refundRate??(x.type==='refundable'?100:70),count:(d?.count??0)+1,reservedStock:!x.unlimited};
    await saveProfile(q,g,'shop_entitlement',id,old,next);return next;
   }
   check(d&&['owned','detached','pending_grant','pending_refund'].includes(d.state)&&(!expected.purchase||expected.purchase===d.purchase),'No refundable purchase.');
   check(d.refundable!==false||d.state==='pending_grant','Not refundable.');
   if(d.state==='pending_refund')return d;
   const refund=refundValue(d),a=await account(q,g,u,c);check(a.wallet+refund<=c.walletCap,'Wallet full; make space.');
   const next={...d,state:'pending_refund',refund,detached:d.state==='detached',wasPending:d.state==='pending_grant'};
   await saveProfile(q,g,'shop_entitlement',id,old,next);return next;
  });
  const role=i.guild.roles.cache.get(prepared.role);
  if(action==='buy'){
   try{
    check(role&&await roleSafeForAssignment(i.guild,role),'Role no longer assignable.');
    if(!member.roles.cache.has(role.id))await member.roles.add(role,'Nexus shop purchase');
   }catch(error){
    // Refetch to distinguish a definitive failed grant from an uncertain API result.
    let current;try{current=await i.guild.members.fetch({user:u,force:true});}catch{}
    if(current&&!current.roles.cache.has(prepared.role)){
      await tx(async q=>{
       await q('guild.transaction_lock',[g]);const old=await record(q,g,'shop_entitlement',id),d=old?.data;
       check(d?.purchase===prepared.purchase&&d.state==='pending_grant','Purchase changed.');
       await changeWallet(q,g,u,c,d.price,'shop_role_compensation','compensate:'+d.purchase);
       const r=await record(q,g,'shop',item);if(r&&d.reservedStock&&!r.data.unlimited&&r.data.role===d.role)await q('record.shop.stock',[g,item,Math.min(100000000,r.data.stock+1)]);
       await saveProfile(q,g,'shop_entitlement',id,old,{...d,state:'failed',count:Math.max(0,d.count-1)});
      });
      throw new Error('Role delivery failed; reservation refunded.');
    }
    if(!current)throw new Error('Role delivery outcome uncertain; retry purchase to reconcile.');
   }
  }else if(!prepared.detached&&!prepared.wasPending&&role&&member.roles.cache.has(role.id)){
   check(await roleSafeForAssignment(i.guild,role),'Purchased role now protected; contact server staff.');
   await member.roles.remove(role,'Nexus shop refund');
  }else if(prepared.wasPending&&role&&member.roles.cache.has(role.id)){
   check(await roleSafeForAssignment(i.guild,role),'Role now protected; contact staff.');
   await member.roles.remove(role,'Nexus pending purchase refund');
  }
  return tx(async q=>{
   await q('guild.transaction_lock',[g]);const old=await record(q,g,'shop_entitlement',id),d=old?.data;
   check(d?.purchase===prepared.purchase&&d.state===(action==='buy'?'pending_grant':'pending_refund'),'Purchase state changed.');
   if(action==='refund'){
    const refund=d.refund??refundValue(d);await changeWallet(q,g,u,c,refund,'shop_role_refund','refund:'+d.purchase);
    const itemRow=await record(q,g,'shop',item);if(itemRow&&d.reservedStock!==false&&!itemRow.data.unlimited&&itemRow.data.role===d.role)await q('record.shop.stock',[g,item,Math.min(100000000,itemRow.data.stock+1)]);
    await saveProfile(q,g,'shop_entitlement',id,old,{...d,state:'refunded'});return 'Refunded '+refund+' Nexus Coins for '+d.name+'.';
   }
   await saveProfile(q,g,'shop_entitlement',id,old,{...d,state:'owned'});return 'Purchased '+d.name+'. Your role is ready.';
  });
 }finally{locks.delete(key);}
}
export async function detachShopRoles(before,after){
 const removed=[...before.roles.cache.keys()].filter(k=>!after.roles.cache.has(k));if(!removed.length)return;
 await tx(async q=>{
  await q('guild.transaction_lock',[after.guild.id]);
  const rows=(await q('shop.entitlements',[after.guild.id,after.id])).rows;
  for(const row of rows)if(row.data.state==='owned'&&removed.includes(row.data.role)){
   const old=await record(q,after.guild.id,'shop_entitlement',row.id);
   await saveProfile(q,after.guild.id,'shop_entitlement',row.id,old,{...old.data,state:'detached'});
  }
 });
}
