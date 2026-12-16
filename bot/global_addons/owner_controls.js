// Owner-managed runtime overrides. All executable code and provider hosts remain code-owned.
import {jokeBanks,memeBanks,compliments,roasts} from '../features/fun_content_bank.js';
import {complaints} from '../features/complaint_bank.js';
import {triviaBank,riddleBank,wordBank,truthPrompts,darePrompts} from '../features/trivia_bank.js';
export const providerHosts=['api.some-random-api.com','api.artic.edu','images-api.nasa.gov','www.themealdb.com','dog.ceo','random.dog','api.thecatapi.com','icanhazdadjoke.com','randomfox.ca','api.inaturalist.org','www.youtube.com','www.googleapis.com','youtube.googleapis.com','accounts.spotify.com','api.spotify.com','secure.soundcloud.com','api.soundcloud.com','api.deezer.com','oauth.reddit.com','id.twitch.tv','api.twitch.tv','www.reddit.com','v2.jokeapi.dev','opentdb.com','meme-api.com','commons.wikimedia.org','nekos.best','api.jikan.moe','musicbrainz.org','api.tvmaze.com','itunes.apple.com','xkcd.com'];
const banks=Object.freeze({...Object.fromEntries(Object.entries(jokeBanks).map(([k,v])=>['jokes.'+k,v])),...Object.fromEntries(Object.entries(memeBanks).map(([k,v])=>['memes.'+k,v])),compliments,roasts,complaints,riddles:riddleBank,words:wordBank,trivia:triviaBank,truth:truthPrompts,dare:darePrompts});
let controls={};
export const applyOwnerControls=v=>{controls=v??{};};
export const libraryCatalog=()=>structuredClone(banks);
export const contentPool=(key,fallback)=>controls.contentBanks?.[key]??fallback;
export const providerRule=host=>controls.providers?.[host]??{};
export const variableDisabled=key=>controls.disabledVariables?.[key]===true;
export const deregisteredPath=path=>Object.keys(controls.deregistered??{}).some(k=>controls.deregistered[k]===true&&(path===k||path.startsWith(k+'.')));
export const ownerDescriptions=()=>({...controls.commandDescriptions,...controls.commandArgumentDescriptions});
export function availableCommandTree(commands,blocked=deregisteredPath){
 const visit=(opts,path)=>opts.flatMap(o=>{
  if(![1,2].includes(o.type))return [o];
  const p=path+'.'+o.name;if(blocked(p))return [];
  if(o.type===2){const children=visit(o.options??[],p);return children.length?[{...o,options:children}]:[];}
  return [o];
 });
 return commands.flatMap(c=>{if(blocked(c.name))return [];const options=visit(c.options??[],c.name);if(c.options?.some(o=>[1,2].includes(o.type))&&!options.length)return [];return [{...c,options,manifest:{...c.manifest,options}}];});
}
const clean=s=>typeof s==='string'&&s.trim().length>0&&s.length<=1000&&!/[\u0000-\u0008\u000b-\u001f]|@everyone|@here|<@/i.test(s);
export function validateContentBank(key,rows){
 if(!Object.hasOwn(banks,key)||!Array.isArray(rows)||!rows.length||rows.length>1500)throw Error('Invalid or empty content bank: '+key);
 for(const row of rows){
  if(key==='trivia'){if(!row||!clean(row.prompt)||!clean(row.category)||!clean(row.correct)||!Array.isArray(row.options)||row.options.length!==4||!row.options.every(clean)||new Set(row.options).size!==4||!row.options.includes(row.correct)||!clean(row.explanation))throw Error('Invalid trivia question');}
  else if(key.startsWith('memes.')||['riddles','words'].includes(key)){if(!Array.isArray(row)||row.length!==2||!row.every(clean))throw Error('Expected a pair of text values: '+key);}
  else if(!clean(row))throw Error('Invalid text in '+key);
 }
 return rows;
}
