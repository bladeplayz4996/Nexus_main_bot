import {parseDuration} from './durations.js';
export const presetDuration={base:'s',units:['d','h','m','s'],min:1,max:2419200};
export const dmModes=[['none','Do not send'],['reason','With the reason'],['notice','Without the reason']];
export function normalizeReasonPreset(d){
 const key=String(d.key??'').trim(),reason=String(d.reason??'').trim(),dm=d.dm??'default';
 const duration=d.duration===0||d.duration===''||d.duration==null?0:typeof d.duration==='string'?parseDuration(d.duration,presetDuration):d.duration;
 if(!/^[A-Za-z0-9_-]{1,12}$/.test(key))throw Error('Key must contain 1–12 letters, digits, dashes or underscores.');
 if(!reason||reason.length>512)throw Error('Reason must contain 1–512 characters.');
 if(!['default',...dmModes.map(x=>x[0])].includes(dm))throw Error('Choose a valid notification mode.');
 if(!Number.isSafeInteger(duration)||duration<0||duration>presetDuration.max)throw Error('Invalid default duration.');
 return {key,reason,dm,duration};
}
export function findReasonPreset(rows,reason){const k=String(reason??'').trim().replace(/^preset:/i,'').toLowerCase();return rows.find(r=>r.data.key.toLowerCase()===k)?.data??null;}
export function caseFilter(guildId,q){
 const f={guild_id:guildId};
 for(const [key,field] of [['user','target'],['moderator','actor']])if(q[key]){if(typeof q[key]!=='string'||!/^\d{17,22}$/.test(q[key]))throw Error('Invalid '+key+' ID');f[field]=q[key]}
 if(q.case){const id=Number(q.case);if(!Number.isSafeInteger(id)||id<1)throw Error('Invalid case number');f.id=id;}
 if(q.action){if(typeof q.action!=='string'||!/^[a-z_]{1,40}$/.test(q.action))throw Error('Invalid action');f.kind=q.action;}
 for(const [key,op] of [['from','$gte'],['to','$lt']])if(q[key]){if(typeof q[key]!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(q[key]))throw Error('Invalid date');const d=new Date(q[key]+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==q[key])throw Error('Invalid date');if(key==='to')d.setUTCDate(d.getUTCDate()+1);(f.created_at??={})[op]=d;}
 if(f.created_at?.$gte&&f.created_at?.$lt&&f.created_at.$gte>=f.created_at.$lt)throw Error('Date range is reversed');
 return f;
}
