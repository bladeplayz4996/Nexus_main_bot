// Optional offline one-time migration. Never writes to the source database.
import { MongoClient } from 'mongodb';
import mysql from 'mysql2/promise';
import { mysqlOptions } from '../bot/global_addons/db.js';
import { createTables, MySQLStore } from '../bot/global_addons/mysql_store.js';
import { schema } from '../data/schemas/mysql.js';
import { randomUUID } from 'node:crypto';
function convert(value) {
  if(value==null || typeof value!=='object')return value;
  if(value instanceof Date || Buffer.isBuffer(value))return value;
  if(value._bsontype==='ObjectId')return value.toHexString();
  if(value._bsontype==='Binary')return Buffer.from(value.value());
  if(value._bsontype==='Long' || value._bsontype==='Decimal128' || value._bsontype==='Int32' || value._bsontype==='Double'){
    const text=value.toString(), n=Number(text);
    if(!Number.isFinite(n) || (Number.isInteger(n)&&!Number.isSafeInteger(n)))throw Error('Source numeric value cannot be represented safely; import aborted');
    if(value._bsontype==='Decimal128' && String(n)!==text)throw Error('Source decimal requires explicit precision conversion; import aborted');
    return n;
  }
  if(value._bsontype)throw Error('Unsupported BSON type: '+value._bsontype);
  if(Array.isArray(value))return value.map(convert);
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,convert(v)]));
}
async function main(){
  if(!process.env.MONGODB_URI)throw Error('Set the read-only source MONGODB_URI and MONGO_DB for this import.');
  if(!process.argv.includes('--confirm-empty-target'))throw Error('Stop Nexus, back up both databases, then pass --confirm-empty-target.');
  const source=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});
  const target=mysql.createPool(mysqlOptions());
  try{
    await source.connect();
    const db=source.db(process.env.MONGO_DB??'nexus');
    await createTables(target);
    const sql=new MySQLStore(target);
    const collections=await db.listCollections({}, {nameOnly:true}).toArray();
    const counts={};
    await sql.transaction(async store=>{
      for(const name of Object.keys(schema))if(await store.collection(name).countDocuments())throw Error('Target is not empty: '+name+'. Use a fresh MySQL database before starting Nexus.');
      for(const {name} of collections){
        if(name.startsWith('system.'))continue;
        let imported=0;
        const from=db.collection(name), expected=await from.countDocuments();
        for await(const doc of from.find({}, {batchSize:50})){
          const converted=convert(doc);
          if(Object.hasOwn(schema,name)&&name!=='runtime_leases')await store.collection(name).insertOne(converted);
          else await store.collection('legacy_import_archive').insertOne({_id:randomUUID(),source_collection:name,source_document:converted,imported_at:new Date()});
          imported++;
        }
        if(imported!==expected || await from.countDocuments()!==expected)throw Error('Source changed during import: '+name);
        counts[name]=imported;
      }
    });
    console.log('Import committed. Records copied by source collection:',counts);
  }finally{await source.close().catch(()=>{});await target.end();}
}
main().catch(e=>{console.error('Import failed; no partial data committed:',e.message);process.exitCode=1;});
