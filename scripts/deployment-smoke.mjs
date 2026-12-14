// Safe local deployment smoke test. No Discord token, database, or external services are used.
import assert from 'node:assert/strict';
import {createServer as httpServer} from 'node:http';
import {REST} from 'discord.js';
import {manifestCommands,retiredCommands} from '../bot/command_registry.js';
import {contextCommands} from '../bot/features/context_commands.js';
import {availableCommandTree} from '../bot/global_addons/owner_controls.js';
import {applyDescriptions} from '../bot/features/owner_studio.js';
import {syncCommands} from '../bot/global_addons/command_registration.js';
import {createServer as dashboard} from '../dashboard/api/server.js';

let route='/applications/123456789012345678/commands';
const listen=server=>new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port)).once('error',reject));
const close=server=>new Promise(r=>server.close(r));
const assertBody=(manifest,guildScoped=false)=>{
 const type=manifest.type??1;
 const name=manifest.name;
 assert.equal(typeof name,'string');assert.ok(name.length>=1&&name.length<=32);
 if(guildScoped){assert.equal(manifest.integration_types,undefined);assert.equal(manifest.contexts,undefined);}
 else{assert.deepEqual(manifest.integration_types,[0]);assert.deepEqual(manifest.contexts,[0]);}
 if(type!==1){assert.ok([2,3].includes(type));return;}
 let chars=0;
 const fields=(o,depth=0)=>{
  assert.match(o.name,/^[\p{L}\p{N}_-]{1,32}$/u);assert.equal(o.name,o.name.toLowerCase());
  assert.ok(typeof o.description==='string'&&o.description.trim()&&o.description.length<=100);
  chars+=o.name.length+o.description.length;
  const children=o.options??[];assert.ok(children.length<=25);assert.equal(new Set(children.map(x=>x.name)).size,children.length);
  if(children.length){assert.ok(depth<3);const sub=children.some(x=>x.type===1||x.type===2);assert.ok(!sub||children.every(x=>x.type===1||x.type===2));let optional=false;for(const child of children){if(child.type>2){assert.ok(!child.required||!optional);optional ||= !child.required;}fields(child,depth+1);}}
  if(o.choices){assert.ok(o.choices.length<=25);assert.ok(!o.autocomplete);assert.equal(new Set(o.choices.map(x=>String(x.value))).size,o.choices.length);for(const c of o.choices){assert.ok(typeof c.name==='string'&&c.name.length>=1&&c.name.length<=100);assert.ok(typeof c.value==='number'||typeof c.value==='string'&&c.value.length<=100);chars+=c.name.length+String(c.value).length;}}
 };
 fields(manifest);assert.ok(chars<=8000,'Command exceeds text budget: '+name);
};
let rows=[],serial=0,writes=0,guildScoped=false;
const api=httpServer(async(req,res)=>{
 const json=(status,data)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
 try{
  assert.equal(req.headers.authorization,'Bot deployment-fixture-token');
  const path=req.url.replace(/^\/v10/,'');const id=path.split('/').at(-1);
  assert.ok(path===route||path.startsWith(route+'/'));
  if(req.method==='GET')return json(200,rows);
  if(req.method==='DELETE'){writes++;rows=rows.filter(r=>r.id!==id);res.statusCode=204;return res.end();}
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);assertBody(body,guildScoped);writes++;
  if(req.method==='POST'){
   assert.ok(!rows.some(r=>r.name===body.name&&r.type===body.type));assert.ok(body.type!==1||rows.filter(r=>r.type===1).length<100);
   const row={...body,id:String(123456789012345678n+BigInt(++serial))};rows.push(row);return json(201,row);
  }
  if(req.method==='PATCH'){const idx=rows.findIndex(r=>r.id===id);assert.ok(idx>=0);rows[idx]={...body,id};return json(200,rows[idx]);}
  throw Error('Unexpected method');
 }catch(error){json(400,{code:50035,message:error.message});}
});
try{
 const base=await listen(api),rest=new REST({api:base,version:'10',retries:0,timeout:5000}).setToken('deployment-fixture-token');
 const commands=availableCommandTree(applyDescriptions(manifestCommands));
 assert.equal(commands.length,96);assert.equal(contextCommands.length,2);
 const maxDesc=o=>({...o,description:'x'.repeat(100),...(o.options?{options:o.options.map(maxDesc)}:{})});
 for(const c of commands)assertBody({...maxDesc(c.manifest),integration_types:[0],contexts:[0]});
 console.log('PASS maximum owner-edited description budgets across all command trees');
 const run=(c=commands,retired=retiredCommands)=>syncCommands({rest,route,commands:c,contexts:contextCommands,retired,guildScoped,allowInitialBulk:false,requestTimeoutMs:8000,deadlineMs:45000,report:()=>{}});
 const installed=await run();assert.ok(installed.ok,JSON.stringify(installed));assert.equal(installed.registered,98);assert.equal(installed.failures.length,0);
 console.log('PASS fresh default incremental Discord REST registration: 96 slash + 2 context commands, 0 failures');
 const oldWrites=writes,originalIDs=new Map(rows.map(r=>[r.name,r.id]));const repeat=await run();assert.ok(repeat.ok);assert.equal(writes,oldWrites);
 console.log('PASS repeat startup: 0 unnecessary REST writes; existing command IDs retained');
 const edited=availableCommandTree(applyDescriptions(manifestCommands,{ping:'Check your bot latency'}),key=>key==='daily'||key==='search.movie');
 const refreshed=await run(edited,[...retiredCommands,'daily']);assert.ok(refreshed.ok,JSON.stringify(refreshed));assert.equal(rows.find(r=>r.name==='ping').id,originalIDs.get('ping'));assert.ok(!rows.some(r=>r.name==='daily'));
 const restored=await run();assert.ok(restored.ok);assert.equal(restored.registered,98);
 console.log('PASS owner command description, deregistration and restoration');
 guildScoped=true;route='/applications/123456789012345678/guilds/123456789012345679/commands';rows=[];const guild=await run();assert.ok(guild.ok,JSON.stringify(guild));assert.equal(guild.registered,98);
 console.log('PASS test-guild registration payloads (global-only fields removed)');
 const fakeClient={isReady:()=>true,nexusRegistered:true,nexusCommands:new Map(commands.map(c=>[c.name,c])),guilds:{cache:new Map()}};
 const app=httpServer(dashboard(fakeClient));try{
  const origin=await listen(app);
  const h=await fetch(origin+'/health');assert.equal(h.status,200);const health=await h.json();assert.equal(health.bot,true);assert.equal(health.commands,true);
  const home=await fetch(origin+'/');assert.ok(home.ok);const html=await home.text();const js=html.match(/src="([^"]+\.js)"/)?.[1];assert.ok(js);assert.equal((await fetch(origin+js)).status,200);
  const cat=await fetch(origin+'/api/v1/catalog?scope=public');assert.ok(cat.ok);const catalog=await cat.json();assert.equal(catalog.commands.length,96);assert.ok(!catalog.commands.some(c=>['music','play'].includes(c.name)));
  assert.equal((await fetch(origin+'/api/v1/player-rank/servers')).status,401);assert.equal((await fetch(origin+'/api/v1/owner-studio')).status,401);
  assert.equal((await fetch(origin+'/owner')).status,200);
  console.log('PASS actual dashboard HTTP server: health, compiled assets, full command catalog, owner and personal endpoints fail closed (401 rejection is intentional)');
 }finally{await close(app);}
}finally{await close(api);}
