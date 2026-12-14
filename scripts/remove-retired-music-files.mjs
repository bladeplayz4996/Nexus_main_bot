// Apply after extracting this patch into the existing NEXUS repository.
// Exact retired paths only; no Discord calls, no DB access, no .env changes.
import { lstat, unlink, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root=new URL('../',import.meta.url);
const retired=[
 'bot/features/music/commands.js',
 'bot/features/music/node.js',
 'bot/features/music/player.js',
 'dashboard/interface/shared/music_ui.jsx',
 'scripts/lavalink-check.mjs',
 'tests/lavalink-check.test.js',
 'tests/music-v5.test.js',
 'tests/v6-log-retention-autoplay.test.js'
];
const apply=process.argv.includes('--apply');
for(const path of retired){
 const file=new URL(path,root);
 try{
  const info=await lstat(file);
  if(!info.isFile()&&!info.isSymbolicLink())throw Error('Refusing to delete non-file: '+path);
  console.log((apply?'Remove ':'Would remove ')+path);
  if(apply)await unlink(file);
 }catch(e){if(e.code!=='ENOENT')throw e}
}
if(apply){
 try{await rmdir(new URL('bot/features/music/',root));}
 catch(e){if(!['ENOENT','ENOTEMPTY'].includes(e.code))throw e;}
 console.log('Targeted source cleanup complete. Stage deletions using git add -A.');
}else console.log('Preview only. Use --apply to remove these specific retired source/test files.');
