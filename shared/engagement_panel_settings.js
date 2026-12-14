export const counterLabels={members:'Members',humans:'Humans',bots:'Bots',online:'Online',boosts:'Boosts',channels:'Channels',roles:'Roles',role:'Role members'};
export const birthdaySetupDefault={content:'',embeds:[{title:'Birthdays',description:'Register your birthday to celebrate with the community. You can view, update or remove your date at any time.',color:'#E6A7C5'}]};
export function panelDefaults(kind,d={}){
 const defaults={
 temporary_voice_panels:{name:'Temporary voice',enabled:true,hub:'',category:'',template:"{username}'s Channel",limit:0},
 static_counters:{panelManaged:true,name:'Statistics channel',enabled:true,channel:'',category:'',autoCreate:true,createCategory:false,metric:'members',role:'',format:'{kind}: {count}',interval:10},
 starboard_panels:{name:'Starboard',enabled:true,channel:'',emojis:['⭐'],threshold:3,selfReact:false,includeRepost:false,autoRemove:true,stack:false,botReact:true,singleEmoji:false,skipBots:true,minAge:0,maxAge:0,roleMode:'except',roles:[],channelMode:'except',channels:[],message:{content:'{star.emoji} {star.count} | {channel.mention}',embeds:[{color:'#F6C951',author:{name:'{user.display_name}',icon_url:'{user.avatar}'},description:'{message.content}',image:{url:'{message.image}'}}],buttons:[{label:'Original message',url:'{message.link}',style:'link'}]}}
 };
 return {...structuredClone(defaults[kind]),...d};
}
export function counterName(d,value){return d.format.replaceAll('{kind}',counterLabels[d.metric]??'Count').replaceAll('{count}',value??'Unavailable').replaceAll('{stat.value}',value??'Unavailable').slice(0,100)}
export function emojiKey(value){return String(value).match(/^<a?:[^:]+:(\d+)>$/)?.[1]??String(value)}
export function countStars(entries,d,author){const unique=new Set();for(const e of entries){if(e.bot||!d.selfReact&&e.user===author)continue;if(d.emojis.length&&!d.emojis.some(x=>emojiKey(x)===e.emoji))continue;unique.add(d.stack?e.user+':'+e.emoji:e.user)}return unique.size}
export const scopeAllows=(mode,selected,actual)=>mode==='only'?selected.some(x=>actual.includes(x)):!selected.some(x=>actual.includes(x));
export function birthdayDate(month,day,year,now=new Date()){
 if(!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||day<1||day>31||year!==undefined&&(!Number.isInteger(year)||year<1900||year>now.getUTCFullYear()))throw Error('Enter a valid birthday.');
 const date=new Date(Date.UTC(year??2000,month-1,day));if(date.getUTCMonth()!==month-1||year!==undefined&&date>now)throw Error('Enter a valid birthday.');
 return {month,day,...(year===undefined?{}:{year})};
}
export function localBirthdayDay(now,zone){const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,year:+p.year,month:+p.month,day:+p.day,hour:+p.hour}}
