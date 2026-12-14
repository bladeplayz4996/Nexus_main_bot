import { schema } from '../../data/schemas/mysql.js';
import { hash, stringify, parse, clone, get, match, upsertBase, applyUpdate, sortRows, project, aggregateRows, newId } from './sql_values.js';

const uniqueKeys = name => schema[name].filter(i=>i.options?.unique);
const expiryField = name => schema[name].find(i=>i.options?.expireAfterSeconds===0)?.keys;
const ttl = name => Object.keys(expiryField(name)??{})[0];
const table = name => {
  if(!Object.hasOwn(schema,name)) throw Error('Unknown SQL table: '+name);
  return '`nexus_'+name+'`';
};
const sqlKey = value => value===undefined || value===null ? null : hash(value);
const scopes = { guild_key:'guild_id', kind_key:'kind', user_key:'user_id', status_key:'status', id_key:'id' };
const isExact = x => x instanceof Date || ['string','number','boolean'].includes(typeof x);
const dup = error => {
  if(error?.code==='ER_DUP_ENTRY' || error?.errno===1062) {
    // Existing feature handlers expect a stable duplicate-key error code.
    const e=Error('Database unique key already exists',{cause:error}); e.code=11000; return e;
  }
  return error;
};
function validate(name, doc) {
  const required = name==='economy_accounts'?['wallet','bank']:name==='xp_accounts'?['xp']:name==='inventory'?['quantity']:[];
  for(const field of required) if(typeof doc[field]!=='number'||!Number.isFinite(doc[field])||doc[field]<0) throw Error('Invalid nonnegative account value: '+field);
  if(required.length && (typeof doc.guild_id!=='string'||typeof doc.user_id!=='string')) throw Error('Invalid account scope');
  if(name==='inventory' && typeof doc.item_id!=='string') throw Error('Invalid inventory item');
}
function keys(name,doc) {
  const cols=['row_id',...Object.keys(scopes),'expires_ms',...uniqueKeys(name).map((_,i)=>'unique_'+i),'doc'];
  const expires=ttl(name)?get(doc,ttl(name)):null;
  const values=[hash(doc._id),...Object.values(scopes).map(k=>sqlKey(get(doc,k))),expires instanceof Date?+expires:null,
    ...uniqueKeys(name).map(i=>i.options.partialFilterExpression&&!match(doc,i.options.partialFilterExpression)?null:hash(Object.keys(i.keys).map(k=>get(doc,k)??null))),stringify(doc)];
  return {cols,values};
}
export async function createTables(pool) {
  await pool.query('CREATE TABLE IF NOT EXISTS nexus_write_lock (id TINYINT PRIMARY KEY) ENGINE=InnoDB');
  await pool.query('INSERT INTO nexus_write_lock (id) VALUES (1) ON DUPLICATE KEY UPDATE id=id');
  for(const name of Object.keys(schema)) {
    const unique=uniqueKeys(name).map((_,i)=>'`unique_'+i+'` CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, UNIQUE KEY `uq_'+i+'` (`unique_'+i+'`)');
    const columns=Object.keys(scopes).map(k=>k+' CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL');
    await pool.query('CREATE TABLE IF NOT EXISTS '+table(name)+' (row_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, '+columns.join(', ')+', expires_ms BIGINT NULL, doc JSON NOT NULL, KEY guild_kind (guild_key,kind_key), KEY guild_user (guild_key,user_key), KEY scope_status (status_key), KEY lookup_id (id_key), KEY expiration (expires_ms)'+(unique.length?', '+unique.join(', '):'')+') ENGINE=InnoDB');
  }
}
function candidate(name,filter={}) {
  const conditions=[],params=[];
  const eq=(col,val)=>{conditions.push(col+' = ?'); params.push(val);};
  if(isExact(filter._id)) eq('row_id',hash(filter._id));
  for(const [column,key] of Object.entries(scopes)) if(isExact(filter[key])) eq(column,sqlKey(filter[key]));
  for(const [i,key] of uniqueKeys(name).entries()) if(Object.keys(key.keys).every(k=>isExact(filter[k])) && (!key.options.partialFilterExpression || match(upsertBase(filter),key.options.partialFilterExpression))) eq('unique_'+i,hash(Object.keys(key.keys).map(k=>filter[k])));
  const exp=ttl(name), range=exp&&filter[exp];
  if(range && typeof range==='object' && !(range instanceof Date)) for(const [op,v] of Object.entries(range)) if(v instanceof Date && ['$gt','$gte','$lt','$lte'].includes(op)){
    conditions.push('expires_ms '+({$gt:'>',$gte:'>=',$lt:'<',$lte:'<='}[op])+' ?'); params.push(+v);
  }
  return { where:conditions.length?' WHERE '+conditions.join(' AND '):'', params };
}
class Cursor {
  constructor(load,projection){this.load=load;this.projection=projection;this.sortBy={};this.offset=0;this.size=0;}
  sort(x){this.sortBy=x;return this;}
  skip(n){this.offset=n;return this;}
  limit(n){this.size=n;return this;}
  project(x){this.projection=x;return this;}
  async toArray(){const rows=sortRows(await this.load(this.projection,this.sortBy),this.sortBy).slice(this.offset,this.size?this.offset+Math.abs(this.size):undefined);return rows.map(x=>project(x,this.projection));}
  async next(){return (await this.limit(1).toArray())[0]??null;}
  async *[Symbol.asyncIterator](){for(const row of await this.toArray())yield row;}
}
class Collection {
  constructor(store,name){this.store=store;this.name=name;this.table=table(name);}
  async select(filter,executor,projection,sort){
    const {where,params}=candidate(this.name,filter);
    // Avoid copying private binary attachments into metadata-only listings.
    const omit=['image_library','personal_rank_images'].includes(this.name)?'content':this.name==='case_material'?'data':null;
    const field=omit && projection?.[omit]===0 && !Object.keys(filter).some(k=>k===omit||k.startsWith(omit+'.')||k.startsWith('$')) && !Object.keys(sort??{}).some(k=>k===omit||k.startsWith(omit+'.'))?'JSON_REMOVE(doc, \'$.'+omit+'\')':'doc';
    const [rows]=await executor.query('SELECT '+field+' AS doc FROM '+this.table+where+(executor.currentReads?' FOR UPDATE':''),params);
    return rows.map(x=>parse(x.doc)).filter(x=>match(x,filter));
  }
  find(filter={},options={}){return new Cursor((p,s)=>this.select(filter,this.store.executor,p,s),options.projection);}
  findOne(filter={},options={}){return this.find(filter,options).sort(options.sort??{}).next();}
  async countDocuments(filter={}){return (await this.select(filter,this.store.executor)).length;}
  aggregate(pipeline){return {toArray:async()=>{const first=pipeline[0]?.$match;return aggregateRows(await this.select(first??{},this.store.executor),first?pipeline.slice(1):pipeline);}};}
  async indexes(){return schema[this.name];}
  async insert(executor,doc) {
    doc=clone(doc);
    if(doc._id===undefined)doc._id=newId();
    validate(this.name,doc);
    const {cols,values}=keys(this.name,doc);
    try {await executor.execute('INSERT INTO '+this.table+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')',values);}
    catch(e){throw dup(e);}
    return doc;
  }
  async insertOne(doc){return this.store.write(async conn=>({acknowledged:true,insertedId:(await this.insert(conn,doc))._id}));}
  async save(conn,old,document){
    if(old._id!==document._id)throw Error('Immutable database row ID');
    validate(this.name,document);
    if(stringify(old)===stringify(document))return false;
    const {cols,values}=keys(this.name,document);
    try {await conn.execute('UPDATE '+this.table+' SET '+cols.slice(1).map(c=>c+'=?').join(',')+' WHERE row_id=?',[...values.slice(1),values[0]]);}
    catch(e){throw dup(e);}
    return true;
  }
  async mutate(filter,update,options={},many=false,returnDoc=false){
    return this.store.write(async conn=>{
      let rows=sortRows(await this.select(filter,conn),options.sort??{});
      if(!many)rows=rows.slice(0,1);
      if(!rows.length&&options.upsert){
        const inserted=await this.insert(conn,applyUpdate(upsertBase(filter),update,true));
        return returnDoc?(options.returnDocument==='after'?inserted:null):{acknowledged:true,matchedCount:0,modifiedCount:0,upsertedCount:1,upsertedId:inserted._id};
      }
      let modifiedCount=0, returned=null;
      for(const old of rows){
        const next=applyUpdate(old,update);
        if(await this.save(conn,old,next))modifiedCount++;
        returned=options.returnDocument==='after'?next:old;
      }
      return returnDoc?returned:{acknowledged:true,matchedCount:rows.length,modifiedCount,upsertedCount:0,upsertedId:null};
    });
  }
  updateOne(f,u,o){return this.mutate(f,u,o);}
  updateMany(f,u,o){return this.mutate(f,u,o,true);}
  findOneAndUpdate(f,u,o){return this.mutate(f,u,o,false,true);}
  async remove(filter,options={},many=false,returnDoc=false){
    return this.store.write(async conn=>{
      let rows=sortRows(await this.select(filter,conn),options.sort??{});
      if(!many)rows=rows.slice(0,1);
      for(const row of rows)await conn.execute('DELETE FROM '+this.table+' WHERE row_id=?',[hash(row._id)]);
      return returnDoc?rows[0]??null:{acknowledged:true,deletedCount:rows.length};
    });
  }
  deleteOne(f,o){return this.remove(f,o);}
  deleteMany(f,o){return this.remove(f,o,true);}
  findOneAndDelete(f,o){return this.remove(f,o,false,true);}
}
export class MySQLStore {
  constructor(pool,connection=null){this.pool=pool;this.connection=connection;this.executor=connection??pool;}
  collection(name){return new Collection(this,name);}
  async command(){await this.executor.query('SELECT 1');return {ok:1};}
  async transaction(fn){
    if(this.connection)return fn(this);
    const conn=await this.pool.getConnection();
    try {
      await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      await conn.beginTransaction();
      // One database-wide write mutex, held until commit/rollback. This preserves
      // conditional writes and cross-table economy transactions even on multiple processes.
      const [lockRows]=await conn.query('SELECT id FROM nexus_write_lock WHERE id=1 FOR UPDATE');
      if(lockRows.length!==1 || Number(lockRows[0].id)!==1)throw Error('Database write lock missing');
      const result=await fn(new MySQLStore(this.pool,conn));
      await conn.commit();
      return result;
    } catch(e){await conn.rollback().catch(()=>{});throw e;}
    finally{await conn.release();}
  }
  write(fn){return this.connection?fn(this.connection):this.transaction(db=>fn(db.connection));}
  async purgeAuditBatch(kind,guildId,cutoff){
    // Explicit allow-list: no caller-supplied table or JSON path is interpolated.
    const field=({audit_events:'created_at',event_logs:'createdAt'})[kind];
    if(!Object.hasOwn({audit_events:1,event_logs:1},kind)||typeof guildId!=='string'||!Number.isSafeInteger(cutoff))throw Error('Invalid log retention scope');
    return this.write(async conn=>{
      const [result]=await conn.execute('DELETE FROM '+table(kind)+" WHERE guild_key = ? AND JSON_UNQUOTE(JSON_EXTRACT(doc, '$."+field+".__nexus_sql_type__')) = 'date' AND CAST(JSON_UNQUOTE(JSON_EXTRACT(doc, '$."+field+".value')) AS SIGNED) < ? LIMIT 500",[hash(guildId),cutoff]);
      return result.affectedRows;
    });
  }
  async expire(){
    // Small batches, separate transactions; no giant retention lock.
    for(const name of Object.keys(schema))if(ttl(name))await this.write(conn=>conn.execute('DELETE FROM '+table(name)+' WHERE expires_ms <= ? LIMIT 1000',[Date.now()]));
  }
}
