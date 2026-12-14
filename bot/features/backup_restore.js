import {randomUUID,createHash} from 'node:crypto';
import { q, audit, tx } from '../global_addons/db.js';
import { assertOwner } from '../global_addons/permission_guard.js';
import { AppError } from '../global_addons/error_logger.js';

export async function backupDiff(g, id, actor) {
  assertOwner(g, actor);
  const row = (await q('record.backups.get', [g.id, id])).rows[0];
  if (!row) {
    throw new AppError('Backup not found', 404);
  }
  await Promise.all([g.channels.fetch(), g.roles.fetch()]);
  const changes = [];
  for (const r of row.data.roles) {
    const live = g.roles.cache.get(r.id);
    if (!live) {
      changes.push({
        type: 'role',
        id: r.id,
        name: r.name,
        status: 'missing; manual recreation only'
      });
      continue;
    }
    if (r.name !== live.name && !r.managed && r.id !== g.id) {
      changes.push({ type: 'role', id: r.id, name: r.name, current: live.name, status: 'rename' });
    }
  }
  for (const c of row.data.channels) {
    const live = g.channels.cache.get(c.id);
    if (!live) {
      changes.push({
        type: 'channel',
        id: c.id,
        name: c.name,
        status: 'missing; manual recreation only'
      });
      continue;
    }
    if (live.name !== c.name && live.type === c.type) {
      changes.push({
        type: 'channel',
        id: c.id,
        name: c.name,
        current: live.name,
        status: 'rename'
      });
    }
  }
  return { createdAt: row.created_at, changes };
}

export async function restoreNames(g, id, actor, selected) {
  assertOwner(g, actor);
  if (
    !Array.isArray(selected) ||
    selected.length < 1 ||
    selected.length > 10 ||
    new Set(selected).size !== selected.length
  ) {
    throw new AppError('Select one to ten changes');
  }
  const diff = await backupDiff(g, id, actor);
  const candidates = selected.map((key) =>
    diff.changes.find((x) => x.type + ':' + x.id === key && x.status === 'rename')
  );
  if (candidates.some((x) => !x)) {
    throw new AppError('Snapshot changed; preview again', 409);
  }
  const results = [];
  for (const x of candidates) {
    try {
      if (x.type === 'role') {
        const role = g.roles.cache.get(x.id);
        if (!role.editable) {
          throw Error('Role restricted');
        }
        await role.setName(x.name, 'Nexus owner-approved snapshot name restore');
      } else {
        const ch = g.channels.cache.get(x.id);
        if (!ch.manageable) {
          throw Error('Channel restricted');
        }
        await ch.setName(x.name, 'Nexus owner-approved snapshot name restore');
      }
      results.push({ ...x, outcome: 'applied' });
    } catch {
      results.push({ ...x, outcome: 'failed' });
    }
  }
  await audit(g.id, actor, 'backup.restore_names', { id, results });
  return { results };
}

