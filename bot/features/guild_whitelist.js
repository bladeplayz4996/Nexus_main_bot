import {createWhitelist,normalizePolicy} from '../../shared/guild_whitelist.js';
import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError,logError} from '../global_addons/error_logger.js';
const key='owner-guild-whitelist';
const read=()=>getDatabase().collection('global_settings').findOne({_id:key});
const write=(next,revision)=>sqlTx(async store=>{
 const c=store.collection('global_settings'),old=normalizePolicy(await c.findOne({_id:key}));
 if(old.revision!==revision)throw new AppError('Whitelist changed. Refresh and try again.',409);
 await c.updateOne({_id:key},{$set:next},{upsert:true});
});
export const whitelist=createWhitelist({read,write,ownerIds:()=>String(process.env.BOT_OWNER_IDS??'').split(',').map(x=>x.trim()).filter(Boolean),log:(message,error)=>{if(error)logError('guild.whitelist',error);else console.log(message);}});
export async function saveWhitelist(client,body,actor){
 try{return await whitelist.save(client,body,actor);}catch(e){if(e instanceof AppError)throw e;if(e.status)throw new AppError(e.message,e.status);throw e;}
}
