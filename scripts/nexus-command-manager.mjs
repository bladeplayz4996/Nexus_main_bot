// Termux / Node.js 22+. Preview by default; only explicit --apply writes.
// No database access, no bulk replacement, no bot login. Use the NEXUS bot token.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
const key=c=>(c.type??1)+':'+c.name;
const snow=x=>/^\d{17,22}$/.test(x??'');
const editable=['name','description','options','default_member_permissions','name_localizations','description_localizations','nsfw','integration_types','contexts'];
const scopeBody=(body,guild)=>Object.fromEntries(Object.entries(body).filter(([k])=>editable.includes(k)&&(!guild||!['integration_types','contexts'].includes(k))));
const slash=c=>(c.type??1)===1;
export function retirementPlan(rows){
 const ops=[];
 for(const c of rows)if(slash(c)&&['music','play'].includes(c.name))ops.push({method:'DELETE',id:c.id,label:'Remove /'+c.name});
 return ops;
}
const upgradeRetired=['credit','debit','lb','gamescore','privacy','verify','studio'];
const upgradeChanged=new Set(['reason','coin','leaderboard','add','game','complaint','meme','fun','lookup','tools','auto','trigger','announce','form','poll','server','manage','count','voice','suggest','backup','role','invite','emoji','sticker','social','bond']);
const normalizedOption=o=>({name:o.name,type:o.type,description:o.description,required:o.required??false,autocomplete:o.autocomplete??false,...Object.fromEntries(['min_value','max_value','min_length','max_length','channel_types'].filter(k=>o[k]!=null).map(k=>[k,o[k]])),choices:(o.choices??[]).map(x=>({name:x.name,value:x.value})),options:(o.options??[]).map(normalizedOption)});
const comparable=(x,guild)=>({name:x.name,description:x.description??'',default_member_permissions:x.default_member_permissions??null,options:(x.options??[]).map(normalizedOption),...(!guild?{integration_types:x.integration_types??[],contexts:x.contexts??[]}: {})});
export function upgradePlan(rows,manifest,guild=false){
 if(!Array.isArray(manifest)||manifest.filter(slash).length!==98||manifest.length!==100)throw Error('Invalid v15 upgrade manifest.');
 const desired=manifest.filter(slash).filter(c=>upgradeChanged.has(c.name));
 if(desired.length!==upgradeChanged.size)throw Error('Upgrade manifest missing commands.');
 const ops=rows.filter(c=>slash(c)&&upgradeRetired.includes(c.name)).map(c=>({method:'DELETE',id:c.id,label:'Retire /'+c.name}));
 for(const c of desired){
  const live=rows.find(x=>key(x)===key(c)),body=scopeBody(c,guild);
  if(!live)ops.push({method:'POST',body:{...body,type:1},label:'Register /'+c.name});
  else if(!isDeepStrictEqual(comparable(live,guild),comparable(c,guild)))ops.push({method:'PATCH',id:live.id,body,label:'Edit /'+c.name});
 }
 if(rows.filter(slash).length-ops.filter(x=>x.method==='DELETE').length+ops.filter(x=>x.method==='POST').length>100)throw Error('Target would exceed Discord slash-command capacity; inspect unrelated commands first.');
 return ops;
}
export function operationPlan(rows,action,arg,{guild=false,type=1}={}){
 if(action==='retire-music')return retirementPlan(rows);
 if(action==='upgrade-v15')return upgradePlan(rows,arg,guild);
 if(action==='list')return [];
 if(action==='remove'){
  const c=rows.find(x=>key(x)===type+':'+arg);
  return c?[{method:'DELETE',id:c.id,label:'Remove '+key(c)}]:[];
 }
 if(!['register','edit'].includes(action)||!arg||typeof arg!=='object'||Array.isArray(arg))throw Error('Expected a command definition JSON object.');
 const body=scopeBody(arg,guild); const kind=arg.type??1;
 if(![1,2,3].includes(kind)||typeof body.name!=='string'||!body.name.trim()||body.name.length>32||kind===1&&(!/^[\p{L}\p{N}_-]+$/u.test(body.name)||body.name!==body.name.toLowerCase()||typeof body.description!=='string'||!body.description.trim()||body.description.length>100))throw Error('Invalid command definition.');
 const live=rows.find(c=>key(c)===key(arg));
 if(action==='register'){
  if(live)throw Error('Command already exists. Use edit; register never upserts an existing command.');
  return [{method:'POST',body:{...(!guild?{integration_types:[0],contexts:[0]}:{}),...body,type:kind},label:'Register '+key(arg)}];
 }
 if(!live)throw Error('Command does not exist. Use register.');
 return [{method:'PATCH',id:live.id,body,label:'Edit '+key(arg)}];
}
export async function runManager(api,action,arg,{apply=false,guild=false,type=1,log=console.log}={}){
 const rows=await api('GET');
 if(action==='list'){rows.forEach(c=>log(key(c)+' '+c.id));return []}
 const ops=operationPlan(rows,action,arg,{guild,type});
 if(!apply){for(const op of ops)log(op.method+' '+op.label);log('Preview only. Re-run with --apply to execute.');return ops}
 log(ops.length+' pending operation(s). Already completed changes are skipped.');
 let completed=0;
 for(const op of ops){
  log('['+(completed+1)+'/'+ops.length+'] '+op.method+' '+op.label);
  try{await api(op.method,op.id,op.body);}catch(e){
   throw Error(op.label+': '+e.message+' ('+completed+'/'+ops.length+' completed this run; re-run to resume after any indicated wait).');
  }
  completed++;log('OK '+op.label);
 }
 const fresh=await api('GET');
 if(action==='upgrade-v15'&&upgradePlan(fresh,arg,guild).length)throw Error('Upgrade not fully verified; preview remaining operations.');
 if(action==='retire-music'&&retirementPlan(fresh).length)throw Error('Retirement not verified.');
 if(action==='remove'&&operationPlan(fresh,action,arg,{guild,type}).length)throw Error('Removal not verified.');
 if(['register','edit'].includes(action)&&!fresh.some(c=>key(c)===key(arg)))throw Error('Command not found after write.');
 log('Targeted operations completed; registry re-read.');return ops;
}
// Follow Discord's actual rate-limit timing, never retry ambiguous writes.
const secondsMs=value=>{
 if(value==null||String(value).trim()==='')return null;
 const n=Number(value);return Number.isFinite(n)&&n>=0?n*1000:null;
};
export function createDiscordApi({target,token,fetchImpl=globalThis.fetch,sleep=delay,now=Date.now,log=console.log,minIntervalMs=1200,maxWaitMs=120000,maxRetries=5}){
 let nextAt=0;
 const wait=async()=>{
  const ms=Math.max(0,Math.ceil(nextAt-now()));
  if(ms>maxWaitMs)throw Error('Discord cooldown is '+Math.ceil(ms/1000)+' seconds; wait until '+new Date(nextAt).toISOString()+' and then resume. No further request sent');
  if(ms>0)await sleep(ms);
 };
 return async(method,id,body)=>{
  if(id&&!snow(id))throw Error('Invalid command ID.');
  for(let retry=0;;retry++){
   await wait();
   let r;
   try{r=await fetchImpl(target+(id?'/'+id:''),{method,headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)})}
   catch{throw Error('Discord connection failed or timed out; inspect registry before retrying. No automatic retry of an uncertain write.')}
   nextAt=now()+minIntervalMs;
   const resetAfter=secondsMs(r.headers.get('X-RateLimit-Reset-After'));
   if(r.headers.get('X-RateLimit-Remaining')==='0'&&resetAfter!==null)nextAt=Math.max(nextAt,now()+Math.ceil(resetAfter)+500);
   if(r.status===429){
    let payload=null;try{payload=await r.json()}catch{}
    const header=secondsMs(r.headers.get('Retry-After'));
    const dateHeader=header===null&&r.headers.get('Retry-After')?Date.parse(r.headers.get('Retry-After'))-now():NaN;
    const times=[header,secondsMs(payload?.retry_after),resetAfter,Number.isFinite(dateHeader)&&dateHeader>=0?dateHeader:null].filter(x=>x!==null);
    if(!times.length)throw Error('Discord HTTP 429 without retry timing; stopped safely. Do not repeatedly retry; check Discord status or wait before resuming.');
    nextAt=Math.max(nextAt,now()+Math.ceil(Math.max(...times))+500);
    const ms=Math.max(0,nextAt-now()),scope=payload?.global||r.headers.get('X-RateLimit-Global')==='true'?'global':r.headers.get('X-RateLimit-Scope')??'route';
    if(ms>maxWaitMs||retry>=maxRetries)throw Error('Discord HTTP 429 ('+scope+'); retry after '+Math.ceil(ms/1000)+' seconds, at '+new Date(nextAt).toISOString()+'. Remaining operations paused safely');
    log('Rate limited ('+scope+'). Waiting '+Math.ceil(ms/1000)+'s before retry '+(retry+1)+'/'+maxRetries+'…');
    continue;
   }
   if(!r.ok){
    let payload=null;try{payload=await r.json()}catch{}
    const code=Number.isInteger(payload?.code)?' (Discord code '+payload.code+')':'';
    throw Error('Discord HTTP '+r.status+code+'; stopped without automatic retry.');
   }
   if(r.status===204)return null;
   try{return await r.json()}catch{throw Error('Discord returned unreadable success data; inspect registry before resuming.')}
  }
 };
}
async function main(){
 const [action,...args]=process.argv.slice(2);
 const operand=['register','edit','remove'].includes(action)?args.shift():undefined;
 if(!['list','retire-music','upgrade-v15','register','edit','remove'].includes(action)){
  console.log('Usage: node --env-file-if-exists=.env scripts/nexus-command-manager.mjs retire-music|upgrade-v15|list [--global|--guild ID] [--apply]\n  register|edit command-name|definition.json [--global|--guild ID] [--apply]\n  remove command-name [--type 1|2|3] [--global|--guild ID] [--apply]');return
 }
 const flag=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
 const token=process.env.DISCORD_TOKEN?.trim(), app=process.env.DISCORD_CLIENT_ID?.trim();
 const guild=args.includes('--global')?null:flag('--guild')??process.env.DISCORD_TEST_GUILD?.trim()??null;
 const type=Number(flag('--type')??1);
 if(args.includes('--global')&&args.includes('--guild')||args.includes('--guild')&&!snow(flag('--guild'))||!token||!snow(app)||guild&&!snow(guild)||![1,2,3].includes(type))throw Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID; choose one valid target scope.');
 const target='https://discord.com/api/v10/applications/'+app+(guild?'/guilds/'+guild:'')+'/commands';
 console.log('Application '+app+' · '+(guild?'guild '+guild:'global')+' · '+(args.includes('--apply')?'APPLY':'PREVIEW'));
 let arg=operand;
 if(action==='upgrade-v15')arg=JSON.parse(await readFile(new URL('./command-manifest.json',import.meta.url),'utf8'));
 if(['register','edit'].includes(action)){
  if(!operand||operand.startsWith('--'))throw Error('Supply a command name or JSON definition file.');
  if(operand.endsWith('.json'))arg=JSON.parse(await readFile(operand,'utf8'));
  else{
   const manifest=JSON.parse(await readFile(new URL('./command-manifest.json',import.meta.url),'utf8'));
   arg=manifest.find(c=>key(c)===type+':'+operand);
   if(!arg)throw Error('Command is not in the bundled manifest. Supply its definition JSON file.');
  }
 }
 if(action==='remove'&&(!arg||arg.startsWith('--')))throw Error('Supply the exact command name.');
 const api=createDiscordApi({target,token});
 await runManager(api,action,arg,{apply:args.includes('--apply'),guild:!!guild,type});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e instanceof SyntaxError?'Invalid command JSON.':e.message);process.exitCode=1});