// Selective dashboard snapshots use the live guild only. A snapshot records
// hierarchy and permission metadata for review, never messages or memberships.
const roleColors=r=>r.colors?{primaryColor:r.colors.primaryColor,secondaryColor:r.colors.secondaryColor??null,tertiaryColor:r.colors.tertiaryColor??null}:null;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const captureRole=r=>({id:r.id,name:r.name,color:r.color,...(roleColors(r)?{colors:roleColors(r)}:{}),position:r.position,managed:!!r.managed,hoist:!!r.hoist,mentionable:!!r.mentionable,permissions:String(r.permissions?.bitfield??0)});
const captureChannel=c=>({id:c.id,name:c.name,type:c.type,parentId:c.parentId??null,position:c.position??null,...(typeof c.nsfw==='boolean'?{nsfw:c.nsfw}:{}),...(Number.isInteger(c.bitrate)?{bitrate:c.bitrate}:{}),...(Number.isInteger(c.userLimit)?{userLimit:c.userLimit}:{}),...(typeof c.topic==='string'||c.topic===null?{topic:c.topic}:{}),...(Number.isInteger(c.rateLimitPerUser)?{rateLimitPerUser:c.rateLimitPerUser}:{}),overwrites:c.permissionOverwrites?.cache?.map(x=>({id:x.id,type:x.type,allow:String(x.allow.bitfield),deny:String(x.deny.bitfield)}))??[]});
export async function backupInventory(g,actor){
 assertOwner(g,actor);
 await Promise.all([g.channels.fetch(),g.roles.fetch()]);
 return {name:g.name,roles:[...g.roles.cache.values()].map(captureRole),channels:[...g.channels.cache.values()].filter(c=>!c.isThread?.()).map(captureChannel)};
}
export function selectSnapshot(inventory,selected,name){
 if(!Array.isArray(selected)||!selected.length||selected.length>750||new Set(selected).size!==selected.length||selected.some(x=>typeof x!=='string'))throw new AppError('Select available roles or channels');
 const wanted=new Set(selected),roles=inventory.roles.filter(x=>wanted.has('role:'+x.id)),channels=inventory.channels.filter(x=>wanted.has('channel:'+x.id));
 if(roles.length+channels.length!==wanted.size)throw new AppError('Server resources changed; open the backup dialog again',409);
 const title=String(name??'').trim();
 if(title.length>80)throw new AppError('Backup name must be 80 characters or fewer');
 const data={name:title||inventory.name,serverName:inventory.name,roles,channels,format:2};
 if(Buffer.byteLength(JSON.stringify(data))>6*1024*1024)throw new AppError('Snapshot too large; select fewer objects',413);
 return data;
}
export async function createDesignBackup(g,actor,selected,name){
 const inventory=await backupInventory(g,actor),data=selectSnapshot(inventory,selected,name),id=randomUUID();
 await tx(async query=>{
  await query('record.backups.create',[g.id,id,data,actor]);
  await audit(g.id,actor,'backup.create',{id,roles:data.roles.length,channels:data.channels.length},query);
 });
 return {id,name:data.name,roleCount:data.roles.length,channelCount:data.channels.length};
}
export function designDiff(snapshot,g){
 const rows=[];
 for(const kind of ['role','channel']){
  const records=snapshot[kind==='role'?'roles':'channels']??[];
  for(const saved of records){
   const live=(kind==='role'?g.roles:g.channels).cache.get(saved.id);
   const changes=[],manualFields=[];
   let status='unchanged';
   if(!live)status='missing';
   else if(kind==='role'&&(saved.managed||live.managed||saved.id===g.id||!live.editable)||kind==='channel'&&(saved.type!==live.type||!live.manageable))status='restricted';
   else{
    const fields=kind==='role'?['name',saved.colors?'colors':'color','hoist']:['name','topic','rateLimitPerUser'];
    for(const field of fields){
     const current=field==='colors'?roleColors(live):live[field]??null;
     if(!Object.hasOwn(saved,field)||same(saved[field],current))continue;
     if(field==='name'&&(typeof saved[field]!=='string'||!saved[field].length||saved[field].length>100))continue;
     if(field==='color'&&(!Number.isInteger(saved[field])||saved[field]<0||saved[field]>0xffffff||live.colors?.secondaryColor!=null||live.colors?.tertiaryColor!=null))continue;
     if(field==='colors'&&(!current||!saved.colors||!Number.isInteger(saved.colors.primaryColor)||Object.values(saved.colors).some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>0xffffff))))continue;
     if(field==='hoist'&&typeof saved[field]!=='boolean')continue;
     if(field==='topic'&&(!(typeof saved[field]==='string'||saved[field]===null)||!('topic'in live)))continue;
     if(field==='rateLimitPerUser'&&(!Number.isInteger(saved[field])||saved[field]<0||saved[field]>21600||!('rateLimitPerUser'in live)))continue;
     changes.push({field,current,saved:saved[field]});
    }
    const captured=kind==='role'?captureRole(live):captureChannel(live);
    const manual=kind==='role'?['position','permissions','mentionable']:['parentId','position','overwrites','nsfw','bitrate','userLimit'];
    for(const field of manual){
     const normalize=value=>field==='overwrites'&&Array.isArray(value)?[...value].sort((a,b)=>String(a.id).localeCompare(String(b.id))):value;
     if(Object.hasOwn(saved,field)&&!same(normalize(saved[field]),normalize(captured[field])))manualFields.push(field);
    }
    if(!saved.colors&&Object.hasOwn(saved,'color')&&saved.color!==live.color&&(live.colors?.secondaryColor!=null||live.colors?.tertiaryColor!=null))manualFields.push('color');
    if(changes.length)status='ready';else if(manualFields.length)status='manual';
   }
   rows.push({type:kind,id:saved.id,name:saved.name,current:live?.name??null,status,changes,manualFields,snapshot:saved});
  }
 }
 return rows;
}
const fingerprint=rows=>createHash('sha256').update(JSON.stringify(rows.map(({type,id,status,changes})=>({type,id,status,changes})))).digest('hex');
export async function previewDesign(g,id,actor){
 assertOwner(g,actor);
 const row=(await q('record.backups.get',[g.id,id])).rows[0];
 if(!row)throw new AppError('Backup not found',404);
 await Promise.all([g.channels.fetch(),g.roles.fetch()]);
 const rows=designDiff(row.data,g);
 return {name:row.data.name,createdAt:row.created_at,rows,previewToken:fingerprint(rows)};
}
export async function restoreDesign(g,id,actor,selected,previewToken){
 assertOwner(g,actor);
 if(!Array.isArray(selected)||selected.length<1||selected.length>10||new Set(selected).size!==selected.length)throw new AppError('Select one to ten eligible objects');
 const preview=await previewDesign(g,id,actor);
 if(preview.previewToken!==previewToken)throw new AppError('Server design changed; preview again',409);
 const rows=selected.map(key=>preview.rows.find(r=>r.type+':'+r.id===key&&r.status==='ready'));
 if(rows.some(r=>!r))throw new AppError('Select only eligible changes',409);
 const results=[];
 for(const row of rows){
  try{
   const live=(row.type==='role'?g.roles:g.channels).cache.get(row.id);
   if(!live||(row.type==='role'?(!live.editable||live.managed||row.id===g.id):(!live.manageable||live.type!==row.snapshot.type)))throw Error('Restricted');
   if(row.changes.some(c=>!same(c.field==='colors'?roleColors(live):live[c.field]??null,c.current)))throw Error('Object changed');
   const patch=Object.fromEntries(row.changes.map(c=>[c.field,c.saved]));
   if(Object.hasOwn(patch,'color')){patch.colors={primaryColor:patch.color,secondaryColor:null,tertiaryColor:null};delete patch.color;}
   await live.edit({...patch,reason:'Nexus owner-confirmed selective design restore'});
   results.push({type:row.type,id:row.id,name:row.name,outcome:'applied'});
  }catch{results.push({type:row.type,id:row.id,name:row.name,outcome:'failed'});}
 }
 await audit(g.id,actor,'backup.restore_design',{id,results});
 return {results};
}
