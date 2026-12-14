import {fetchProvider} from '../global_addons/safe_url.js';
import {gifURL,interactions} from '../../shared/social_game_settings.js';
const cache=new Map(), pending=new Map();
export async function gifLibrary(action,query=''){
 if(query.trim()){const needle=query.trim().toLowerCase().slice(0,60),match=Object.keys(interactions).filter(k=>[k,interactions[k][1],interactions[k][2]].some(v=>v.toLowerCase().includes(needle)));if(match.length)return (await Promise.all(match.slice(0,4).map(k=>gifLibrary(k)))).flat().slice(0,40);return [];}
 if(!Object.hasOwn(interactions,action)||process.env.FUN_EXTERNAL_CONTENT==='false')return [];
 const endpoint=interactions[action][2],hit=cache.get(endpoint);if(hit&&hit.until>Date.now())return hit.rows;
 if(pending.has(endpoint))return pending.get(endpoint);
 const work=(async()=>{try{
 const data=JSON.parse(await fetchProvider('https://nekos.best/api/v2/'+endpoint+'?amount=15',{timeoutMs:4500}));
 const rows=(data.results??[]).map(r=>({url:gifURL(r.url),title:String(r.anime_name??interactions[action][1]).slice(0,100),provider:'nekos.best'})).filter(x=>x.url);
 cache.set(endpoint,{rows,until:Date.now()+60000});return rows;
 }catch{return []}finally{pending.delete(endpoint)}})();pending.set(endpoint,work);return work;
}
export function selectInteractionGif(custom,defaults,rng=Math.random){
 const pool=custom?.mode==='replace'?(custom.urls??[]).map(url=>({url,provider:'Server GIF'})):[...(custom?.urls??[]).map(url=>({url,provider:'Server GIF'})),...defaults];
 return pool.length?pool[Math.floor(rng()*pool.length)]:null;
}
