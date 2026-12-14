import { record,saveProfile } from './gameplay_store.js';
export async function perkBonus(q,g,u,kind,amount){
 if(!amount)return 0;
 const inventory=(await q('inventory.list',[g,u])).rows;let bonus=0;
 for(const item of inventory){
  const row=await record(q,g,'shop_lots',u+':'+item.item_id);
  if(!row)continue;
  const lot=row.data.lots.find(x=>x.remaining>0&&x.type==='perk'&&x.effect===kind);
  if(!lot)continue;
  const v=Math.min(Math.floor(amount*.5)-bonus,Math.floor(amount*(lot.effectPercent??0)/100));
  if(v>0){bonus+=v;lot.used=true;await saveProfile(q,g,'shop_lots',u+':'+item.item_id,row,row.data);}
  if(bonus>=Math.floor(amount*.5))break;
 }
 return bonus;
}
