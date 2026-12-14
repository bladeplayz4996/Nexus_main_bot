// Preserve JS dates, bytes and exact Discord IDs across JSON storage.
import { createHash, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const tag = '__nexus_sql_type__';
export function encode(x) {
  if (x instanceof Date) return { [tag]: 'date', value: +x };
  if (Buffer.isBuffer(x) || x instanceof Uint8Array) return { [tag]: 'bytes', value: Buffer.from(x).toString('base64') };
  if (Array.isArray(x)) return x.map(v => v === undefined ? null : encode(v));
  if (x && typeof x === 'object') {
    const entries = Object.entries(x).filter(([,v]) => v !== undefined).map(([k,v]) => [k,encode(v)]);
    return Object.hasOwn(x,tag) ? { [tag]: 'object', value: entries } : Object.fromEntries(entries);
  }
  if (typeof x === 'number' && !Number.isFinite(x)) throw Error('Non-finite database number');
  if (typeof x === 'bigint') throw Error('Convert large integers to strings before persistence');
  return x;
}
export function decode(x) {
  if (Array.isArray(x)) return x.map(decode);
  if (x && typeof x === 'object') {
    if (x[tag] === 'date') return new Date(x.value);
    if (x[tag] === 'bytes') return Buffer.from(x.value,'base64');
    if (x[tag] === 'object') return Object.fromEntries(x.value.map(([k,v])=>[k,decode(v)]));
    return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,decode(v)]));
  }
  return x;
}
export const clone = x => decode(encode(x));
export const stringify = x => JSON.stringify(encode(x));
export const parse = x => decode(typeof x === 'string' ? JSON.parse(x) : x);
export const hash = x => createHash('sha256').update(stringify(x)).digest('hex');
export const newId = () => Math.floor(Date.now()/1000).toString(16).padStart(8,'0') + randomBytes(8).toString('hex');
export const get = (x,k) => k.split('.').reduce((a,b)=>a != null && Object.hasOwn(a,b) ? a[b] : undefined,x);
const safeParts = k => { const a=k.split('.'); if(a.some(x=>['__proto__','prototype','constructor'].includes(x))) throw Error('Unsafe database path'); return a; };
export function set(x,k,v) {
  const a=safeParts(k), leaf=a.pop();
  for (const p of a) { if(!x[p] || typeof x[p]!=='object' || x[p] instanceof Date) x[p]={}; x=x[p]; }
  x[leaf]=clone(v);
}
export function unset(x,k) { const a=safeParts(k), leaf=a.pop(), parent=a.reduce((v,p)=>v?.[p],x); if(parent && typeof parent==='object') delete parent[leaf]; }
const eq = (a,b) => (b===null && a===undefined) || isDeepStrictEqual(a,b);
const equals = (a,b) => eq(a,b) || (Array.isArray(a) && !Array.isArray(b) && a.some(v=>eq(v,b)));
const comparable = (a,b) => a instanceof Date && b instanceof Date || typeof a===typeof b && ['number','string','boolean'].includes(typeof a);
const rel = (a,b,op) => comparable(a,b) && ({ $gt:()=>a>b,$gte:()=>a>=b,$lt:()=>a<b,$lte:()=>a<=b }[op]());
const operatorObject = v => v && typeof v==='object' && !Array.isArray(v) && !(v instanceof Date) && !Buffer.isBuffer(v) && Object.keys(v).some(k=>k.startsWith('$'));
export function match(doc, filter={}) {
  for(const [k,v] of Object.entries(filter)) {
    if(k==='$or' || k==='$and') { if(!(k==='$or'?v.some(f=>match(doc,f)):v.every(f=>match(doc,f)))) return false; continue; }
    if(k.startsWith('$')) throw Error('Unsupported database filter '+k);
    const a=get(doc,k);
    if(!operatorObject(v)) { if(!equals(a,v)) return false; continue; }
    for(const [op,b] of Object.entries(v)) {
      let ok;
      switch(op) {
        case '$eq': ok=equals(a,b); break;
        case '$ne': ok=!equals(a,b); break;
        case '$in': ok=b.some(x=>equals(a,x)); break;
        case '$exists': ok=(a!==undefined)===b; break;
        case '$type': ok=b==='string'?typeof a==='string':b==='number'?typeof a==='number':b==='date'?a instanceof Date:false; break;
        case '$regex': ok=typeof a==='string' && new RegExp(b,v.$options??'').test(a); break;
        case '$options': continue;
        case '$gt': case '$gte': case '$lt': case '$lte': ok=Array.isArray(a)?a.some(x=>rel(x,b,op)):rel(a,b,op); break;
        default: throw Error('Unsupported database comparison '+op);
      }
      if(!ok) return false;
    }
  }
  return true;
}
export function expr(v,doc) {
  if(typeof v==='string' && v.startsWith('$')) return get(doc,v.slice(1))??null;
  if(Array.isArray(v)) return v.map(x=>expr(x,doc));
  if(!v || typeof v!=='object' || v instanceof Date || Buffer.isBuffer(v)) return v;
  const [op,arg]=Object.entries(v)[0]??[];
  if(!op?.startsWith('$')) return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,expr(x,doc)]));
  if(op==='$cond') return expr(arg[0],doc)?expr(arg[1],doc):expr(arg[2],doc);
  if(op==='$dateToString') { if(arg.format!=='%Y-%m-%d') throw Error('Unsupported date format'); return new Date(expr(arg.date,doc)).toISOString().slice(0,10); }
  const a=expr(arg,doc);
  switch(op) {
    case '$add': return a.reduce((s,x)=>s+x,0);
    case '$max': return Math.max(...a);
    case '$ifNull': return a[0]??a[1];
    case '$eq': return eq(a[0],a[1]);
    case '$ne': return !eq(a[0],a[1]);
    case '$gt': return rel(a[0],a[1],'$gt');
    case '$and': return a.every(Boolean);
    case '$hour': return new Date(a).getUTCHours();
    default: throw Error('Unsupported database expression '+op);
  }
}
export function applyUpdate(doc, update, inserting=false) {
  const target=clone(doc);
  if(Array.isArray(update)) {
    for(const stage of update) {
      if(!stage.$set) throw Error('Unsupported update stage');
      const snapshot=clone(target);
      for(const [k,v] of Object.entries(stage.$set)) set(target,k,expr(v,snapshot));
    }
    return target;
  }
  for(const [op,values] of Object.entries(update)) {
    if(op==='$setOnInsert' && !inserting) continue;
    for(const [k,v] of Object.entries(values)) {
      const old=get(target,k);
      switch(op) {
        case '$set': case '$setOnInsert': set(target,k,v); break;
        case '$inc': set(target,k,(old??0)+v); break;
        case '$max': if(old===undefined || old<v) set(target,k,v); break;
        case '$unset': unset(target,k); break;
        case '$push': set(target,k,[...(old??[]),v]); break;
        case '$addToSet': if(!(old??[]).some(x=>eq(x,v))) set(target,k,[...(old??[]),v]); break;
        case '$pull': set(target,k,(old??[]).filter(x=>!eq(x,v))); break;
        default: throw Error('Unsupported database update '+op);
      }
    }
  }
  return target;
}
export function upsertBase(filter) {
  const doc={};
  for(const [k,v] of Object.entries(filter)) {
    if(k==='$and') { for(const f of v) Object.assign(doc,upsertBase(f)); }
    else if(!k.startsWith('$') && !operatorObject(v)) set(doc,k,v);
    else if(!k.startsWith('$') && Object.hasOwn(v,'$eq')) set(doc,k,v.$eq);
  }
  return doc;
}
export function sortRows(rows, sort={}) {
  return rows.sort((a,b)=>{
    for(const [key,dir] of Object.entries(sort)) {
      const x=get(a,key), y=get(b,key);
      if(eq(x,y)) continue;
      const cmp=x==null?-1:y==null?1:x<y?-1:x>y?1:0;
      if(cmp) return cmp*dir;
    }
    return 0;
  });
}
export function project(doc, spec) {
  if(!spec) return doc;
  const include=Object.entries(spec).some(([k,v])=>k!=='_id' && v!==0) || (spec._id===1 && Object.keys(spec).length===1);
  const out=include?{}:clone(doc);
  if(include) {
    if(spec._id!==0 && doc._id!==undefined) out._id=doc._id;
    for(const [k,v] of Object.entries(spec)) if(v!==0 && k!=='_id') {
      const value=v===1?get(doc,k):expr(v,doc);
      if(value!==undefined) set(out,k,value);
    }
  } else for(const [k,v] of Object.entries(spec)) if(v===0) unset(out,k);
  return out;
}
export function aggregateRows(rows,pipeline) {
  for(const stage of pipeline) {
    const [op,arg]=Object.entries(stage)[0];
    switch(op) {
      case '$match': rows=rows.filter(x=>match(x,arg)); break;
      case '$sort': sortRows(rows,arg); break;
      case '$skip': rows=rows.slice(arg); break;
      case '$limit': rows=rows.slice(0,arg); break;
      case '$project': rows=rows.map(x=>project(x,arg)); break;
      case '$addFields': rows=rows.map(x=>({...x,...Object.fromEntries(Object.entries(arg).map(([k,v])=>[k,expr(v,x)]))})); break;
      case '$count': rows=rows.length?[{[arg]:rows.length}]:[]; break;
      case '$group': {
        const groups=new Map();
        for(const row of rows) {
          const id=expr(arg._id,row), key=stringify(id);
          if(!groups.has(key)) groups.set(key,{_id:id});
          const g=groups.get(key);
          for(const [k,v] of Object.entries(arg)) if(k!=='_id') {
            if(!Object.hasOwn(v,'$sum')) throw Error('Unsupported group accumulator');
            const n=expr(v.$sum,row); g[k]=(g[k]??0)+(typeof n==='number'?n:0);
          }
        }
        rows=[...groups.values()]; break;
      }
      default: throw Error('Unsupported aggregate stage '+op);
    }
  }
  return rows;
}
