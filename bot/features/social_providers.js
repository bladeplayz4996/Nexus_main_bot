import {createHash} from 'node:crypto';
import {fetchProvider} from '../global_addons/safe_url.js';
import {AppError} from '../global_addons/error_logger.js';
import {youtubeIdentity,redditIdentity,twitchIdentity} from '../../shared/social_feed_settings.js';
const json=async(url,opts)=>JSON.parse(await fetchProvider(url,opts));
const qs=(url,params)=>url+'?'+new URLSearchParams(params);
const clean=(v,n=500)=>String(v??'').slice(0,n);
const url=(v)=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.href:''}catch{return ''}};
const epoch=v=>Date.parse(v)||0;
const entries=(x)=>Array.isArray(x)?x:x?.collection??x?.data??[];
const tokenCache=new Map(),pending=new Map();
const credentials=(p)=>{let id=process.env[p+'_CLIENT_ID'],secret=process.env[p+'_CLIENT_SECRET'];if(!id||!secret)throw new AppError(p+' API credentials are not configured');return {id,secret}};
async function token(p){const old=tokenCache.get(p);if(old&&old.expires>Date.now())return old.value;if(pending.has(p))return pending.get(p);const work=(async()=>{const {id,secret}=credentials(p),hosts={TWITCH:'https://id.twitch.tv/oauth2/token',SPOTIFY:'https://accounts.spotify.com/api/token',SOUNDCLOUD:'https://secure.soundcloud.com/oauth/token',REDDIT:'https://www.reddit.com/api/v1/access_token'},headers={'Content-Type':'application/x-www-form-urlencoded'},body=new URLSearchParams({grant_type:'client_credentials'});if(p==='TWITCH'){body.set('client_id',id);body.set('client_secret',secret)}else headers.Authorization='Basic '+Buffer.from(id+':'+secret).toString('base64');if(p==='REDDIT')headers['User-Agent']=process.env.REDDIT_USER_AGENT||'NexusDiscordBot/17.0';if(p==='SOUNDCLOUD'&&old?.refresh){body.set('grant_type','refresh_token');body.set('refresh_token',old.refresh)}const r=await json(hosts[p],{method:'POST',headers,body});if(!r.access_token)throw new AppError(p+' authentication failed');tokenCache.set(p,{value:r.access_token,refresh:r.refresh_token,expires:Date.now()+Math.max(10,(r.expires_in??3600)-60)*1000});return r.access_token})().finally(()=>pending.delete(p));pending.set(p,work);return work}
async function twitch(path,params){return json(qs('https://api.twitch.tv/helix/'+path,params),{headers:{'Client-ID':credentials('TWITCH').id,Authorization:'Bearer '+await token('TWITCH')}})}
async function spotify(path,params={}){return json(qs('https://api.spotify.com/v1/'+path,params),{headers:{Authorization:'Bearer '+await token('SPOTIFY')}})}
async function soundcloud(path,params={}){return json(qs('https://api.soundcloud.com/'+path,params),{headers:{Authorization:'OAuth '+await token('SOUNDCLOUD'),Accept:'application/json'}})}
async function reddit(path,params={}){return json(qs('https://oauth.reddit.com/'+path,params),{headers:{Authorization:'Bearer '+await token('REDDIT'),'User-Agent':process.env.REDDIT_USER_AGENT||'NexusDiscordBot/17.0'}})}
const youtubeKey=()=>String(process.env.YOUTUBE_API_KEY??'').trim();
const youtubeCache=new Map(),youtubePending=new Map();
function youtubeFailure(e){
 const reasons=(e.providerReasons??[]).map(x=>x.toLowerCase()).join(' ');
 if(/quota|ratelimit|rate_limit|daily_limit|dailylimit/.test(reasons)||e.status===429)return new AppError('YouTube API quota or rate limit reached. Check Google Cloud Quotas and retry after reset.',429);
 if(/accessnotconfigured|service_disabled|api_disabled/.test(reasons))return new AppError('Enable YouTube Data API v3 in the Google Cloud project owning YOUTUBE_API_KEY.',503);
 if(/keyinvalid|api_key_invalid|keyexpired|api_key_expired/.test(reasons)||e.status===401)return new AppError('YouTube API key is invalid or expired. Check YOUTUBE_API_KEY in FadeHost.',503);
 if(/referrer|ip_address|api_key_service_blocked|apikeyserviceblocked|iprefererblocked|api_key_blocked/.test(reasons))return new AppError('YouTube API key restrictions block this server. Check allowed APIs and server IP restrictions (not browser referrers).',503);
 if(e.status===403)return new AppError('YouTube API access denied. Check the key, API enablement, quota and application restrictions.',503);
 if(e.status===400)return new AppError('YouTube rejected the search. Check the handle or channel URL and API key.',400);
 if(e.message==='Provider disabled by bot owner')return new AppError('YouTube API requests are disabled by Nexus owner provider settings.',503);
 if(e.name==='SyntaxError')return new AppError('YouTube returned an invalid response. Check FadeHost outbound access to www.googleapis.com.',502);
 if(e.name==='TimeoutError'||e.name==='AbortError')return new AppError('YouTube request timed out. Check FadeHost outbound network access and retry.',504);
 return new AppError('YouTube API unavailable. Check FadeHost access to www.googleapis.com and retry.',502);
}
async function youtube(path,params){
 const key=youtubeKey();if(!key)throw new AppError('YOUTUBE_API_KEY is missing. Set it in the Nexus Main FadeHost environment, or search with an exact UC channel ID.',503);
 try{const data=await json(qs('https://www.googleapis.com/youtube/v3/'+path,params),{headers:{'X-Goog-Api-Key':key},includeErrorReason:true});
 if(!Array.isArray(data?.items)){const e=new SyntaxError('Invalid YouTube response');throw e;}return data;
 }catch(e){throw youtubeFailure(e)}
}
async function searchYouTube(query){
 const identity=youtubeIdentity(query);
 if(!identity&&(/^@|https?:|^www\.|^youtube\.com\//i.test(query)))throw new AppError('Enter a valid YouTube @handle or channel URL');
 if(!youtubeKey()&&identity?.id)return [{id:identity.id,name:identity.id,url:'https://www.youtube.com/channel/'+identity.id,unverified:true}];
 const key=createHash('sha256').update(youtubeKey()).update('\0'+query).digest('hex'),now=Date.now();
 const cached=youtubeCache.get(key);if(cached&&cached.expires>now)return cached.items;
 if(youtubePending.has(key))return youtubePending.get(key);
 const request=(async()=>{
   const r=identity?await youtube('channels',{part:'snippet',...identity}):await youtube('search',{part:'snippet',type:'channel',q:query,maxResults:10});
   const items=r.items.map(x=>({id:typeof x.id==='string'?x.id:x.id?.channelId??x.snippet?.channelId,name:clean(x.snippet?.title,100),image:url(x.snippet?.thumbnails?.default?.url)}))
     .filter(x=>typeof x.id==='string'&&/^UC[\w-]{22}$/.test(x.id)).map(x=>({...x,name:x.name||x.id,url:'https://www.youtube.com/channel/'+x.id}));
   youtubeCache.set(key,{items,expires:Date.now()+300000});if(youtubeCache.size>200)youtubeCache.delete(youtubeCache.keys().next().value);
   return items;
 })().finally(()=>youtubePending.delete(key));
 youtubePending.set(key,request);return request;
}
export async function searchSocial(p,provider,query){const q=clean(query,100).trim();if(!q)return [];
 if(p==='youtube')return searchYouTube(q);
 if(p==='twitch'){const r=await twitch('search/channels',{query:twitchIdentity(q),first:10});return (r.data??[]).map(x=>({id:x.broadcaster_login,name:clean(x.display_name,100),image:url(x.thumbnail_url),url:'https://www.twitch.tv/'+x.broadcaster_login}))}
 if(p==='reddit'){const r=await reddit('subreddits/search',{q:redditIdentity(q),limit:10,include_over_18:'on'});return (r.data?.children??[]).map(({data:x})=>({id:x.display_name.toLowerCase(),name:'r/'+x.display_name,nsfw:!!x.over18,url:'https://www.reddit.com/r/'+x.display_name}))}
 if(p!=='artist')throw new AppError('Unknown search provider');
 if(provider==='spotify'){const r=await spotify('search',{q,type:'artist',limit:10});return (r.artists?.items??[]).map(x=>({id:x.id,name:clean(x.name,100),image:url(x.images?.[0]?.url),url:url(x.external_urls?.spotify)}))}
 if(provider==='apple'){const r=await json(qs('https://itunes.apple.com/search',{term:q,entity:'musicArtist',limit:10,country:process.env.ARTIST_MARKET||'US'}));return (r.results??[]).filter(x=>x.artistId).map(x=>({id:String(x.artistId),name:clean(x.artistName,100),url:url(x.artistLinkUrl)}))}
 if(provider==='soundcloud'){const r=await soundcloud('users',{q,limit:10,linked_partitioning:true});return entries(r).map(x=>({id:String(x.urn??x.id),name:clean(x.username,100),image:url(x.avatar_url),url:url(x.permalink_url)}))}
 if(provider==='deezer'){const r=await json(qs('https://api.deezer.com/search/artist',{q,limit:10}));if(r.error)throw new AppError('Deezer catalog unavailable');return entries(r).map(x=>({id:String(x.id),name:clean(x.name,100),image:url(x.picture_medium),url:url(x.link)}))}
 throw new AppError('Unknown artist provider');
}
function release(x){return {id:String(x.id),title:clean(x.title),name:clean(x.name,100),url:url(x.url),image:url(x.image),date:clean(x.date,30),time:epoch(x.date)}}
export async function providerEntries(d){
 if(d.platform==='twitch'){const r=await twitch('streams',{user_login:d.creator});const x=r.data?.[0];return x?[{id:x.id,title:clean(x.title),name:clean(x.user_name,100),url:'https://www.twitch.tv/'+d.creator,image:url(x.thumbnail_url?.replace('{width}','640').replace('{height}','360')),game:clean(x.game_name),viewers:x.viewer_count??0,language:x.language,time:epoch(x.started_at)}]:[]}
 if(d.platform==='reddit'){const r=await reddit('r/'+d.creator+'/new',{limit:50,raw_json:1});return (r.data?.children??[]).map(({data:x})=>({id:x.name,title:clean(x.title),name:'r/'+d.creator,url:'https://www.reddit.com'+x.permalink,text:clean(x.selftext,3000),image:!x.over_18&&!x.spoiler?url(x.preview?.images?.[0]?.source?.url):'',nsfw:typeof x.over_18==='boolean'?x.over_18:undefined,spoiler:!!x.spoiler,score:x.score??0,time:x.created_utc*1000,author:clean(x.author,100)}))}
 if(d.platform==='artist'){
  let rows=[];
  if(d.provider==='spotify'){const r=await spotify('artists/'+encodeURIComponent(d.creator)+'/albums',{include_groups:'album,single',market:process.env.ARTIST_MARKET||'US',limit:10});rows=(r.items??[]).map(x=>release({id:x.id,title:x.name,name:d.name,url:x.external_urls?.spotify,image:x.images?.[0]?.url,date:x.release_date}))}
  else if(d.provider==='apple'){const r=await json(qs('https://itunes.apple.com/lookup',{id:d.creator,entity:'album',limit:50,country:process.env.ARTIST_MARKET||'US'}));rows=(r.results??[]).filter(x=>x.wrapperType==='collection'&&String(x.artistId)===d.creator).map(x=>release({id:x.collectionId,title:x.collectionName,name:x.artistName,url:x.collectionViewUrl,image:x.artworkUrl100,date:x.releaseDate}))}
  else if(d.provider==='soundcloud'){const r=await soundcloud('users/'+encodeURIComponent(d.creator)+'/tracks',{limit:50,linked_partitioning:true});rows=entries(r).map(x=>release({id:x.urn??x.id,title:x.title,name:d.name,url:x.permalink_url,image:x.artwork_url,date:x.release_date||x.created_at}))}
  else if(d.provider==='deezer'){const r=await json(qs('https://api.deezer.com/artist/'+d.creator+'/albums',{limit:50}));if(r.error)throw new AppError('Deezer catalog unavailable');rows=entries(r).map(x=>release({id:x.id,title:x.title,name:d.name,url:x.link,image:x.cover_medium,date:x.release_date}))}
  return rows.filter(x=>x.id&&x.url).sort((a,b)=>b.time-a.time);
 }
 return null;
}
export async function youtubeMetadata(ids){if(!youtubeKey())return null;const r=await youtube('videos',{part:'snippet,contentDetails,liveStreamingDetails',id:ids.join(',')});return new Map((r.items??[]).map(x=>[x.id,x]))}
export function youtubeCategory(x){if(!x)return null;const s=x.snippet??{},l=x.liveStreamingDetails;if(l||['live','upcoming'].includes(s.liveBroadcastContent))return 'live';const duration=x.contentDetails?.duration??'',m=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration),seconds=m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):Infinity;return seconds<=180&&/#shorts\b/i.test([s.title,s.description,...(s.tags??[])].join(' '))?'shorts':'videos'}
