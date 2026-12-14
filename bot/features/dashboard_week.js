import {canAccess} from '../../shared/dashboard_access.js';
import {getDatabase} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
const days=7*86400000;
export async function upcomingWeek(guildId,access,{db=getDatabase(),now=new Date(),readConfig=config}={}){
 const end=new Date(now.getTime()+days), kinds=[];
 if(canAccess(access,'Message Builder')&&(await readConfig(guildId,'calendar')).enabled)kinds.push('message');
 if(canAccess(access,'Giveaways')&&(await readConfig(guildId,'giveaways')).enabled)kinds.push('giveaway');
 const events=[];
 if(kinds.length){
  const rows=await db.collection('jobs').find({guild_id:guildId,kind:{$in:kinds},status:'pending',due_at:{$gte:now,$lt:end}},{projection:{_id:0}}).sort({due_at:1}).limit(200).toArray();
  for(const row of rows)if(row.guild_id===guildId&&kinds.includes(row.kind)){
   const isMessage=row.kind==='message';events.push({id:row.id,kind:row.kind,at:new Date(row.due_at).toISOString(),title:isMessage?row.data?.name??'Scheduled message':'Giveaway ends',channel:row.data?.channel??null});
  }
 }
 if(canAccess(access,'Birthdays')&&(await readConfig(guildId,'birthdays')).enabled){
  const dates=Array.from({length:8},(_,i)=>{const date=new Date(now);date.setUTCHours(0,0,0,0);date.setUTCDate(date.getUTCDate()+i);return date}).filter(d=>d>=now&&d<end);
  if(dates.length){
   const rows=await db.collection('records').find({guild_id:guildId,kind:'birthday',$or:dates.map(d=>({'data.month':d.getUTCMonth()+1,'data.day':d.getUTCDate()}))},{projection:{_id:0}}).limit(200).toArray();
   for(const row of rows)if(row.guild_id===guildId&&row.kind==='birthday'){const d=dates.find(d=>d.getUTCMonth()+1===row.data?.month&&d.getUTCDate()===row.data?.day);if(d)events.push({id:row.id,kind:'birthday',at:d.toISOString(),title:'Member birthday',member:row.id})}
  }
 }
 return {from:now.toISOString(),to:end.toISOString(),events:events.sort((a,b)=>a.at.localeCompare(b.at)),limited:events.length>=200};
}
