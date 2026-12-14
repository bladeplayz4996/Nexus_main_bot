// NEXUS v15.0.0 standalone targeted registration hotfix.
// Node.js 22+; no npm dependencies, no manifest or command-manager file required.
// Preview by default; --apply updates only /interect, /colour and /game.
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
    "name": "game",
    "description": "Grab a friend or play a puzzle on your own.",
    "options": [
      {
        "type": 1,
        "name": "tictactoe",
        "description": "Challenge a friend to three in a row.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": true
          }
        ]
      },
      {
        "type": 1,
        "name": "rps",
        "description": "Rock, paper or scissors? Make your move.",
        "options": [
          {
            "type": 3,
            "name": "choice",
            "description": "Optional direct choice",
            "required": false,
            "choices": [
              {
                "name": "rock",
                "value": "rock"
              },
              {
                "name": "paper",
                "value": "paper"
              },
              {
                "name": "scissors",
                "value": "scissors"
              }
            ]
          },
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "connect4",
        "description": "Challenge a friend to connect four.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": true
          }
        ]
      },
      {
        "type": 1,
        "name": "puzzle",
        "description": "Give your brain a solo puzzle to solve.",
        "options": [
          {
            "type": 3,
            "name": "game",
            "description": "Select a puzzle",
            "required": true,
            "choices": [
              {
                "name": "scramble",
                "value": "scramble"
              },
              {
                "name": "number",
                "value": "number"
              },
              {
                "name": "math",
                "value": "math"
              },
              {
                "name": "higher-lower",
                "value": "higher-lower"
              },
              {
                "name": "memory",
                "value": "memory"
              },
              {
                "name": "typing",
                "value": "typing"
              },
              {
                "name": "daily",
                "value": "daily"
              }
            ]
          }
        ]
      },
      {
        "type": 1,
        "name": "guess",
        "description": "Identify an anime character from a blurred image.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "album",
        "description": "Identify an album from its title clue or cover when available.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "wordle",
        "description": "Find the daily five-letter character name.",
        "options": []
      },
      {
        "type": 1,
        "name": "onepiece-quiz",
        "description": "Test your knowledge of the series.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "bombparty",
        "description": "Find a valid word containing the displayed syllable.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "spellrace",
        "description": "Type the displayed word before your opponent.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "hangman",
        "description": "Reveal a hidden word before running out of attempts.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "minesweeper",
        "description": "Reveal safe tiles and avoid hidden mines.",
        "options": []
      },
      {
        "type": 1,
        "name": "bingo",
        "description": "Complete a line on a randomly generated number board.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "elimination",
        "description": "A fictional random elimination round with no weapons or stakes.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": true
          }
        ]
      },
      {
        "type": 1,
        "name": "score",
        "description": "View game scores and rankings",
        "options": [
          {
            "type": 3,
            "name": "game",
            "description": "Select a game leaderboard",
            "required": true,
            "choices": [
              {
                "name": "hangman",
                "value": "hangman"
              },
              {
                "name": "scramble",
                "value": "scramble"
              },
              {
                "name": "number",
                "value": "number"
              },
              {
                "name": "math",
                "value": "math"
              },
              {
                "name": "trivia",
                "value": "trivia"
              },
              {
                "name": "higher-lower",
                "value": "higher-lower"
              },
              {
                "name": "memory",
                "value": "memory"
              },
              {
                "name": "typing",
                "value": "typing"
              },
              {
                "name": "daily",
                "value": "daily"
              },
              {
                "name": "wordguess",
                "value": "wordguess"
              },
              {
                "name": "riddle",
                "value": "riddle"
              },
              {
                "name": "2048",
                "value": "2048"
              },
              {
                "name": "snake",
                "value": "snake"
              },
              {
                "name": "battleship",
                "value": "battleship"
              },
              {
                "name": "reaction",
                "value": "reaction"
              },
              {
                "name": "rps",
                "value": "rps"
              }
            ]
          }
        ]
      }
    ],
    "type": 1,
    "integration_types": [
      0
    ],
    "contexts": [
      0
    ]
  },
  {
    "name": "colour",
    "description": "Play with colors, palettes and server color roles.",
    "options": [
      {
        "type": 1,
        "name": "show",
        "description": "Discover a random color and its values.",
        "options": []
      },
      {
        "type": 1,
        "name": "palette",
        "description": "Find a little color inspiration.",
        "options": []
      },
      {
        "type": 2,
        "name": "role",
        "description": "Pick an available server color role.",
        "options": [
          {
            "type": 1,
            "name": "pick",
            "description": "Choose an available color role",
            "options": [
              {
                "type": 3,
                "name": "color",
                "description": "Color name or hexadecimal code",
                "required": false,
                "max_length": 40
              }
            ]
          },
          {
            "type": 1,
            "name": "list",
            "description": "List available color roles",
            "options": []
          },
          {
            "type": 1,
            "name": "remove",
            "description": "Remove your Nexus color role",
            "options": []
          }
        ]
      },
      {
        "type": 1,
        "name": "attack",
        "description": "Think fast! Identify the color on screen.",
        "options": []
      }
    ],
    "type": 1,
    "integration_types": [
      0
    ],
    "contexts": [
      0
    ]
  },
  {
    "name": "interect",
    "description": "Share a social reaction with a friend who opted in.",
    "options": [
      {
        "type": 1,
        "name": "kiss",
        "description": "Send a playful kiss reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "hug",
        "description": "Give a friend a virtual hug.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "pat",
        "description": "Share a playful pat reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "cuddle",
        "description": "Share a playful cuddle reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "handholding",
        "description": "Share a playful handholding reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "highfive",
        "description": "Share a playful highfive reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "slap",
        "description": "Send a playful fictional slap reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "punch",
        "description": "Send a playful fictional punch reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "bite",
        "description": "Share a playful bite reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "poke",
        "description": "Share a playful poke reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "tickle",
        "description": "Share a playful tickle reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "bang",
        "description": "Share a fictional action reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "blush",
        "description": "Show a blushing reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "cry",
        "description": "Share a dramatic crying reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "smile",
        "description": "Share a playful smile reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "smug",
        "description": "Share a playful smug reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "pout",
        "description": "Share a playful pout reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "stare",
        "description": "Give a friend a dramatic stare.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "dance",
        "description": "Bust out a virtual dance.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "dab",
        "description": "Share a playful dab reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "baka",
        "description": "Call a friend a baka, playfully.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "greet",
        "description": "Say hello with a reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "wasted",
        "description": "Share a dramatic wasted reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "insult",
        "description": "Share a lighthearted insult reaction.",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      },
      {
        "type": 1,
        "name": "wink",
        "description": "Share a playful wink reaction",
        "options": [
          {
            "type": 6,
            "name": "user",
            "description": "Who do you mean?",
            "required": false
          }
        ]
      }
    ],
    "type": 1,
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
const names=['interect','colour','game'];
const norm=o=>({name:o.name,type:o.type,description:o.description,required:o.required??false,autocomplete:o.autocomplete??false,choices:(o.choices??[]).map(x=>({name:x.name,value:x.value})),options:(o.options??[]).map(norm),...Object.fromEntries(['min_value','max_value','min_length','max_length','channel_types'].filter(k=>o[k]!=null).map(k=>[k,o[k]]))});
const same=(a,b)=>a.description===b.description&&(a.default_member_permissions??null)===(b.default_member_permissions??null)&&isDeepStrictEqual((a.options??[]).map(norm),(b.options??[]).map(norm));
export function socialGamePlan(rows,manifest=embeddedCommands,guild=false){
 if(!Array.isArray(rows))throw Error('Invalid Discord command registry response.');
 const ops=[];
 for(const name of names){const target=manifest.find(x=>x.name===name&&(x.type??1)===1);if(!target)throw Error('Missing /'+name+' definition.');const live=rows.find(x=>x.name===name&&(x.type??1)===1);
 const body=scopeBody(target,guild);
 if(!live)ops.push({method:'POST',body:{...(!guild?{integration_types:[0],contexts:[0]}:{}),...body,type:1},label:'Register /'+name});
 else if(!same(live,target))ops.push({method:'PATCH',id:live.id,body,label:'Edit /'+name});
 }
 if(rows.filter(x=>(x.type??1)===1).length+ops.filter(x=>x.method==='POST').length>100)throw Error('The target scope has insufficient slash-command slots.');
 return ops;
}
export async function runRegistration(api,{guild=false,apply=false,log=console.log}={}){
 const ops=socialGamePlan(await api('GET'),embeddedCommands,guild);
 if(!ops.length){log('All three definitions already match. Nothing to change.');return ops;}
 for(const op of ops)log(op.method+' '+op.label);
 if(!apply){log('Preview only. No commands changed. Re-run with --apply to execute.');return ops;}
 for(let i=0;i<ops.length;i++){
  const op=ops[i];
  try{await api(op.method,op.id,op.body);log('OK '+op.label);}
  catch(e){throw Error(op.label+': '+e.message+' ('+i+'/'+ops.length+' completed this run; resume with preview).');}
 }
 if(socialGamePlan(await api('GET'),embeddedCommands,guild).length)throw Error('Some definitions still differ. Preview and retry.');
 log('All three definitions verified. No unrelated commands were changed.');
 return ops;
}
async function main(){
 const args=process.argv.slice(2);
 if(args.includes('--help')||args.includes('-h')){console.log('Usage: node register-social-games.mjs [--global | --guild GUILD_ID] [--apply]\nRequires DISCORD_TOKEN and DISCORD_CLIENT_ID. Preview is read-only.');return;}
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
