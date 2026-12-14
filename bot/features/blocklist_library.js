import {getDatabase,sqlTx} from '../global_addons/db.js';
import {AppError} from '../global_addons/error_logger.js';
import {seedEntries,categories,emptyLibrary,applyLibraryEdit,normalizeEntry,compileWordIndex,matchWordIndex,domainCandidates} from '../../shared/blocklist_library.js';
import {sourceSpecs,feedSet,feedGeneration,statusFor,primeFeeds} from './blocklist_feeds.js';
export const blocklistStorageKey='nexus-blocklist-library-v1';
const key=blocklistStorageKey;
let cached=null,until=0,pending=null,indexCache=null;
async function state(){
 if(cached&&until>Date.now())return cached;
 if(!pending)pending=getDatabase().collection('global_settings').findOne({_id:key}).then(row=>{if(!cached||cached.revision<=(row?.revision??0))cached={revision:row?.revision??0,value:row?.value??emptyLibrary()};until=Date.now()+10000;return cached}).finally(()=>{pending=null});
 return pending;
}
export async function blocklistSnapshot(){return structuredClone((await state()).value)}
export async function editBlocklist(actor,body){
 if(!Number.isInteger(body?.revision)||body.revision<0)throw new AppError('Invalid revision');
 let row;
 try{row=await sqlTx(async db=>{const col=db.collection('global_settings'),old=await col.findOne({_id:key});if((old?.revision??0)!==body.revision)throw new AppError('Library changed; refresh first',409);const value=applyLibraryEdit(old?.value??emptyLibrary(),body);if(Buffer.byteLength(JSON.stringify(value))>2_000_000)throw Error('Library storage limit reached');const next={value,revision:body.revision+1,actor,updatedAt:new Date()};await col.updateOne({_id:key},{$set:next},{upsert:true});return next;})}catch(e){if(e instanceof AppError)throw e;throw new AppError(e.message)}
 cached=row;until=Date.now()+10000;indexCache=null;return {revision:row.revision};
}
// Global owner additions take precedence; deletions always override any source.
function* entries(kind,row,{deleted=false}={}){
 const removed=new Set(row.value.deleted[kind]),seen=new Set();
 for(const e of [...row.value.added[kind],...seedEntries[kind]]){if(seen.has(e.value))continue;seen.add(e.value);if(!removed.has(e.value))yield e;else if(deleted)yield {...e,deleted:true}}
 for(const spec of sourceSpecs.filter(s=>s.kind===kind)){for(const value of feedSet(spec)){if(seen.has(value))continue;seen.add(value);const e={value,category:spec.category,source:spec.name};if(!removed.has(value))yield e;else if(deleted)yield {...e,deleted:true}}}
 if(deleted)for(const value of removed)if(!seen.has(value))yield {value,category:'custom',source:'Removed entry',deleted:true};
}
export async function listBlocklist(query,{owner=false}={}){
 const kind=query.kind==='domain'?'domain':'word',category=String(query.category??''),search=String(query.q??'').normalize('NFKC').trim().toLowerCase().slice(0,120),page=Math.max(0,Math.min(50000,Math.floor(Number(query.page)||0))),limit=60;
 const row=await state(),items=[];let total=0;const counts={};
 for(const e of entries(kind,row,{deleted:owner})){if(query.deleted==='true'&&owner?!e.deleted:e.deleted)continue;counts[e.category]=(counts[e.category]??0)+1;if(category&&e.category!==category||search&&!e.value.includes(search))continue;if(total>=page*limit&&items.length<limit)items.push(e);total++}
 return {items,total,page,limit,counts,revision:row.revision,sources:statusFor(kind),bundled:seedEntries[kind].length};
}
export function activeWordCategories(c){const set=new Set(c.wordLibraryCategories??[]);for(const [cat,field] of [['profanity','wordProfane'],['sexual','wordVulgar'],['hate','wordRacist']])if(c[field])set.add(cat);else set.delete(cat);return set}
function index(row){const k=row.revision+':'+feedGeneration();if(indexCache?.key===k)return indexCache.index;const built=compileWordIndex(entries('word',row));indexCache={key:row.revision+':'+feedGeneration(),index:built};return built}
let cachedDomain=null;
function domainIndex(row){if(cachedDomain?.revision===row.revision)return cachedDomain;return cachedDomain={revision:row.revision,globalDeleted:new Set(row.value.deleted.domain),additions:new Map([...seedEntries.domain,...row.value.added.domain].map(e=>[e.value,e.category]))}}
export async function moderationLibrary(c,text){
 const row=await state(),wordCats=activeWordCategories(c),domainCats=new Set(c.domainLibraryCategories??[]),wordExcluded=new Set(c.wordLibraryExcluded),domainExcluded=new Set(c.domainLibraryExcluded);
 if(c.wordLibraryEnabled&&c.wordEnabled&&wordCats.has('multilingual'))primeFeeds('word',new Set(['multilingual']));
 const word=c.wordLibraryEnabled&&c.wordEnabled?!!matchWordIndex(index(row),text,wordCats,wordExcluded):false;
 const {globalDeleted,additions}=domainIndex(row);
 const match=(host,allowed)=>{
  for(const value of domainCandidates(host)){
   if(globalDeleted.has(value)||domainExcluded.has(value))continue;
   if(additions.has(value)){if(allowed.has(additions.get(value)))return true;continue;}
   for(const spec of sourceSpecs)if(spec.kind==='domain'&&allowed.has(spec.category)&&feedSet(spec).has(value))return true;
  }return false
 };
 return {word,matchDomain:host=>c.domainLibraryEnabled&&match(host,domainCats),matchMalicious:host=>match(host,new Set(['phishing','threat'])),matchNsfw:host=>match(host,new Set(['adult']))};
}
