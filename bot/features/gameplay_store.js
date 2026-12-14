import { tx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { AppError } from '../global_addons/error_logger.js';
import { account } from './economy_shop_feature.js';
export const check=(v,m)=>{if(!v)throw new AppError(m);};
export const record=async(q,g,k,u)=>(await q('record.get',[g,k,u])).rows[0];
export async function saveProfile(q,g,k,u,row,data){
  if(row)check((await q('record.version_update',[g,k,u,JSON.stringify(data),u,row.revision])).rowCount,'Profile changed; retry.');
  else await q('record.create',[g,k,u,JSON.stringify(data),u]);
}
export async function changeWallet(q,g,u,c,amount,action,ref,{clamp=false}={}){
  const a=await account(q,g,u,c);
  const delta=clamp&&amount>0?Math.min(amount,Math.max(0,c.walletCap-a.wallet)):amount;
  const w=a.wallet+delta;
  check(Number.isSafeInteger(w)&&w>=0&&w<=c.walletCap,amount<0?'Not enough Nexus Coins.':'Wallet capacity reached.');
  if(delta){await q('ledger.create',[g,u,action,delta,0,u,ref]);await q('account.update',[g,u,w,a.bank]);}
  return delta;
}
export async function gameTx(i,fn){
  const g=i.guildId,u=i.user.id,c=await config(g,'economy');
  check(c.enabled,'Economy disabled.');
  return tx(async q=>{await q('guild.transaction_lock',[g]);return fn(q,g,u,c);});
}
export const button=(label,id,style=2,disabled=false)=>({type:2,style,label,custom_id:id,disabled});
export const row=(...components)=>({type:1,components});
export const menu=(id,options,placeholder)=>row({type:3,custom_id:id,placeholder,options});
export const range=(rng,min,max)=>rng(min,max+1);
