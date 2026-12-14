import { command,string,integer,text } from './common.js';
import { runMarket } from '../features/shop_market.js';
export default ['shop','buy','inventory','use','refund'].map(n=>command(n,({
 shop:'Browse shop categories and item purchase controls',buy:'Preview an item purchase with Nexus Coins',inventory:'View owned items and role perks',use:'Consume an owned item',refund:'Preview refund for unused eligible purchases'
})[n],['buy','refund'].includes(n)?[string('item','Item ID'),integer('amount',1,100,false)]:n==='use'?[string('item','Item ID')]:n==='shop'?[string('item','Optional category ID',false)]:[],i=>runMarket(i,n,{item:text(i,'item'),category:text(i,'item'),n:i.options.getInteger('amount')}),0n,'economy'));
