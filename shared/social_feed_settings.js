export const platforms=['youtube','reddit','twitch','artist','rss'];
export const artistProviders=['spotify','apple','soundcloud','deezer'];
export const feedVariables=['platform','creator.name','title','url','artist.name','artist.url','release.title','release.url','release.date','release.image','ping.roles','channel.title','channel.url','video.title','video.url','video.thumbnail','video.category','video.scheduled','stream.title','stream.url','stream.thumbnail','stream.game.name','stream.viewers','stream.language','subreddit.name','subreddit.url','post.title','post.url','post.text','post.score','post.author','post.image'];
export const feedIntervals={youtube:{minute:1,quick:5,fast:15,slow:480},reddit:{slow:60,fast:2},twitch:{slow:60,fast:2},artist:{slow:60,fast:10}};
export const messageDefault=p=>p==='reddit'?{layout:'components',content:'{ping.roles}',blocks:[{kind:'container',color:'#e95236',blocks:[{kind:'text',text:'**{subreddit.name}**'},{kind:'text',text:'## [{post.title}]({post.url})'},{kind:'text',text:'{post.text}'}]}]}:({content:p==='youtube'?'{ping.roles} **{channel.title}** · {video.category}: {video.title}\n{video.url}':p==='twitch'?'{ping.roles} **{creator.name}** is live on Twitch!\n{stream.url}':p==='reddit'?'{ping.roles} **{subreddit.name}** · {post.title}\n{post.url}':p==='artist'?'{ping.roles} New release by **{artist.name}**: {release.title}\n{release.url}':'{title} — {url}',embeds: p==='twitch'?[{title:'{stream.title}',url:'{stream.url}',color:0x9146ff,fields:[{name:'Category',value:'{stream.game.name}',inline:true},{name:'Viewers',value:'{stream.viewers}',inline:true}],image:{url:'{stream.thumbnail}'}}]:[]});
export function feedDefaults(p='youtube'){return {version:2,platform:p,provider:'apple',name:'',creator:'',channel:'',enabled:true,speed:'slow',interval:feedIntervals[p]?.slow??60,categories:['videos','shorts','live'],keywords:[],filter:'',roles:[],message:messageDefault(p),minScore:0,minAge:0,nsfw:'exclude',spoilers:'none',autoRefresh:false,endAction:'none',publish:false,requirements:[],fastLane:false,releaseTiming:false,timezone:'UTC',releaseHour:'00:00',artistImage:'',artistUrl:''}}
export function normalizeFeed(input){
 const p=input.platform,legacy=input.version!==2,d={...feedDefaults(p),...input};
 if(legacy){const x=feedDefaults(p);for(const k of ['provider','categories','keywords','roles','minScore','minAge','nsfw','spoilers','autoRefresh','endAction','publish','requirements','fastLane','releaseTiming','timezone','releaseHour','artistImage','artistUrl'])d[k]=x[k];d.speed=Number(input.interval)<=15?'fast':'slow';if(input.filter)d.keywords=[String(input.filter).slice(0,100)];d.version=1}
 else if(p!=='rss')d.interval=feedIntervals[p]?.[p==='artist'?(d.fastLane?'fast':'slow'):d.speed];
 return d;
}
export function youtubeIdentity(v){let input=String(v??'').trim();if(/^(?:www\.|m\.)?youtube\.com\//i.test(input))input='https://'+input;if(/^UC[\w-]{22}$/.test(input))return {id:input};if(/^@[\p{L}\p{N}_.-]{1,100}$/u.test(input))return {forHandle:input};try{const u=new URL(input);if(!['www.youtube.com','youtube.com','m.youtube.com'].includes(u.hostname)||u.protocol!=='https:'||u.username||u.password||u.port)return null;const a=decodeURIComponent(u.pathname).split('/').filter(Boolean);if(a[0]==='channel'&&/^UC[\w-]{22}$/.test(a[1]))return {id:a[1]};if(a[0]?.startsWith('@')&&/^@[\p{L}\p{N}_.-]{1,100}$/u.test(a[0]))return {forHandle:a[0]};if(a[0]==='user'&&/^[\w.-]{1,100}$/.test(a[1]))return {forUsername:a[1]};}catch{}return null}
export function redditIdentity(v){return String(v??'').trim().replace(/^https:\/\/(?:www\.)?reddit\.com\/r\//i,'').replace(/^\/?r\//i,'').replace(/\/$/,'').toLowerCase()}
export function twitchIdentity(v){return String(v??'').trim().replace(/^https:\/\/(?:www\.)?twitch\.tv\//i,'').replace(/\/$/,'').toLowerCase()}
export function feedMatch(d,e,now=Date.now()){
 if(d.platform==='youtube'&&(!e.category||(e.category==='unclassified'?d.categories.length!==3:!d.categories.includes(e.category))))return 'exclude';
 const words=d.keywords?.length?d.keywords:d.filter?[d.filter]:[];
 if(words.length&&!words.some(w=>(e.title+' '+(e.text??'')).toLowerCase().includes(w.toLowerCase())))return 'exclude';
 if(d.platform==='reddit'){
  if(e.nsfw===undefined)return 'exclude';
  if(d.nsfw==='exclude'&&e.nsfw||d.nsfw==='only'&&!e.nsfw||d.spoilers==='exclude'&&e.spoiler||d.spoilers==='only'&&!e.spoiler)return 'exclude';
  if(now-e.time<Math.max(d.minAge*60000,d.minScore>0?900000:0)||d.minScore>0&&e.score<d.minScore)return 'wait';
 }
 if(d.platform==='twitch'&&d.requirements.some(r=>r.type==='viewers'?e.viewers<Number(r.value):r.type==='category'?e.game?.toLowerCase()!==r.value.toLowerCase():r.type==='language'?e.language?.toLowerCase()!==r.value.toLowerCase():!e.title.toLowerCase().includes(r.value.toLowerCase())))return 'wait';
 return 'send';
}
export function releaseReady(d,e,now=Date.now()){
 if(!e.date)return true;
 if(!d.releaseTiming)return !e.time||e.time<=now;
 const f=new Intl.DateTimeFormat('en-CA',{timeZone:d.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),a=Object.fromEntries(f.formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 return a.year+'-'+a.month+'-'+a.day+'T'+a.hour+':'+a.minute>=e.date.slice(0,10)+'T'+d.releaseHour;
}
export const feedRoles=(roles,exists)=>[...new Set(roles??[])].filter(exists).slice(0,20);
