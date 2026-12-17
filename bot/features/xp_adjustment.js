import {PermissionFlagsBits as P} from 'discord.js';
import {tx,audit} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {AppError} from '../global_addons/error_logger.js';
// Reconcile only after the XP transaction commits; a role failure cannot undo saved XP.
export async function reconcileLevelRewards(guild,member,level) {
 if(!member?.roles?.cache||!guild.roles?.cache)return;
 try {
  if(!(await config(guild.id,'levels')).enabled)return;
  const {applyRewards}=await import('./rank_rewards.js');
  await applyRewards(guild,member,level);
 } catch(error){console.warn('XP reward reconciliation failed:',error.name);}
}
export async function addMemberLevels(guild,actor,target,amount,{transaction=tx}={}){
 if(!guild?.ownerId||actor!==guild.ownerId)throw new AppError('Only the server owner can add levels',403);
 if(!Number.isSafeInteger(amount)||amount<1||amount>100)throw new AppError('Add between 1 and 100 levels');
 const targetMember=await guild.members.fetch({user:target,force:true}).catch(()=>null);
 if(!targetMember)throw new AppError('Member not found',404);
 const result=await transaction(async query=>{
  const before=Number((await query('xp.get',[guild.id,target])).rows[0]?.xp??0);
  const level=Math.floor(Math.sqrt(before/100)), next=level+amount;
  const xp=before+(next**2-level**2)*100;
  if(!Number.isSafeInteger(xp)||next>1000000)throw new AppError('Level limit exceeded');
  await query('xp.adjust',[guild.id,target,xp,true]);
  await audit(guild.id,actor,'xp.add-level',{target,amount,before,xp},query);
  return {xp,level:next};
 });
 await reconcileLevelRewards(guild,targetMember,result.level);
 return result;
}
export function xpAdjustment(body){
 const {operation,target,amount,confirm}=body??{};
 if(confirm!==true||!/^\d{17,22}$/.test(target??'')||!['add','remove','setlevel','reset'].includes(operation))throw new AppError('Confirm a valid member and action');
 if(operation!=='reset'&&(!Number.isSafeInteger(amount)||amount<0||amount>1000000))throw new AppError('Enter a whole number from 0 to 1,000,000');
 return {target,operation,delta:operation==='reset'?0:operation==='setlevel'?amount**2*100:operation==='remove'?-amount:amount,absolute:['reset','setlevel'].includes(operation)};
}
export async function adjustMemberXP(guild,member,access,body,{transaction=tx}={}){
 if(!access?.admin||!(member.id===guild.ownerId||member.permissions.has(P.Administrator)))throw new AppError('Administrator required',403);
 const {target,operation,delta,absolute}=xpAdjustment(body);
 const targetMember=await guild.members.fetch({user:target,force:true}).catch(()=>null);
 if(!targetMember)throw new AppError('Member not found',404);
 const result=await transaction(async query=>{
  const before=(await query('xp.get',[guild.id,target])).rows[0]?.xp??0;
  await query('xp.adjust',[guild.id,target,delta,absolute]);
  const xp=(await query('xp.get',[guild.id,target])).rows[0]?.xp??0;
  await audit(guild.id,member.id,'xp.'+operation,{target,amount:delta,before,xp},query);
  return {xp,level:Math.floor(Math.sqrt(Number(xp)/100))};
 });
 await reconcileLevelRewards(guild,targetMember,result.level);
 return result;
}
