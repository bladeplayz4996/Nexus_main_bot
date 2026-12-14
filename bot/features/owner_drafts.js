import {createHash} from 'node:crypto';
import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
const kinds=['management','studio','onboarding','presence'];
const key=(actor,kind)=>{if(!kinds.includes(kind))throw new AppError('Unknown draft workspace');return 'owner-named-drafts-'+kind+'-'+actor;};
export async function namedDrafts(actor,kind){return (await getDatabase().collection('global_settings').findOne({_id:key(actor,kind)}))?.items??[];}
export async function saveNamedDraft(actor,kind,name,value){
 if(typeof name!=='string'||!name.trim()||name.trim().length>80||/[\x00-\x1f]/.test(name)||!value||typeof value!=='object'||Array.isArray(value)||Buffer.byteLength(JSON.stringify(value))>3_000_000)throw new AppError('Enter a valid draft name and configuration');
 name=name.trim();const index=key(actor,kind),id=index+'-'+createHash('sha256').update(name).digest('hex').slice(0,24);
 return sqlTx(async db=>{const c=db.collection('global_settings'),old=await c.findOne({_id:index});const item={id,name,updatedAt:new Date().toISOString()},items=[item,...(old?.items??[]).filter(x=>x.id!==id)];await c.updateOne({_id:id},{$set:{value}},{upsert:true});for(const extra of items.slice(20))await c.deleteOne({_id:extra.id});await c.updateOne({_id:index},{$set:{items:items.slice(0,20)}},{upsert:true});return item;});
}
export async function loadNamedDraft(actor,kind,id){if(!(await namedDrafts(actor,kind)).some(x=>x.id===id))throw new AppError('Draft unavailable',404);const row=await getDatabase().collection('global_settings').findOne({_id:id});if(!row)throw new AppError('Draft unavailable',404);return row.value;}
