const id=x=>typeof x==='string'&&/^\d{17,22}$/.test(x);
const fail=x=>{throw Error(x)};
const array=(a,max,fn)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(fn);
const strings=(a,max,len)=>array(a,max,x=>typeof x==='string'&&x.trim().length>0&&x.length<=len);
export const ruleLimits={1:6,3:1,4:1,5:1,6:1};
export function validateNativeRule(d){
 if(!d||!Object.hasOwn(ruleLimits,d.trigger_type)||typeof d.enabled!=='boolean'||typeof d.name!=='string'||!d.name.trim()||d.name.length>100)fail('Choose a valid rule name and trigger.');
 const t=d.trigger_type,m=d.trigger_metadata??{},metadata={};
 if([1,6].includes(t)){
  if(!strings(m.keyword_filter??[],1000,60)||!strings(m.regex_patterns??[],10,260))fail('Invalid keywords or regex patterns.');
  if(!(m.keyword_filter?.length||m.regex_patterns?.length))fail('Add at least one keyword or regex pattern.');
  metadata.keyword_filter=m.keyword_filter??[];metadata.regex_patterns=m.regex_patterns??[];
 }
 if(t===4){if(!array(m.presets,3,x=>[1,2,3].includes(x))||!m.presets.length)fail('Select at least one preset type.');metadata.presets=m.presets}
 if([1,4,6].includes(t)){if(!strings(m.allow_list??[],t===4?1000:100,60))fail('Invalid allowed words.');metadata.allow_list=m.allow_list??[]}
 if(t===5){if(!Number.isInteger(m.mention_total_limit)||m.mention_total_limit<1||m.mention_total_limit>50||typeof m.mention_raid_protection_enabled!=='boolean')fail('Mention limit must be 1–50.');metadata.mention_total_limit=m.mention_total_limit;metadata.mention_raid_protection_enabled=m.mention_raid_protection_enabled}
 const permitted=t===6?[4,2]:[1,2,...([1,5].includes(t)?[3]:[])];
 if(!Array.isArray(d.actions)||!d.actions.length||d.actions.length>3||new Set(d.actions.map(a=>a.type)).size!==d.actions.length)fail('Select at least one distinct Discord response.');
 const actions=d.actions.map(a=>{if(!permitted.includes(a.type))fail('Response is unavailable for this trigger.');const m=a.metadata??{};if(a.type===2){if(!id(m.channel_id))fail('Choose an alert channel.');return {type:2,metadata:{channel_id:m.channel_id}}}if(a.type===3){if(!Number.isInteger(m.duration_seconds)||m.duration_seconds<1||m.duration_seconds>2419200)fail('Invalid timeout duration.');return {type:3,metadata:{duration_seconds:m.duration_seconds}}}if(a.type===1){if(typeof (m.custom_message??'')!=='string'||(m.custom_message??'').length>150)fail('Custom message maximum 150 characters.');return {type:1,metadata:m.custom_message?{custom_message:m.custom_message}:{}}}return {type:4,metadata:{}}});
 if(!array(d.exempt_roles??[],20,id)||!array(d.exempt_channels??[],50,id))fail('Maximum 20 roles and 50 channels/categories.');
 const n=d.nexus??{action:'none',duration:120,channel:''};
 if(!['none','report','warn','timeout','kick','ban','lock'].includes(n.action)||!Number.isInteger(n.duration)||n.duration<1||n.duration>2419200||n.channel&&!id(n.channel))fail('Invalid Nexus response.');
 if(n.action!=='none'&&!actions.some(a=>[1,4].includes(a.type)))fail('Nexus responses require the Discord block action.');
 if(n.action==='report'&&!n.channel)fail('Select a report channel.');
 return {body:{name:d.name.trim(),trigger_type:t,event_type:t===6?2:1,trigger_metadata:metadata,actions,enabled:d.enabled,exempt_roles:d.exempt_roles??[],exempt_channels:d.exempt_channels??[]},nexus:{action:n.action,duration:n.duration,channel:n.channel??''}};
}
