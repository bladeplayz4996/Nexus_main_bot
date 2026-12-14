import {q,audit} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {protectedCommand} from '../global_addons/command_paths.js';
const fail=m=>{throw new AppError(m)};
export const policyId=(mode,scope,target='')=>mode+':'+scope+(target?':'+target:'');
export function validateCommandPolicy(g,d){
 if(!d||typeof d.enabled!=='boolean'||!Array.isArray(d.overrides)||d.overrides.length>100)fail('Invalid command policy');
 const seen=new Set();for(const r of d.overrides){if(!r||!['role','channel','user'].includes(r.type)||typeof r.allow!=='boolean'||typeof r.id!=='string'||seen.has(r.type+':'+r.id))fail('Invalid or duplicate override');seen.add(r.type+':'+r.id);if(r.type==='role'&&r.id!=='everyone'&&(r.id===g.id||!g.roles.cache.has(r.id))||r.type==='channel'&&r.id!=='all'&&!g.channels.cache.has(r.id)||r.type==='user'&&!/^\d{17,22}$/.test(r.id))fail('Invalid override target');}
 return {enabled:d.enabled,overrides:d.overrides.map(r=>({type:r.type,id:r.id,allow:r.allow}))};
}
export function evaluateOverrides(rows,member,channelId,guild){
 const user=rows.find(r=>r.type==='user'&&r.id===member.id);if(user)return user.allow;
 const roles=rows.filter(r=>r.type==='role'&&(r.id==='everyone'||member.roles?.cache?.has(r.id))).sort((a,b)=>(guild.roles.cache.get(b.id)?.position??-1)-(guild.roles.cache.get(a.id)?.position??-1)||String(a.id).localeCompare(String(b.id)));
 const role=roles[0]?.allow??true;
 const channel=rows.find(r=>r.type==='channel'&&r.id===channelId)??rows.find(r=>r.type==='channel'&&r.id==='all');
 return role&&(channel?.allow??true);
}
export function commandPolicyDecision(policies,mode,category,path,member,channelId,guild){
 if(protectedCommand(path))return true;
 const keys=[policyId(mode,'global'),policyId(mode,'category',category||'Other'),...(!protectedCommand(path.split('.')[0])?[policyId(mode,'command',path.split('.')[0])]:[]),...(path.includes('.')?[policyId(mode,'command',path)]:[])];const selected=keys.map(k=>policies[k]).filter(Boolean);
 if(selected.some(p=>p.enabled===false))return false;
 const merged=new Map();for(const p of selected)for(const r of p.overrides??[])merged.set(r.type+':'+r.id,r);
 return evaluateOverrides([...merged.values()],member,channelId,guild);
}
export async function commandPolicies(guildId){return Object.fromEntries((await q('record.list',[guildId,'command_overrides'])).rows.map(r=>[r.id,r.data]));}
export async function saveCommandPolicy(g,id,d,actor){const policy=validateCommandPolicy(g,d);await q('record.command_policy.upsert',[g.id,id,JSON.stringify(policy),actor]);await audit(g.id,actor,'command.policy',{id,policy});return policy;}
export function nativePermissions(g,d){return d.overrides.map(r=>({id:r.id==='everyone'?g.id:r.id==='all'?(BigInt(g.id)-1n).toString():r.id,type:{role:1,user:2,channel:3}[r.type],permission:r.allow}));}
