import {hostMatches} from '../../shared/automod_detection.js';
import {sourceSpecs,feedSet,statusFor} from './blocklist_feeds.js';
const spec=id=>sourceSpecs.find(s=>s.id===id);
export function domainFeed(key){return feedSet(spec(key==='malicious'?'phishing':'adult'))}
export function intelStatus(){const rows=statusFor('domain');const toObject=x=>({domains:x?.count??0,updatedAt:x?.updatedAt??null,error:x?.error??''});return {malicious:toObject(rows.find(x=>x.id==='phishing')),nsfw:toObject(rows.find(x=>x.id==='adult'))}}
const shorten=new Set(['bit.ly','tinyurl.com','t.co','is.gd','cutt.ly','ow.ly']);
const resolved=new Map();let active=0;
export async function shortDestination(u){
 if(!shorten.has(u.hostname)||u.username||u.password||u.port||!/^\/[\w-]{1,120}$/.test(u.pathname)||u.search||u.hash)return null;
 const key=u.hostname+u.pathname,prior=resolved.get(key);if(prior&&prior.until>Date.now())return prior.url;
 if(active>=4)return null;active++;
 try{const r=await fetch('https://'+key,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(2000)});const loc=r.headers.get('location');if(!loc||r.status<300||r.status>=400)return null;const dest=new URL(loc,'https://'+key);if(!['http:','https:'].includes(dest.protocol))return null;if(resolved.size>=1000)resolved.delete(resolved.keys().next().value);resolved.set(key,{url:dest,until:Date.now()+3600000});return dest}catch{return null}finally{active--}
}
export async function inspectLinks(links,c,library){
 const malicious=c.maliciousEnabled&&!library?domainFeed('malicious'):new Set(),nsfw=c.nsfwEnabled&&!library?domainFeed('nsfw'):new Set();
 const checked=c.nsfwEnabled&&c.nsfwShortener?[...links,...(await Promise.all(links.slice(0,3).map(shortDestination))).filter(Boolean)]:links;
 return {malicious:c.maliciousEnabled&&links.some(u=>library?library.matchMalicious(u.hostname):hostMatches(u.hostname,malicious)),nsfw:c.nsfwEnabled&&checked.some(u=>library?library.matchNsfw(u.hostname):hostMatches(u.hostname,nsfw)),libraryDomain:!!library&&checked.some(u=>library.matchDomain(u.hostname)),scam:links.some(u=>{const h=u.hostname.toLowerCase();return !hostMatches(h,['discord.com','discord.gg','discordapp.com','steamcommunity.com','steampowered.com'])&&/(?:discord|d[i1]sc[o0]rd|n[i1]tr[o0]|steam).*(?:gift|free|claim|reward|nitro|login)|(?:free|gift|claim).*(?:nitro|steam|discord)/i.test(h)})};
}
