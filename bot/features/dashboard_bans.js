import {PermissionFlagsBits as P} from 'discord.js';
import {AppError,logError} from '../global_addons/error_logger.js';
import {recordCase} from './automod_logs_feature.js';
export function assertBanAccess(g,m){
 if(!(m.id===g.ownerId||m.permissions.has(P.BanMembers)))throw new AppError('Ban Members permission required',403);
 if(!g.members.me?.permissions.has(P.BanMembers))throw new AppError('Nexus needs Ban Members permission',403);
}
const snow=x=>typeof x==='string'&&/^\d{17,22}$/.test(x);
export async function fetchBans(g,m,after){
 assertBanAccess(g,m);if(after&&!snow(after))throw new AppError('Invalid cursor');
 const bans=await g.bans.fetch({limit:100,...(after?{after}:{})});
 const items=[...bans.values()].sort((a,b)=>BigInt(a.user.id)<BigInt(b.user.id)?-1:1).map(b=>({id:b.user.id,username:b.user.username,avatar:b.user.displayAvatarURL({size:64}),reason:b.reason??null}));
 return {items,next:items.length===100?items.at(-1).id:null};
}
export async function unbanFromDashboard(g,m,id,body,{record=recordCase}={}){
 assertBanAccess(g,m);
 if(!snow(id)||body?.confirm!==true||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>400)throw new AppError('Confirm the selected user and enter a reason (1–400 characters)');
 if(!await g.bans.fetch({user:id,force:true}).catch(()=>null))throw new AppError('Ban not found',404);
 await g.members.unban(id,body.reason.trim());
 try{return {caseId:await record(g,id,m.id,'unban',body.reason.trim())};}catch(e){logError('dashboard.unban.case',e);return {caseId:null,warning:'Discord ban was lifted, but Nexus could not record the moderation case. Review the Discord audit log.'};}
}
