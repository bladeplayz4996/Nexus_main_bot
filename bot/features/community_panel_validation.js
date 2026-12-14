import {formDefaults,calendarDefaults,giveawayDefaults} from '../../shared/community_panel_settings.js';
import {AppError} from '../global_addons/error_logger.js';
import {validZone,localToUtc} from './delivery.js';
import {validateGiveaway} from './giveaway_manager.js';
const fail=m=>{throw new AppError(m)};
const str=(v,n,min=0)=>typeof v==='string'&&v.length<=n&&v.trim().length>=min;
const int=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
const roles=(g,v,n=10)=>Array.isArray(v)&&v.length<=n&&new Set(v).size===v.length&&v.every(x=>x!==g.id&&g.roles.cache.has(x));
const channel=(g,id)=>[0,5].includes(g.channels.cache.get(id)?.type);
export function validateFormPanel(g,input){const d=formDefaults(input);
 if(input.question1&&!input.questions){if(!str(input.name,100,1)||!str(input.question1,45,1)||!str(input.question2,45,1)||Object.keys(input).some(k=>!['name','question1','question2'].includes(k)))fail('Invalid legacy form');return input;}
 if(!str(d.name,100,1)||!str(d.description,2000)||!['form','appeal'].includes(d.type)||!channel(g,d.channel))fail('Choose a name and submissions channel');
 if(d.type==='appeal'&&!g.channels.cache.get(d.channel)?.permissionOverwrites?.cache.get(g.id)?.deny.has(1024n))fail('Appeals require a private review channel');
 if(!Array.isArray(d.questions)||!int(d.questions.length,1,10)||d.questions.some(q=>!q||!str(q.label,150,1)||!str(q.description,500)||!['short','long','choice','multiple','yesno'].includes(q.type)||typeof q.required!=='boolean'||!Array.isArray(q.options)||q.options.length>20||q.options.some(o=>!str(o,100,1))||(['choice','multiple'].includes(q.type)&&(q.options.length<2||new Set(q.options).size!==q.options.length))))fail('Invalid questions');
 for(const k of ['gateRoles','mentionRoles','viewers','managers','reviewers'])if(!roles(g,d[k]))fail('Invalid roles: '+k);
 for(const k of ['enabled','membersOnly','once','thread','anonymous','requireReason'])if(typeof d[k]!=='boolean')fail('Invalid toggle');
 if(!['allow','deny'].includes(d.roleMode)||!int(d.cooldown,0,525600)||!int(d.deniedDelay,-1,525600)||!int(d.limit,0,100000)||!str(d.closedMessage,500))fail('Invalid access settings');
 for(const k of ['opens','closes'])if(d[k]&&(!str(d[k],40)||!Number.isFinite(Date.parse(d[k]))))fail('Invalid date');
 if(d.opens&&d.closes&&Date.parse(d.opens)>=Date.parse(d.closes))fail('End must follow start');
 if(!Array.isArray(d.reactions)||d.reactions.length>5||d.reactions.some(e=>!str(e,100,1)))fail('Invalid reactions');
 return {...d,anonymous:d.type==='appeal'?false:d.anonymous};
}
export function validateCalendarPanel(g,input){const d=calendarDefaults(input);if(!str(d.name,100,1)||!channel(g,d.channel)||!str(d.header,200)||!str(d.button,80,1)||!['reset','persist'].includes(d.mode)||!['username','display','nickname','mention'].includes(d.display)||!['reuse','repost'].includes(d.update)||!int(d.day,0,6)||!int(d.hour,0,23)||!validZone(d.timezone)||!roles(g,d.roles)||typeof d.enabled!=='boolean')fail('Invalid calendar settings');return d;}
export function giveawaySchedule(d,now=Date.now()){const start=d.startMode==='schedule'?+localToUtc(d.startLocal,d.timezone):now,end=+localToUtc(d.endLocal,d.timezone);if(start<now-60000||end-start<60000||end-start>43200*60000||start>now+365*86400000)fail('Choose a future end date, 1 minute–30 days after start');return {start:new Date(start).toISOString(),end,minutes:Math.ceil((end-start)/60000)};}
export function validateGiveawayPanel(g,input){const d=giveawayDefaults(input);if(!['now','schedule'].includes(d.startMode)||!validZone(d.timezone)||!str(d.name,200,1)||!d.endLocal)fail('Choose a start option, time zone and end date');const dates=giveawaySchedule(d);validateGiveaway(g,{...d,...dates});return d;}
