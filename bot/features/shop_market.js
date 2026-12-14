import { randomUUID } from 'node:crypto';
import { config } from '../global_addons/config_service.js';
import { account } from './economy_shop_feature.js';
import { roleShop } from './shop_roles.js';
import { systemEdit } from '../global_addons/response_style.js';
import { check,record,saveProfile,changeWallet,gameTx,button,row,menu } from './gameplay_store.js';
import { logEvent } from './automod_logs_feature.js';

export function normalizeItem(d={}) {
  return {name:'Item',description:'',stock:0,enabled:true,emoji:'',image:'',unlimited:false,limit:0,category:'',requiredRole:'',refundable:false,refundRate:70,benefit:'',effect:'none',effectPercent:0,role:'',...d,
    type:d.type==='refundable'?'role':d.type??'consumable',refundable:d.refundable??(d.type==='refundable'),refundRate:d.refundRate??(d.type==='refundable'?100:70)};
}
const id=(u,op,arg='')=>`nx:shop:${u}:${op}:${arg}`;
const name=(r)=>r.data.name;
const price=d=>d.price+' Nexus Coins';
const qty=(n)=>{check(Number.isSafeInteger(n)&&n>=1&&n<=100,'Quantity must be 1–100.');return n;};
function allowed(d,member){return !d.requiredRole||member?.roles?.cache?.has(d.requiredRole);}
async function categoryAvailable(q,g,d){
  if(!d.category)return true;const cat=await record(q,g,'shop_categories',d.category);
  return !cat||cat.data.enabled!==false;
}
async function browse(q,g,u,c,category='',page=0,categoryOffset=null){
  const categories=(await q('record.list',[g,'shop_categories'])).rows.sort((a,b)=>(a.data.order??0)-(b.data.order??0));
  const available=categories.filter(r=>r.data.enabled!==false),known=new Set(categories.map(x=>x.id));
  const selected=available.find(x=>x.id===category);if(!selected)category='';
  const items=(await q('record.list',[g,'shop'])).rows.filter(r=>normalizeItem(r.data).enabled&&(category?r.data.category===category:!known.has(r.data.category)));
  const max=Math.max(0,Math.ceil(items.length/5)-1);page=Math.max(0,Math.min(max,page));
  const shown=items.slice(page*5,page*5+5),a=await account(q,g,u,c);
  const categoryPage=Math.floor(available.findIndex(x=>x.id===category)/24);const cp=Math.max(0,Math.min(Math.ceil(available.length/24)-1,categoryOffset??categoryPage));
  const cats=available.slice(cp*24,cp*24+24);
  const components=[menu(id(u,'category'),[{label:'Uncategorized',value:'none'},...cats.map(x=>({label:name(x).slice(0,100),value:x.id}))],'Choose category'),
    row(button('◀',id(u,'page',category+'~'+(page-1)),2,page===0),button('▶',id(u,'page',category+'~'+(page+1)),2,page===max))];
  if(available.length>24)components.push(row(button('Previous categories',id(u,'catpage',cp-1),2,cp===0),button('Next categories',id(u,'catpage',cp+1),2,(cp+1)*24>=available.length)));
  if(shown.length)components.push(menu(id(u,'buy'),shown.map(r=>({label:name(r).slice(0,100),value:r.id,description:price(r.data).slice(0,100)})),'View item and purchase'));
  return {content:`**${selected?.data.name??'Uncategorized'}** · Wallet: ${a.wallet} Nexus Coins\n${selected?.data.description??''}\n`+shown.map(r=>{const d=normalizeItem(r.data);return `${d.emoji} **${d.name}** · ${price(d)} · ${d.unlimited?'Unlimited':d.stock+' in stock'}\n${d.description.slice(0,160)}\nID: \`${r.id}\``;}).join('\n\n')+`\nPage ${page+1}/${max+1} · /buy item amount for quantities.`,components};
}
const activeLots=p=>p.lots.filter(x=>x.remaining>0);
async function quote(q,g,u,old,action,data,description,image=''){
  const token=randomUUID();await saveProfile(q,g,'shop_quote',u,old,{token,action,data,expires:Date.now()+60000});
  return {content:description,components:[row(button('Confirm',id(u,'confirm',token),3),button('Cancel',id(u,'cancel',token),4))],...(image?{image}:{})};
}
const roleKind=d=>normalizeItem(d).type==='role';
async function purchasePreview(q,g,u,c,i,item,n,oldQuote){
  const r=await record(q,g,'shop',item);check(r,'Unknown shop item.');const d=normalizeItem(r.data);
  const existing=await record(q,g,'shop_entitlement',u+':'+item);
  if(d.type==='role'&&existing?.data.state==='pending_grant')return quote(q,g,u,oldQuote,'buy',{item,n:1,revision:r.revision,recovery:true},'Resume pending role delivery (no extra charge).');
  check(d.enabled&&(d.unlimited||d.stock>=n)&&await categoryAvailable(q,g,d)&&allowed(d,i.member),'Unavailable, out of stock, or missing required role.');
  check(d.type==='consumable'||n===1,'Permanent items can be purchased only once.');
  const a=await account(q,g,u,c);check(a.wallet>=d.price*n,'Insufficient funds.');
  return quote(q,g,u,oldQuote,'buy',{item,n,revision:r.revision},`**${d.emoji} ${d.name}**\n${d.description}\nType: ${d.type} · Quantity ${n} · Total **${d.price*n} Nexus Coins**\nWallet: ${a.wallet}\nRefund: ${d.refundable?d.refundRate+'% of paid price':'Not refundable'}${d.benefit?'\nBenefit: '+d.benefit:''}`,d.image);
}
async function refundPreview(q,g,u,item,n,oldQuote){
 const ent=await record(q,g,'shop_entitlement',u+':'+item);
 if(ent&&['owned','detached','pending_grant','pending_refund'].includes(ent.data.state)){
  const d=ent.data;check(n===1&&(d.refundable!==false||d.state==='pending_grant'),'This role is not refundable.');
  const refund=d.state==='pending_refund'?(d.refund??Math.floor(d.price*(d.refundRate??100)/100)):d.state==='pending_grant'?d.price:Math.floor(d.price*(d.refundRate??100)/100);
  return quote(q,g,u,oldQuote,'refund',{item,n,role:true,purchase:d.purchase},`Return **${d.name}** for **${refund} Nexus Coins**? Purchased role will be removed only if still attributed to this purchase.`);
 }
 const r=await record(q,g,'shop_lots',u+':'+item),lots=activeLots(r?.data??{lots:[]}).filter(x=>x.refundable&&!x.used&&x.benefit!=='applied');
 let need=n,total=0;const selected=[];
 for(const lot of lots){const count=Math.min(need,lot.remaining);if(count){selected.push({id:lot.id,n:count});total+=Math.floor(lot.price*lot.rate/100)*count;need-=count;}}
 check(!need,'Not enough unused refundable purchases.');
 return quote(q,g,u,oldQuote,'refund',{item,n,selected,total,revision:r.revision},`Return ${n} item(s) for **${total} Nexus Coins**? Refunds use the original purchase price.`);
}
export async function market(i,op,opts={}){
 const cshop=await config(i.guildId,'shop');
 const outcome=await gameTx(i,async(q,g,u,c)=>{
  check(cshop.enabled||['inventory','refund','use','confirm','cancel'].includes(op),'Shop disabled.');
  const oldQuote=await record(q,g,'shop_quote',u);
  if(op==='shop')return browse(q,g,u,c,opts.category==='none'?'':opts.category??'',opts.page??0,opts.categoryOffset);
  if(op==='buy')return purchasePreview(q,g,u,c,i,opts.item,qty(opts.n??1),oldQuote);
  if(op==='refund')return refundPreview(q,g,u,opts.item,qty(opts.n??1),oldQuote);
  if(op==='cancel'){check(oldQuote?.data.token===opts.token,'Confirmation expired.');await saveProfile(q,g,'shop_quote',u,oldQuote,{...oldQuote.data,expires:0});return {content:'Cancelled.',components:[]};}
  if(op==='inventory'){
   const entries=(await q('inventory.list',[g,u])).rows,roles=(await q('shop.entitlements',[g,u])).rows.filter(x=>!['refunded','failed'].includes(x.data.state));
   const lines=await Promise.all(entries.map(async r=>{const item=await record(q,g,'shop',r.item_id);return `${item?.data.name??r.item_id} × ${r.quantity} · ID: \`${r.item_id}\``;}));
   return {content:['**Items**',...lines,'**Purchased roles**',...roles.map(r=>r.data.name+' · '+r.data.state+' · ID: '+r.data.item)].join('\n').slice(0,5500)};
  }
  if(op==='use'){
   const r=await record(q,g,'shop',opts.item),d=normalizeItem(r?.data);
   const lots=await record(q,g,'shop_lots',u+':'+opts.item),p=lots?.data??{lots:[],bought:0};
   check(!r||d.type==='consumable','This item is not consumable.');
   const lot=activeLots(p)[0];if(lot)check(lot.type==='consumable','This item is not consumable.');
   check((await q('inventory.consume',[g,u,opts.item])).rowCount,'Item not owned.');
   if(lot){lot.remaining--;await saveProfile(q,g,'shop_lots',u+':'+opts.item,lots,p);}
   return {content:'Consumed '+(d.name??opts.item)+(d.benefit?' · '+d.benefit:'')+'.',components:[]};
  }
  check(op==='confirm'&&oldQuote?.data.token===opts.token&&oldQuote.data.expires>Date.now(),'Confirmation expired.');
  const {action,data}=oldQuote.data;
  await saveProfile(q,g,'shop_quote',u,oldQuote,{...oldQuote.data,expires:0});
  if(action==='buy'){
    check(cshop.enabled,'Shop disabled.');
    const r=await record(q,g,'shop',data.item),d=normalizeItem(r?.data);
    check(r&&r.revision===data.revision&&d.enabled&&await categoryAvailable(q,g,d)&&allowed(d,i.member)&&(data.recovery||d.unlimited||d.stock>=data.n),'Item changed; open a fresh quote.');
    if(roleKind(d))return {roleAction:'buy',item:data.item,revision:r.revision};
    const old=await record(q,g,'shop_lots',u+':'+data.item),p=old?.data??{lots:[],bought:0};
    const inv=(await q('inventory.list',[g,u])).rows.find(x=>x.item_id===data.item)?.quantity??0;
    check(d.type==='consumable'||(!inv&&!activeLots(p).length&&!p.bought),'Already purchased this permanent item.');
    check(!d.limit||p.bought+data.n<=d.limit,'Purchase limit reached.');
    // Move exhausted lots into individual immutable receipt records so repeat
    // purchases are not blocked by an arbitrary lifetime purchase count.
    const exhausted=p.lots.filter(l=>l.remaining<=0);
    for(const lot of exhausted){
      await q('record.create',[g,'shop_lot_archive',u+':'+data.item+':'+lot.id,JSON.stringify(lot),u]);
    }
    p.lots=p.lots.filter(l=>l.remaining>0);
    await changeWallet(q,g,u,c,-d.price*data.n,'shop_purchase',i.id);
    if(!d.unlimited)await q('record.shop.stock',[g,data.item,d.stock-data.n]);
    for(let j=0;j<data.n;j++)await q('inventory.add',[g,u,data.item]);
    p.bought+=data.n;p.lots.push({id:i.id,remaining:data.n,price:d.price,rate:d.refundRate,refundable:d.refundable,type:d.type,benefit:d.benefit,effect:d.effect,effectPercent:d.effectPercent,at:Date.now()});
    await saveProfile(q,g,'shop_lots',u+':'+data.item,old,p);
    return {content:`Purchased ${data.n} × **${d.name}** for ${d.price*data.n} Nexus Coins.`,event:'shop_purchase',item:data.item,amount:d.price*data.n};
  }
  if(data.role)return {roleAction:'refund',item:data.item,purchase:data.purchase};
  const old=await record(q,g,'shop_lots',u+':'+data.item),p=old?.data;
  check(old?.revision===data.revision,'Inventory changed; preview again.');
  for(const sel of data.selected){const lot=p.lots.find(x=>x.id===sel.id);check(lot?.refundable&&lot.remaining>=sel.n,'Refund unavailable.');lot.remaining-=sel.n;}
  for(let j=0;j<data.n;j++)check((await q('inventory.consume',[g,u,data.item])).rowCount,'Items no longer owned.');
  await changeWallet(q,g,u,c,data.total,'shop_refund',i.id);
  const item=await record(q,g,'shop',data.item);if(item&&!normalizeItem(item.data).unlimited)await q('record.shop.stock',[g,data.item,Math.min(100000000,item.data.stock+data.n)]);
  await saveProfile(q,g,'shop_lots',u+':'+data.item,old,p);
  return {content:`Refunded ${data.n} items for **${data.total} Nexus Coins**.`,event:'shop_refund',item:data.item,amount:data.total};
 });
 if(outcome.roleAction){
   const result=await roleShop(i,outcome.item,outcome.roleAction,{revision:outcome.revision,purchase:outcome.purchase});
   await logEvent(i.guild,outcome.roleAction==='buy'?'shop_purchase':'shop_refund',result,i.channelId,i.user.id,{fields:{Item:outcome.item}}).catch(()=>{});
   return {content:result,components:[]};
 }
 const {event,item,amount,...result}=outcome;
 if(event)await logEvent(i.guild,event,result.content,i.channelId,i.user.id,{fields:{Item:item,'Nexus Coins':amount}}).catch(()=>{});
 return result;
}
const render=o=>{const {image,...p}=o;return systemEdit({...p,components:p.components??[]},{title:'◈ Server Shop',image});};
export async function runMarket(i,op,opts){return i.editReply(render(await market(i,op,opts)));}
export async function marketInteraction(i){
 const [,,owner,op,arg]=i.customId.split(':');check(owner===i.user.id,'This shop belongs to another member.');
 const [category,page]=String(arg??'').split('~');
 const action=['category','page','catpage'].includes(op)?'shop':op;
 return i.update(render(await market(i,action,{category:op==='category'?i.values[0]:category,page:Number(page)||0,item:op==='buy'?i.values[0]:undefined,token:arg,categoryOffset:op==='catpage'?Number(arg):null})));
}
