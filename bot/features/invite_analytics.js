import {config} from '../global_addons/config_service.js';
import {getDatabase} from '../global_addons/db.js';
import {inviteTotals,invitePeriods} from '../../shared/invite_settings.js';
const day=86400000;
export const invitePeriod=raw=>invitePeriods.includes(String(raw))?String(raw):'all';
export const invitePeriodLabel=p=>p==='all'?'All time':p==='1'?'Last 24 hours':p==='365'?'Last year':'Last '+p+' days';
const after=(value,cutoff)=>value!=null&&Number.isFinite(+new Date(value))&&+new Date(value)>=cutoff;
export async function trackedInvites(guildId){return getDatabase().collection('invite_joins').find({guild_id:guildId}).toArray();}
export function rankInvites(rows,c,period='all',now=Date.now()){
 const cutoff=period==='all'?-Infinity:now-Number(period)*day, groups=new Map();
 for(const r of rows){if(r.type!=='invite'||!r.inviter||r.excluded||!after(r.joinedAt,cutoff)||c.inviteBlacklist?.includes(r.inviter)||c.hiddenLeaderboard?.includes(r.inviter))continue;
  if(!groups.has(r.inviter))groups.set(r.inviter,[]);groups.get(r.inviter).push(r);}
 return [...groups].map(([user_id,items])=>({user_id,...inviteTotals(items)})).sort((a,b)=>b.total-a.total||b.joins-a.joins||a.user_id.localeCompare(b.user_id));
}
export async function inviterCounts(guildId,inviter){
 if(!inviter)return inviteTotals([]);
 const c=await config(guildId,'invite_tracker');
 const rows=await getDatabase().collection('invite_joins').find({guild_id:guildId,type:'invite',inviter}).toArray();
 return inviteTotals(c.inviteBlacklist?.includes(inviter)?[]:rows.filter(r=>!r.excluded&&r.joinedAt!=null));
}
export async function inviteRanking(guild,period='all',requested=0){
 period=invitePeriod(period);const [rows,c]=await Promise.all([trackedInvites(guild.id),config(guild.id,'invite_tracker')]);
 const ranked=rankInvites(rows,c,period),pages=Math.max(1,Math.ceil(ranked.length/10)),page=Math.max(0,Math.min(pages-1,Number.isSafeInteger(requested)?requested:0));
 const items=await Promise.all(ranked.slice(page*10,page*10+10).map(async(r,index)=>{const m=guild.members.cache.get(r.user_id),u=m?.user??guild.client.users.cache.get(r.user_id);return {...r,rank:page*10+index+1,name:m?.displayName??u?.username??'Member '+r.user_id,avatar:u?.displayAvatarURL({size:64})??null};}));
 return {items,page,pages,total:ranked.length,period,periodLabel:invitePeriodLabel(period)};
}
export async function inviteAnalytics(guild,raw='30',now=Date.now()){
 const period=invitePeriod(raw),cutoff=period==='all'?-Infinity:now-Number(period)*day,[rows,c]=await Promise.all([trackedInvites(guild.id),config(guild.id,'invite_tracker')]);
 const joined=rows.filter(r=>after(r.joinedAt,cutoff)),left=rows.filter(r=>after(r.leftAt,cutoff)),real=joined.filter(r=>!r.suspicious&&!r.excluded&&r.type!=='bot'),stayed=real.filter(r=>r.leftAt==null).length;
 const sources=Object.fromEntries(['invite','vanity','bot','no-perms','unknown'].map(t=>[t,{count:0,fake:0}]));
 const codes=new Map(),series=new Map();
 const dates=rows.flatMap(r=>[r.joinedAt,r.leftAt]).filter(Boolean).map(x=>+new Date(x)).filter(Number.isFinite);
 const earliest=dates.length?dates.reduce((a,b)=>Math.min(a,b),now):now;
 const start=period==='all'?earliest:cutoff, monthly=(now-start)/day>100;
 const bucket=d=>new Date(d).toISOString().slice(0,monthly?7:10);
 const add=(d,k)=>{const key=bucket(d);if(!series.has(key))series.set(key,{date:key,joins:0,leaves:0});series.get(key)[k]++;};
 for(const r of joined){const source=sources[r.type]??sources.unknown;source.count++;if(r.suspicious)source.fake++;if(r.code){const item=codes.get(r.code)??{code:r.code,label:r.label,count:0};item.count++;codes.set(r.code,item);}add(r.joinedAt,'joins');}
 for(const r of left)add(r.leftAt,'leaves');
 // Zero-fill days/months so the trend is not distorted by skipped buckets.
 let cursor=new Date(start);cursor.setUTCHours(0,0,0,0);if(monthly)cursor.setUTCDate(1);
 for(let n=0;+cursor<=now&&n<1500;n++){const key=bucket(cursor);if(!series.has(key))series.set(key,{date:key,joins:0,leaves:0});if(monthly)cursor.setUTCMonth(cursor.getUTCMonth()+1);else cursor.setUTCDate(cursor.getUTCDate()+1);}
 const top=rankInvites(rows,c,period,now).sort((a,b)=>b.joins-a.joins||b.total-a.total).slice(0,10).map(r=>({...r,retention:r.joins-r.fake>0?Math.round(100*r.retained/(r.joins-r.fake)):null,name:guild.members.cache.get(r.user_id)?.displayName??guild.client.users.cache.get(r.user_id)?.username??r.user_id}));
 return {period,joins:joined.length,leaves:left.length,net:joined.length-left.length,retention:real.length?Math.round(stayed/real.length*100):null,stayed,cohort:real.length,series:[...series.values()].sort((a,b)=>a.date.localeCompare(b.date)),sources,topInvites:[...codes.values()].sort((a,b)=>b.count-a.count).slice(0,5),topInviters:top,since:dates.length?new Date(earliest).toISOString():null};
}
export async function inviteCsv(guildId,period){
 const cutoff=period==='all'?-Infinity:Date.now()-Number(invitePeriod(period))*day;
 const rows=await trackedInvites(guildId),events=[];
 for(const r of rows){for(const [event,at] of [['join',r.joinedAt],['leave',r.leftAt]])if(after(at,cutoff))events.push([new Date(at).toISOString(),event,r.user_id,r.inviter,r.code,r.type,r.suspicious===true,r.excluded===true,r.leftAt?new Date(r.leftAt).toISOString():'']);}
 const cell=v=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
 return ['timestamp,event,member,inviter,code,type,fake,excluded,left_at',...events.sort((a,b)=>b[0].localeCompare(a[0])).slice(0,50000).map(r=>r.map(cell).join(','))].join('\r\n');
}
