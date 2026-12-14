// NEXUS V6 targeted registration update. No dependencies, no bot start, no database.
import {pathToFileURL} from 'node:url';
const lbManifest={"name":"lb","description":"View server XP leaderboards and owner-only level adjustment.","options":[{"type":1,"name":"overall","description":"See who is at the top of the all-time XP leaderboard.","options":[]},{"type":1,"name":"weekly","description":"See who's earned the most XP this UTC week.","options":[]},{"type":1,"name":"monthly","description":"See who's earned the most XP this UTC month.","options":[]},{"type":1,"name":"add-level","description":"Server owner only: add member levels","options":[{"type":6,"name":"user","description":"Who do you mean?","required":true},{"type":4,"name":"amount","description":"How many?","required":true,"min_value":1,"max_value":100}]}],"dm_permission":false};
const flattened={"count-status":{"type":1,"name":"count-status","description":"See how far the server has counted.","options":[]},"count-reset":{"type":1,"name":"count-reset","description":"Reset the server's counting progress.","options":[]},"voice-name":{"type":1,"name":"voice-name","description":"Rename the temporary room you own.","options":[{"type":3,"name":"name","description":"Room name","required":true,"max_length":2000}]},"voice-limit":{"type":1,"name":"voice-limit","description":"Choose how many people can join your room.","options":[{"type":4,"name":"limit","description":"Limit.","required":true,"min_value":0,"max_value":99}]},"voice-lock":{"type":1,"name":"voice-lock","description":"Lock your temporary voice room.","options":[]},"voice-unlock":{"type":1,"name":"voice-unlock","description":"Unlock your temporary voice room.","options":[]},"voice-transfer":{"type":1,"name":"voice-transfer","description":"Hand your voice room over to someone else.","options":[{"type":6,"name":"user","description":"Who do you mean?","required":true}]}};
const names=new Set(Object.keys(flattened));
const lbNames=new Set(lbManifest.options.map(o=>o.name));
const plain=o=>{const x={...o};delete x.id;delete x.version;return x};
const byName=(rows,name)=>rows.find(c=>c.name===name&&c.type===1);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function planChanges(rows){
 const ops=[];
 const server=byName(rows,'server');
 if(!server)throw Error('Existing /server not found. No changes made. Finish registration or check the application ID.');
 const so=server.options??[], community=so.find(o=>o.name==='community');
 if(community&&community.type!==2)throw Error('Unexpected /server community shape; no changes made.');
 const next=so.filter(o=>!['auction','community'].includes(o.name));
 for(const [name,def] of Object.entries(flattened)){
  if(next.some(o=>o.name===name))continue;
  const old=community?.options?.find(o=>o.name===name&&o.type===1);
  next.push(plain(old??def));
 }
 if(next.length>25)throw Error('Merged /server exceeds the 25-subcommand limit; no changes made.');
 if(!same(so,next))ops.push({method:'PATCH',id:server.id,label:'/server: remove auction/community group; retain and flatten counting/voice',body:{options:next}});
 const old=byName(rows,'rankings'), current=byName(rows,'lb');
 if(old&&current)throw Error('Both /rankings and /lb exist. Resolve the collision manually; nothing changed.');
 const root=current??old;
 const previous=root?.options??[];
 if(previous.some(o=>!lbNames.has(o.name)&&!['profile','prestige'].includes(o.name)))throw Error('Unexpected ranking subcommand; no changes made.');
 const options=lbManifest.options.map(def=>plain(previous.find(o=>o.name===def.name&&o.type===1)??def));
 if(root){
  if(root.name!=='lb'||!same(previous,options))ops.push({method:'PATCH',id:root.id,label:'/rankings → /lb: overall/weekly/monthly/add-level only',body:{name:'lb',description:lbManifest.description,options}});
 }else{
  if(rows.filter(c=>c.type===1).length>=100)throw Error('All 100 slash slots are occupied; refusing to delete a command to make room.');
  ops.push({method:'POST',label:'Create only /lb',body:{...lbManifest,type:1,integration_types:[0],contexts:[0]}});
 }
 const leaderboard=byName(rows,'leaderboard');
 if(leaderboard)ops.push({method:'DELETE',id:leaderboard.id,label:'Remove only old /leaderboard (after /lb verified)'});
 return ops;
}
export async function runRepair(api,apply=false,print=console.log){
 const rows=await api('GET');
 const ops=planChanges(rows);
 if(!ops.length){print('Already updated. No changes needed.');return ops;}
 for(const op of ops)print(op.method+' '+op.label);
 if(!apply){print('Read-only preview. Run with --apply after deployment to perform only these changes.');return ops;}
 for(const op of ops){
  if(op.method==='DELETE'){
   const current=await api('GET'),lb=byName(current,'lb');
   if(!lb||!lbManifest.options.every(x=>lb.options?.some(o=>o.name===x.name&&o.type===1)))throw Error('New /lb not verified; old /leaderboard was NOT deleted.');
  }
  await api(op.method,op.id,op.body);
  print('Done: '+op.label);
 }
 const after=await api('GET');
 const remaining=planChanges(after);
 if(remaining.length)throw Error('Changes incomplete; run --check to see remaining work.');
 print('Complete. Other command roots and context menus were not written or removed.');
 return ops;
}
async function main(){
 const token=process.env.DISCORD_TOKEN, id=process.env.DISCORD_CLIENT_ID;
 if(!token||!/^\d{17,22}$/.test(id??''))throw Error('Set and export DISCORD_TOKEN and DISCORD_CLIENT_ID locally.');
 const guild=process.env.DISCORD_TEST_GUILD?.trim();
 if(guild&&!/^\d{17,22}$/.test(guild))throw Error('Invalid test guild ID');
 const route='https://discord.com/api/v10/applications/'+id+(guild?'/guilds/'+guild:'')+'/commands';
 const api=async(method,commandId,body)=>{
  if(guild&&body){body={...body};delete body.integration_types;delete body.contexts;delete body.dm_permission;}
  const r=await fetch(route+(commandId?'/'+commandId:''),{method,headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const d=await r.json().catch(()=>null);
  if(!r.ok)throw Error(r.status===429?'Discord rate limited. Wait '+(d?.retry_after??r.headers.get('retry-after')??'until reset')+' seconds, then run --check. No automatic retry.':'Discord HTTP '+r.status+' (code '+(d?.code??'unknown')+'). Run --check before retrying.');
  return d;
 };
 await runRepair(api,process.argv.includes('--apply'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
