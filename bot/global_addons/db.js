import {feedDefaults} from '../../shared/social_feed_settings.js';
import {migrateLegacyAdmission} from '../../shared/security_settings.js';
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { MySQLStore, createTables } from './mysql_store.js';
import { createOps } from './db_operations.js';
import { createTiDBHttpsPool, verifyTiDBLock } from './tidb_https.js';

let pool, db, dispatch, expiryTimer, sweep, lastAuditSweep=0;
const transactionContext = new AsyncLocalStorage();
export function mysqlOptions(env=process.env) {
  let options;
  if(env.MYSQL_URL){
    const url=new URL(env.MYSQL_URL);
    if(url.protocol!=='mysql:')throw Object.assign(Error('MYSQL_URL must use mysql://'),{code:'INVALID_MYSQL_URL'});
    options={host:url.hostname.replace(/^\[|\]$/g,''),port:Number(url.port||3306),user:decodeURIComponent(url.username),password:decodeURIComponent(url.password),database:decodeURIComponent(url.pathname.slice(1))};
    if(url.searchParams.get('ssl')==='true') options.ssl={rejectUnauthorized:true};
  } else {
    options={host:env.MYSQL_HOST,port:Number(env.MYSQL_PORT||3306),user:env.MYSQL_USER,password:env.MYSQL_PASSWORD??'',database:env.MYSQL_DATABASE};
  }
  if(!options.host||!options.user||!options.database||!Number.isInteger(options.port)||options.port<1||options.port>65535)throw Object.assign(Error('Configure MYSQL_URL or MYSQL_HOST, MYSQL_USER and MYSQL_DATABASE'),{code:'INCOMPLETE_MYSQL_CONFIG'});
  if(env.MYSQL_SSL==='true')options.ssl={rejectUnauthorized:true,...(env.MYSQL_SSL_CA?{ca:env.MYSQL_SSL_CA.replace(/\\n/g,'\n')}:{})};
  return {...options,connectionLimit:8,waitForConnections:true,queueLimit:250,connectTimeout:10000,timezone:'Z',charset:'utf8mb4',jsonStrings:true};
}
export function createDatabasePool(env=process.env) {
  const driver=env.MYSQL_DRIVER||'mysql';
  if(!['mysql','tidb_https'].includes(driver))throw Object.assign(Error('MYSQL_DRIVER must be mysql or tidb_https'),{code:'INVALID_MYSQL_DRIVER'});
  const options=mysqlOptions(env);
  return driver==='tidb_https'?createTiDBHttpsPool(options):mysql.createPool(options);
}
export function getDatabase() {
  const active=transactionContext.getStore()??db;
  if(!active)throw Error('Database not connected');
  return active;
}
export async function migrate() {
  if(db)return;
  const candidate=createDatabasePool();
  try{
    await createTables(candidate);
    if(process.env.MYSQL_DRIVER==='tidb_https'){await verifyTiDBLock(candidate);console.log('TiDB HTTPS transaction locking verified');}
    const store=new MySQLStore(candidate);
    await store.transaction(async sql=>{
      const c=sql.collection('migrations');
      await c.updateOne({version:1},{$setOnInsert:{version:1,applied_at:new Date()}},{upsert:true});
      if(!await c.findOne({version:2})){
        for await(const doc of sql.collection('configurations').find({module:{$in:['earning','adventure','fishing','pets','shop']}})){
          const {_id,...snapshot}=doc;
          await sql.collection('legacy_gameplay_configs').updateOne({_id},{$setOnInsert:snapshot},{upsert:true});
        }
        await c.updateOne({version:2},{$setOnInsert:{version:2,applied_at:new Date()}},{upsert:true});
      }
      await c.updateOne({version:3},{$setOnInsert:{version:3,applied_at:new Date(),retired:['fishing','hunting']}},{upsert:true});
      if(!await c.findOne({version:4})){
        const conf=sql.collection('configurations'),byGuild=new Map();
        for(const row of await conf.find({module:{$in:['auto_roles','verification','anti_nuke','anti_raid']}}).toArray()){
          const values=byGuild.get(row.guild_id)??{};values[row.module]=row.value;byGuild.set(row.guild_id,values);
        }
        for(const [guild_id,legacy] of byGuild){
          const {general,gate}=migrateLegacyAdmission(legacy);
          for(const [module,value] of [['security_general',general],['join_gate',gate]])if(!await conf.findOne({guild_id,module}))await conf.insertOne({guild_id,module,value,revision:0,updated_at:new Date()});
        }
        await c.updateOne({version:4},{$setOnInsert:{version:4,applied_at:new Date(),description:'Independent security admission settings'}},{upsert:true});
      }
      if(!await c.findOne({version:5})){
        const records=sql.collection('records'),states=sql.collection('feed_subscription_status');
        for(const doc of await sql.collection('configurations').find({module:{$in:['youtube','twitch']}}).toArray()){
          const v=doc.value??{},platform=doc.module,guild_id=doc.guild_id;
          if(!v.creator||!v.channel)continue;
          if(await records.findOne({guild_id,kind:'feed_subscriptions','data.platform':platform,'data.creator':v.creator,'data.channel':v.channel}))continue;
          const id='legacy-'+platform,old=await records.findOne({guild_id,kind:'feed_cursor',id:platform+':'+v.creator});
          const data={...feedDefaults(platform),name:v.creator,creator:v.creator,channel:v.channel,enabled:!!v.enabled,message:v.message??feedDefaults(platform).message};
          await records.updateOne({guild_id,kind:'feed_subscriptions',id},{$setOnInsert:{data,revision:1,created_at:new Date(),updated_at:new Date(),actor:doc.updated_by??'migration'}},{upsert:true});
          if(old?.data?.id)await states.updateOne({guild_id,id},{$setOnInsert:{cursor:old.data.id}},{upsert:true});
        }
        await c.updateOne({version:5},{$setOnInsert:{version:5,applied_at:new Date(),description:'Migrate configured YouTube and Twitch subscriptions to panels'}},{upsert:true});
      }
    });
    pool=candidate; db=store; dispatch=createOps(db);
    console.log(`Nexus database connected (${process.env.MYSQL_DRIVER||'mysql'})`);
    expiryTimer=setInterval(()=>{if(!sweep && db) sweep=(async()=>{await db.expire();if(Date.now()-lastAuditSweep>=300000){const {sweepAuditRetention}=await import('../features/audit_cleanup.js');await sweepAuditRetention(db);lastAuditSweep=Date.now();}})().catch(e=>console.error('MySQL retention cleanup failed:',e.code??e.name)).finally(()=>{sweep=undefined;});},60000);
    expiryTimer.unref();
  }catch(e){await candidate.end().catch(()=>{});throw e;}
}
function run(ops,name,args=[]){if(!ops||!Object.hasOwn(ops,name))throw Error('Unknown database operation: '+name);return ops[name](args);}
export const q=(name,args=[])=>run(transactionContext.getStore()?createOps(transactionContext.getStore()):dispatch,name,args);
export async function sqlTx(fn){
  return getDatabase().transaction(store=>transactionContext.run(store,()=>fn(store,undefined)));
}
export async function tx(fn){return sqlTx(store=>{const ops=createOps(store);return fn((name,args=[])=>run(ops,name,args));});}
export async function ensureGuild(g){await q('guild.ensure',[g.id,g.name]);}
export async function audit(g,actor,action,details={},query=q){await query('audit.create',[g,actor,action,details]);}
// This uses the existing runtime_leases record and write mutex; no database migration.
// Calculate expiries only after acquiring the mutex, not while waiting in its queue.
export async function leaseRuntime(){
  const owner=randomUUID(),key='nexus-runtime',ttl=120000;
  let expiresAt=0;
  const conflict=()=>Object.assign(Error('Another Nexus runtime is active or its lease has not expired'),{code:'RUNTIME_LEASE_BUSY'});
  try{
    await sqlTx(async store=>{
      const leases=store.collection('runtime_leases'),now=Date.now(),until=now+ttl;
      const row=await leases.findOneAndUpdate({_id:key,$or:[{expires:{$lte:new Date(now)}},{owner}]},{$set:{owner,expires:new Date(until)}},{upsert:true,returnDocument:'after'});
      if(row?.owner!==owner)throw conflict();
      expiresAt=until;
    });
  }catch(e){if(e.code===11000)throw conflict();throw e;}
  return {get expiresAt(){return expiresAt;},renew:async()=>{
    let until=0;
    const ok=await sqlTx(async store=>{
      const now=Date.now();
      // A stale process cannot revive an expired lease.
      if(now>=expiresAt)return false;
      until=now+ttl;
      return !!(await store.collection('runtime_leases').updateOne({_id:key,owner,expires:{$gt:new Date(now)}},{$set:{expires:new Date(until)}})).matchedCount;
    });
    if(ok)expiresAt=until;
    return ok;
  },release:()=>getDatabase().collection('runtime_leases').deleteOne({_id:key,owner})};
}
export async function closeDatabase(){
  clearInterval(expiryTimer);
  await sweep;
  const old=pool;pool=undefined;db=undefined;dispatch=undefined;lastAuditSweep=0;
  if(old)await old.end();
}

let storageSample={until:0,value:null};
export async function databaseStorage(){
 if(Date.now()<storageSample.until)return storageSample.value;
 try{const [rows]=await pool.query('SELECT SUM(DATA_LENGTH + INDEX_LENGTH) AS bytes FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()');const n=Number(rows[0]?.bytes);storageSample={until:Date.now()+60000,value:Number.isFinite(n)?n:null};}catch{storageSample={until:Date.now()+60000,value:null};}return storageSample.value;
}
