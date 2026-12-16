// Isolated guild access policy. No credentials, packages or global environment changes.
const idPattern=/^[0-9]{17,20}$/;
const MAX_IDS=5000;
export const blankPolicy=()=>({revision:0,enabled:false,allowed:[],updatedAt:null,actor:null});
const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
function ids(value){
 if(!Array.isArray(value)||value.length>MAX_IDS||value.some(id=>typeof id!=='string'||!idPattern.test(id)))throw invalid('Provide up to 5000 valid Discord server IDs.');
 return [...new Set(value)];
}
export function normalizePolicy(row){
 if(row==null)return blankPolicy();
 if(!Number.isSafeInteger(row.revision)||row.revision<0||typeof row.enabled!=='boolean')throw invalid('Stored whitelist is invalid.',503);
 return {revision:row.revision,enabled:row.enabled,allowed:ids(row.allowed),updatedAt:row.updatedAt??null,actor:row.actor??null};
}
export function nextPolicy(previous,body,installed,actor,ready){
 if(!body||typeof body.enabled!=='boolean'||!Number.isSafeInteger(body.revision))throw invalid('Invalid whitelist settings.');
 if(body.revision!==previous.revision)throw invalid('Whitelist changed. Refresh and try again.',409);
 let allowed=ids(body.allowed);
 if(body.enabled&&!previous.enabled){
  if(!ready)throw invalid('Discord gateway unavailable',503);
  // Never evict existing installations when first enabling protection.
  allowed=ids([...new Set([...allowed,...installed])]);
 }
 if(body.enabled&&previous.enabled&&installed.some(id=>!allowed.includes(id)&&previous.allowed.includes(id))&&body.confirmRemoval!==true)throw invalid('Confirm removal of connected servers before saving.');
 return {revision:previous.revision+1,enabled:body.enabled,allowed,updatedAt:new Date().toISOString(),actor};
}
export const permitted=(policy,id)=>!policy.enabled||policy.allowed.includes(id);
export function createWhitelist({read,write,ownerIds,log=console.warn}){
 let tail=Promise.resolve(),sweeping=false;
 const serial=fn=>{const result=tail.then(fn);tail=result.catch(()=>{});return result;};
 const policy=async()=>normalizePolicy(await read());
 const installed=client=>[...client.guilds.cache.values()].map(g=>({id:g.id,name:g.name,available:g.available!==false}));
 const state=async client=>({...await policy(),guilds:installed(client),ready:client.isReady()});
 function notify(client,guild){
  // Discord users may disable DMs. Discord leave must not wait for notification.
  for(const id of new Set(ownerIds()))void (async()=>{
   try{const user=await client.users.fetch(id);await user.send({content:'Server whitelist rejected an installation.\nServer: '+guild.name.slice(0,100)+'\nServer ID: '+guild.id+'\nThe bot left this unauthorized server.',allowedMentions:{parse:[]}});}catch{}
  })();
 }
 async function check(client,guild){
  let rejected=false;
  try{
   rejected=await serial(async()=>{
    const current=await policy();
    if(permitted(current,guild.id)||guild.available===false||!client.guilds.cache.has(guild.id))return false;
    try{await guild.leave();}catch(error){log('Whitelist leave failed',error);return true;}
    log('Whitelist rejected server '+guild.id);
    notify(client,guild);
    return true;
   });
  }catch(error){log('Whitelist unavailable; no server was removed',error);}
  return !rejected;
 }
 async function reconcile(client){
  if(!client.isReady()||sweeping)return;
  sweeping=true;
  try{
   const current=await policy();
   if(!current.enabled)return;
   for(const guild of [...client.guilds.cache.values()])if(!permitted(current,guild.id))await check(client,guild);
  }catch(error){log('Whitelist reconciliation skipped',error);}finally{sweeping=false;}
 }
 const save=async(client,body,actor)=>{
  const result=await serial(async()=>{
   const current=await policy();
   const next=nextPolicy(current,body,installed(client).map(g=>g.id),actor,client.isReady());
   await write(next,current.revision);
   return {...next,guilds:installed(client),ready:client.isReady()};
  });
  // Reconcile new changes asynchronously; never block dashboard on Discord REST.
  void reconcile(client);
  return result;
 };
 const start=client=>{
  const timer=setInterval(()=>void reconcile(client),60_000);timer.unref();
  return timer;
 };
 return {state,save,check,reconcile,start};
}
