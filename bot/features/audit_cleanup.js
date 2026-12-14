import {getDatabase,tx,audit,sqlTx} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';

const dateFields={audit_events:'created_at',event_logs:'createdAt',log_rule_status:'updatedAt'};
const allowed=new Set(Object.keys(dateFields));
const retentionCollections=['audit_events','event_logs'];
const DAY=86400000;
function assertAdmin(guild,actor,admin=false){
 if(!actor || (actor!==guild.ownerId&&admin!==true))throw new AppError('Server owner or Discord administrator required',403);
}
export function cleanupFilter(guild,actor,kind,days,confirmation,admin=false){
  assertAdmin(guild,actor,admin);
  if(!allowed.has(kind)||!Number.isInteger(days)||days<0||days>3650)throw new AppError('Choose a valid log collection and age.');
  if(confirmation!=='CLEAR '+guild.id)throw new AppError('The confirmation text does not match this server.');
  return {guild_id:guild.id,...(days?{[dateFields[kind]]:{$lt:new Date(Date.now()-days*DAY)}}:{})};
}
export async function cleanupLogs(guild,actor,{kind,days,confirmation},admin=false){
  const filter=cleanupFilter(guild,actor,kind,days,confirmation,admin);
  return tx(async query=>{
    await query('guild.transaction_lock',[guild.id]);
    const deleted=await query('audit.cleanup',[kind,filter]);
    await audit(guild.id,actor,'audit.cleanup',{kind,days,deleted:deleted.rowCount},query);
    return {deleted:deleted.rowCount};
  });
}
export async function countCleanup(guild,actor,kind,days,admin=false){
  const filter=cleanupFilter(guild,actor,kind,days,'CLEAR '+guild.id,admin);
  return {count:await getDatabase().collection(kind).countDocuments(filter)};
}
export const validRetention=days=>Number.isInteger(days)&&days>=3&&days<=30;
const normalize=days=>validRetention(days)?days:30;
export async function readRetention(guildId,db=getDatabase()){
 const row=await db.collection('global_settings').findOne({_id:'audit-retention:'+guildId});
 return {days:normalize(row?.days)};
}
export async function saveRetention(guild,actor,days,admin=false){
 assertAdmin(guild,actor,admin);
 if(!validRetention(days))throw new AppError('Retention must be between 3 and 30 days');
 await sqlTx(async db=>{
   await db.collection('global_settings').updateOne({_id:'audit-retention:'+guild.id},{$set:{days,actor,updatedAt:new Date()}},{upsert:true});
   await audit(guild.id,actor,'audit.retention.update',{days});
 });
 return {days};
}
export function retentionFilter(guildId,kind,days,now=Date.now()){
 if(!retentionCollections.includes(kind)||!validRetention(days)||!guildId)throw new AppError('Invalid automatic retention scope');
 return {guild_id:guildId,[dateFields[kind]]:{$lt:new Date(now-days*DAY)}};
}
// Includes uninstalled guilds. Never touches cases, balances, configuration or XP.
// The MySQL runtime owns one sweep at a time; each guild gets a separate transaction.
export async function sweepAuditRetention(db=getDatabase(),now=Date.now()){
 const guilds=await db.collection('guilds').find({}, {projection:{id:1}}).toArray();
 for(const guild of guilds){
   if(!guild.id)continue;
   const {days}=await readRetention(guild.id,db);
   for(const kind of retentionCollections){
     const age=kind==='event_logs'?1:days;
     if(typeof db.purgeAuditBatch==='function'){
       for(let batch=0;batch<20;batch++)if(await db.purgeAuditBatch(kind,guild.id,now-age*DAY)<500)break;
     }else await db.collection(kind).deleteMany({guild_id:guild.id,[dateFields[kind]]:{$lt:new Date(now-age*DAY)}});
   }
   await db.collection('records').deleteMany({guild_id:guild.id,kind:'security_event',created_at:{$lt:new Date(now-DAY)}});
   await db.collection('log_rule_status').deleteMany({guild_id:guild.id,updatedAt:{$lt:new Date(now-DAY)}});
 }
}
