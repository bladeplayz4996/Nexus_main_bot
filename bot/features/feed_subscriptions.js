import {q,getDatabase} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {fetchProvider} from '../global_addons/safe_url.js';
import {renderGuildMessage} from '../global_addons/template_service.js';
import {context} from '../global_addons/variable_parser.js';
import {validateTemplate} from '../global_addons/embed_renderer.js';
import {AppError} from '../global_addons/error_logger.js';
import {PermissionFlagsBits as P} from 'discord.js';
import {normalizeFeed,feedIntervals,platforms,artistProviders,feedMatch,releaseReady,feedRoles} from '../../shared/social_feed_settings.js';
import {providerEntries,youtubeMetadata,youtubeCategory} from './social_providers.js';
const xml=(s,k)=>s.match(new RegExp('<'+k+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+k+'>'))?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g,'').replaceAll('&amp;','&').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').trim()??'';
const allowedRSS=()=>new Set((process.env.RSS_ALLOWED_HOSTS??'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean));
const validHTTPS=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port}catch{return false}};
export function validateFeed(input,g){
 const d=normalizeFeed(input);
 if(!platforms.includes(d.platform))throw new AppError('Invalid platform');
 if(d.platform==='youtube'&&!/^UC[A-Za-z0-9_-]{22}$/.test(d.creator))throw new AppError('Choose a resolved YouTube channel');
 if(d.platform==='twitch'&&!/^[A-Za-z0-9_]{1,25}$/.test(d.creator))throw new AppError('Invalid Twitch login');
 if(d.platform==='reddit'&&!/^[A-Za-z0-9_]{2,21}$/.test(d.creator))throw new AppError('Invalid subreddit');
 if(d.platform==='artist'&&(!artistProviders.includes(d.provider)||!(d.provider==='spotify'?/^[A-Za-z0-9]{22}$/:d.provider==='soundcloud'?/^(?:soundcloud:users:)?\d{1,20}$/:/^\d{1,20}$/).test(d.creator)))throw new AppError('Select a valid artist ID from search results');
 if(d.platform==='rss'&&(!validHTTPS(d.creator)||!allowedRSS().has(new URL(d.creator).hostname)))throw new AppError('RSS host must be explicitly allowed by the application owner');
 if(!Number.isInteger(d.interval)||d.interval<(d.version===2?(d.platform==='youtube'?1:2):5)||d.interval>1440)throw new AppError('Invalid polling interval');
 if(d.version!==2){if(d.filter!==undefined&&typeof d.filter!=='string')throw new AppError('Invalid feed filter');return d;}
 const validSpeeds=d.platform==='youtube'?Object.keys(feedIntervals.youtube):['slow','fast'];
 if(typeof d.name!=='string'||!d.name.trim()||d.name.length>100||typeof d.enabled!=='boolean'||!validSpeeds.includes(d.speed))throw new AppError('Choose a source name, enabled state and feed speed');
 if(!Array.isArray(d.categories)||!d.categories.length||d.categories.some(x=>!['videos','shorts','live'].includes(x))||new Set(d.categories).size!==d.categories.length)throw new AppError('Select valid YouTube categories');
 if(d.platform==='youtube'&&d.categories.length<3&&!process.env.YOUTUBE_API_KEY?.trim())throw new AppError('YouTube API key is required for category filtering');
 if(!Array.isArray(d.keywords)||d.keywords.length>30||d.keywords.some(x=>typeof x!=='string'||!x.trim()||x.length>100)||!Array.isArray(d.roles)||d.roles.length>20||new Set(d.roles).size!==d.roles.length||d.roles.some(x=>typeof x!=='string'||!/^\d{17,22}$/.test(x)))throw new AppError('Invalid keywords or notification roles');
 if(!Number.isInteger(d.minAge)||d.minAge<0||d.minAge>10080||!Number.isInteger(d.minScore)||d.minScore<0||d.minScore>1000000||!['none','only','exclude'].includes(d.nsfw)||!['none','only','exclude'].includes(d.spoilers))throw new AppError('Invalid Reddit filters (post age maximum 7 days)');
 if(!['none','edit','delete'].includes(d.endAction)||!Array.isArray(d.requirements)||d.requirements.length>10||d.requirements.some(r=>!r||!['viewers','category','language','title'].includes(r.type)||typeof r.value!=='string'||!r.value.trim()||r.value.length>100||r.type==='viewers'&&(!/^\d{1,7}$/.test(r.value))))throw new AppError('Invalid Twitch requirements');
 if(['autoRefresh','publish','fastLane','releaseTiming'].some(k=>typeof d[k]!=='boolean')||!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.releaseHour))throw new AppError('Invalid response settings');
 try{new Intl.DateTimeFormat('en',{timeZone:d.timezone})}catch{throw new AppError('Invalid IANA time zone')}
 if([d.artistImage,d.artistUrl].some(v=>typeof v!=='string'||v.length>1000||v&&!validHTTPS(v)))throw new AppError('Invalid artist metadata');
 validateTemplate(d.message);
 if(g){const ch=g.channels.cache.get(d.channel);if(!ch||![0,5].includes(ch.type))throw new AppError('Select a server text or announcement channel');if(d.roles.some(id=>id===g.id||!g.roles.cache.has(id)))throw new AppError('Select roles from this server (not everyone)');if(d.nsfw==='only'&&d.platform==='reddit'&&!ch.nsfw)throw new AppError('NSFW-only feeds require an age-restricted channel');if(d.enabled&&ch.permissionsFor(g.members.me)&&!ch.permissionsFor(g.members.me).has(P.ViewChannel|P.SendMessages|P.EmbedLinks))throw new AppError('Nexus needs View Channel, Send Messages and Embed Links');}
 return d;
}
async function fetchEntries(d,{seen=null,baseline=false}={}){
 const api=await providerEntries(d);if(api!==null)return api;
 if(d.platform==='youtube'){
  const raw=await fetchProvider('https://www.youtube.com/feeds/videos.xml?channel_id='+d.creator);
  let rows=[...raw.matchAll(/<entry>[\s\S]*?<\/entry>/g)].map(([s])=>({id:xml(s,'yt:videoId'),title:xml(s,'title'),name:xml(s,'name')||xml(raw,'name')||d.name||d.creator,time:Date.parse(xml(s,'published'))||0})).filter(e=>/^[\w-]{11}$/.test(e.id));
  // Capture existing IDs without Google metadata: nothing is sent on the first poll.
  if(baseline)return rows;
  // Only unseen uploads need metadata; an idle channel uses no Data API calls.
  if(seen)rows=rows.filter(e=>!seen.has(e.id));
  let meta=null;
  if(rows.length)try{meta=await youtubeMetadata(rows.map(e=>e.id))}
  catch(error){if(d.categories.length!==3)throw error;/* All categories enabled: permit unclassified RSS uploads. */}
  return rows.map(e=>{const x=meta?.get(e.id),category=youtubeCategory(x)??(d.categories.length===3?'unclassified':null);return {...e,category,url:'https://www.youtube.com/watch?v='+e.id,image:'https://i.ytimg.com/vi/'+e.id+'/hqdefault.jpg',scheduled:x?.liveStreamingDetails?.scheduledStartTime??''}});
 }
 const raw=await fetchProvider(d.creator,{headers:{'User-Agent':'NexusDiscordBot/17.0 feed reader'}});
 return [...raw.matchAll(/<(item|entry)(?:\s[^>]*)?>[\s\S]*?<\/\1>/g)].slice(0,50).map(([s])=>{const link=xml(s,'link')||s.match(/<link[^>]+href=["']([^"']+)["']/)?.[1]||'';return {id:(xml(s,'guid')||xml(s,'id')||link).slice(0,500),title:xml(s,'title').slice(0,500),url:link,name:d.name||d.creator,time:Date.parse(xml(s,'pubDate')||xml(s,'published'))||0}}).filter(e=>e.id&&validHTTPS(e.url));
}
export async function fetchFeed(d){const rows=await fetchEntries(normalizeFeed(d));return rows.find(e=>d.platform!=='artist'||!e.time||e.time<=Date.now())??null}
function extra(d,e,roles,ended=false){return {platform:d.platform,'creator.name':e.name,'artist.name':e.name||d.name,'artist.url':d.artistUrl,'release.title':e.title,'release.url':e.url,'release.date':e.date,'release.image':e.image,title:e.title,url:e.url,'ping.roles':roles.map(id=>'<@&'+id+'>').join(' '),'channel.title':e.name,'channel.url':d.platform==='youtube'?'https://www.youtube.com/channel/'+d.creator:'https://www.twitch.tv/'+d.creator,'video.title':e.title,'video.url':e.url,'video.thumbnail':e.image,'video.category':e.category==='live'?(e.scheduled?'Live / scheduled':'Live'):e.category==='shorts'?'New Short':e.category==='unclassified'?'New upload':'New video','video.scheduled':e.scheduled,'stream.title':ended?'Stream ended · '+e.title:e.title,'stream.url':e.url,'stream.thumbnail':e.image,'stream.game.name':e.game||'—','stream.viewers':ended?0:e.viewers,'stream.language':e.language,'subreddit.name':e.name,'subreddit.url':'https://www.reddit.com/r/'+d.creator,'post.title':e.title,'post.url':e.url,'post.text':e.spoiler?'[Spoiler content omitted]':e.text||'Open the original post for more details.','post.score':e.score,'post.author':e.author,'post.image':e.image}}
async function payload(g,ch,d,e,ended=false){const roles=feedRoles(d.roles,id=>id!==g.id&&g.roles.cache.has(id)),m=await renderGuildMessage(d.message,context(g,null,ch,extra(d,e,roles,ended)));m.allowedMentions={parse:[],roles:ended?[]:roles,users:[],repliedUser:false};return m}
async function editStream(g,d,state,e,ended=false){if(!state.lastMessage||!state.messageChannel)return;const ch=await g.channels.fetch(state.messageChannel).catch(()=>null),msg=await ch?.messages?.fetch(state.lastMessage).catch(()=>null);if(!msg)return;if(ended&&d.endAction==='delete')return msg.delete();const p=await payload(g,ch,d,e,ended);p.allowedMentions={parse:[],users:[],roles:[]};if(ended){if(p.flags===32768)p.components.unshift({type:10,content:'**Stream ended**'});else p.content=('Stream ended · '+(p.content||e.name)).slice(0,2000)}await msg.edit(p)}
const busy=new Set();
export async function subscriptionTick(g){
 if(busy.has(g.id))return;busy.add(g.id);
 try{
 const master=await config(g.id,'subscriptions'),rows=(await q('record.list',[g.id,'feed_subscriptions'])).rows,col=getDatabase().collection('feed_subscription_status');
 for(const r of rows){
  const d=normalizeFeed(r.data);if(d.enabled===false||d.version!==2&&!master.enabled)continue;
  const key={guild_id:g.id,id:r.id},source=d.platform+':'+d.provider+':'+d.creator,state=await col.findOne(key);
  const same=!state?.source||state.source===source,previous=same?state:null,now=Date.now();
  const interval=d.platform==='twitch'&&d.autoRefresh&&previous?.liveId?Math.min(5,d.interval):d.interval;
  if(previous?.checkedAt&&now-+new Date(previous.checkedAt)<interval*60000)continue;
  // Anchor YouTube timing to request start, not completion, to avoid missing the next 1-minute check.
  const set=async(fields)=>col.updateOne(key,{$set:{...fields,source,checkedAt:d.platform==='youtube'?new Date(now):new Date()}},{upsert:true});
  try{
   validateFeed(d);
   const seen=new Set(previous?.seen??(previous?.cursor?[previous.cursor]:[]));
   const baseline=!previous?.initialized&&!previous?.cursor;
   const entries=await fetchEntries(d,{seen:previous?.initialized?seen:null,baseline});let status='Waiting';
   const rssFallback=d.platform==='youtube'&&entries.some(e=>e.category==='unclassified');
   const displayStatus=value=>value+(rssFallback?' · RSS (unclassified)':'');
   if(!previous?.initialized&&previous?.cursor){const index=entries.findIndex(e=>e.id===previous.cursor);for(const e of (index<0?entries:entries.slice(index)))seen.add(e.id)}
   if(baseline){for(const e of entries){if(d.platform!=='artist'||releaseReady(d,e,now))seen.add(e.id)}await set({initialized:true,seen:[...seen].slice(-250),status:displayStatus('Baseline captured'),error:'',liveId:d.platform==='twitch'?entries[0]?.id??null:null,lastMessage:null,messageChannel:null});continue}
   if(d.platform==='twitch'){
    const current=entries[0];
    if(!current&&previous?.liveId){if(d.endAction!=='none')await editStream(g,d,previous,{...previous.lastEntry,title:previous.lastEntry?.title||d.name,name:previous.lastEntry?.name||d.name,url:'https://www.twitch.tv/'+d.creator},true);await set({liveId:null,lastMessage:null,messageChannel:null,status:'Offline',error:''});continue}
    if(current&&previous?.liveId===current.id&&previous.lastMessage&&d.autoRefresh&&now-+(new Date(previous.lastEdited??0))>=300000){await editStream(g,d,previous,current);await set({lastEntry:current,lastEdited:new Date(),status:'Live · refreshed',error:''});continue}
   }
   for(const e of [...entries].reverse()){
    if(seen.has(e.id))continue;
    const match=feedMatch(d,e,now);if(match==='wait'||d.platform==='artist'&&!releaseReady(d,e,now))continue;
    if(match==='exclude'){seen.add(e.id);continue}
    const ch=await g.channels.fetch(d.channel);if(!ch?.isSendable())throw new AppError('Channel unavailable');
    if(d.platform==='reddit'&&e.nsfw&&!ch.nsfw){seen.add(e.id);status='NSFW blocked';continue}
    // Persist a claim before delivery to avoid duplicate pings if the transport result is ambiguous.
    const p=await payload(g,ch,d,e);seen.add(e.id);await set({initialized:true,seen:[...seen].slice(-250),cursor:e.id,status:'Sending'});
    const msg=await ch.send(p);
    if(d.platform==='twitch'&&d.publish&&ch.type===5)await msg.crosspost().catch(()=>{status='Sent · publish failed'});
    if(status!=='Sent · publish failed')status='Sent';
    await set({lastMessage:msg.id,messageChannel:ch.id,lastEntry:d.platform==='twitch'?e:null,lastEdited:new Date(),liveId:d.platform==='twitch'?e.id:null,status});
   }
   await set({initialized:true,seen:[...seen].slice(-250),status:displayStatus(status),error:''});
  }catch(e){await set({status:'Error',error:e instanceof AppError?e.message:'Provider or Discord delivery failed'});}
 }
 }finally{busy.delete(g.id)}
}
