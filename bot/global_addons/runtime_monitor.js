// Bounded process-local and redacted: no raw messages, stacks, credentials or user IDs.
const errors=[],usage=new Map(),requests=new Map(),events=[],MAX=200;
export function recordRuntimeEvent(scope,code){events.push({time:new Date().toISOString(),scope:safe(scope,'runtime'),code:safe(code,'EVENT')});if(events.length>MAX)events.shift();}
export function recordHttpRequest(status){const minute=Math.floor(Date.now()/60000)*60000,row=requests.get(minute)??{time:minute,requests:0,errors:0};row.requests++;if(status>=400)row.errors++;requests.set(minute,row);while(requests.size>60)requests.delete(requests.keys().next().value);}
const safe=(s,fallback)=>typeof s==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(s)?s:fallback;
export function recordRuntimeError(scope,error){
 errors.push({time:new Date().toISOString(),scope:safe(scope,'unknown'),code:safe(error?.code,'ERROR'),type:safe(error?.name,'Error')});
 if(errors.length>MAX)errors.shift();
}
export function recordCommandUsage(path,success,elapsed){
 const key=safe(path,'unknown');
 if(!usage.has(key)&&usage.size>=500)return;
 const r=usage.get(key)??{command:key,completed:0,failed:0,totalMs:0};
 r[success?'completed':'failed']++;r.totalMs+=Math.max(0,Math.min(3600000,Number(elapsed)||0));usage.set(key,r);
}
export function runtimeSnapshot(client,storage=null){
 return {storage,members:[...(client.guilds.cache.values?.()??[])].reduce((n,g)=>n+(g.memberCount??0),0),heapBytes:process.memoryUsage().heapUsed,requests:[...requests.values()],events:events.slice().reverse(),gateway:client.isReady(),registered:!!client.nexusRegistered,guilds:client.guilds.cache.size,uptimeSeconds:Math.floor(process.uptime()),rssBytes:process.memoryUsage().rss,ping:Number.isFinite(client.ws.ping)?client.ws.ping:null,errors:errors.slice().reverse(),usage:[...usage.values()].map(({totalMs,...r})=>({...r,averageMs:Math.round(totalMs/(r.completed+r.failed))})).sort((a,b)=>b.completed-a.completed),window:'Current runtime only'};
}
