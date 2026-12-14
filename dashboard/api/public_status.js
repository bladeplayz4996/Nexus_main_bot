// Public health information only: no host details, user IDs, logs or credentials.
export function createDatabaseProbe(ping,{ttlMs=30000,timeoutMs=2000,now=Date.now}={}){
 let last=null,expires=0,pending=null,inFlight=null;
 return async function databaseStatus(){
  if(last&&now()<expires)return last;
  if(pending)return pending;
  if(inFlight)return last??'unknown';
  inFlight=Promise.resolve().then(ping).then(()=> 'operational',()=> 'unavailable');
  const current=inFlight;
  void current.finally(()=>{if(inFlight===current)inFlight=null});
  pending=(async()=>{let timer;try{
    last=await Promise.race([current,new Promise(resolve=>{timer=setTimeout(()=>resolve('unknown'),timeoutMs)})]);
    expires=now()+ttlMs;return last;
  }finally{clearTimeout(timer);pending=null}})();
  return pending;
 };
}
export function publicStatusSnapshot(client,database,{now=Date.now(),uptimeSeconds=process.uptime()}={}){
 const gateway=!!client.isReady();
 const ping=client.ws?.ping, guilds=client.guilds?.cache?.size, commands=client.nexusCommands?.size;
 return {
  dashboard:'operational',gateway,commands:!!client.nexusRegistered,database,
  gatewayPingMs:gateway&&Number.isFinite(ping)&&ping>=0?Math.round(ping):null,
  serverCount:gateway&&Number.isSafeInteger(guilds)&&guilds>=0?guilds:null,
  commandCount:Number.isSafeInteger(commands)&&commands>=0?commands:null,
  uptimeSeconds:Math.max(0,Math.floor(uptimeSeconds)),checkedAt:new Date(now).toISOString()
 };
}
