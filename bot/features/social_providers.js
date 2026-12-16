import {createHash} from 'node:crypto';
import {fetchProvider} from '../global_addons/safe_url.js';
import {providerRule} from '../global_addons/owner_controls.js';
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
const youtubeHosts=['www.googleapis.com','youtube.googleapis.com'];
const networkCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ENETUNREACH','EHOSTUNREACH','ETIMEDOUT','EPIPE','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','ERR_TLS_CERT_ALTNAME_INVALID']);
function networkCode(e){
 const causes=[e,e?.cause,...(Array.isArray(e?.cause?.errors)?e.cause.errors:[])];
 return causes.map(c=>c?.code).find(code=>networkCodes.has(code))??null;
}
function youtubeFailure(e){
 const reasons=(e.providerReasons??[]).map(x=>x.toLowerCase()).join(' ');
 const network=networkCode(e);
 const fail=(code,message,status,retryable=false)=>Object.assign(new AppError(message,status),{diagnosticCode:code,retryable});
 if(/quota|ratelimit|rate_limit|daily_limit|dailylimit/.test(reasons)||e.status===429)return fail('QUOTA_LIMIT','YouTube API quota or rate limit reached. Check Google Cloud Quotas and retry after reset.',429);
 if(/accessnotconfigured|service_disabled|api_disabled/.test(reasons))return fail('API_DISABLED','Enable YouTube Data API v3 in the Google Cloud project owning YOUTUBE_API_KEY.',503);
 if(/keyinvalid|api_key_invalid|keyexpired|api_key_expired/.test(reasons)||e.status===401)return fail('API_KEY_INVALID','YouTube API key is invalid or expired. Check YOUTUBE_API_KEY in FadeHost.',503);
 if(/referrer|ip_address|api_key_service_blocked|apikeyserviceblocked|iprefererblocked|api_key_blocked/.test(reasons))return fail('KEY_RESTRICTION','YouTube API key restrictions block this server. Check allowed APIs and server IP restrictions (not browser referrers).',503);
 if(e.status===403)return fail('ACCESS_DENIED','YouTube API access denied. Check API enablement, quota and application restrictions.',503);
 if(e.status===400)return fail('BAD_REQUEST','YouTube rejected the search. Check the handle or channel URL and API key.',400);
 if(e.message==='Provider disabled by bot owner')return fail('PROVIDER_DISABLED','YouTube API requests are disabled by Nexus owner provider settings.',503);
 if(Number.isInteger(e.status)&&e.status>=500)return fail('UPSTREAM_HTTP_'+e.status,'YouTube endpoint returned HTTP '+e.status+'.',502,true);
 if(network==='ENOTFOUND'||network==='EAI_AGAIN')return fail(network,'FadeHost could not resolve the Google API hostname (DNS).',502,true);
 if(network&&/CERT|TLS/.test(network))return fail(network,'FadeHost could not verify the Google API TLS certificate. Do not disable TLS verification.',502,true);
 if(e.name==='TimeoutError'||e.name==='AbortError'||network?.includes('TIMEOUT')||network==='ETIMEDOUT')return fail(network??'TIMEOUT','YouTube connection timed out from FadeHost.',504,true);
 if(network)return fail(network,'FadeHost could not connect to Google API: '+network+'.',502,true);
 if(e.name==='SyntaxError')return fail('INVALID_RESPONSE','YouTube returned an invalid response. Check FadeHost outbound access.',502,true);
 return fail('NETWORK_ERROR','Google API connection failed from FadeHost.',502,true);
}
const keyInfo=()=>({configured:!!youtubeKey(),standardFormat:/^AIza[A-Za-z0-9_-]{35}$/.test(youtubeKey()),hasOuterWhitespace:String(process.env.YOUTUBE_API_KEY??'')!==youtubeKey()});
let preferredHost=youtubeHosts[0],preferUntil=0;
async function youtube(path,params,{attempts=[]}={}){
 const key=youtubeKey();
 if(!key)throw Object.assign(new AppError('YOUTUBE_API_KEY is missing. Set it in the Nexus Main FadeHost environment, or use an exact UC channel ID.',503),{diagnosticCode:'MISSING_KEY',attempts});
 // Respect the pre-existing owner switch for Google API access; an alternate
 // endpoint must not bypass a disabled provider.
 if(providerRule(youtubeHosts[0]).enabled===false)throw Object.assign(youtubeFailure(Error('Provider disabled by bot owner')),{attempts});
 const order=preferUntil>Date.now()?[preferredHost,...youtubeHosts.filter(x=>x!==preferredHost)]:youtubeHosts;
 let last;
 for(const host of order){
   const start=Date.now();
   if(providerRule(host).enabled===false){attempts.push({host,code:'PROVIDER_DISABLED',ms:0});continue;}
   try{
     const data=await json(qs('https://'+host+'/youtube/v3/'+path,params),{headers:{'X-Goog-Api-Key':key},includeErrorReason:true,timeoutMs:4500,maxTimeoutMs:4500});
     if(!Array.isArray(data?.items))throw new SyntaxError('Invalid YouTube response');
     attempts.push({host,code:'OK',http:200,ms:Date.now()-start});
     preferredHost=host;preferUntil=Date.now()+300000;
     return data;
   }catch(raw){
     const error=youtubeFailure(raw);
     attempts.push({host,code:error.diagnosticCode,http:Number.isInteger(raw.status)?raw.status:null,ms:Date.now()-start});
     last=Object.assign(error,{attempts});
     // Valid Google client errors (credentials, quota, permissions, invalid
     // query) must not be retried on a second address.
     if(!error.retryable)throw last;
   }
 }
 throw last??Object.assign(youtubeFailure(Error('Provider disabled by bot owner')),{attempts});
}
export function youtubeSearchError(error){
 return {ok:false,items:[],error:error instanceof AppError?error.message:'YouTube search failed inside Nexus.',diagnostics:{
   ...keyInfo(),code:error.diagnosticCode??(error instanceof AppError?'INVALID_QUERY':'INTERNAL_ERROR'),
   attempts:Array.isArray(error.attempts)?error.attempts:[]
 }};
}
export async function youtubeDiagnostics(){
 const attempts=[],start=Date.now(),config=keyInfo();
 try{
   const data=await youtube('channels',{part:'snippet',forHandle:'GoogleDevelopers'},{attempts});
   return {...config,ok:true,code:'OK',message:'Google API is reachable and accepted the key.',attempts,results:data.items.length,ms:Date.now()-start};
 }catch(error){
   const failure=youtubeSearchError(error);
   return {...config,ok:false,code:failure.diagnostics.code,message:failure.error,attempts,ms:Date.now()-start};
 }
}
// A single process-wide read-only probe, shared and cached briefly. Return a
// running result immediately so a hosting reverse proxy cannot mask a slow probe.
let diagnosticRun=null;
export function youtubeDiagnosticSnapshot(){
 const hash=createHash('sha256').update(youtubeKey()).digest('hex'),now=Date.now();
 if(diagnosticRun?.hash===hash&&(diagnosticRun.state==='running'||now-diagnosticRun.finished<20000)){
   return diagnosticRun.state==='running'?{state:'running',...keyInfo()}:{state:'complete',...diagnosticRun.result};
 }
 const job={hash,state:'running',finished:0,result:null};diagnosticRun=job;
 void youtubeDiagnostics().then(result=>{job.result=result;job.state='complete';job.finished=Date.now();},()=>{job.result={...keyInfo(),ok:false,code:'INTERNAL_ERROR',message:'Nexus diagnostics failed.',attempts:[]};job.state='complete';job.finished=Date.now();});
 return {state:'running',...keyInfo()};
}
// Dashboard searches use a short-lived, bounded job result rather than holding
// an HTTP request open while an external endpoint times out.
const youtubeSearchJobs=new Map();
export function youtubeSearchSnapshot(query){
 const q=String(query).trim(),now=Date.now();
 const hash=createHash('sha256').update(youtubeKey()).update('\0'+q).digest('hex');
 const current=youtubeSearchJobs.get(hash);
 if(current&&(current.state==='running'||now-current.finished<20000)){
   return current.state==='running'?{state:'running'}:{state:'complete',...current.result};
 }
 for(const [key,job] of youtubeSearchJobs)if(job.state==='complete'&&now-job.finished>=20000)youtubeSearchJobs.delete(key);
 if([...youtubeSearchJobs.values()].filter(job=>job.state==='running').length>=16||youtubeSearchJobs.size>=200)
   return {state:'complete',ok:false,items:[],error:'YouTube search is busy. Wait a moment and retry.',diagnostics:{...keyInfo(),code:'SEARCH_BUSY',attempts:[]}};
 const job={state:'running',finished:0,result:null};youtubeSearchJobs.set(hash,job);
 void searchYouTube(q).then(items=>{job.result={ok:true,items};},error=>{job.result=youtubeSearchError(error);}).finally(()=>{job.state='complete';job.finished=Date.now();});
 return {state:'running'};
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
