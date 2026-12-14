const scale={d:86400,h:3600,m:60,s:1};
const order=['d','h','m','s'];
export function parseDuration(raw,{base='s',units=order,min=0,max=Number.MAX_SAFE_INTEGER}={}){
 if(typeof raw!=='string'||!/^\d+[dhms](?:\s+\d+[dhms])*$/i.test(raw.trim()))return null;
 let total=0,prev=-1;
 for(const part of raw.trim().toLowerCase().split(/\s+/)){
  const u=part.at(-1),i=order.indexOf(u),n=Number(part.slice(0,-1));
  if(i<=prev||!units.includes(u)||!Number.isSafeInteger(n))return null;
  prev=i;total+=n*scale[u];
 }
 const value=total/scale[base];
 return Number.isSafeInteger(total)&&Number.isSafeInteger(value)&&value>=min&&value<=max?value:null;
}
export function formatDuration(value,{base='s',units=order}={}){
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)return String(value??'');
 let remaining=value*scale[base];if(!remaining)return '0'+units.at(-1);
 const use=remaining%scale[units.at(-1)]===0?units:order;
 return use.map(u=>{const n=Math.floor(remaining/scale[u]);remaining%=scale[u];return n?n+u:''}).filter(Boolean).join(' ');
}
export function durationPolicy(label='',opts={}){
 const {key='',base:explicit,units:specified,min=0,max=Number.MAX_SAFE_INTEGER}=opts;
 const s=label.toLowerCase();
 if(key==='inactiveHours')return {base:'h',units:['d','h'],min,max};
 if(!explicit&&!/cooldown|duration|delay|slow\s*mode|retention|\binterval\b|\bwindow\b|\btimeout\b|\bage\b|minimum seconds|milestone days|history days|metadata days|delete.*after|inactive hours|expiry|younger than days|active seconds|^minutes$|^seconds$/.test(s))return null;
 if(/coins per|reward per|xp per|\bcount\b|actions per|messages within|timeout \(ms\)|request timeout/.test(s)&&!explicit)return null;
 const base=explicit||(/\bdays?\b/.test(s)?'d':/\bhours?\b/.test(s)?'h':/\bminutes?\b/.test(s)?'m':'s');
 const units=specified||(/\bwork cooldown\b/i.test(label)||key==='workCooldown'?['h']:/temporary role|assignment duration/i.test(label)?['d','h']:/minimum seconds between posts|quiet time|refresh delay/i.test(label)?['m','s']:order.slice(0,order.indexOf(base)+1));
 return {base,units,min,max};
}
export function cleanDurationLabel(label){
 return label.replace(/Minimum seconds between posts/i,'Minimum time between posts').replace(/Flag new accounts younger than days/i,'New account age threshold').replace(/Retain departed member history days/i,'Departed member history retention').replace(/Store event metadata days/i,'Event metadata retention').replace(/\s*\((?:in )?(?:seconds?|minutes?|hours?|days?)(?:, optional)?\)/gi,'').replace(/\s+in (?:seconds?|minutes?|hours?|days?)\b/gi,'').replace(/\s+(?:seconds?|minutes?|hours?|days?)\b/gi,'').replace(/Minimum between posts/i,'Minimum time between posts').replace(/Auto-close after inactive/i,'Inactivity auto-close').replace(/^(Minutes|Seconds)$/i,'Duration').trim();
}
export function durationPlaceholder(policy){
 const {units,min,max,base}=policy;
 const candidates=['3d 4h','4h 34m 54s','2m 15s','30s','8h','3d','34m','1h','1d','1m','1s','0'+units.at(-1)];
 return candidates.find(x=>parseDuration(x,policy)!==null)||formatDuration(Math.max(min,1),{base,units});
}
