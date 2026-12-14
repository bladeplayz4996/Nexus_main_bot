// NEXUS 16.3.0 standalone targeted /translate registration. No npm dependencies.
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
const key=c=>(c.type??1)+':'+c.name;
const snow=x=>/^\d{17,22}$/.test(x??'');
const editable=['name','description','options','default_member_permissions','name_localizations','description_localizations','nsfw','integration_types','contexts'];
const scopeBody=(body,guild)=>Object.fromEntries(Object.entries(body).filter(([k])=>editable.includes(k)&&(!guild||!['integration_types','contexts'].includes(k))));
const slash=c=>(c.type??1)===1;
export const embeddedCommands=[
  {
    "name": "translate",
    "description": "Translate text or manage your preferred translation language.",
    "options": [
      {
        "type": 1,
        "name": "now",
        "description": "Translate a word, phrase or message to a selected language.",
        "options": [
          {
            "type": 3,
            "name": "word",
            "description": "Word, phrase or message to translate",
            "required": true,
            "max_length": 2000
          },
          {
            "type": 3,
            "name": "language",
            "description": "Choose the target language",
            "required": true,
            "choices": [
              {
                "name": "English",
                "value": "en"
              },
              {
                "name": "Hindi",
                "value": "hi"
              },
              {
                "name": "Spanish",
                "value": "es"
              },
              {
                "name": "Arabic",
                "value": "ar"
              },
              {
                "name": "French",
                "value": "fr"
              },
              {
                "name": "Chinese (Simplified)",
                "value": "zh-CN"
              },
              {
                "name": "Japanese",
                "value": "ja"
              },
              {
                "name": "Korean",
                "value": "ko"
              },
              {
                "name": "German",
                "value": "de"
              },
              {
                "name": "Portuguese",
                "value": "pt"
              },
              {
                "name": "Russian",
                "value": "ru"
              },
              {
                "name": "Italian",
                "value": "it"
              },
              {
                "name": "Bengali",
                "value": "bn"
              },
              {
                "name": "Urdu",
                "value": "ur"
              },
              {
                "name": "Punjabi",
                "value": "pa"
              },
              {
                "name": "Tamil",
                "value": "ta"
              },
              {
                "name": "Telugu",
                "value": "te"
              },
              {
                "name": "Marathi",
                "value": "mr"
              },
              {
                "name": "Gujarati",
                "value": "gu"
              },
              {
                "name": "Turkish",
                "value": "tr"
              },
              {
                "name": "Indonesian",
                "value": "id"
              },
              {
                "name": "Dutch",
                "value": "nl"
              },
              {
                "name": "Vietnamese",
                "value": "vi"
              },
              {
                "name": "Thai",
                "value": "th"
              },
              {
                "name": "Ukrainian",
                "value": "uk"
              }
            ]
          }
        ]
      },
      {
        "type": 1,
        "name": "setting",
        "description": "Choose your preferred language for mention-reply translation.",
        "options": []
      }
    ],
    "type": 1,
    "default_member_permissions": null,
    "integration_types": [
      0
    ],
    "contexts": [
      0
    ]
  }
];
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
const norm=o=>({name:o.name,type:o.type,description:o.description,required:o.required??false,autocomplete:o.autocomplete??false,choices:(o.choices??[]).map(x=>({name:x.name,value:x.value})),options:(o.options??[]).map(norm),...Object.fromEntries(['min_value','max_value','min_length','max_length','channel_types'].filter(k=>o[k]!=null).map(k=>[k,o[k]]))});
const same=(a,b)=>a.description===b.description&&(a.default_member_permissions??null)===(b.default_member_permissions??null)&&isDeepStrictEqual((a.options??[]).map(norm),(b.options??[]).map(norm));

export function translationPlan(rows,manifest=embeddedCommands,guild=false){
 if(!Array.isArray(rows))throw Error('Invalid Discord registry response');
 const target=manifest.find(c=>c.name==='translate'&&(c.type??1)===1);
 if(!target)throw Error('Missing translate definition');
 const live=rows.find(c=>c.name==='translate'&&(c.type??1)===1);
 if(!live){
  if(rows.filter(slash).length>=100)throw Error('No free slash-command slot in this scope.');
  return [{method:'POST',body:{...scopeBody(target,guild),type:1},label:'Register /translate'}];
 }
 // Do not overwrite server-specific root permissions, install contexts or localization.
 const desired={...target,default_member_permissions:live.default_member_permissions??null};
 if(same(live,desired))return [];
 return [{method:'PATCH',id:live.id,body:{description:target.description,options:target.options},label:'Update /translate'}];
}
export async function runRegistration(api,{guild=false,apply=false,log=console.log}={}){
 const ops=translationPlan(await api('GET'),embeddedCommands,guild);
 if(!ops.length){log('/translate already matches. Nothing changed.');return ops;}
 for(const op of ops)log(op.method+' '+op.label);
 if(!apply){log('Preview only. Re-run with --apply to execute.');return ops;}
 for(const op of ops)await api(op.method,op.id,op.body);
 if(translationPlan(await api('GET'),embeddedCommands,guild).length)throw Error('Registry does not match; preview again.');
 log('/translate verified. No unrelated commands were changed.');return ops;
}
async function main(){
 const args=process.argv.slice(2);
 if(args.includes('--help')||args.includes('-h')){console.log('Usage: node register-translate.mjs [--global | --guild GUILD_ID] [--apply]\nRequires DISCORD_TOKEN and DISCORD_CLIENT_ID. Preview is read-only.');return;}
 let guild=null,apply=false,scope=false;
 for(let i=0;i<args.length;i++){
  const a=args[i];
  if(a==='--apply'){apply=true;continue;}
  if(a==='--global'&&!scope){scope=true;continue;}
  if(a==='--guild'&&!scope&&snow(args[i+1])){scope=true;guild=args[++i];continue;}
  throw Error('Invalid arguments. Use --global or --guild GUILD_ID, optionally --apply.');
 }
 const token=process.env.DISCORD_TOKEN?.trim(),app=process.env.DISCORD_CLIENT_ID?.trim();
 if(!token||!snow(app))throw Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID in your terminal or load your existing .env. No Discord request was sent.');
 const endpoint='https://discord.com/api/v10/applications/'+app+(guild?'/guilds/'+guild:'')+'/commands';
 const api=createDiscordApi({token,target:endpoint});
 console.log((guild?'Guild '+guild:'Global')+' · '+(apply?'APPLY':'PREVIEW'));
 await runRegistration(api,{guild:!!guild,apply});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
