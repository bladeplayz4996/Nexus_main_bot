import {mkdir,readFile,stat,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {normalizeEntry} from '../../shared/blocklist_library.js';
const raw='https://raw.githubusercontent.com/';
export const sourceSpecs=[
 {id:'phishing',kind:'domain',category:'phishing',name:'Phishing.Database',url:raw+'Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt'},
 {id:'threat',kind:'domain',category:'threat',name:'HaGeZi Threat Intelligence (Mini)',url:raw+'hagezi/dns-blocklists/main/wildcard/tif.mini-onlydomains.txt'},
 {id:'adult',kind:'domain',category:'adult',name:'StevenBlack adult-only',url:raw+'StevenBlack/hosts/master/alternates/porn-only/hosts'},
 {id:'gambling',kind:'domain',category:'gambling',name:'StevenBlack gambling-only',url:raw+'StevenBlack/hosts/master/alternates/gambling-only/hosts'},
 ...['en','hi','ar','es','fr','de','it','pt','ru','tr','nl','pl','sv','zh','ja','ko','cs','da','eo','fil','fi','fr-CA-u-sd-caqc','hu','kab','tlh','no','fa','th'].map(lang=>({id:'words-'+lang,kind:'word',category:'multilingual',name:'LDNOOBW · '+lang,url:raw+'LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/'+lang}))
];
const cache=new Map(),inflight=new Set(),queue=[];let generation=0,active=0;
export const feedGeneration=()=>generation;
export function parseSource(spec,text){const result=new Set();for(const line of text.split(/\r?\n/)){const clean=(spec.kind==='domain'?line.split('#')[0]:line).trim();if(!clean||clean.startsWith('#'))continue;const raw=spec.kind==='domain'?clean.split(/\s+/).at(-1):clean;const v=normalizeEntry(spec.kind,raw);if(v)result.add(v);if(result.size>750000)throw Error('Source exceeds entry cap')}return result}
async function download(spec){
 const response=await fetch(spec.url,{redirect:'error',signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('HTTP '+response.status);
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,body='';
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>20_000_000)throw Error('Source exceeds size cap');body+=decoder.decode(value,{stream:true})}body+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
 const set=parseSource(spec,body);if(!set.size)throw Error('Empty source');return set;
}
const cacheDirectory=()=>process.env.NEXUS_BLOCKLIST_CACHE_DIR||'data/runtime/blocklist-cache';
async function runSource(spec,row){
 const path=join(cacheDirectory(),spec.id+'.txt');
 if(!row.updatedAt){try{const info=await stat(path);if(info.isFile()&&info.size<=20_000_000){const stored=parseSource(spec,await readFile(path,'utf8'));if(stored.size){row.set=stored;row.updatedAt=info.mtimeMs;generation++;if(Date.now()-info.mtimeMs<6*3600000){row.next=info.mtimeMs+6*3600000;return}}}}catch{}}
 const set=await download(spec);row.set=set;row.updatedAt=Date.now();row.next=Date.now()+6*3600000;row.error='';generation++;
 try{await mkdir(cacheDirectory(),{recursive:true});const tmp=path+'.'+process.pid+'.tmp';await writeFile(tmp,[...set].join('\n'),{mode:0o600});await rename(tmp,path)}catch{/* disk cache is optional */}
}
function pump(){
 while(active<4&&queue.length){const spec=queue.shift(),row=cache.get(spec.id);active++;void runSource(spec,row).catch(e=>{row.error=e.message}).finally(()=>{inflight.delete(spec.id);active--;pump()})}
}
export function feedSet(spec){const row=cache.get(spec.id)??{set:new Set(),next:0};
 if(!cache.has(spec.id))cache.set(spec.id,row);
 if(row.next<Date.now()&&!inflight.has(spec.id)){inflight.add(spec.id);row.next=Date.now()+3600000;queue.push(spec);pump()}
 return row.set;
}
export function statusFor(kind){return sourceSpecs.filter(s=>s.kind===kind).map(s=>({id:s.id,category:s.category,name:s.name,count:cache.get(s.id)?.set.size??0,updatedAt:cache.get(s.id)?.updatedAt??null,loading:inflight.has(s.id),error:cache.get(s.id)?.error??''}))}
export function primeFeeds(kind,categories){for(const spec of sourceSpecs)if(spec.kind===kind&&(!categories||categories.has(spec.category)))feedSet(spec)}
