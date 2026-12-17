import {tx,audit} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
export function normalizeLevelImport(raw){
  const source=Array.isArray(raw)?raw:raw?.members??raw?.players;
  if(!Array.isArray(source)||!source.length||source.length>500)throw new AppError('Choose a JSON export with 1–500 member XP records.');
  const seen=new Set();
  return source.map(row=>{
    const id=String(row?.id??row?.user_id??row?.userId??'');
    const xp=row?.xp??row?.experience;
    if(!/^\d{17,22}$/.test(id)||!Number.isSafeInteger(xp)||xp<0||xp>100000000000000||seen.has(id))throw new AppError('Invalid or duplicate member ID / XP in import.');
    seen.add(id);return {id,xp};
  });
}
export async function importLevels(guild,actor,body,{transaction=tx,recordAudit=audit}={}){
  if(actor!==guild.ownerId)throw new AppError('Only the server owner can import XP',403);
  if(body?.confirm!=='IMPORT XP')throw new AppError('Confirm XP import.');
  const rows=normalizeLevelImport(body.members);
  if(body.guildId&&body.guildId!==guild.id)throw new AppError('Import belongs to another server.');
  return transaction(async query=>{
    await query('guild.transaction_lock',[guild.id]);
    for(const row of rows)await query('xp.adjust',[guild.id,row.id,row.xp,true]);
    await recordAudit(guild.id,actor,'xp.import',{members:rows.length,mode:'merge'},query);
    return {imported:rows.length};
  });
}
