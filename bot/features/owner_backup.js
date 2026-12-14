import {blocklistSnapshot,blocklistStorageKey} from './blocklist_library.js';
import {validateLibrarySnapshot} from '../../shared/blocklist_library.js';
import {readFile,readdir,lstat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {zip} from 'fflate';
import {managementState,validateManagement,applyManagement} from './owner_management.js';
import {studioState,studioCatalog,validateStudio} from './owner_studio.js';
import {readOnboarding,validateOnboarding} from './inviter_onboarding.js';
import {getPresence,validatePresence} from './presence.js';
import {manifestCommands} from '../command_registry.js';
import {commandPaths,commandArgumentPaths} from '../global_addons/command_paths.js';
import {sqlTx} from '../global_addons/db.js';
const seed='data/owner-published-backup.json';
const folders=new Set(['bot','dashboard','data','shared','scripts','tests','docs']);
const rootFiles=/^(?:[A-Z][A-Z0-9_. -]*\.(?:md|txt)|package(?:-lock)?\.json|vite\.config\.js|Dockerfile|compose\.yaml|railway\.json|render\.yaml|\.env\.example|\.gitignore|\.dockerignore)$/;
export async function publishedSnapshot(){return {format:1,createdAt:new Date().toISOString(),management:managementState().value,studio:studioState().value,onboarding:(await readOnboarding()).value,presence:(await getPresence()).value,blocklists:await blocklistSnapshot()};}
export async function buildSourceBackup(root=process.cwd(),snapshot){
 const files={};let size=0;
 async function walk(rel){for(const entry of await readdir(join(root,rel),{withFileTypes:true})){
  const name=entry.name,path=rel?rel+'/'+name:name;
  if(!rel&&!folders.has(name)&&!rootFiles.test(name))continue;
  if(resolve(root,path)===resolve(root,process.env.NEXUS_MESSAGE_CACHE_DIR||'data/runtime/message-log-cache')||path==='data/runtime'||name.startsWith('.')&&rel||/^(node_modules|dist|\.git|\.env|secrets?|credentials?)$/i.test(name)||/\.(pem|key|pfx|log|sqlite|db)$/i.test(name)||path===seed||entry.isSymbolicLink())continue;
  if(entry.isDirectory()){await walk(path);continue;}if(!entry.isFile())continue;
  const st=await lstat(join(root,path));size+=st.size;if(size>70_000_000)throw Error('Source backup exceeds size limit');files[path]=new Uint8Array(await readFile(join(root,path)));
 }}
 await walk('');if(!files['package.json']||!files['bot/index.js'])throw Error('Complete source files are not available on this host');
 files[seed]=new TextEncoder().encode(JSON.stringify(snapshot??await publishedSnapshot(),null,2));
 return new Promise((resolve,reject)=>zip(files,{level:6},(err,out)=>err?reject(err):resolve(Buffer.from(out))));
}
// Only a deliberately enabled restore on an empty owner setting slot. Never overwrite live DB state.
export async function restorePublishedBackup(){
 if(process.env.RESTORE_OWNER_BACKUP!=='true')return;
 let backup;try{backup=JSON.parse(await readFile(resolve(seed),'utf8'));}catch(e){if(e.code==='ENOENT')return;throw e;}
 if(backup.format!==1)throw Error('Invalid owner backup format');
 const commands=commandPaths(manifestCommands).map(x=>x.name);
 const management=validateManagement(backup.management,[...commands,...Object.keys(backup.studio?.modules??{})],commandArgumentPaths(manifestCommands));
 const previous=managementState();let studio;try{applyManagement({value:management,revision:0});studio=validateStudio(backup.studio,studioCatalog(manifestCommands));}finally{applyManagement(previous);}
 const onboarding=validateOnboarding(backup.onboarding),presence=validatePresence(backup.presence),blocklists=backup.blocklists?validateLibrarySnapshot(backup.blocklists):null;
 await sqlTx(async db=>{const c=db.collection('global_settings');for(const [id,value] of [['owner-management',management],['owner-studio',studio],['inviter-onboarding-v1',onboarding],['presence',presence],...(blocklists?[[blocklistStorageKey,blocklists]]:[])])if(!await c.findOne({_id:id}))await c.updateOne({_id:id},{$setOnInsert:{value,revision:1,updatedAt:new Date()}},{upsert:true});});
}
