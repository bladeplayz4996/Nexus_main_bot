const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().trim();
const tokens=s=>normalize(s).match(/[\p{L}\p{N}]+/gu)??[];
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function matchesWords(text,strict=[],wildcard=[]){
 const value=normalize(text);
 return strict.some(w=>w.trim()&&new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(normalize(w))+'(?=$|[^\\p{L}\\p{N}])','u').test(value))||
 wildcard.some(w=>{const parts=normalize(w).split('*').filter(Boolean);if(!parts.length)return false;let from=0;for(const part of parts){const i=value.indexOf(part,from);if(i<0)return false;from=i+part.length;}return true});
}
export function similarity(a,b){
 a=normalize(a).slice(0,2000);b=normalize(b).slice(0,2000);if(a===b)return a.length?1:0;if(a.length<2||b.length<2)return 0;
 const pairs=new Map();for(let i=0;i<a.length-1;i++){const x=a.slice(i,i+2);pairs.set(x,(pairs.get(x)??0)+1)}let same=0;
 for(let i=0;i<b.length-1;i++){const x=b.slice(i,i+2),n=pairs.get(x)??0;if(n){same++;pairs.set(x,n-1)}}return 2*same/(a.length+b.length-2);
}
export function extractLinks(text){
 const out=[];for(const raw of String(text).match(/(?:https?:\/\/|www\.|discord\.gg\/|discord(?:app)?\.com\/invite\/)[^\s<>"'\x60]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|gg|io|xyz|ru|app|dev|site)(?:\/[^\s<>"'\x60]*)?/gi)??[]){
  try{const u=new URL(/^https?:\/\//i.test(raw)?raw.replace(/[.,!?;:)]+$/,''):'https://'+raw.replace(/[.,!?;:)]+$/,''));if(['https:','http:'].includes(u.protocol)&&!out.some(x=>x.href===u.href))out.push(u);}catch{}
  if(out.length>=30)break;
 }return out;
}
export function hostMatches(host,domains){host=host.toLowerCase().replace(/\.$/,'');if(domains instanceof Set){for(let p=host;p.includes('.');p=p.slice(p.indexOf('.')+1))if(domains.has(p))return true;return false}return domains.some(x=>{const d=x.toLowerCase().replace(/\.$/,'');return host===d||host.endsWith('.'+d)})}
export function allowlisted(c,group,m){
 const key='allow'+group;
 return c[key+'Members'].includes(m.author.id)||c[key+'Roles'].some(id=>m.member?.roles?.cache?.has(id))||c[key+'Channels'].includes(m.channelId)||[m.channel?.parentId,m.channel?.parent?.parentId].some(id=>c[key+'Categories'].includes(id))||!!m.webhookId&&c[key+'Webhooks'].includes(m.webhookId);
}
// Small, independently maintained starting vocabulary; custom strict/wildcard entries extend it.
export const wordPresets={profane:['fuck','shit','bitch','asshole','motherfucker','bastard'],vulgar:['dickhead','cunt','pussy','whore','slut'],racist:['nigger','nigga','chink','kike','spic','raghead','coon']};
const count=(s,re)=>(s.match(re)??[]).length;
export function detectFactors(m,c,history,signals={},now=Date.now()){
 const text=String(m.content??''), hits=[], links=signals.links??extractLinks(text);
 const add=(id,n=1,actionId=id,extra={})=>{if(c[id+'Enabled']&&n>0&&c[id+'Heat']>0)hits.push({kind:id,weight:Math.min(10000,c[id+'Heat']*n),action:c[actionId+'Action'],duration:c[actionId+'Duration'],...extra})};
 if(c.antiSpam&&!allowlisted(c,'spam',m)){
  add('regular');add('similar',history.some(x=>similarity(x.text,text)>=c.similarRatio&&text.trim())?1:0);
  add('emoji',count(text,/<a?:\w+:\d+>|\p{Extended_Pictographic}/gu));add('newline',count(text,/\n/g));
  add('zalgo',count(text,/\p{M}{3,}/gu));
  if(c.charactersEnabled){add('characters',count(text,/\p{Ll}/gu));const upper=count(text,/\p{Lu}/gu);if(upper&&c.charactersUpperHeat>0)hits.push({kind:'uppercase',weight:Math.min(10000,upper*c.charactersUpperHeat),action:c.charactersAction,duration:c.charactersDuration,cap:true})}
  add('suspicion',m.member&&(now-m.author.createdTimestamp<7*86400000||!m.author.avatar)?1:0);
  add('inactive',signals.inactive?1:0);
  if(c.attachmentEnabled){const attachments=[...(m.attachments?.values?.()??[])];const images=attachments.filter(a=>a.contentType?.startsWith('image/')||/\.(png|jpe?g|gif|webp|avif)$/i.test(a.name??'')).length;
   add('embed',m.embeds?.length??0,'attachment');add('image',images,'attachment');add('file',attachments.length-images,'attachment');add('link',links.length,'attachment');add('sticker',m.stickers?.size??0,'attachment');
  }
 }
 if(c.antiSpam&&c.mentionEnabled){
  let pings=0;
  if(!allowlisted(c,'mentions',m)){const users=m.mentions?.users?.size??0,roles=m.mentions?.roles?.size??0;add('userMention',users,'mention');add('roleMention',roles,'mention');pings+=(c.userMentionEnabled?users:0)+(c.roleMentionEnabled?roles:0)}
  if(!allowlisted(c,'everyone',m)&&m.mentions?.everyone){add('everyone',1,'mention');if(c.everyoneEnabled)pings++}
  if(c.mentionCap>0&&pings&&(signals.hourPings??0)+pings>c.mentionCap)hits.push({kind:'mentionCap',weight:c.threshold,action:c.mentionAction,duration:c.mentionDuration,cap:true});
  signals.pings=pings;
 }
 if(!allowlisted(c,'invite',m)&&signals.externalInvite)add('invite');
 if(!allowlisted(c,'spam',m)){
  if(((c.maliciousEnabled&&signals.malicious)||(c.maliciousScam&&signals.scam))&&c.maliciousHeat>0)hits.push({kind:'malicious',weight:c.maliciousHeat,action:c.maliciousAction,duration:c.maliciousDuration});
  add('nsfw',signals.nsfw?1:0);
  add('domain',(c.domainLibraryEnabled&&signals.libraryDomain&&!(c.maliciousEnabled&&signals.malicious||c.nsfwEnabled&&signals.nsfw))||links.some(u=>hostMatches(u.hostname,c.domainList))?1:0);
  const strict=[...c.strictWords];
  // When called without runtime library signals (legacy callers), retain the opt-in starter vocabulary.
  if(signals.libraryWord===undefined&&c.wordLibraryEnabled!==false){strict.push(...(c.wordProfane?wordPresets.profane:[]),...(c.wordVulgar?wordPresets.vulgar:[]),...(c.wordRacist?wordPresets.racist:[]))}
  add('word',c.wordLibraryEnabled!==false&&signals.libraryWord||matchesWords(text,strict,c.wildcardWords)?1:0);
 }
 return hits;
}
export function chooseAction(hits){
 const score={report:0,warn:1,delete:2,timeout:3};
 return hits.reduce((best,x)=>!best||(score[x.action]??0)>(score[best.action]??0)||x.action===best.action&&x.weight>best.weight?x:best,null);
}
