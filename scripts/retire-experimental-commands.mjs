// Explicit operator migration. Read-only unless --apply. No unrelated registrations are touched.
import {pathToFileURL} from 'node:url';
export function retirementPlan(rows){
 const tag=rows.find(c=>(c.type??1)===1&&c.name==='tag');
 const trigger=rows.find(c=>(c.type??1)===1&&c.name==='trigger');
 const ops=[];
 if(trigger?.options?.some(o=>o.name==='custom')){
  const options=trigger.options.filter(o=>o.name!=='custom');
  if(!options.length)throw Error('Unexpected /trigger definition; refusing to remove its only option.');
  ops.push({method:'PATCH',id:trigger.id,body:{options},label:'Remove /trigger custom; retain other trigger subcommands'});
 }
 if(tag)ops.push({method:'DELETE',id:tag.id,label:'Remove retired /tag root'});
 return ops;
}
export async function retire(api,apply=false,log=console.log){
 const ops=retirementPlan(await api('GET'));
 ops.forEach(o=>log(o.method+' '+o.label));
 if(!apply){log('Read-only preview. Use --apply to make only these changes.');return ops}
 for(const o of ops)await api(o.method,o.id,o.body);
 if(retirementPlan(await api('GET')).length)throw Error('Retirement verification failed');
 log('Retirement verified. No unrelated command was modified.');return ops;
}
async function main(){
 const token=process.env.DISCORD_TOKEN,id=process.env.DISCORD_CLIENT_ID,guild=process.env.DISCORD_TEST_GUILD?.trim();
 if(!token||!/^\d{17,22}$/.test(id??'')||guild&&!/^\d{17,22}$/.test(guild))throw Error('Set DISCORD_TOKEN and DISCORD_CLIENT_ID; optional DISCORD_TEST_GUILD must be a snowflake.');
 const route='https://discord.com/api/v10/applications/'+id+(guild?'/guilds/'+guild:'')+'/commands';
 await retire(async(method,id,body)=>{const r=await fetch(route+(id?'/'+id:''),{method,headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Discord HTTP '+r.status+'; no automatic retries.');return r.status===204?null:r.json()},process.argv.includes('--apply'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
